/*
 * 贪吃蛇纯逻辑层：方向缓冲、单步推进、食物生成。
 * 行为对齐静态线 src/snake/script.js（撞身排除尾格、占满棋盘视为通关），
 * 与渲染/React 解耦，便于直接断言。
 */

export const GRID_WIDTH = 20;
export const GRID_HEIGHT = 20;
export const BASE_INTERVAL = 150; // 初始移动间隔（毫秒）
export const SPEED_STEP = 8; // 每次提速缩短的毫秒数
export const MIN_INTERVAL = 70; // 移动间隔下限
export const SPEED_UP_FOODS = 4; // 每吃 4 个食物提速一次
export const MAX_QUEUED = 2; // 方向缓冲队列上限
export const SWIPE_THRESHOLD = 24; // 触屏滑动判定阈值（像素）
export const SCORE_PER_FOOD = 10;
export const MAX_CATCH_UP = 3; // 单帧最多补走步数，防掉帧后追帧卡死

export type Direction = "up" | "down" | "left" | "right";

export interface Cell {
  x: number;
  y: number;
}

export const INITIAL_SNAKE: Cell[] = [
  { x: 8, y: 10 },
  { x: 7, y: 10 },
  { x: 6, y: 10 },
];

export const DIRECTION_VECTORS: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const KEY_DIRECTIONS: Record<string, Direction> = {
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

export function isOppositeDirection(a: Direction, b: Direction): boolean {
  const va = DIRECTION_VECTORS[a];
  const vb = DIRECTION_VECTORS[b];
  return va.x + vb.x === 0 && va.y + vb.y === 0;
}

/* 从缓冲队列取首个合法方向（跳过同向/反向项），返回剩余队列 */
export function nextDirection(current: Direction, queued: Direction[]): { direction: Direction; remaining: Direction[] } {
  for (let index = 0; index < queued.length; index += 1) {
    const candidate = queued[index];
    if (candidate === current || isOppositeDirection(current, candidate)) continue;
    return { direction: candidate, remaining: queued.slice(index + 1) };
  }
  return { direction: current, remaining: [] };
}

export interface StepResult {
  snake: Cell[];
  ate: boolean;
  dead: boolean;
}

/* 单步推进：撞墙/撞身判死；吃食尾部不出列；未吃食时撞身检查排除尾格（尾格本步会让出） */
export function stepSnake(snake: Cell[], direction: Direction, food: Cell | null): StepResult {
  const head = snake[0];
  const vector = DIRECTION_VECTORS[direction];
  const nextHead = { x: head.x + vector.x, y: head.y + vector.y };

  if (nextHead.x < 0 || nextHead.y < 0 || nextHead.x >= GRID_WIDTH || nextHead.y >= GRID_HEIGHT) {
    return { snake, ate: false, dead: true };
  }

  const ate = food !== null && nextHead.x === food.x && nextHead.y === food.y;
  const bodyToCheck = ate ? snake : snake.slice(0, snake.length - 1);
  const hitBody = bodyToCheck.some((cell) => cell.x === nextHead.x && cell.y === nextHead.y);
  if (hitBody) {
    return { snake, ate: false, dead: true };
  }

  return { snake: [nextHead, ...bodyToCheck], ate, dead: false };
}

/* 在空格中随机生成食物；蛇占满棋盘返回 null（视为通关） */
export function spawnFood(snake: Cell[], random: () => number = Math.random): Cell | null {
  const occupied = new Set(snake.map((cell) => cell.y * GRID_WIDTH + cell.x));
  const freeCells: Cell[] = [];
  for (let y = 0; y < GRID_HEIGHT; y += 1) {
    for (let x = 0; x < GRID_WIDTH; x += 1) {
      if (!occupied.has(y * GRID_WIDTH + x)) freeCells.push({ x, y });
    }
  }
  if (freeCells.length === 0) return null;
  const pick = freeCells[Math.min(freeCells.length - 1, Math.floor(random() * freeCells.length))];
  return { x: pick.x, y: pick.y };
}
