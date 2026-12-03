/*
 * 迷宫冒险状态 Hook：难度/关卡状态机 + 秒级计时 + 长按连走 + 通关结算与纪录持久化。
 * 存档键与静态线逐字一致：app_maze_records（JSON 按难度子键，{ maxLevel, levels: { [关卡]: { time, steps } } }），
 * 静态线预置的纪录 React 页可直接读到。
 * 计时与长按连走均由 setInterval 驱动（与静态线一致），核心逻辑不依赖 requestAnimationFrame；
 * rAF 仅由页面用于装饰绘制（信标/提灯动画）与相机取景调度。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  DIRECTION_KEYS,
  DIRECTION_VECTORS,
  HELD_MOVE_INTERVAL,
  type Cell,
  type DifficultyId,
  type MazeRecords,
  MAZE_START,
  buildRecordMessage,
  createMazePuzzle,
  getRouteRating,
  keyOf,
  levelConfigOf,
  nextPosition,
  normalizeDirectionKey,
  parseMazeRecords,
  serializeMazeRecords,
  updateRecordsOnWin,
} from "./logic";

/* 存档键：必须与静态线 RECORDS_KEY 逐字一致（两线互通） */
export const RECORDS_KEY = "app_maze_records";

export type MazePhase = "select" | "playing" | "won";

/* 通关结算数据（phase=won 时有效） */
export interface MazeWinInfo {
  time: number;
  steps: number;
  optimalSteps: number;
  grade: string;
  note: string;
  recordMessage: string;
}

interface MazeState {
  phase: MazePhase;
  difficulty: DifficultyId | null;
  level: number;
  steps: number;
  startTime: number;
  elapsedTime: number;
  /* 计时器运行中（startGame / nextLevel 置真，通关与返回选择页停表） */
  timerRunning: boolean;
  maze: number[][] | null;
  player: Cell;
  partner: Cell;
  partnerFound: boolean;
  optimalSteps: number;
  visited: Set<string>;
  missionText: string;
  /* 纪录缓存：初始与返回选择页时从存储重读，通关后写回（对应静态线 updateHud / refreshDifficultyRecords） */
  records: MazeRecords;
  win: MazeWinInfo | null;
}

function createInitialState(): MazeState {
  return {
    phase: "select",
    difficulty: null,
    level: 1,
    steps: 0,
    startTime: 0,
    elapsedTime: 0,
    timerRunning: false,
    maze: null,
    player: { x: MAZE_START.x, y: MAZE_START.y },
    partner: { x: 0, y: 0 },
    partnerFound: false,
    optimalSteps: 0,
    visited: new Set<string>(),
    missionText: "选择难度后开始挑战。每通关一关，迷宫会更大、更紧凑，也更考验路线判断。",
    records: parseMazeRecords(safeGet(RECORDS_KEY)),
    win: null,
  };
}

/* 生成某一关的棋盘状态（难度尺寸随关卡扩张，与静态线 generateMaze 触发点一致） */
function buildLevelState(difficulty: DifficultyId, level: number): Partial<MazeState> {
  const config = levelConfigOf(difficulty, level);
  const puzzle = createMazePuzzle(config.width, config.height);
  return {
    maze: puzzle.maze,
    player: puzzle.start,
    partner: puzzle.end,
    optimalSteps: puzzle.optimalSteps,
    visited: new Set([keyOf(puzzle.start.x, puzzle.start.y)]),
  };
}

export function useMaze() {
  const [state, setState] = useState<MazeState>(createInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;

  const commit = useCallback((next: MazeState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* ===== 长按连走：键盘按下与虚拟方向键按住共用（与静态线同一节奏）===== */
  const heldKeysRef = useRef<string[]>([]);
  const heldTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHeldMovement = useCallback(() => {
    heldKeysRef.current = [];
    if (heldTimerRef.current !== null) {
      clearInterval(heldTimerRef.current);
      heldTimerRef.current = null;
    }
  }, []);

  /* 走一格：墙体/越界不动；踩到终点则停表结算并写纪录（顺序与静态线 movePlayer 一致） */
  const moveByVector = useCallback(
    (dx: number, dy: number) => {
      const current = stateRef.current;
      if (!current.maze || !current.difficulty) return;

      const next = nextPosition(current.maze, current.player.x, current.player.y, dx, dy);
      if (!next) return;

      const visited = new Set(current.visited);
      visited.add(keyOf(current.player.x, current.player.y));
      visited.add(keyOf(next.x, next.y));
      const steps = current.steps + 1;
      const foundPartnerNow = next.x === current.partner.x && next.y === current.partner.y && !current.partnerFound;

      if (!foundPartnerNow) {
        commit({ ...current, player: next, steps, visited });
        return;
      }

      /* 通关：用时保持计时器最后一次整秒值（静态线不清零也不重算），评级后读-改-写纪录 */
      const rating = getRouteRating(steps, current.optimalSteps);
      const stored = parseMazeRecords(safeGet(RECORDS_KEY));
      const result = updateRecordsOnWin(stored, current.difficulty, current.level, current.elapsedTime, steps);
      safeSet(RECORDS_KEY, serializeMazeRecords(result.records));

      commit({
        ...current,
        player: next,
        steps,
        visited,
        partnerFound: true,
        timerRunning: false,
        phase: "won",
        records: result.records,
        win: {
          time: current.elapsedTime,
          steps,
          optimalSteps: current.optimalSteps,
          grade: rating.grade,
          note: rating.note,
          recordMessage: buildRecordMessage(result.previous, result.isNewBestTime, current.elapsedTime),
        },
      });
    },
    [commit],
  );

  /* 连走步进：弹窗/选择页锁盘或无按住键时自动停表（与静态线 stepHeldMovement 一致） */
  const stepHeldMovement = useCallback(() => {
    const keys = heldKeysRef.current;
    if (stateRef.current.phase !== "playing" || keys.length === 0) {
      stopHeldMovement();
      return;
    }
    const direction = DIRECTION_KEYS[keys[keys.length - 1]];
    if (direction) {
      moveByVector(DIRECTION_VECTORS[direction].x, DIRECTION_VECTORS[direction].y);
    }
  }, [moveByVector, stopHeldMovement]);

  /* 按下方向：登记按键、立即走一格并启动连走计时 */
  const pressDirection = useCallback(
    (key: string) => {
      const direction = DIRECTION_KEYS[key];
      if (!direction) return;

      if (!heldKeysRef.current.includes(key)) {
        heldKeysRef.current.push(key);
      }

      moveByVector(DIRECTION_VECTORS[direction].x, DIRECTION_VECTORS[direction].y);

      if (heldTimerRef.current === null) {
        heldTimerRef.current = setInterval(stepHeldMovement, HELD_MOVE_INTERVAL);
      }
    },
    [moveByVector, stepHeldMovement],
  );

  /* 松开方向：移出登记列表，全部松开时停掉连走计时 */
  const releaseDirection = useCallback((key: string) => {
    const index = heldKeysRef.current.indexOf(key);
    if (index !== -1) {
      heldKeysRef.current.splice(index, 1);
    }
    if (heldKeysRef.current.length === 0 && heldTimerRef.current !== null) {
      clearInterval(heldTimerRef.current);
      heldTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理连走计时器，避免定时器泄漏 */
  useEffect(() => {
    return () => stopHeldMovement();
  }, [stopHeldMovement]);

  /* ===== 键盘输入：方向键 / WASD（preventDefault 先于锁盘检查，与静态线一致）===== */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = normalizeDirectionKey(event.key);
      if (!DIRECTION_KEYS[key]) return;

      event.preventDefault();

      if (event.repeat || stateRef.current.phase !== "playing") return;

      pressDirection(key);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      releaseDirection(normalizeDirectionKey(event.key));
    };
    const onBlur = () => stopHeldMovement();

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [pressDirection, releaseDirection, stopHeldMovement]);

  /* ===== 秒级计时：setInterval 每秒按 startTime 重算（与静态线 startTimer 一致）===== */
  useEffect(() => {
    if (!state.timerRunning) return;

    const timerId = setInterval(() => {
      const current = stateRef.current;
      if (!current.timerRunning) return;
      commit({ ...current, elapsedTime: Math.floor((Date.now() - current.startTime) / 1000) });
    }, 1000);
    return () => clearInterval(timerId);
  }, [state.timerRunning, commit]);

  /* ===== 对局流程 ===== */

  const startGame = useCallback(
    (difficulty: DifficultyId) => {
      const current = stateRef.current;
      commit({
        ...current,
        phase: "playing",
        difficulty,
        level: 1,
        steps: 0,
        startTime: Date.now(),
        elapsedTime: 0,
        timerRunning: true,
        partnerFound: false,
        win: null,
        missionText: "找到终点处的伙伴后进入下一关。随着关卡提升，迷宫会持续扩大。",
        ...buildLevelState(difficulty, 1),
      });
    },
    [commit],
  );

  /* 结算「进入下一关」：关卡 +1，迷宫随关卡扩张并重开计时 */
  const nextLevel = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "won" || !current.difficulty) return;

    const level = current.level + 1;
    commit({
      ...current,
      phase: "playing",
      level,
      steps: 0,
      startTime: Date.now(),
      elapsedTime: 0,
      timerRunning: true,
      partnerFound: false,
      win: null,
      missionText: "难度已经提升。留意更长的岔路与更紧凑的视野。",
      ...buildLevelState(current.difficulty, level),
    });
  }, [commit]);

  /* 侧栏「重新选择难度」二次确认后：停表回选择页并重读纪录（与静态线 returnToLevelSelect 一致） */
  const returnToLevelSelect = useCallback(() => {
    stopHeldMovement();
    const current = stateRef.current;
    commit({
      ...current,
      phase: "select",
      difficulty: null,
      level: 1,
      steps: 0,
      elapsedTime: 0,
      partnerFound: false,
      timerRunning: false,
      win: null,
      records: parseMazeRecords(safeGet(RECORDS_KEY)),
    });
  }, [commit, stopHeldMovement]);

  return { state, startGame, nextLevel, returnToLevelSelect, pressDirection, releaseDirection };
}
