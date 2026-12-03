/*
 * 扫雷状态 Hook：对局状态机 + 首点无猜布雷 + 计时 + 结算存档 + 触屏长按/右键手势。
 * 存档键与静态线 src/minesweeper/script.js 完全一致（双线互通，裸键直存十进制字符串）：
 *   minesweeper-difficulty      上次选择的难度（easy / medium / hard）
 *   minesweeper-best-<难度键>   该难度最佳用时秒数（十进制字符串，只减不增，0 / 缺省 = 无记录）
 *   minesweeper-wins-<难度键>   该难度胜场计数（十进制字符串，只增不减）
 * 时序对齐静态线：首点后才布雷（首点及八邻域安全），胜利延迟 500ms / 失败延迟 800ms 弹结算，
 * 结算弹出瞬间才落盘最佳用时与胜场（与静态线 showResult 一致）；
 * 失败局真实耗时至少记 1 秒，避免最短用时被存成 0 后当作无记录。
 * 进度恢复与静态线一致：读上次难度直接开新局，坏值兜底 easy。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  DIFF_KEY,
  DIFFICULTIES,
  LONG_PRESS_MS,
  type DifficultyKey,
  bestKey,
  compute3BV,
  floodReveal,
  generateNoGuessBoard,
  isDifficultyKey,
  neighborsOf,
  parseBestValue,
  parseWinsValue,
  winsKey,
} from "./logic";

/* 结算弹窗延迟（毫秒）：胜利 500 / 失败 800（静态线 finishGame 里的 setTimeout 取值） */
const RESULT_DELAY_WIN_MS = 500;
const RESULT_DELAY_LOSE_MS = 800;

/* 结算 3BV 数据：won 时为数字，失败局保持 null 展示占位符 */
interface MinesweeperState {
  difficulty: DifficultyKey;
  cols: number;
  rows: number;
  mineCount: number;
  /* 本局雷区（首点后才生成） */
  mines: Set<number>;
  counts: number[];
  revealed: boolean[];
  flagged: boolean[];
  started: boolean;
  finished: boolean;
  /* 本局是否为无猜盘面生成失败的回退局（仅内存标记，不提示玩家，与静态线一致） */
  allowGuess: boolean;
  flagMode: boolean;
  flagsPlaced: number;
  revealedCount: number;
  elapsedSeconds: number;
  /* 失败时踩中的格子下标（-1 = 未踩雷），用于红底高亮 */
  boomIndex: number;
  /* 结算弹窗展示中 */
  resultOpen: boolean;
  resultWon: boolean;
  resultBest: number;
  resultWins: number;
  result3BV: number | null;
  resultEff: string;
  /* 待确认的切难度目标（进行中切难度需确认，对应静态线 window.confirm） */
  pendingDifficulty: DifficultyKey | null;
}

/* —— 存档读写：语义与静态线 loadBest / saveBest / loadWins / addWin 一致 —— */

function loadBest(difficulty: DifficultyKey): number {
  return parseBestValue(safeGet(bestKey(difficulty)));
}

/* 最佳用时只保留更快成绩，返回写入后的值 */
function saveBest(difficulty: DifficultyKey, seconds: number): number {
  const previous = loadBest(difficulty);
  const next = previous > 0 ? Math.min(previous, seconds) : seconds;
  safeSet(bestKey(difficulty), String(next));
  return next;
}

function loadWins(difficulty: DifficultyKey): number {
  return parseWinsValue(safeGet(winsKey(difficulty)));
}

function addWin(difficulty: DifficultyKey): number {
  const next = loadWins(difficulty) + 1;
  safeSet(winsKey(difficulty), String(next));
  return next;
}

/* 上次难度：坏值兜底 easy（静态线 DIFFICULTIES[savedDifficulty] ? savedDifficulty : 'easy'） */
function loadInitialDifficulty(): DifficultyKey {
  const saved = safeGet(DIFF_KEY);
  return isDifficultyKey(saved) ? saved : "easy";
}

/* 由难度构造全新一局（与静态线 startGame 语义一致：全盘盖住、未开始未结束、挖掘模式） */
function buildInitialState(difficulty: DifficultyKey): MinesweeperState {
  const config = DIFFICULTIES[difficulty] ?? DIFFICULTIES.easy;
  const total = config.cols * config.rows;
  return {
    difficulty,
    cols: config.cols,
    rows: config.rows,
    mineCount: config.mines,
    mines: new Set<number>(),
    counts: [],
    revealed: new Array<boolean>(total).fill(false),
    flagged: new Array<boolean>(total).fill(false),
    started: false,
    finished: false,
    allowGuess: false,
    flagMode: false,
    flagsPlaced: 0,
    revealedCount: 0,
    elapsedSeconds: 0,
    boomIndex: -1,
    resultOpen: false,
    resultWon: false,
    resultBest: 0,
    resultWins: 0,
    result3BV: null,
    resultEff: "--",
    pendingDifficulty: null,
  };
}

/* 单格手势事件集：由页面按格子下标取用，签名贴 React 事件用法 */
export interface CellHandlers {
  onClick: () => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
  onContextMenu: (event: { preventDefault(): void }) => void;
}

export function useMinesweeper() {
  const [state, setState] = useState<MinesweeperState>(() => buildInitialState(loadInitialDifficulty()));

  /* ref 保存最新状态，供定时器回调与连续动作读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const startedAtRef = useRef(0);
  const resultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* 手势状态：同一时间只有一个按压在计时（与静态线 state.pressTimer 单例一致） */
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);
  const longPressFiredRef = useRef(false);

  const commit = useCallback((next: MinesweeperState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 取消未决的按压长按计时 */
  const cancelPress = useCallback(() => {
    if (pressTimerRef.current !== null) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的定时器，避免越权 setState */
  useEffect(
    () => () => {
      if (resultTimerRef.current !== null) clearTimeout(resultTimerRef.current);
      if (pressTimerRef.current !== null) clearTimeout(pressTimerRef.current);
    },
    [],
  );

  /* 计时：开局（首点）后每秒刷新用时，结束即停（对齐静态线 startTimer / stopTimer） */
  useEffect(() => {
    if (!state.started || state.finished) return;
    const timerId = setInterval(() => {
      commit({
        ...stateRef.current,
        elapsedSeconds: Math.floor((Date.now() - startedAtRef.current) / 1000),
      });
    }, 1000);
    return () => clearInterval(timerId);
  }, [commit, state.finished, state.started]);

  /* 结算弹窗：落盘最佳用时与胜场 + 计算 3BV / 效率（时序与静态线 showResult 一致） */
  const showResult = useCallback(() => {
    resultTimerRef.current = null;
    const current = stateRef.current;
    const won = current.resultWon;
    const best = won ? saveBest(current.difficulty, current.elapsedSeconds) : loadBest(current.difficulty);
    const wins = won ? addWin(current.difficulty) : loadWins(current.difficulty);
    let bv: number | null = null;
    let eff = "--";
    if (won) {
      /* 3BV 效率 = 3BV / 分钟，保留 1 位小数；失败局不展示，保持占位符 */
      bv = compute3BV(current.mines, current.rows, current.cols);
      const minutes = current.elapsedSeconds / 60;
      eff = minutes > 0 ? (bv / minutes).toFixed(1) : "--";
    }
    commit({ ...current, resultOpen: true, resultBest: best, resultWins: wins, result3BV: bv, resultEff: eff });
  }, [commit]);

  /* 终局：停表结算真实耗时（至少 1 秒）、胜利自动插旗剩余雷、延迟弹结算 */
  const finishGame = useCallback(
    (won: boolean, boomIndex: number) => {
      const current = stateRef.current;
      /* 用真实耗时结算，且至少记 1 秒，避免最短用时被存成 0 后当作无记录 */
      const elapsed = Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000));
      let next: MinesweeperState = { ...current, finished: true, elapsedSeconds: elapsed };
      if (won) {
        /* 胜利时为剩余雷自动插旗 */
        const flagged = next.flagged.slice();
        let flagsPlaced = next.flagsPlaced;
        for (const index of next.mines) {
          if (!flagged[index]) {
            flagged[index] = true;
            flagsPlaced += 1;
          }
        }
        next = { ...next, flagged, flagsPlaced };
      }
      commit({ ...next, resultWon: won, boomIndex });
      if (resultTimerRef.current !== null) clearTimeout(resultTimerRef.current);
      resultTimerRef.current = setTimeout(showResult, won ? RESULT_DELAY_WIN_MS : RESULT_DELAY_LOSE_MS);
    },
    [commit, showResult],
  );

  /* 翻开一格：首点先做无猜布雷（首点及八邻域安全），踩雷即失败，其余洪泛展开后判胜 */
  const revealAt = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.finished || current.revealed[index] || current.flagged[index]) return;
      let working = current;
      if (!working.started) {
        /* 首点后才布雷，保证首点安全；无猜模式下重试生成可全程推理的盘面，只动布雷阶段 */
        const board = generateNoGuessBoard(working.rows, working.cols, working.mineCount, index);
        startedAtRef.current = Date.now();
        working = {
          ...working,
          mines: board.mines,
          counts: board.counts,
          allowGuess: !board.solvable,
          started: true,
          elapsedSeconds: 0,
        };
      }
      if (working.mines.has(index)) {
        const revealed = working.revealed.slice();
        revealed[index] = true;
        commit({ ...working, revealed });
        finishGame(false, index);
        return;
      }
      /* floodReveal 会原地写传入数组，这里传副本保持 state 不可变 */
      const revealed = working.revealed.slice();
      const flagged = working.flagged.slice();
      const opened = floodReveal(index, working.mines, working.counts, revealed, flagged, working.rows, working.cols);
      const next = { ...working, revealed, flagged, revealedCount: working.revealedCount + opened.length };
      commit(next);
      /* 胜负判定：安全格全部翻开即胜利（与静态线 checkWin 一致） */
      if (next.revealedCount >= next.rows * next.cols - next.mines.size) {
        finishGame(true, -1);
      }
    },
    [commit, finishGame],
  );

  /* 插旗：未开局时不允许盲插旗（先翻开首格），已开局后按格切换 */
  const toggleFlag = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (!current.started || current.finished || current.revealed[index]) return;
      const flagged = current.flagged.slice();
      flagged[index] = !flagged[index];
      commit({ ...current, flagged, flagsPlaced: current.flagsPlaced + (flagged[index] ? 1 : -1) });
    },
    [commit],
  );

  /* 快捷开：已翻开数字周围旗数吻合时，翻开其余未插旗邻格（逐格走 revealAt，失败即断） */
  const chordAt = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.finished || !current.revealed[index]) return;
      const count = current.counts[index];
      if (count <= 0) return;
      const neighbors = neighborsOf(index, current.rows, current.cols);
      const flaggedCount = neighbors.filter((neighbor) => current.flagged[neighbor]).length;
      if (flaggedCount !== count) return;
      for (const neighbor of neighbors) {
        const now = stateRef.current;
        if (now.finished) break;
        if (!now.flagged[neighbor] && !now.revealed[neighbor]) {
          revealAt(neighbor);
        }
      }
    },
    [revealAt],
  );

  /* 点按主流程：已翻开数字走快捷开；插旗模式切旗；否则翻开（与静态线 handleCellTap 一致） */
  const handleCellTap = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.finished) return;
      if (current.revealed[index]) {
        chordAt(index);
        return;
      }
      /* 未开局时无论什么模式都视为翻开首格 */
      if (current.flagMode && current.started) {
        toggleFlag(index);
        return;
      }
      revealAt(index);
    },
    [chordAt, revealAt, toggleFlag],
  );

  /* 长按插旗：失败后与已翻开格不响应（与静态线 handleLongPress 一致） */
  const handleLongPress = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.finished || current.revealed[index]) return;
      toggleFlag(index);
    },
    [toggleFlag],
  );

  /* 单格手势：长按 350ms 触发插旗并吞掉后续 click；桌面右键插旗，
     长按已触发过的情况下跳过（避免 Android 长按双触发），时序对齐静态线 bindCellEvents */
  const getCellHandlers = useCallback(
    (index: number): CellHandlers => ({
      onClick: () => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        handleCellTap(index);
      },
      onPointerDown: () => {
        /* 新的按压开始时清理上一次手势的残留状态，避免吞掉本次点击 */
        suppressClickRef.current = false;
        longPressFiredRef.current = false;
        cancelPress();
        pressTimerRef.current = setTimeout(() => {
          pressTimerRef.current = null;
          longPressFiredRef.current = true;
          suppressClickRef.current = true;
          handleLongPress(index);
        }, LONG_PRESS_MS);
      },
      onPointerUp: cancelPress,
      onPointerLeave: cancelPress,
      onPointerCancel: cancelPress,
      onContextMenu: (event) => {
        event.preventDefault();
        cancelPress();
        if (!longPressFiredRef.current) {
          handleLongPress(index);
        }
      },
    }),
    [cancelPress, handleCellTap, handleLongPress],
  );

  /* 开新局：重建状态、收起结算弹窗、记录难度（与静态线 startGame 一致） */
  const startGame = useCallback(
    (difficulty: DifficultyKey) => {
      if (resultTimerRef.current !== null) {
        clearTimeout(resultTimerRef.current);
        resultTimerRef.current = null;
      }
      cancelPress();
      startedAtRef.current = 0;
      commit(buildInitialState(difficulty));
      safeSet(DIFF_KEY, difficulty);
    },
    [cancelPress, commit],
  );

  /* 切难度：同难度且未开始未结束直接忽略；进行中先确认（静态线用 window.confirm，
     React 线改为页内确认弹窗，语义一致：确认即弃局重开，取消留在本局） */
  const requestDifficulty = useCallback(
    (difficulty: DifficultyKey) => {
      const current = stateRef.current;
      if (difficulty === current.difficulty && !current.finished && !current.started) return;
      if (current.started && !current.finished) {
        commit({ ...current, pendingDifficulty: difficulty });
        return;
      }
      startGame(difficulty);
    },
    [commit, startGame],
  );

  const confirmDifficultySwitch = useCallback(() => {
    const pending = stateRef.current.pendingDifficulty;
    if (pending) startGame(pending);
  }, [startGame]);

  const cancelDifficultySwitch = useCallback(() => {
    commit({ ...stateRef.current, pendingDifficulty: null });
  }, [commit]);

  /* 重开一局 / 结算「再来一局」：同难度开新局（静态线两个按钮同走 startGame） */
  const restart = useCallback(() => {
    startGame(stateRef.current.difficulty);
  }, [startGame]);

  const toggleFlagMode = useCallback(() => {
    commit({ ...stateRef.current, flagMode: !stateRef.current.flagMode });
  }, [commit]);

  return {
    state,
    getCellHandlers,
    restart,
    toggleFlagMode,
    requestDifficulty,
    confirmDifficultySwitch,
    cancelDifficultySwitch,
  };
}
