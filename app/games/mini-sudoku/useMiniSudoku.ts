/*
 * 迷你数独状态 Hook：关卡状态机 + 存档持久化 + 键盘输入 + 定时器清理。
 * 存档键与静态线完全一致（双线互通，值为裸键数字字符串，非 JSON，读写一律走 @/lib/storage）：
 * - mini-sudoku-unlocked-level：已解锁的最大关卡（String(level)）
 * - mini-sudoku-stars-<level>：各关历史最高星级（String(stars)）
 * 静态线不持久化进行中盘面与计时，本 Hook 保持一致；
 * 页内定时器只有两个：胜利弹窗 620ms 延迟、填错红闪 480ms 复位，换关/重开/卸载时全部清理。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  LEVEL_COUNT,
  candidatesFor,
  generatePuzzle,
  isBoardComplete,
  levelConfig,
  levelSeed,
  starRating,
} from "./logic";

const UNLOCK_KEY = "mini-sudoku-unlocked-level";
const STARS_KEY_PREFIX = "mini-sudoku-stars-";

/* 读取已解锁关卡：解析失败或小于 1 时回退 1，越上界截到 LEVEL_COUNT（与静态线一致） */
export function loadUnlockedLevel(): number {
  const parsed = Number.parseInt(safeGet(UNLOCK_KEY) ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, LEVEL_COUNT) : 1;
}

/* 读取单关历史最高星级：解析失败或负数回退 0（与静态线一致） */
export function loadLevelStars(level: number): number {
  const parsed = Number.parseInt(safeGet(`${STARS_KEY_PREFIX}${level}`) ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

/* 只升不降地写入解锁进度（与静态线一致） */
function saveUnlockedLevel(level: number): void {
  if (level > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

/* 只升不降地写入星级（与静态线一致） */
function saveLevelStars(level: number, stars: number): void {
  if (stars > loadLevelStars(level)) {
    safeSet(`${STARS_KEY_PREFIX}${level}`, String(stars));
  }
}

/* 单关完整状态：盘面 + 选中/反馈等界面态 + 过关锁定（字段与静态线 state 一一对应） */
interface SudokuState {
  level: number;
  size: number;
  boxRows: number;
  boxCols: number;
  board: number[];
  solution: number[];
  givenFlags: boolean[];
  selectedIndex: number;
  mistakes: number;
  /* 过关后锁定输入，等待胜利弹窗（静态线 locked） */
  locked: boolean;
  /* 过关庆祝态：棋盘描边与格子变绿并播放波浪动画（静态线 is-solved） */
  solved: boolean;
  feedback: string;
  feedbackWarn: boolean;
  /* 胜利弹窗数据：null 表示未弹出 */
  win: { stars: number } | null;
  levelsOpen: boolean;
}

/* 组装一关的初始状态：出题、铺提示格、复位全部界面态（对齐静态线 startLevel）。
   首关种子决定题面，同关恒定可复现；静态线不存进行中盘面，故每次进入都是新盘 */
function buildLevelState(level: number): SudokuState {
  const config = levelConfig(level);
  const puzzle = generatePuzzle(level, levelSeed(level));
  const total = config.size * config.size;
  const board = new Array<number>(total).fill(0);
  const givenFlags = new Array<boolean>(total).fill(false);
  for (const given of puzzle.givens) {
    board[given.index] = given.value;
    givenFlags[given.index] = true;
  }
  return {
    level: Math.min(Math.max(1, level), LEVEL_COUNT),
    size: config.size,
    boxRows: config.boxRows,
    boxCols: config.boxCols,
    board,
    solution: puzzle.solution,
    givenFlags,
    selectedIndex: -1,
    mistakes: 0,
    locked: false,
    solved: false,
    feedback: "",
    feedbackWarn: false,
    win: null,
    levelsOpen: false,
  };
}

function createInitialState(): SudokuState {
  return buildLevelState(loadUnlockedLevel());
}

/* 方向键移动选中格：沿方向逐格跳过提示格，出界或无可选格时保持原选中；
   尚未选中时选第一个可编辑格 */
function moveSelection(state: SudokuState, key: string): number {
  const size = state.size;
  const total = size * size;
  const from = state.selectedIndex;
  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : key === "ArrowUp" ? -size : size;
  const vertical = key === "ArrowUp" || key === "ArrowDown";

  if (from < 0) {
    for (let index = 0; index < total; index += 1) {
      if (!state.givenFlags[index]) return index;
    }
    return -1;
  }

  let index = from;
  for (;;) {
    const row = Math.floor(index / size);
    const col = index % size;
    if (step === -1 && col === 0) return from;
    if (step === 1 && col === size - 1) return from;
    if (vertical && step < 0 && row === 0) return from;
    if (vertical && step > 0 && row === size - 1) return from;
    index += step;
    if (!state.givenFlags[index]) return index;
  }
}

export function useMiniSudoku() {
  const [state, setState] = useState<SudokuState>(createInitialState);
  /* 填错红闪：记录格号与批次号，批次号变化触发该格重挂载以重播抖动动画 */
  const [wrongFlash, setWrongFlash] = useState<{ index: number; nonce: number } | null>(null);

  /* ref 保存最新状态，供事件回调与定时器读取（避免过时闭包，写法同 game2048） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const wrongNonceRef = useRef(0);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((next: SudokuState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 清理胜利弹窗延迟与红闪复位两个定时器（换关/重开/卸载时调用） */
  const clearTimers = useCallback(() => {
    if (winTimerRef.current !== null) {
      clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
    if (wrongTimerRef.current !== null) {
      clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
  }, []);

  /* 卸载时兜底清理定时器 */
  useEffect(() => clearTimers, [clearTimers]);

  /* 胜利结算：按填错次数定星级，星级与解锁进度只升不降地落存档，再弹胜利弹窗
     （时机与静态线 showWinModal 一致：过关 620ms 后） */
  const settleWin = useCallback(() => {
    const current = stateRef.current;
    const stars = starRating(current.mistakes);
    saveLevelStars(current.level, stars);
    saveUnlockedLevel(Math.min(current.level + 1, LEVEL_COUNT));
    commit({ ...current, win: { stars } });
  }, [commit]);

  /* 开关/换关/重开：重建题面并复位全部界面态，同时清掉旧弹窗与定时器
     （对齐静态线 startLevel：换关/重开时清胜利弹窗定时器，避免旧弹窗盖新盘面） */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      setWrongFlash(null);
      commit(buildLevelState(level));
    },
    [clearTimers, commit],
  );

  /* 点格子：提示格给警告；普通格切换选中（再点一次取消选中） */
  const tapCell = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      if (current.givenFlags[index]) {
        commit({ ...current, feedback: "提示格不能修改哦。", feedbackWarn: true });
        return;
      }
      commit({ ...current, selectedIndex: current.selectedIndex === index ? -1 : index });
    },
    [commit],
  );

  /* 选图案填入：填入前用候选值做软校验，重复则计一次填错并红闪 480ms，不阻止填写 */
  const pickValue = useCallback(
    (value: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      const index = current.selectedIndex;
      if (index < 0) {
        commit({ ...current, feedback: "先点一个空格，再选图案吧！", feedbackWarn: true });
        return;
      }
      if (current.givenFlags[index]) {
        commit({ ...current, feedback: "提示格不能修改哦。", feedbackWarn: true });
        return;
      }
      if (current.board[index] === value) return;

      const candidates = candidatesFor(current.board, current.size, current.boxRows, current.boxCols, index);
      const board = current.board.slice();
      board[index] = value;
      let mistakes = current.mistakes;
      let feedback = "";
      let feedbackWarn = false;
      if (!candidates.includes(value)) {
        mistakes += 1;
        feedback = "这个图案重复啦，再想想！";
        feedbackWarn = true;
        /* 递增批次号触发重挂载，等价静态线移除 class + 强制回流后重加的重播手法 */
        wrongNonceRef.current += 1;
        setWrongFlash({ index, nonce: wrongNonceRef.current });
        if (wrongTimerRef.current !== null) clearTimeout(wrongTimerRef.current);
        wrongTimerRef.current = setTimeout(() => {
          wrongTimerRef.current = null;
          setWrongFlash(null);
        }, 480);
      }
      const solved = isBoardComplete(board, current.size, current.boxRows, current.boxCols);
      commit({
        ...current,
        board,
        mistakes,
        feedback,
        feedbackWarn,
        solved,
        locked: solved,
        selectedIndex: solved ? -1 : current.selectedIndex,
      });
      if (solved) {
        /* 延迟弹窗的定时器换关/重开时由 startLevel 清掉，避免旧胜利弹窗盖新盘面 */
        if (winTimerRef.current !== null) clearTimeout(winTimerRef.current);
        winTimerRef.current = setTimeout(settleWin, 620);
      }
    },
    [commit, settleWin],
  );

  /* 清空重来：仅清玩家填入的格子，提示格保留，填错计数一并重置 */
  const clearBoard = useCallback(() => {
    const current = stateRef.current;
    if (current.locked) return;
    const board = current.board.slice();
    for (let index = 0; index < board.length; index += 1) {
      if (!current.givenFlags[index]) board[index] = 0;
    }
    commit({ ...current, board, mistakes: 0, selectedIndex: -1, feedback: "", feedbackWarn: false });
  }, [commit]);

  const restartLevel = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const goNextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  const openLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  /* 键盘输入（React 线可达性补充，鼠标/触屏点击行为与静态线完全一致）：
     方向键移动选中格（跳过提示格），数字键 1..size 等价点击图案盘对应图案 */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current;
      if (current.locked || current.win !== null || current.levelsOpen) return;
      if (/^[1-9]$/.test(event.key)) {
        const value = Number.parseInt(event.key, 10);
        if (value >= 1 && value <= current.size) {
          event.preventDefault();
          pickValue(value);
        }
        return;
      }
      if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "ArrowUp" ||
        event.key === "ArrowDown"
      ) {
        event.preventDefault();
        const index = moveSelection(current, event.key);
        if (index >= 0) commit({ ...current, selectedIndex: index });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pickValue, commit]);

  return {
    state,
    wrongFlash,
    tapCell,
    pickValue,
    clearBoard,
    restartLevel,
    goNextLevel,
    openLevels,
    closeLevels,
    startLevel,
  };
}
