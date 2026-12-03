/*
 * 购物小掌柜状态 Hook：付款/找零两阶段状态机 + 失误减星与温和回退 + 结算/进单定时调度 + 存档持久化。
 * 存档键与静态线 src/shopping-cashier/script.js 完全一致（双线互通，裸键直存）：
 *   shopping-cashier-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减，上限 12）
 *   shopping-cashier-stars-<关卡号>   该关历史最高星级（1-3 十进制字符串，缺省 0，只增不减）
 * 时序沿用静态线口径：本单答对后锁定输入并播放 750ms 成功动效，再弹「下一单 / 过关结算」；
 * 找零同单答错 2 次亮出正确答案（输入锁定，按钮变「好的」）；累计第 4 次失误触发本次回第 1 关
 * （解锁与星星存档不动）。开局直接落到最新解锁关（与静态线 startLevel(loadUnlockedLevel()) 一致）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  LEVEL_TOTAL,
  MAX_CHANGE_ATTEMPTS,
  ORDERS_PER_LEVEL,
  RUN_RESET_MISTAKES,
  type CashierOrder,
  checkChangeInput,
  clampLevel,
  computeChange,
  evaluatePayment,
  generateOrder,
  levelConfig,
  levelCount,
  orderDue,
  orderSeed,
  parsePositiveInt,
  parseStarsValue,
  starRating,
  sumPayment,
} from "./logic";

const UNLOCK_KEY = "shopping-cashier-unlocked-level";
const STARS_KEY_PREFIX = "shopping-cashier-stars-";
/* 答对后的成功动效时长（毫秒），动效播完再弹「下一单 / 过关结算」 */
const SUCCESS_ANIM_MS = 750;

/* 当前所处阶段：pay 点钞付款 | change 找零输入 */
type Phase = "pay" | "change";
/* 反馈文案三态：默认引导 / 付错警告 / 付对表扬（空串为默认态） */
type FeedbackTone = "" | "warn" | "good";
/* 结算弹窗类型：order 单单结算 | level 过关结算 | reset 失误回退 */
type ResultKind = "order" | "level" | "reset";

interface CashierState {
  level: number;
  /* 本关内第几单（0 起） */
  orderIndex: number;
  order: CashierOrder;
  /* 付款台已放入的面额（可重复，撤回按最后一张） */
  selected: number[];
  /* 本关累计失误次数（减星依据，满 4 次回退） */
  levelMistakes: number;
  /* 答对/回退后锁定全部输入，等结算弹窗 */
  locked: boolean;
  phase: Phase;
  /* 本单应退金额（多付部分） */
  changeAnswer: number;
  /* 本单找零答错次数 */
  changeAttempts: number;
  /* 是否已亮出正确答案（输入锁定，按钮变「好的」） */
  changeRevealed: boolean;
  /* 找零输入框内容（受控） */
  changeInput: string;
  /* 结算弹窗是否为「回第 1 关」流程 */
  runReset: boolean;
  feedbackText: string;
  feedbackTone: FeedbackTone;
  /* 答对动效（counter-card 抖金边）播放中 */
  successPulse: boolean;
  /* 结算弹窗（下一单 / 过关 / 回退共用） */
  resultOpen: boolean;
  resultKind: ResultKind;
  resultTitle: string;
  resultDetail: string;
  resultStars: number;
  resultNextLabel: string;
  resultShowReplay: boolean;
  levelsOpen: boolean;
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照 */
  pickerUnlocked: number;
  pickerStars: number[];
}

function starsKey(level: number): string {
  return STARS_KEY_PREFIX + level;
}

/* 已解锁关数：坏值兜底 1，并收敛到关卡总数（与静态线 loadUnlockedLevel 一致） */
function loadUnlockedLevel(): number {
  return Math.min(parsePositiveInt(safeGet(UNLOCK_KEY), 1), levelCount());
}

/* 解锁只增不减：已解锁更高关时不回写 */
function saveUnlockedLevel(level: number): void {
  if (level > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

function loadStars(level: number): number {
  return parseStarsValue(safeGet(starsKey(level)));
}

/* 星级保留历史最大值后落盘（与静态线 saveStars 一致），返回写入值 */
function saveStars(level: number, stars: number): number {
  const next = Math.max(loadStars(level), stars);
  safeSet(starsKey(level), String(next));
  return next;
}

/* 阶段默认引导文案（与静态线 defaultPrompt 逐字一致） */
function defaultPrompt(level: number, phase: Phase): string {
  if (phase === "change") {
    return "算算商家该退你多少钱？";
  }
  return levelConfig(level).mode === "change" ? "点面额付钱，付多了就要算找零啦" : "点面额把钱凑到和价签一样";
}

/* 装载某一单：重置单据相关字段与付款台（与静态线 loadOrder 一致，失误计数由调用方保留） */
function buildOrderPatch(level: number, orderIndex: number) {
  return {
    orderIndex,
    order: generateOrder(level, orderSeed(level, orderIndex)),
    selected: [] as number[],
    locked: false,
    phase: "pay" as Phase,
    changeAnswer: 0,
    changeAttempts: 0,
    changeRevealed: false,
    changeInput: "",
    feedbackText: defaultPrompt(level, "pay"),
    feedbackTone: "" as FeedbackTone,
    successPulse: false,
  };
}

/* 进入某一关：失误清零、从第 1 单开始、弹窗全收（与静态线 startLevel 语义一致） */
function createLevelState(level: number): CashierState {
  const safeLevel = clampLevel(level);
  return {
    level: safeLevel,
    ...buildOrderPatch(safeLevel, 0),
    levelMistakes: 0,
    runReset: false,
    resultOpen: false,
    resultKind: "order",
    resultTitle: "",
    resultDetail: "",
    resultStars: 0,
    resultNextLabel: "",
    resultShowReplay: false,
    levelsOpen: false,
    pickerUnlocked: 1,
    pickerStars: [],
  };
}

/* 开局恢复进度：直接落到最新解锁关（与静态线启动行为一致） */
function createInitialState(): CashierState {
  return createLevelState(loadUnlockedLevel());
}

export function useShoppingCashier() {
  const [state, setState] = useState<CashierState>(createInitialState);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (successTimerRef.current !== null) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: CashierState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 装载某一单（关内推进）：收起弹窗并取消未决的成功动效定时器，避免旧单结算弹出 */
  const loadOrder = useCallback(
    (level: number, orderIndex: number, mistakes: number) => {
      clearTimers();
      commit({
        ...stateRef.current,
        level,
        levelMistakes: mistakes,
        resultOpen: false,
        runReset: false,
        levelsOpen: false,
        ...buildOrderPatch(level, orderIndex),
      });
    },
    [clearTimers, commit],
  );

  /* 进入某一关：重建整局状态并收起全部弹窗 */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      commit(createLevelState(level));
    },
    [clearTimers, commit],
  );

  /* 失误统一入口：返回是否触发了回第 1 关；触发时弹「失误太多啦」结算 */
  const registerMistake = useCallback(() => {
    const current = stateRef.current;
    const mistakes = current.levelMistakes + 1;
    if (mistakes >= RUN_RESET_MISTAKES) {
      /* 温和回退：解锁与星星存档不动，只把本次游戏送回第 1 关 */
      commit({
        ...current,
        levelMistakes: mistakes,
        locked: true,
        runReset: true,
        resultOpen: true,
        resultKind: "reset",
        resultTitle: "失误太多啦",
        resultDetail: `本关失误 ${mistakes} 次，别灰心，从第 1 关重新出发吧！`,
        resultStars: 0,
        resultNextLabel: "回到第 1 关",
        resultShowReplay: false,
        successPulse: false,
      });
      return true;
    }
    commit({ ...current, levelMistakes: mistakes });
    return false;
  }, [commit]);

  /* 答对收口：锁定输入、播放 750ms 成功动效，再按进度弹「下一单」或过关结算 */
  const handleOrderSuccess = useCallback(
    (message: string) => {
      const current = stateRef.current;
      commit({
        ...current,
        locked: true,
        successPulse: true,
        feedbackText: message,
        feedbackTone: "good",
      });
      if (successTimerRef.current !== null) clearTimeout(successTimerRef.current);
      successTimerRef.current = setTimeout(() => {
        successTimerRef.current = null;
        const base = stateRef.current;
        if (base.orderIndex + 1 >= ORDERS_PER_LEVEL) {
          /* 过关结算：算星级 → 落盘星级 / 解锁进度 → 弹窗（顺序与静态线 finishLevel 一致） */
          const stars = starRating(base.levelMistakes);
          saveStars(base.level, stars);
          saveUnlockedLevel(base.level + 1);
          commit({
            ...base,
            successPulse: false,
            resultOpen: true,
            resultKind: "level",
            resultTitle: base.level >= LEVEL_TOTAL ? "全部通关，你是金牌小掌柜！" : `第 ${base.level} 关完成！`,
            resultDetail: `本关失误 ${base.levelMistakes} 次`,
            resultStars: stars,
            resultNextLabel: base.level >= LEVEL_TOTAL ? "从头再玩" : "下一关",
            resultShowReplay: true,
          });
          return;
        }
        commit({
          ...base,
          successPulse: false,
          resultOpen: true,
          resultKind: "order",
          resultTitle: "算对了！",
          resultDetail: `已完成 ${base.orderIndex + 1} / ${ORDERS_PER_LEVEL} 单，继续保持！`,
          resultStars: 0,
          resultNextLabel: "下一单",
          resultShowReplay: false,
        });
      }, SUCCESS_ANIM_MS);
    },
    [commit],
  );

  /* 多付后进入找零阶段：面额区与「付账」切换为找零输入面板（与静态线 enterChangePhase 一致） */
  const enterChangePhase = useCallback(
    (answer: number) => {
      const current = stateRef.current;
      commit({
        ...current,
        phase: "change",
        changeAnswer: answer,
        changeAttempts: 0,
        changeRevealed: false,
        changeInput: "",
        feedbackText: defaultPrompt(current.level, "change"),
        feedbackTone: "",
      });
    },
    [commit],
  );

  /* 清空付款可退出找零阶段重新付钱，不计失误（与静态线 exitChangePhase 一致） */
  const exitChangePhase = useCallback(
    (base: CashierState): CashierState => ({
      ...base,
      phase: "pay",
      changeAnswer: 0,
      changeAttempts: 0,
      changeRevealed: false,
      changeInput: "",
    }),
    [],
  );

  /* 点面额放钱：找零阶段与锁定期间不可放（与静态线 addNote 守卫一致） */
  const addNote = useCallback(
    (value: number) => {
      const current = stateRef.current;
      if (current.locked || current.phase === "change") return;
      if (!Number.isInteger(value)) return;
      commit({
        ...current,
        selected: [...current.selected, value],
        feedbackText: defaultPrompt(current.level, "pay"),
        feedbackTone: "",
      });
    },
    [commit],
  );

  /* 点台面标签撤回最后放入的同面额一张 */
  const removeNote = useCallback(
    (value: number) => {
      const current = stateRef.current;
      if (current.locked || current.phase === "change") return;
      const index = current.selected.lastIndexOf(value);
      if (index < 0) return;
      const selected = current.selected.slice();
      selected.splice(index, 1);
      commit({
        ...current,
        selected,
        feedbackText: defaultPrompt(current.level, "pay"),
        feedbackTone: "",
      });
    },
    [commit],
  );

  /* 清空付款台：找零阶段一并退出，不计失误 */
  const clearTray = useCallback(() => {
    const current = stateRef.current;
    if (current.locked) return;
    const base = current.phase === "change" ? exitChangePhase(current) : current;
    commit({
      ...base,
      selected: [],
      feedbackText: defaultPrompt(base.level, base.phase),
      feedbackTone: "",
    });
  }, [commit, exitChangePhase]);

  /* 付账：恰好过关 / 找零关多付转入找零输入（不算失误）/ 多或少记一次失误 */
  const submitPayment = useCallback(() => {
    const current = stateRef.current;
    if (current.locked || current.phase !== "pay") return;
    if (current.selected.length === 0) {
      commit({ ...current, feedbackText: "先点下面的面额放点钱吧", feedbackTone: "warn" });
      return;
    }
    const outcome = evaluatePayment(current.selected, orderDue(current.order));
    if (outcome.result === "exact") {
      handleOrderSuccess("刚刚好，一分不差！");
      return;
    }
    if (outcome.result === "over" && levelConfig(current.level).mode === "change") {
      /* 找零关多付是合法策略：转入找零输入，不算失误 */
      enterChangePhase(computeChange(outcome.total, current.order.price));
      return;
    }
    if (registerMistake()) return;
    const word = outcome.result === "over" ? "多了" : "还差";
    commit({
      ...stateRef.current,
      feedbackText: `${word} ${outcome.diff} 元，调整一下再试试！`,
      feedbackTone: "warn",
    });
  }, [commit, enterChangePhase, handleOrderSuccess, registerMistake]);

  /* 提交找零：无效输入不计失误，答对过关；答错两次亮答案兜底 */
  const submitChange = useCallback(() => {
    const current = stateRef.current;
    if (current.locked || current.phase !== "change") return;
    const outcome = checkChangeInput(current.changeInput, current.changeAnswer);
    if (outcome === "invalid") {
      commit({ ...current, feedbackText: "先输入一个数字吧", feedbackTone: "warn" });
      return;
    }
    if (outcome === "correct") {
      handleOrderSuccess("找零正确，找得真棒！");
      return;
    }
    const attempts = current.changeAttempts + 1;
    /* 失误先记账；触发第 4 次回退时直接弹回退结算，不再走亮答案分支 */
    if (registerMistake()) return;
    if (attempts >= MAX_CHANGE_ATTEMPTS) {
      /* 兜底不卡关：亮出正确答案并锁定输入，点「好的」通过 */
      commit({
        ...stateRef.current,
        changeAttempts: attempts,
        changeRevealed: true,
        changeInput: String(current.changeAnswer),
        feedbackText: `应该退 ${current.changeAnswer} 元，记住啦！`,
        feedbackTone: "warn",
      });
      return;
    }
    commit({
      ...stateRef.current,
      changeAttempts: attempts,
      feedbackText: outcome === "more" ? "退多了，再算算！" : "退少了，再算算！",
      feedbackTone: "warn",
    });
  }, [commit, handleOrderSuccess, registerMistake]);

  /* 找零按钮：亮答案后点「好的」直接过关，否则提交判定 */
  const confirmChange = useCallback(() => {
    if (stateRef.current.changeRevealed) {
      handleOrderSuccess("记住啦，下次自己算！");
      return;
    }
    submitChange();
  }, [handleOrderSuccess, submitChange]);

  /* 找零输入框键入（受控） */
  const typeChangeInput = useCallback(
    (value: string) => {
      const current = stateRef.current;
      if (current.locked || current.changeRevealed) return;
      commit({ ...current, changeInput: value });
    },
    [commit],
  );

  /* 结算弹窗主按钮：回退 → 第 1 关；关内 → 下一单；过关 → 下一关（末关从头再玩） */
  const nextFromResult = useCallback(() => {
    const current = stateRef.current;
    if (current.runReset) {
      startLevel(1);
      return;
    }
    if (current.orderIndex + 1 < ORDERS_PER_LEVEL) {
      loadOrder(current.level, current.orderIndex + 1, current.levelMistakes);
      return;
    }
    startLevel(current.level >= LEVEL_TOTAL ? 1 : current.level + 1);
  }, [loadOrder, startLevel]);

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const replay = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  /* 打开关卡选择弹窗：解锁进度与各关星级以存储为准即时快照（与静态线 renderLevelPicker 一致） */
  const openLevels = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= levelCount(); level += 1) {
      stars.push(loadStars(level));
    }
    commit({ ...stateRef.current, pickerUnlocked: unlocked, pickerStars: stars, levelsOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(clampLevel(level));
    },
    [startLevel],
  );

  /* 付款台已付总额（UI 展示用） */
  const paidTotal = sumPayment(state.selected);

  return {
    state,
    paidTotal,
    addNote,
    removeNote,
    clearTray,
    submitPayment,
    confirmChange,
    submitChange,
    typeChangeInput,
    restart,
    replay,
    nextFromResult,
    openLevels,
    closeLevels,
    selectLevel,
  };
}
