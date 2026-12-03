/*
 * 倒水谜题状态 Hook：关卡状态机 + 撤销栈 + 提示/结算定时调度 + 存档持久化。
 * 存档键与静态线 src/water-pour/script.js 完全一致（双线互通，裸键直存）：
 *   water-pour-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减，上限 15）
 *   water-pour-stars-<关卡号>   该关历史最高星级（0-3 十进制字符串，只增不减）
 *   water-pour-best-<关卡号>    该关历史最少步（十进制字符串，只减不增，0 / 缺省 = 无记录）
 * 时序对齐静态线：过关后先锁定输入，等水位动画播完（460ms + 120ms 缓冲）再弹结算；
 * 提示高亮展示 2200ms 自动消失，展示期间重复点提示不叠加消耗次数。
 * 进度恢复与静态线一致：从已解锁的最新一关继续，新玩家默认第 1 关。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  HINTS_PER_LEVEL,
  HINT_VISIBLE_MS,
  WATER_ANIM_MS,
  type WaterAction,
  applyAction,
  bfsSolve,
  bfsSolveFrom,
  clampLevel,
  createInitialState,
  describeAction,
  describeInvalid,
  isSolved,
  levelConfig,
  levelCount,
  parsePositiveInt,
  parseStarsValue,
  starRating,
} from "./logic";

const UNLOCK_KEY = "water-pour-unlocked-level";
const STARS_KEY_PREFIX = "water-pour-stars-";
const BEST_KEY_PREFIX = "water-pour-best-";

/* 开局状态栏文案（与静态线 startLevel 逐字一致） */
const OPENING_STATUS = "点一个杯子选中它，再点另一个杯子倒水；也可以先选中再用「装满 / 倒光」。";

/* 撤销栈快照：记录动作发生前的杯水量与步数 */
interface HistorySnapshot {
  cups: number[];
  steps: number;
}

interface WaterPourState {
  level: number;
  caps: number[];
  target: number;
  cups: number[];
  steps: number;
  /* 全 0 开局经 BFS 求得的最优步数 */
  minSteps: number;
  history: HistorySnapshot[];
  /* 当前选中杯下标（-1 = 未选中） */
  selected: number;
  hintsLeft: number;
  /* 过关后锁定输入，等待结算弹窗弹出 */
  locked: boolean;
  /* 状态栏文案（aria-live 播报） */
  status: string;
  /* 过关结算弹窗展示中 */
  winOpen: boolean;
  /* 关卡选择弹窗展示中 */
  levelsOpen: boolean;
  /* 提示高亮：涉及的杯下标集合 */
  hintCups: number[];
  /* 提示高亮：是否点亮「装满 / 倒光」按钮 */
  hintFill: boolean;
  hintEmpty: boolean;
  /* 本关历史最佳步数（0 = 无记录，UI 显示 --） */
  best: number;
  /* 结算数据（winOpen 时有效） */
  resultStars: number;
  resultBest: number;
}

function starsKey(level: number): string {
  return STARS_KEY_PREFIX + level;
}

function bestKey(level: number): string {
  return BEST_KEY_PREFIX + level;
}

/* 已解锁关数：坏值兜底 1，并收敛到关卡总数（与静态线 loadUnlockedLevel 一致） */
function loadUnlockedLevel(): number {
  return Math.min(parsePositiveInt(safeGet(UNLOCK_KEY), 1), levelCount());
}

/* 解锁只增不减：越界收敛后再比较，已解锁更高关时不回写 */
function saveUnlockedLevel(level: number): void {
  const capped = Math.min(Math.max(1, level), levelCount());
  if (capped > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(capped));
  }
}

function loadStars(level: number): number {
  return parseStarsValue(safeGet(starsKey(level)));
}

/* 星级只保留历史最好成绩：新值不高于旧值时不落盘 */
function saveStars(level: number, stars: number): void {
  const capped = Math.min(Math.max(0, stars), 3);
  if (capped > loadStars(level)) {
    safeSet(starsKey(level), String(capped));
  }
}

function loadBest(level: number): number {
  return parsePositiveInt(safeGet(bestKey(level)), 0);
}

/* 最少步数只保留历史最好成绩（0 表示还没通关过），返回写入后的值 */
function saveBest(level: number, steps: number): number {
  const previous = loadBest(level);
  const next = previous > 0 ? Math.min(previous, steps) : steps;
  safeSet(bestKey(level), String(next));
  return next;
}

/* 由关卡号构造全新一局（与静态线 startLevel 语义一致：全 0 开局、进度清零） */
function buildLevelState(level: number): WaterPourState {
  const safe = clampLevel(level);
  const config = levelConfig(safe);
  return {
    level: safe,
    caps: config.caps,
    target: config.target,
    cups: createInitialState(config.caps),
    steps: 0,
    /* 最优步数按全 0 开局真实 BFS 求得，而非手工硬编码 */
    minSteps: bfsSolve(config.caps, config.target)?.minMoves ?? 0,
    history: [],
    selected: -1,
    hintsLeft: HINTS_PER_LEVEL,
    locked: false,
    status: OPENING_STATUS,
    winOpen: false,
    levelsOpen: false,
    hintCups: [],
    hintFill: false,
    hintEmpty: false,
    best: loadBest(safe),
    resultStars: 0,
    resultBest: 0,
  };
}

/* 恢复进度开局：从已解锁的最新一关继续（与静态线启动逻辑一致） */
function loadInitialState(): WaterPourState {
  return buildLevelState(loadUnlockedLevel());
}

export function useWaterPour() {
  const [state, setState] = useState<WaterPourState>(loadInitialState);
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照（与静态线打开时读取一致） */
  const [pickerUnlocked, setPickerUnlocked] = useState(1);
  const [pickerStars, setPickerStars] = useState<number[]>([]);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    if (winTimerRef.current !== null) {
      clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: WaterPourState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 清除提示高亮并撤销未决提示定时器（对齐静态线 clearHintHighlight） */
  const clearHint = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    const current = stateRef.current;
    if (current.hintCups.length > 0 || current.hintFill || current.hintEmpty) {
      commit({ ...current, hintCups: [], hintFill: false, hintEmpty: false });
    }
  }, [commit]);

  /* 刷新关卡选择弹窗的解锁进度与星级快照 */
  const refreshPicker = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= levelCount(); level += 1) {
      stars.push(loadStars(level));
    }
    setPickerUnlocked(unlocked);
    setPickerStars(stars);
  }, []);

  /* 结算：算星级 → 落盘最佳 / 星级 / 解锁进度 → 弹窗（顺序与静态线 showWinModal 一致） */
  const showWin = useCallback(() => {
    winTimerRef.current = null;
    const current = stateRef.current;
    const stars = starRating(current.steps, current.minSteps);
    const best = saveBest(current.level, current.steps);
    saveStars(current.level, stars);
    saveUnlockedLevel(current.level + 1);
    commit({ ...current, winOpen: true, resultStars: stars, resultBest: best, best });
  }, [commit]);

  /* 统一的动作入口：无效动作（同一引用）不消耗步数，有效动作推入撤销栈 */
  const performAction = useCallback(
    (action: WaterAction) => {
      const current = stateRef.current;
      const next = applyAction(current.cups, current.caps, action);
      if (next === current.cups) {
        /* 无效动作不计步数：只更新状态文案（选中态同样被清除，与静态线一致） */
        commit({ ...current, selected: -1, status: describeInvalid(current.cups, action) });
        return;
      }
      const history = [...current.history, { cups: current.cups, steps: current.steps }];
      const steps = current.steps + 1;
      if (isSolved(next, current.target)) {
        commit({
          ...current,
          selected: -1,
          history,
          cups: next,
          steps,
          locked: true,
          status: `正好量出 ${current.target}L，目标达成！`,
        });
        if (winTimerRef.current !== null) clearTimeout(winTimerRef.current);
        winTimerRef.current = setTimeout(showWin, WATER_ANIM_MS + 120);
        return;
      }
      commit({ ...current, selected: -1, history, cups: next, steps, status: describeAction(action) });
    },
    [commit, showWin],
  );

  /* 点杯子主流程：未选中 → 选中；再点同杯 → 取消；点别的杯 → 触发倒水 */
  const tapCup = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      /* 坏输入兜底：静态线靠事件绑定保证下标合法，React 线在此显式校验 */
      if (!Number.isInteger(index) || index < 0 || index >= current.caps.length) return;
      clearHint();
      const base = stateRef.current;
      if (base.selected === -1) {
        commit({
          ...base,
          selected: index,
          status: `已选中杯子 ${index + 1}，再点另一个杯子倒水，或用「装满 / 倒光」。`,
        });
        return;
      }
      if (base.selected === index) {
        commit({ ...base, selected: -1, status: "已取消选中。" });
        return;
      }
      performAction({ type: "pour", from: base.selected, to: index });
    },
    [clearHint, commit, performAction],
  );

  /* 选中杯装满：无选中时忽略（与静态线按钮守卫一致） */
  const fillSelected = useCallback(() => {
    const current = stateRef.current;
    if (current.selected >= 0) performAction({ type: "fill", from: current.selected, to: -1 });
  }, [performAction]);

  /* 选中杯倒光：无选中时忽略 */
  const emptySelected = useCallback(() => {
    const current = stateRef.current;
    if (current.selected >= 0) performAction({ type: "empty", from: current.selected, to: -1 });
  }, [performAction]);

  /* 撤销：弹回上一份快照，步数一并退回 */
  const undo = useCallback(() => {
    const current = stateRef.current;
    if (current.locked || current.history.length === 0) return;
    clearHint();
    const base = stateRef.current;
    const history = base.history.slice();
    const snapshot = history.pop();
    if (!snapshot) return;
    commit({
      ...base,
      cups: snapshot.cups,
      steps: snapshot.steps,
      selected: -1,
      history,
      status: "已撤销上一步，步数也一并退回。",
    });
  }, [clearHint, commit]);

  /* 提示：从当前局面 BFS 出最优下一步，并高亮对应的杯子 / 按钮 */
  const hint = useCallback(() => {
    const current = stateRef.current;
    if (current.locked || current.hintsLeft <= 0) return;
    /* 上一条提示还在展示时不叠加消耗次数 */
    if (hintTimerRef.current !== null) return;
    const result = bfsSolveFrom(current.cups, current.caps, current.target);
    if (!result || !result.nextAction) {
      commit({ ...current, status: "当前局面没有可给的建议，换条路试试。" });
      return;
    }
    const action = result.nextAction;
    const status =
      action.type === "pour"
        ? `提示：把杯子 ${action.from + 1} 倒进杯子 ${action.to + 1}。`
        : action.type === "fill"
          ? `提示：先选杯子 ${action.from + 1}，再点「装满」。`
          : `提示：先选杯子 ${action.from + 1}，再点「倒光」。`;
    commit({
      ...current,
      hintsLeft: current.hintsLeft - 1,
      hintCups: action.type === "pour" ? [action.from, action.to] : [action.from],
      hintFill: action.type === "fill",
      hintEmpty: action.type === "empty",
      status,
    });
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      commit({ ...stateRef.current, hintCups: [], hintFill: false, hintEmpty: false });
    }, HINT_VISIBLE_MS);
  }, [commit]);

  /* 进入某一关：重建状态并收起弹窗；同时取消未决的提示/结算定时器 */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      commit(buildLevelState(level));
    },
    [clearTimers, commit],
  );

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  /* 打开关卡选择弹窗：解锁进度以存储为准即时刷新 */
  const openLevels = useCallback(() => {
    refreshPicker();
    commit({ ...stateRef.current, levelsOpen: true });
  }, [commit, refreshPicker]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  /* 结算「下一关」：非末关直接进入下一关；末关关闭结算并打开关卡选择（与静态线一致） */
  const nextLevel = useCallback(() => {
    const current = stateRef.current;
    if (current.level < levelCount()) {
      startLevel(current.level + 1);
      return;
    }
    refreshPicker();
    commit({ ...current, winOpen: false, levelsOpen: true });
  }, [commit, refreshPicker, startLevel]);

  return {
    state,
    pickerUnlocked,
    pickerStars,
    tapCup,
    fillSelected,
    emptySelected,
    undo,
    hint,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
  };
}
