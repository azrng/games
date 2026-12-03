/*
 * 推箱子状态 Hook：关卡状态机 + 不可变走法转移 + 撤销栈 + 存档持久化 + 死角提示派生。
 * 存档键与静态线 src/sokoban/script.js 完全一致（双线互通，裸键直存）：
 *   sokoban-unlocked-level   已解锁到第几关（十进制字符串，缺省 1；通关末关后写入 关数+1，读取时按总数封顶）
 *   sokoban-current-level    当前关卡（十进制字符串，缺省 1，每次进关落盘）
 *   sokoban-best-<关卡号>    该关历史最少步（十进制字符串，0/缺省 = 无记录，只减不增，UI 显示 --）
 * 行为对齐静态线：起始关三重钳制（当前关存档 / 解锁进度 / 关卡总数），损坏存档回落到末关；
 * 键盘方向键 / WASD / Z / Backspace（弹窗打开时忽略）、棋盘滑动（24px 阈值、一次触摸一步）、
 * 触屏十字方向键；结算即时弹窗（静态线 finishLevel 无延时）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import { levelCount, SOKOBAN_LEVELS } from "./levelsData";
import {
  applyMove,
  clampUnlocked,
  createGameState,
  findDeadBoxes,
  isSolved,
  nextBestMoves,
  parseLevel,
  parsePositiveInt,
  undoMove,
  type DirName,
  type GameState,
  type LevelData,
} from "./logic";

const UNLOCK_KEY = "sokoban-unlocked-level";
const CURRENT_KEY = "sokoban-current-level";
const BEST_KEY_PREFIX = "sokoban-best-";

/* 键盘按键 → 方向（静态线 keyMap 同款：方向键 + WASD 大小写） */
const KEY_DIRS: Record<string, DirName> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
  W: "up",
  S: "down",
  A: "left",
  D: "right",
};

/* 棋盘滑动转向位移阈值（px），一次触摸只触发一步 */
const SWIPE_THRESHOLD_PX = 24;

interface SokobanState {
  level: number;
  levelData: LevelData;
  game: GameState;
  /* 本关历史最佳步数（0 = 无记录，UI 显示 --），只在进关时刷新（对齐静态线） */
  best: number;
  /* 过关结算弹窗展示中 */
  winOpen: boolean;
  /* 关卡选择弹窗展示中 */
  levelsOpen: boolean;
  winTitle: string;
  resultMoves: number;
  resultPushes: number;
  /* 结算中的历史最少步（0 = 无记录，UI 显示 --） */
  resultBest: number;
  /* 结算弹窗是否展示「下一关」（末关通关后隐藏，避免点击越界） */
  showNext: boolean;
  /* 关卡选择弹窗用的解锁进度快照（打开弹窗时以存储为准刷新） */
  unlocked: number;
}

function bestKey(level: number): string {
  return BEST_KEY_PREFIX + level;
}

function readUnlocked(): number {
  /* 解锁进度按关卡总数封顶：通关末关后存档为 length+1，篡改/异常存档也不应越界 */
  return clampUnlocked(safeGet(UNLOCK_KEY), levelCount());
}

function readBestMoves(level: number): number {
  return parsePositiveInt(safeGet(bestKey(level)), 0);
}

/* 写入最佳步数：现有记录更优（含相等）时不覆盖；返回是否产生新纪录（语义同静态线 writeBestMoves） */
function writeBestMoves(level: number, moves: number): boolean {
  const next = nextBestMoves(readBestMoves(level), moves);
  if (next === null) return false;
  safeSet(bestKey(level), String(next));
  return true;
}

function saveCurrentLevel(level: number): void {
  safeSet(CURRENT_KEY, String(level));
}

/** 由关卡号构造全新一局（与静态线 loadLevel 语义一致：进度清零、读最佳、收起弹窗） */
function buildLevelState(level: number): SokobanState {
  const levelData = parseLevel(SOKOBAN_LEVELS[level - 1]);
  return {
    level,
    levelData,
    game: createGameState(levelData),
    best: readBestMoves(level),
    winOpen: false,
    levelsOpen: false,
    winTitle: "全部归位！",
    resultMoves: 0,
    resultPushes: 0,
    resultBest: 0,
    showNext: true,
    unlocked: 1,
  };
}

/** 恢复进度开局：当前关三重钳制（当前关存档、解锁进度、关卡总数），损坏存档（如 999）回落到末关 */
function loadInitialState(): SokobanState {
  const start = Math.min(
    Math.max(parsePositiveInt(safeGet(CURRENT_KEY), 1), 1),
    Math.max(readUnlocked(), 1),
    Math.max(levelCount(), 1),
  );
  const base = buildLevelState(start);
  return { ...base, unlocked: readUnlocked() };
}

export function useSokoban() {
  const [state, setState] = useState<SokobanState>(loadInitialState);

  /* ref 保存最新状态，供键盘 / 触摸监听读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const boardRef = useRef<HTMLDivElement | null>(null);

  const commit = useCallback((next: SokobanState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 进入某一关：重建状态、落盘当前关并收起弹窗（与静态线 loadLevel 一致；越界忽略） */
  const startLevel = useCallback(
    (level: number) => {
      if (level < 1 || level > levelCount()) return;
      saveCurrentLevel(level);
      commit(buildLevelState(level));
    },
    [commit],
  );

  /* 过关结算：写最佳 → 推进解锁 → 组装结算弹窗（顺序与静态线 finishLevel 一致） */
  const finishLevel = useCallback(
    (current: SokobanState, game: GameState) => {
      const isRecord = writeBestMoves(current.level, game.moves);
      const unlocked = readUnlocked();
      if (current.level >= unlocked) {
        safeSet(UNLOCK_KEY, String(current.level + 1));
      }
      const best = readBestMoves(current.level);
      commit({
        ...current,
        game,
        winOpen: true,
        winTitle: isRecord ? "新纪录！全部归位！" : "全部归位！",
        resultMoves: game.moves,
        resultPushes: game.pushes,
        resultBest: best,
        /* 末关通关后没有下一关：隐藏「下一关」按钮 */
        showNext: !(levelCount() > 0 && current.level >= levelCount()),
      });
    },
    [commit],
  );

  /* 一步移动：无效移动原样返回不更新；完成则走结算（与静态线 move / finishLevel 一致） */
  const move = useCallback(
    (dirName: DirName) => {
      const current = stateRef.current;
      const result = applyMove(current.game, current.levelData, dirName);
      if (!result.moved) return;
      if (isSolved(result.game, current.levelData)) {
        finishLevel(current, result.game);
        return;
      }
      commit({ ...current, game: result.game });
    },
    [commit, finishLevel],
  );

  /* 撤销一步：栈空忽略（与静态线 undo 一致） */
  const undo = useCallback(() => {
    const current = stateRef.current;
    const result = undoMove(current.game);
    if (!result.moved) return;
    commit({ ...current, game: result.game });
  }, [commit]);

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  /* 打开关卡选择弹窗：解锁进度以存储为准即时刷新（与静态线 openLevelModal 一致） */
  const openLevels = useCallback(() => {
    commit({ ...stateRef.current, unlocked: readUnlocked(), levelsOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  /* 键盘输入：方向键 / WASD 移动、Z / Backspace 撤销；结算或选关弹窗打开时忽略（与静态线 keydown 一致） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current;
      if (current.winOpen || current.levelsOpen) return;
      const dirName = KEY_DIRS[event.key];
      if (dirName) {
        event.preventDefault();
        move(dirName);
      } else if (event.key === "Backspace" || event.key === "z" || event.key === "Z") {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move, undo]);

  /* 棋盘滑动转向：位移阈值 24px，一次触摸只触发一步（与静态线 touchstart/touchend 一致） */
  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    let startX = 0;
    let startY = 0;
    let touchActive = false;
    let swipeHandled = false;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
      touchActive = true;
      swipeHandled = false;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!touchActive || swipeHandled) {
        touchActive = false;
        return;
      }
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      touchActive = false;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD_PX) return;
      swipeHandled = true;
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    };
    board.addEventListener("touchstart", onTouchStart);
    board.addEventListener("touchend", onTouchEnd);
    return () => {
      board.removeEventListener("touchstart", onTouchStart);
      board.removeEventListener("touchend", onTouchEnd);
    };
  }, [move]);

  /* 启动时把收敛后的当前关写回存档（与静态线启动即 loadLevel 落盘一致） */
  useEffect(() => {
    saveCurrentLevel(stateRef.current.level);
  }, []);

  /* 死角检测随每次移动 / 撤销 / 重开统一驱动：死箱标红、提示条自动显隐（与静态线 refreshCells 一致） */
  const deadBoxes = useMemo(() => findDeadBoxes(state.game, state.levelData), [state.game, state.levelData]);
  const solved = useMemo(() => isSolved(state.game, state.levelData), [state.game, state.levelData]);

  return {
    state,
    boardRef,
    deadBoxes,
    solved,
    move,
    undo,
    restart,
    openLevels,
    closeLevels,
    selectLevel,
  };
}
