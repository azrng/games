/*
 * 贪吃蛇状态 Hook：对局状态机 + requestAnimationFrame 时间累积主循环 + 最高分持久化。
 * 最高分沿用静态线裸键 snake-best（CON-GH002），只增不减、吃食即时落盘；
 * 隐私模式等存储不可用场景由页面将最高分显示为「—」。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  BASE_INTERVAL,
  type Cell,
  type Direction,
  INITIAL_SNAKE,
  isOppositeDirection,
  KEY_DIRECTIONS,
  MAX_CATCH_UP,
  MAX_QUEUED,
  MIN_INTERVAL,
  nextDirection,
  SCORE_PER_FOOD,
  SPEED_STEP,
  SPEED_UP_FOODS,
  spawnFood,
  stepSnake,
} from "./logic";

export type Phase = "idle" | "running" | "paused" | "over";

const BEST_KEY = "snake-best";
const STORAGE_PROBE_KEY = "snake-storage-probe";

interface RunState {
  phase: Phase;
  snake: Cell[];
  direction: Direction;
  directionQueue: Direction[];
  food: Cell | null;
  score: number;
  best: number;
  recordBase: number; // 本局开始前的最高分，结算时判断是否破纪录
  foodsEaten: number;
  interval: number;
  storageAvailable: boolean;
  /* 结算弹窗数据（phase=over 时有效） */
  victory: boolean;
  isRecord: boolean;
}

function readBest(): number {
  const parsed = Number.parseInt(safeGet(BEST_KEY) ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/* 写入最高分：只增不减，返回写入后的值 */
function writeBest(score: number): number {
  const next = Math.max(readBest(), score);
  safeSet(BEST_KEY, String(next));
  return next;
}

function detectStorageAvailable(): boolean {
  try {
    localStorage.setItem(STORAGE_PROBE_KEY, "1");
    localStorage.removeItem(STORAGE_PROBE_KEY);
    return true;
  } catch {
    return false;
  }
}

function createInitialState(): RunState {
  const snake = INITIAL_SNAKE.map((cell) => ({ ...cell }));
  return {
    phase: "idle",
    snake,
    direction: "right",
    directionQueue: [],
    food: spawnFood(snake),
    score: 0,
    best: readBest(),
    recordBase: 0,
    foodsEaten: 0,
    interval: BASE_INTERVAL,
    storageAvailable: detectStorageAvailable(),
    victory: false,
    isRecord: false,
  };
}

export function useSnakeGame() {
  const [state, setState] = useState<RunState>(createInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  /* rAF 循环使用的节拍累计器不属于渲染状态，放 ref */
  const accumulatorRef = useRef(0);
  const lastFrameRef = useRef(0);

  const setPartial = useCallback((partial: Partial<RunState>) => {
    const next = { ...stateRef.current, ...partial };
    stateRef.current = next;
    setState(next);
  }, []);

  const resetRun = useCallback(() => {
    const snake = INITIAL_SNAKE.map((cell) => ({ ...cell }));
    setPartial({
      snake,
      direction: "right",
      directionQueue: [],
      score: 0,
      foodsEaten: 0,
      interval: BASE_INTERVAL,
      food: spawnFood(snake),
    });
    accumulatorRef.current = 0;
  }, [setPartial]);

  const startGame = useCallback(() => {
    const best = readBest();
    resetRun();
    setPartial({ phase: "running", best, recordBase: best });
  }, [resetRun, setPartial]);

  const pauseGame = useCallback(() => {
    if (stateRef.current.phase !== "running") return;
    accumulatorRef.current = 0;
    setPartial({ phase: "paused" });
  }, [setPartial]);

  const resumeGame = useCallback(() => {
    if (stateRef.current.phase !== "paused") return;
    setPartial({ phase: "running" });
  }, [setPartial]);

  /* 空格与按钮共用：按当前状态决定开始 / 暂停 / 继续 */
  const toggleStartPause = useCallback(() => {
    const phase = stateRef.current.phase;
    if (phase === "running") pauseGame();
    else if (phase === "paused") resumeGame();
    else startGame();
  }, [pauseGame, resumeGame, startGame]);

  const endGame = useCallback(
    (victory: boolean) => {
      const current = stateRef.current;
      let best = current.best;
      if (current.score > best) {
        best = writeBest(current.score);
      }
      setPartial({
        phase: "over",
        best,
        victory,
        isRecord: current.score > current.recordBase,
      });
    },
    [setPartial],
  );

  /* 推进一格：消化方向缓冲 → 移动 → 吃食/提速/结束 */
  const advanceStep = useCallback(() => {
    const current = stateRef.current;
    const chosen = nextDirection(current.direction, current.directionQueue);
    const result = stepSnake(current.snake, chosen.direction, current.food);
    const patch: Partial<RunState> = { direction: chosen.direction, directionQueue: chosen.remaining, snake: result.snake };

    if (result.dead) {
      setPartial(patch);
      endGame(false);
      return;
    }

    if (result.ate) {
      const score = current.score + SCORE_PER_FOOD;
      const foodsEaten = current.foodsEaten + 1;
      const interval =
        foodsEaten % SPEED_UP_FOODS === 0 ? Math.max(MIN_INTERVAL, current.interval - SPEED_STEP) : current.interval;
      /* 最高分实时持久化，中途退出也不丢 */
      const best = score > current.best ? writeBest(score) : current.best;
      const food = spawnFood(result.snake);
      Object.assign(patch, { score, foodsEaten, interval, best, food });
      if (!food) {
        setPartial(patch);
        endGame(true); // 蛇占满棋盘，按通关结算
        return;
      }
    }
    setPartial(patch);
  }, [endGame, setPartial]);

  /* 主循环：rAF + 时间累积驱动步进（掉帧安全，补步上限防卡死） */
  useEffect(() => {
    let frameId = 0;
    const frame = (now: number) => {
      frameId = requestAnimationFrame(frame);
      const delta = Math.max(0, now - (lastFrameRef.current || now));
      lastFrameRef.current = now;
      if (stateRef.current.phase !== "running") {
        accumulatorRef.current = 0;
        return;
      }
      accumulatorRef.current += delta;
      let stepped = 0;
      while (accumulatorRef.current >= stateRef.current.interval && stepped < MAX_CATCH_UP) {
        accumulatorRef.current -= stateRef.current.interval;
        stepped += 1;
        advanceStep();
        if (stateRef.current.phase !== "running") break;
      }
      /* 补步达上限后丢弃欠账，避免长时间掉帧后一次性追帧 */
      if (accumulatorRef.current > stateRef.current.interval) {
        accumulatorRef.current = 0;
      }
    };
    frameId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(frameId);
  }, [advanceStep]);

  /* 方向进入缓冲队列：与最后意图同向/反向丢弃，最多缓存 2 个 */
  const enqueueDirection = useCallback(
    (direction: Direction) => {
      const current = stateRef.current;
      if (current.phase !== "running") return;
      const lastIntent = current.directionQueue.length > 0 ? current.directionQueue[current.directionQueue.length - 1] : current.direction;
      if (direction === lastIntent || isOppositeDirection(lastIntent, direction)) return;
      if (current.directionQueue.length >= MAX_QUEUED) return;
      setPartial({ directionQueue: [...current.directionQueue, direction] });
    },
    [setPartial],
  );

  /* 键盘输入：空格开始/暂停（忽略长按重复），方向键入队 */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) toggleStartPause();
        return;
      }
      const direction = KEY_DIRECTIONS[event.key];
      if (!direction) return;
      event.preventDefault();
      enqueueDirection(direction);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enqueueDirection, toggleStartPause]);

  return { state, startGame, pauseGame, resumeGame, toggleStartPause, enqueueDirection };
}
