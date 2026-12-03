/*
 * 转管道状态 Hook：关卡状态机 + 存档持久化 + 结算定时调度。
 * 存档键与静态线 src/pipes/script.js 完全一致（双线互通，裸键直存）：
 *   pipes-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减）
 *   pipes-current-level    当前关卡（十进制字符串，缺省 1，读取时收敛到已解锁范围）
 *   pipes-best-<关卡号>    该关历史最少步（十进制字符串，0 / 缺省 = 无记录，UI 显示 --）
 * 时序对齐静态线：通关判定成立后先锁定输入、棋盘转绿 560ms，再弹结算（结算时保存最佳并解锁下一关）。
 * 旋转动画与静态线同机制：SVG 只承载开局形状（baseMasks），点击改累计旋转角（每击 +90 度、只增不减），
 * 避免形状插值与角度插值叠加造成视觉双重旋转；逻辑旋转结果单独记录在 cells 供连通性 / 通关判定。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  computeConnected,
  createSeededRandom,
  generateTree,
  isSolved,
  levelConfig,
  levelSeed,
  minimalStepsForBoard,
  rotateMask,
  scrambleBoard,
  starRating,
} from "./logic";

const UNLOCK_KEY = "pipes-unlocked-level";
const CURRENT_KEY = "pipes-current-level";
const BEST_KEY_PREFIX = "pipes-best-";
/* 静态线 handleCellTap 的 setTimeout(showWinModal, 560) */
const WIN_DELAY_MS = 560;

interface PipesState {
  level: number;
  size: number;
  /* 水源格下标（生成树树根） */
  source: number;
  /* 开局打乱后的各格 mask：SVG 绘制基准形状（此后形状不变，旋转靠 transform 累计角度） */
  baseMasks: number[];
  /* 当前各格逻辑 mask（随点击旋转，供连通性 / 通关判定） */
  cells: number[];
  /* 各格累计旋转角（度）：只增不减，保证旋转动画方向始终顺时针 */
  rotationDegrees: number[];
  /* 与水源连通的格子集合（水色点亮反馈） */
  connected: Set<number>;
  steps: number;
  /* 开局打乱后距解的最少步数（与静态线一致，下限 1） */
  minSteps: number;
  /* 本关历史最佳步数（0 = 无记录） */
  best: number;
  /* 通关后锁定输入，等待结算弹窗弹出 */
  locked: boolean;
  showWin: boolean;
  showLevels: boolean;
  /* 已解锁关卡（关卡选择弹窗渲染 1..unlocked） */
  unlocked: number;
  /* 结算数据（showWin 时有效） */
  resultStars: number;
  resultBest: number;
}

/* 静态线同款数值兜底：非正数或解析失败一律回退默认值 */
function getStorageNumber(key: string, fallback: number): number {
  const parsed = Number.parseInt(safeGet(key) || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function loadBest(level: number): number {
  return getStorageNumber(`${BEST_KEY_PREFIX}${level}`, 0);
}

/* 最佳步数只保留历史最好成绩（0 表示还没通关过），返回写入后的值 */
function saveBest(level: number, steps: number): number {
  const previous = loadBest(level);
  const next = previous > 0 ? Math.min(previous, steps) : steps;
  safeSet(`${BEST_KEY_PREFIX}${level}`, String(next));
  return next;
}

function loadUnlockedLevel(): number {
  return getStorageNumber(UNLOCK_KEY, 1);
}

/* 解锁只增不减：已解锁更高关时不回写 */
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

/* 由关卡号生成一局初始状态（与静态 startLevel 一致：种子随机 → 生成树 → 打乱 → 计最少步） */
function buildLevelState(level: number): PipesState {
  const config = levelConfig(level);
  const random = createSeededRandom(levelSeed(level));
  const tree = generateTree(config.size, random);
  const cells = scrambleBoard(tree.masks, config.size, random);
  return {
    level,
    size: config.size,
    source: tree.source,
    baseMasks: cells.slice(),
    cells,
    rotationDegrees: new Array<number>(config.size * config.size).fill(0),
    connected: computeConnected(cells, config.size, tree.source),
    steps: 0,
    minSteps: Math.max(1, minimalStepsForBoard(cells, tree.masks)),
    best: loadBest(level),
    locked: false,
    showWin: false,
    showLevels: false,
    unlocked: 1,
    resultStars: 0,
    resultBest: 0,
  };
}

/* 恢复进度开局：当前关收敛到已解锁范围（与静态 loadCurrentLevel 一致） */
function loadInitialState(): PipesState {
  const base = buildLevelState(loadCurrentLevel());
  return { ...base, unlocked: loadUnlockedLevel() };
}

export function usePipes() {
  const [state, setState] = useState<PipesState>(loadInitialState);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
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

  const commit = useCallback((next: PipesState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 点击一格：顺时针旋转 90 度 + 计步 + 重算连通；通关则锁定并在 560ms 后弹结算 */
  const tapCell = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      /* 坏输入兜底：静态线靠事件绑定保证下标合法，React 线在此显式校验 */
      if (!Number.isInteger(index) || index < 0 || index >= current.size * current.size) return;

      const cells = current.cells.slice();
      cells[index] = rotateMask(cells[index], 1);
      const rotationDegrees = current.rotationDegrees.slice();
      rotationDegrees[index] += 90;
      const steps = current.steps + 1;

      if (isSolved(cells, current.size)) {
        commit({ ...current, cells, rotationDegrees, steps, locked: true, showWin: false });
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
            resultStars: starRating(won.steps, won.minSteps),
            resultBest: best,
            showWin: true,
          });
        }, WIN_DELAY_MS);
        return;
      }

      commit({
        ...current,
        cells,
        rotationDegrees,
        steps,
        connected: computeConnected(cells, current.size, current.source),
      });
    },
    [commit],
  );

  /* 进入某一关：重建状态并持久化当前关；同时取消未决的结算定时器 */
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

  /* 静态线 nextBtn 直接开下一关（过关时已解锁 level+1，无需再校验） */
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

  return { state, tapCell, restart, nextLevel, openLevels, closeLevels, selectLevel };
}
