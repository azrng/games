/*
 * 点灯状态 Hook：关卡状态机 + 存档持久化 + 提示/结算定时调度。
 * 存档键与静态线 src/lights-out/script.js 完全一致（双线互通，裸键直存）：
 *   lights-out-unlocked-level   已解锁到第几关（十进制字符串，缺省 1）
 *   lights-out-current-level    当前关卡（十进制字符串，缺省 1，读取时收敛到已解锁范围）
 *   lights-out-best-<关卡号>    该关历史最少步（十进制字符串，0/缺省表示无记录，UI 显示 --）
 * 结算沿用静态线口径：全亮后先锁定输入 620ms 再弹结算（期间保存最佳与解锁下一关）；
 * 提示按当前局面实时求最优解随机点一格，高亮 2s 自动消失。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  HINTS_PER_LEVEL,
  createSeededRandom,
  generateLevel,
  isAllLit,
  levelConfig,
  levelSeed,
  solveBoard,
  toggleAt,
  type Board,
} from "./logic";

const UNLOCK_KEY = "lights-out-unlocked-level";
const CURRENT_KEY = "lights-out-current-level";
const BEST_KEY_PREFIX = "lights-out-best-";
const WIN_DELAY_MS = 620;
const HINT_DURATION_MS = 2000;

interface LightsOutState {
  level: number;
  size: number;
  board: Board;
  steps: number;
  /* 初始局面的最少步（真实最优解，而非生成时打乱按压数） */
  minSteps: number;
  hintsLeft: number;
  /* 本关历史最佳步数（0 = 无记录） */
  best: number;
  /* 过关后锁定输入，等待结算弹窗弹出 */
  locked: boolean;
  showWin: boolean;
  showLevels: boolean;
  /* 当前提示高亮的格子（-1 = 无） */
  hintIndex: number;
  /* 已解锁关卡（关卡选择弹窗渲染 1..unlocked） */
  unlocked: number;
}

/* 静态线同款数值兜底：非正数或解析失败一律回退默认值 */
function getStorageNumber(key: string, fallback: number): number {
  const parsed = Number.parseInt(safeGet(key) || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function loadBest(level: number): number {
  return getStorageNumber(`${BEST_KEY_PREFIX}${level}`, 0);
}

function saveBest(level: number, steps: number): number {
  const previous = loadBest(level);
  const next = previous > 0 ? Math.min(previous, steps) : steps;
  safeSet(`${BEST_KEY_PREFIX}${level}`, String(next));
  return next;
}

function loadUnlockedLevel(): number {
  return getStorageNumber(UNLOCK_KEY, 1);
}

function saveUnlockedLevel(level: number): void {
  if (level > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

function loadCurrentLevel(): number {
  return Math.min(getStorageNumber(CURRENT_KEY, 1), loadUnlockedLevel());
}

function saveCurrentLevel(level: number): void {
  safeSet(CURRENT_KEY, String(level));
}

/* 由关卡号生成一局初始状态（布局、步数、最少步、提示数；与静态 startLevel 一致） */
function buildLevelState(level: number): LightsOutState {
  const config = levelConfig(level);
  const random = createSeededRandom(levelSeed(level));
  const generated = generateLevel(config.size, config.presses, random);
  return {
    level,
    size: config.size,
    board: generated.board,
    steps: 0,
    minSteps: solveBoard(generated.board, config.size).length,
    hintsLeft: HINTS_PER_LEVEL,
    best: loadBest(level),
    locked: false,
    showWin: false,
    showLevels: false,
    hintIndex: -1,
    unlocked: 1,
  };
}

/* 恢复进度开局：当前关收敛到已解锁范围（与静态 loadCurrentLevel 一致） */
function loadInitialState(): LightsOutState {
  const base = buildLevelState(loadCurrentLevel());
  return { ...base, unlocked: loadUnlockedLevel() };
}

export function useLightsOut() {
  const [state, setState] = useState<LightsOutState>(loadInitialState);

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

  useEffect(() => {
    /* 与静态线一致：启动时把收敛后的当前关写回存档 */
    saveCurrentLevel(stateRef.current.level);
    return clearTimers;
  }, [clearTimers]);

  const commit = useCallback((next: LightsOutState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 点按一格：十字翻转 + 计步；全亮则锁定并在 620ms 后弹结算（结算时保存最佳并解锁下一关） */
  const tapCell = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      /* 坏输入兜底：静态线靠事件绑定保证下标合法，React 线在此显式校验 */
      if (!Number.isInteger(index) || index < 0 || index >= current.size * current.size) return;

      const board = toggleAt(current.board, current.size, index);
      const steps = current.steps + 1;
      /* 点按即清除提示高亮（与静态 handleCellTap 的 clearHintHighlight 一致） */
      if (hintTimerRef.current !== null) {
        clearTimeout(hintTimerRef.current);
        hintTimerRef.current = null;
      }

      if (isAllLit(board)) {
        const next: LightsOutState = { ...current, board, steps, hintIndex: -1, locked: true, showWin: false };
        commit(next);
        if (winTimerRef.current !== null) clearTimeout(winTimerRef.current);
        winTimerRef.current = setTimeout(() => {
          winTimerRef.current = null;
          const won = stateRef.current;
          const best = saveBest(won.level, won.steps);
          saveUnlockedLevel(won.level + 1);
          commit({
            ...won,
            best,
            unlocked: Math.max(won.unlocked, won.level + 1),
            showWin: true,
          });
        }, WIN_DELAY_MS);
        return;
      }

      commit({ ...current, board, steps, hintIndex: -1 });
    },
    [commit],
  );

  /* 提示：按当前局面实时求最优解（玩家偏离打乱路线后提示依然正确），随机高亮一格 2s */
  const hint = useCallback(() => {
    const current = stateRef.current;
    if (current.locked || current.hintsLeft <= 0 || current.hintIndex >= 0) return;
    const needed = solveBoard(current.board, current.size);
    if (needed.length === 0) return;
    const index = needed[Math.floor(Math.random() * needed.length)];
    const next: LightsOutState = { ...current, hintsLeft: current.hintsLeft - 1, hintIndex: index };
    commit(next);
    if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      commit({ ...stateRef.current, hintIndex: -1 });
    }, HINT_DURATION_MS);
  }, [commit]);

  /* 进入某一关：重建状态并持久化当前关；同时取消未决的提示/结算定时器 */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      const base = buildLevelState(level);
      commit({ ...base, unlocked: stateRef.current.unlocked });
      saveCurrentLevel(level);
    },
    [clearTimers, commit],
  );

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  /* 打开关卡选择弹窗：解锁进度以存储为准即时刷新（与静态 renderLevelPicker 一致） */
  const openLevels = useCallback(() => {
    commit({ ...stateRef.current, unlocked: loadUnlockedLevel(), showLevels: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, showLevels: false });
  }, [commit]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  return { state, tapCell, hint, restart, nextLevel, openLevels, closeLevels, selectLevel };
}
