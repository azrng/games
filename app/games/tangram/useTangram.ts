/*
 * 七巧板状态 Hook：托盘点选 + 槽位放置状态机 + 提示/抖动/结算定时调度 + 存档持久化。
 * 存档键与静态线 src/tangram/script.js 完全一致（双线互通，一律走 @/lib/storage 裸键读写）：
 *   tangram-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减，上限 12）
 *   tangram-stars-<关卡号>   该关历史最高星级（1-3 十进制字符串，只增不减，缺省无记录）
 *   app_game_tangram_howto_seen   玩法提示关闭标记（'1' = 已关闭，与静态线 game-tip.js 同键）
 * 时序对齐静态线：形状不符提示 1400ms 自动恢复常态；槽位抖动 400ms 自动停止；
 * 过关先锁定输入，延时 450ms 再弹结算弹窗；托盘顺序由关卡号种子洗牌（同关恒定可复现）。
 * 进度恢复与静态线一致：默认进入最高已解锁关卡（越界收敛到 [1, 12]）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getGameValue, safeGet, safeSet, setGameValue } from "@/lib/storage";
import {
  HINT_MODE_TEXT,
  HOWTO_TIP_TEXT,
  PIECE_DEFS,
  SLUG,
  TOTAL_LEVELS,
  type TangramLevel,
  clampLevel,
  levelData,
  loadStars,
  loadUnlockedLevel,
  matchPiece,
  placeAtNearest,
  shuffleTray,
  starRating,
  storeStars,
  storeUnlockedLevel,
} from "./logic";

/* 玩法提示关闭标记的存储字段（buildGameKey 命名约定，与 game-tip.js 的 app_game_<slug>_howto_seen 一致） */
const HOWTO_SEEN_FIELD = "howto_seen";

/* DOM 时序常量（与静态线 script.js 逐值一致） */
const HINT_RESTORE_MS = 1400;
const SHAKE_MS = 400;
const WIN_DELAY_MS = 450;

/* 提示文案：与静态线 flashHint 调用逐字一致 */
const WARN_NO_SELECT = "先从下面选一块板";
const WARN_SHAPE = "形状不对，换一块试试";

/* 托盘洗牌种子：与静态线 startLevel 的 level * 7919 + 13 一致 */
const TRAY_SEED_MULTIPLIER = 7919;
const TRAY_SEED_OFFSET = 13;

/* 已放板块记录：槽位下标 + 托盘块下标（与静态线 state.filled 条目同构） */
interface FilledEntry {
  slot: number;
  piece: number;
}

/* 一局完整状态：与静态线 state 对象同构，提示 / 抖动 / 弹窗等渲染态一并入列 */
interface TangramState {
  level: number;
  levelData: TangramLevel;
  filled: FilledEntry[];
  /* 当前选中的托盘块下标（-1 = 未选中） */
  selected: number;
  /* 托盘展示顺序：七块下标的种子洗牌结果 */
  trayOrder: number[];
  /* 过关后锁定输入，等待结算弹窗弹出 */
  locked: boolean;
  /* 提示行文案（常态 = 提示模式 + 关卡名，警告态 = 操作反馈） */
  hintText: string;
  hintWarn: boolean;
  /* 正在抖动的槽位下标（-1 = 无）与抖动序号（变化时重启动画） */
  shakeSlot: number;
  shakeSeq: number;
  /* 本关历史最佳星级（0 = 无记录，UI 显示 --） */
  bestStars: number;
  /* 过关结算弹窗展示中 */
  winOpen: boolean;
  resultStars: number;
  /* 关卡选择弹窗展示中 */
  levelsOpen: boolean;
}

/* 常态提示文案：与静态线 updateHud 的拼接一致 */
function normalHintText(data: TangramLevel): string {
  return `${HINT_MODE_TEXT[data.hint]} · ${data.name}`;
}

/* 由关卡号构造全新一局（与静态线 startLevel 语义一致：清空进度、按关卡种子洗托盘） */
function buildLevelState(level: number): TangramState {
  const safe = clampLevel(level);
  const data = levelData(safe);
  return {
    level: safe,
    levelData: data,
    filled: [],
    selected: -1,
    trayOrder: shuffleTray(safe * TRAY_SEED_MULTIPLIER + TRAY_SEED_OFFSET),
    locked: false,
    hintText: normalHintText(data),
    hintWarn: false,
    shakeSlot: -1,
    shakeSeq: 0,
    bestStars: loadStars(safe, safeGet),
    winOpen: false,
    resultStars: 0,
    levelsOpen: false,
  };
}

/* 恢复进度开局：从已解锁的最高一关继续（与静态线启动逻辑一致） */
function loadInitialState(): TangramState {
  return buildLevelState(Math.min(loadUnlockedLevel(safeGet), TOTAL_LEVELS));
}

export function useTangram() {
  const [state, setState] = useState<TangramState>(loadInitialState);
  /* 玩法提示条可见性：首次进入（无关闭记录）自动展开，与静态线 game-tip.js 一致 */
  const [tipVisible, setTipVisible] = useState(
    () => getGameValue(SLUG, HOWTO_SEEN_FIELD, "") !== "1",
  );
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照（与静态线打开时读取一致） */
  const [pickerUnlocked, setPickerUnlocked] = useState(1);
  const [pickerStars, setPickerStars] = useState<number[]>([]);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (winTimerRef.current !== null) {
      clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: TangramState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 警告提示：1400ms 后恢复常态文案（与静态线 flashHint 同口径，连续触发重新计时） */
  const flashHint = useCallback(
    (text: string) => {
      if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
      commit({ ...stateRef.current, hintText: text, hintWarn: true });
      hintTimerRef.current = setTimeout(() => {
        hintTimerRef.current = null;
        const current = stateRef.current;
        commit({ ...current, hintText: normalHintText(current.levelData), hintWarn: false });
      }, HINT_RESTORE_MS);
    },
    [commit],
  );

  /* 槽位抖动：400ms 后停止；序号递增驱动动画在连抖同一槽位时也能重启动画 */
  const shakeSlot = useCallback(
    (slotIndex: number) => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      const current = stateRef.current;
      commit({ ...current, shakeSlot: slotIndex, shakeSeq: current.shakeSeq + 1 });
      shakeTimerRef.current = setTimeout(() => {
        shakeTimerRef.current = null;
        commit({ ...stateRef.current, shakeSlot: -1 });
      }, SHAKE_MS);
    },
    [commit],
  );

  /* 结算：锁定输入 → 星级/解锁落盘 → 延时 450ms 弹窗（顺序与静态线 finishLevel 一致） */
  const finishLevel = useCallback(() => {
    const current = stateRef.current;
    const stars = starRating();
    storeStars(current.level, stars, safeGet, safeSet);
    storeUnlockedLevel(current.level + 1, safeGet, safeSet);
    if (winTimerRef.current !== null) clearTimeout(winTimerRef.current);
    commit({
      ...current,
      locked: true,
      bestStars: stars,
      resultStars: stars,
      shakeSlot: -1,
    });
    winTimerRef.current = setTimeout(() => {
      winTimerRef.current = null;
      commit({ ...stateRef.current, winOpen: true });
    }, WIN_DELAY_MS);
  }, [commit]);

  /* 点槽位放置：未选板先提示；类型不符提示并抖动后取消选中（零失败，不计失误） */
  const tapSlot = useCallback(
    (slotIndex: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      if (current.filled.some((entry) => entry.slot === slotIndex)) return;
      if (current.selected < 0) {
        flashHint(WARN_NO_SELECT);
        return;
      }
      const pieceDef = PIECE_DEFS[current.selected];
      if (!matchPiece(current.levelData.slots[slotIndex].t, pieceDef.t)) {
        flashHint(WARN_SHAPE);
        shakeSlot(slotIndex);
        commit({ ...stateRef.current, selected: -1 });
        return;
      }
      const filled = [...current.filled, { slot: slotIndex, piece: current.selected }];
      if (filled.length === current.levelData.slots.length) {
        commit({ ...stateRef.current, filled, selected: -1 });
        finishLevel();
        return;
      }
      commit({ ...current, filled, selected: -1 });
    },
    [commit, finishLevel, flashHint, shakeSlot],
  );

  /* 点托盘块：已用的块忽略；再点同块取消选中（与静态线 handleTrayClick 一致） */
  const tapTrayPiece = useCallback(
    (pieceIndex: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      if (current.filled.some((entry) => entry.piece === pieceIndex)) return;
      commit({ ...current, selected: current.selected === pieceIndex ? -1 : pieceIndex });
    },
    [commit],
  );

  /* 纯剪影模式：点拼板空白处按最近未填槽位判定（与静态线 handleBoardTap 同口径换算） */
  const tapBoardAt = useCallback(
    (svg: SVGSVGElement, clientX: number, clientY: number) => {
      const current = stateRef.current;
      if (current.levelData.hint !== 2 || current.locked) return;
      const rect = svg.getBoundingClientRect();
      const x = (clientX - rect.left) * (current.levelData.w / Math.max(rect.width, 1));
      const y = (clientY - rect.top) * (current.levelData.h / Math.max(rect.height, 1));
      const nearest = placeAtNearest(
        current.level,
        current.filled.map((entry) => entry.slot),
        x,
        y,
      );
      if (nearest >= 0) tapSlot(nearest);
    },
    [tapSlot],
  );

  /* 进入某一关：重建状态并收起弹窗；同时取消未决的提示/抖动/结算定时器 */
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

  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  /* 刷新关卡选择弹窗的解锁进度与星级快照（与静态线 renderLevelGrid 打开时读取一致） */
  const refreshPicker = useCallback(() => {
    const unlocked = loadUnlockedLevel(safeGet);
    const stars: number[] = [];
    for (let level = 1; level <= TOTAL_LEVELS; level += 1) {
      stars.push(loadStars(level, safeGet));
    }
    setPickerUnlocked(unlocked);
    setPickerStars(stars);
  }, []);

  const openLevels = useCallback(() => {
    refreshPicker();
    commit({ ...stateRef.current, levelsOpen: true });
  }, [commit, refreshPicker]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  /* 玩法提示条：关闭一次记入存档（game-tip.js 同键），之后不再自动出现 */
  const dismissTip = useCallback(() => {
    setGameValue(SLUG, HOWTO_SEEN_FIELD, "1");
    setTipVisible(false);
  }, []);

  /* 「?」按钮：随时重新展开玩法提示条（与静态线 game-tip.js 的帮助按钮一致） */
  const showTip = useCallback(() => {
    setTipVisible(true);
  }, []);

  return {
    state,
    tipVisible,
    tipText: HOWTO_TIP_TEXT,
    pickerUnlocked,
    pickerStars,
    tapTrayPiece,
    tapSlot,
    tapBoardAt,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
    showTip,
    dismissTip,
  };
}
