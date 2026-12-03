/*
 * 滑块数字华容道状态 Hook：棋盘状态机 + 撤销栈 + 秒级计时器 + 提示/结算调度 + 存档持久化。
 * 存档键与静态线 src/sliding-puzzle/script.js 完全一致（双线互通，裸键直存，数字字符串）：
 *   sliding-puzzle-<size>-best-steps  该尺寸历史最少步数（0 / 缺省 = 无记录，只减不增）
 *   sliding-puzzle-<size>-best-time   该尺寸历史最快用时秒数（同上）
 * 时序对齐静态线：首次有效移动启动计时（setInterval 每秒 +1），完成判定通过即停表结算；
 * 提示高亮展示 2000ms 自动消失；撤销回退一步并把提示次数 / 用提示标记一并重置；
 * 重复点提示会连续消耗次数（静态线行为，未加展示期防抖）。
 * 打乱用随机移动法（logic.shuffleBoard），开局棋盘必可解。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  HINTS_PER_ROUND,
  HINT_VISIBLE_MS,
  type PuzzleRecord,
  canMove,
  createSolvedBoard,
  getCol,
  getRow,
  isSolved,
  moveTile as applyTileMove,
  parseStoredNumber,
  recordKey,
  shuffleBoard,
  sizeConfigOf,
  starRating,
  computeHint,
} from "./logic";

/* 最近一次滑动：供新挂载方块从旧格滑入的动画变量（dx/dy 为格距偏移） */
interface LastMove {
  tile: number;
  dx: number;
  dy: number;
}

/* 通关彩纸片：随机参数在结算时生成一次并固化进状态，重渲染不重掷 */
interface ConfettiPiece {
  x: string;
  delay: string;
  dur: string;
  rot: number;
  color: string;
}

interface SlidingPuzzleState {
  size: number;
  board: number[];
  steps: number;
  seconds: number;
  /* 首次有效移动后置真，驱动秒级计时器启停 */
  started: boolean;
  solved: boolean;
  history: number[][];
  hintsLeft: number;
  usedHint: boolean;
  /* 当前提示高亮的方块编号，展示期满自动清空 */
  hintTile: number | null;
  lastMove: LastMove | null;
  /* 棋盘重建序号：每次移动 / 新局 / 结算 +1，换 key 重挂载让滑入动画必然重播
     （等效静态线每步全量重建 DOM） */
  serial: number;
  /* 尺寸选择面板展示中（开局默认展示，与静态线一致） */
  sizePanelOpen: boolean;
  /* 通关结算弹窗展示中 */
  resultOpen: boolean;
  /* 结算数据（resultOpen 时有效） */
  resultStars: number;
  resultBestSteps: number;
  resultBestTime: number;
  /* 当前尺寸历史纪录（头部展示，0 = 无记录显示 --） */
  bestSteps: number;
  bestTime: number;
  confetti: ConfettiPiece[];
}

/* 通关彩带配色：取自静态线调色板（primary/warning/danger/绿/浅蓝） */
const CONFETTI_COLORS = ["#2957c8", "#f59e0b", "#dc3545", "#148f80", "#6b8ff0"];

/* 读取某尺寸纪录：坏值兜底 0（与静态线 loadRecord 一致） */
function loadRecord(size: number): PuzzleRecord {
  return {
    bestSteps: parseStoredNumber(safeGet(recordKey(size, "best-steps"))),
    bestTime: parseStoredNumber(safeGet(recordKey(size, "best-time"))),
  };
}

/* 写入某尺寸纪录：取历史更优值落盘，返回写入后的值（与静态线 saveRecord 一致） */
function saveRecord(size: number, result: { steps: number; seconds: number }): PuzzleRecord {
  const current = loadRecord(size);
  const nextSteps = current.bestSteps === 0 ? result.steps : Math.min(current.bestSteps, result.steps);
  const nextTime = current.bestTime === 0 ? result.seconds : Math.min(current.bestTime, result.seconds);
  safeSet(recordKey(size, "best-steps"), String(nextSteps));
  safeSet(recordKey(size, "best-time"), String(nextTime));
  return { bestSteps: nextSteps, bestTime: nextTime };
}

/* prefers-reduced-motion 时不出彩带（与静态线 launchConfetti 守卫一致） */
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* 生成 30 片彩纸的随机参数（颜色循环取用，与静态线 launchConfetti 一致） */
function buildConfettiPieces(): ConfettiPiece[] {
  if (prefersReducedMotion()) {
    return [];
  }
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < 30; i += 1) {
    pieces.push({
      x: (Math.random() * 100).toFixed(1),
      delay: (Math.random() * 0.6).toFixed(2),
      dur: (1.6 + Math.random() * 1.4).toFixed(2),
      rot: Math.round(360 + Math.random() * 540),
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    });
  }
  return pieces;
}

/* 静止初始态：完成棋盘背景 + 尺寸选择面板（与静态线启动画面一致） */
function buildInitialState(size: number, serial: number): SlidingPuzzleState {
  return {
    size,
    board: createSolvedBoard(size),
    steps: 0,
    seconds: 0,
    started: false,
    solved: false,
    history: [],
    hintsLeft: HINTS_PER_ROUND,
    usedHint: false,
    hintTile: null,
    lastMove: null,
    serial,
    sizePanelOpen: true,
    resultOpen: false,
    resultStars: 0,
    resultBestSteps: 0,
    resultBestTime: 0,
    ...loadRecord(size),
    confetti: [],
  };
}

export function useSlidingPuzzle() {
  const [state, setState] = useState<SlidingPuzzleState>(() => buildInitialState(4, 0));

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* 触摸滑动起点：只作手势判定，不进状态（避免无谓重渲染） */
  const touchStartRef = useRef<{ x: number; y: number; tile: number } | null>(null);

  const commit = useCallback((next: SlidingPuzzleState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 清除提示定时器与高亮数据（渲染合并进调用方的下一次 commit，与静态线
     clearHintHighlight「只清数据不渲染」的分工一致） */
  const clearHint = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的提示定时器，避免定时器泄漏后越权 setState */
  useEffect(() => {
    return () => {
      if (hintTimerRef.current !== null) {
        clearTimeout(hintTimerRef.current);
        hintTimerRef.current = null;
      }
    };
  }, []);

  /* 秒级计时器：started 且未完成时每秒 +1（setInterval，与静态线一致）；
     solved / started 变化由 effect 自动停表，对齐静态线 stopTimer 语义 */
  useEffect(() => {
    if (!state.started || state.solved) {
      return;
    }
    const timerId = setInterval(() => {
      setState((cur) => (cur.started && !cur.solved ? { ...cur, seconds: cur.seconds + 1 } : cur));
    }, 1000);
    return () => clearInterval(timerId);
  }, [state.started, state.solved]);

  /* 结算：星级按保存前的旧纪录评定，再写入新纪录（顺序与静态线 showResult 一致） */
  const finishRound = useCallback(
    (current: SlidingPuzzleState): void => {
      const previous = loadRecord(current.size);
      const stars = starRating(current.steps, previous.bestSteps, current.usedHint);
      const record = saveRecord(current.size, { steps: current.steps, seconds: current.seconds });
      commit({
        ...current,
        solved: true,
        lastMove: null,
        resultOpen: true,
        resultStars: stars,
        resultBestSteps: record.bestSteps,
        resultBestTime: record.bestTime,
        bestSteps: record.bestSteps,
        bestTime: record.bestTime,
        confetti: buildConfettiPieces(),
        serial: current.serial + 1,
      });
    },
    [commit],
  );

  /* 滑块移动主流程：有效移动记撤销快照并计步（首步启动计时），
     完成判定通过即停表结算（与静态线 moveByTile 一致；提示高亮不受移动影响，
     由 2 秒定时器自行消退） */
  const moveByTile = useCallback(
    (tile: number) => {
      const current = stateRef.current;
      if (current.solved || !canMove(current.board, tile, current.size)) {
        return;
      }

      const previousBoard = current.board;
      const nextBoard = applyTileMove(current.board, tile, current.size);
      /* 记录该方块从旧格到新格的方向，供滑入动画使用 */
      const fromIndex = previousBoard.indexOf(tile);
      const toIndex = nextBoard.indexOf(tile);
      const lastMove: LastMove = {
        tile,
        dx: getCol(fromIndex, current.size) - getCol(toIndex, current.size),
        dy: getRow(fromIndex, current.size) - getRow(toIndex, current.size),
      };
      const next: SlidingPuzzleState = {
        ...current,
        board: nextBoard,
        lastMove,
        history: [...current.history, previousBoard],
        steps: current.steps + 1,
        started: true,
        serial: current.serial + 1,
      };
      if (isSolved(nextBoard)) {
        finishRound(next);
        return;
      }
      commit(next);
    },
    [commit, finishRound],
  );

  /* 触摸手势：滑动距离达 18px 才算移动并拦截后续 click（与静态线一致） */
  const handleTouchStart = useCallback((event: React.TouchEvent, tile: number) => {
    const touch = event.changedTouches[0];
    if (!touch) {
      return;
    }
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, tile };
  }, []);

  const handleTouchEnd = useCallback(
    (event: React.TouchEvent, tile: number) => {
      const start = touchStartRef.current;
      if (!start || start.tile !== tile) {
        return;
      }
      const touch = event.changedTouches[0];
      if (!touch) {
        return;
      }
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      touchStartRef.current = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) {
        return;
      }
      event.preventDefault();
      moveByTile(tile);
    },
    [moveByTile],
  );

  /* 请求一步提示：实时求解当前局面并高亮建议方块 2 秒；
     无提示可给时不消耗次数（与静态线 requestHint 一致） */
  const requestHint = useCallback(() => {
    const current = stateRef.current;
    if (current.solved || current.hintsLeft <= 0) {
      return;
    }
    const suggestion = computeHint(current.board, current.size);
    if (!suggestion) {
      return;
    }
    clearHint();
    commit({
      ...current,
      hintsLeft: current.hintsLeft - 1,
      usedHint: true,
      hintTile: suggestion.tile,
    });
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      commit({ ...stateRef.current, hintTile: null });
    }, HINT_VISIBLE_MS);
  }, [clearHint, commit]);

  /* 撤销：弹回上一份棋盘快照，步数退 1，提示次数 / 用提示标记一并重置；
     计时器不停止（与静态线 undo 一致） */
  const undo = useCallback(() => {
    const current = stateRef.current;
    if (current.history.length === 0 || current.solved) {
      return;
    }
    clearHint();
    const history = current.history.slice();
    const board = history.pop();
    if (!board) {
      return;
    }
    commit({
      ...current,
      board,
      history,
      steps: Math.max(0, current.steps - 1),
      hintsLeft: HINTS_PER_ROUND,
      usedHint: false,
      hintTile: null,
      lastMove: null,
    });
  }, [clearHint, commit]);

  /* 开新一局：随机移动打乱 + 全量重置 + 读取该尺寸纪录 + 收起弹窗（与静态线 newGame 一致） */
  const startGame = useCallback(
    (size: number) => {
      clearHint();
      const config = sizeConfigOf(size);
      const current = stateRef.current;
      touchStartRef.current = null;
      commit({
        ...buildInitialState(size, current.serial + 1),
        board: shuffleBoard(size, config.shuffleMoves),
        sizePanelOpen: false,
      });
    },
    [clearHint, commit],
  );

  /* 打乱按钮：同尺寸重开（与静态线 shuffleBtn 一致） */
  const shuffle = useCallback(() => {
    startGame(stateRef.current.size);
  }, [startGame]);

  /* 重置回尺寸选择面板：有进度先弹确认（与静态线 resetToSizePanel 一致）；
     棋盘保留不重排，仅清进度与弹窗 */
  const resetToSizePanel = useCallback(() => {
    const current = stateRef.current;
    if (current.steps > 0 && !window.confirm("确定要重置当前棋盘吗？")) {
      return;
    }
    clearHint();
    commit({
      ...current,
      started: false,
      solved: false,
      steps: 0,
      seconds: 0,
      history: [],
      hintsLeft: HINTS_PER_ROUND,
      usedHint: false,
      hintTile: null,
      lastMove: null,
      resultOpen: false,
      sizePanelOpen: true,
      confetti: [],
    });
  }, [clearHint, commit]);

  /* 结算「再来一局」：同尺寸新局（与静态线 playAgainBtn 一致） */
  const playAgain = useCallback(() => {
    startGame(stateRef.current.size);
  }, [startGame]);

  /* 结算「换个规格」：关结算、开尺寸面板（与静态线 changeSizeBtn 一致） */
  const changeSize = useCallback(() => {
    const current = stateRef.current;
    commit({ ...current, resultOpen: false, sizePanelOpen: true });
  }, [commit]);

  /* 页头「规格」按钮：打开尺寸选择面板（与静态线 showSizePanel 一致） */
  const openSizePanel = useCallback(() => {
    const current = stateRef.current;
    commit({ ...current, sizePanelOpen: true });
  }, [commit]);

  return {
    state,
    moveByTile,
    handleTouchStart,
    handleTouchEnd,
    undo,
    requestHint,
    shuffle,
    resetToSizePanel,
    startGame,
    playAgain,
    changeSize,
    openSizePanel,
  };
}
