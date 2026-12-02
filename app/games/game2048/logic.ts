/*
 * 2048 纯逻辑层：棋盘数据结构与移动/合并/生成/终局判定。
 * 行为对齐静态线 src/2048/script.js（遍历方向、同回合单次合并、90% 出 2），
 * 与 DOM/React 完全解耦，便于直接单测与后续复用。
 */

export type Grid = (number | null)[][];

export const GRID_SIZE = 4;
export const START_TILES = 2;
export const WIN_VALUE = 2048;

export interface Vec {
  x: number;
  y: number;
}

/* 单个方块的一次滑动轨迹（供滑动动画做位移插值） */
export interface MoveTrace {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface MoveResult {
  grid: Grid;
  moved: boolean;
  traces: MoveTrace[];
  /* 本回合合并获得的分数 */
  gained: number;
  /* 本回合产生合并值的位置（渲染层据此播放弹出动画） */
  mergedCells: Vec[];
  /* 是否首次合成出 2048 */
  won: boolean;
}

export function createEmptyGrid(): Grid {
  return Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => null));
}

export function cloneGrid(grid: Grid): Grid {
  return grid.map((row) => [...row]);
}

function isValidPosition(pos: Vec): boolean {
  return pos.x >= 0 && pos.x < GRID_SIZE && pos.y >= 0 && pos.y < GRID_SIZE;
}

export function hasEmptyCell(grid: Grid): boolean {
  return grid.some((row) => row.some((value) => value === null));
}

/* 随机挑选一个空格生成方块：90% 出 2、10% 出 4（与静态线一致） */
export function spawnRandomTile(
  grid: Grid,
  random: () => number = Math.random,
): { grid: Grid; cell: Vec; value: number } | null {
  if (!hasEmptyCell(grid)) return null;

  let cell: Vec;
  do {
    cell = { x: Math.floor(random() * GRID_SIZE), y: Math.floor(random() * GRID_SIZE) };
  } while (grid[cell.y][cell.x] !== null);

  const value = random() < 0.9 ? 2 : 4;
  const next = cloneGrid(grid);
  next[cell.y][cell.x] = value;
  return { grid: next, cell, value };
}

export function createStartGrid(random: () => number = Math.random): Grid {
  let grid = createEmptyGrid();
  for (let i = 0; i < START_TILES; i += 1) {
    grid = spawnRandomTile(grid, random)?.grid ?? grid;
  }
  return grid;
}

/* 从移动方向的尽头开始遍历，保证靠边的方块先落位（与静态线一致） */
function buildTraversals(dx: number, dy: number): { x: number[]; y: number[] } {
  const x: number[] = [];
  const y: number[] = [];
  for (let i = 0; i < GRID_SIZE; i += 1) {
    x.push(i);
    y.push(i);
  }
  if (dx === 1) x.reverse();
  if (dy === 1) y.reverse();
  return { x, y };
}

function findFarthestPosition(grid: Grid, from: Vec, dx: number, dy: number) {
  let previous = from;
  let x = from.x;
  let y = from.y;
  do {
    previous = { x, y };
    x += dx;
    y += dy;
  } while (isValidPosition({ x, y }) && grid[y][x] === null);
  return {
    farthest: previous,
    next: isValidPosition({ x, y }) ? { x, y } : null,
  };
}

/*
 * 执行一次移动：逐方块找最远可滑位置；相邻同值且本回合未合并过的做一次合并。
 * mergedFlags 防止同一方块连续合并（与静态线 mergedFlags 语义一致）。
 */
export function move(grid: Grid, dx: number, dy: number, keepPlayingAfterWin = false): MoveResult {
  const next = cloneGrid(grid);
  const mergedFlags = new Set<string>();
  const traces: MoveTrace[] = [];
  const mergedCells: Vec[] = [];
  let moved = false;
  let gained = 0;
  let won = false;

  const { x: xs, y: ys } = buildTraversals(dx, dy);
  for (const y of ys) {
    for (const x of xs) {
      const tile = next[y][x];
      if (tile === null) continue;

      const { farthest, next: nextCell } = findFarthestPosition(next, { x, y }, dx, dy);

      if (nextCell !== null && next[nextCell.y][nextCell.x] === tile && !mergedFlags.has(`${nextCell.x},${nextCell.y}`)) {
        const mergedValue = tile * 2;
        next[nextCell.y][nextCell.x] = mergedValue;
        next[y][x] = null;
        mergedFlags.add(`${nextCell.x},${nextCell.y}`);
        gained += mergedValue;
        if (mergedValue === WIN_VALUE && !keepPlayingAfterWin) won = true;
        moved = true;
        traces.push({ fromX: x, fromY: y, toX: nextCell.x, toY: nextCell.y });
        mergedCells.push({ x: nextCell.x, y: nextCell.y });
      } else if (farthest.x !== x || farthest.y !== y) {
        next[farthest.y][farthest.x] = tile;
        next[y][x] = null;
        moved = true;
        traces.push({ fromX: x, fromY: y, toX: farthest.x, toY: farthest.y });
      }
    }
  }

  return { grid: next, moved, traces, gained, mergedCells, won };
}

function hasPossibleMerges(grid: Grid): boolean {
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      const tile = grid[y][x];
      if (tile === null) continue;
      const right = x + 1 < GRID_SIZE ? grid[y][x + 1] : null;
      const down = y + 1 < GRID_SIZE ? grid[y + 1][x] : null;
      if (right === tile || down === tile) return true;
    }
  }
  return false;
}

/* 是否还有可用移动：有空格或存在相邻同值 */
export function movesAvailable(grid: Grid): boolean {
  return hasEmptyCell(grid) || hasPossibleMerges(grid);
}
