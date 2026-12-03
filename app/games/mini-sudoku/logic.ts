/*
 * 迷你数独纯逻辑层：种子随机、完整解生成、挖洞出题（唯一解保证）、
 * 冲突格 / 候选值 / 解数计算、过关判定与星级口径。
 * 行为逐条对齐静态线 src/mini-sudoku/script.js，与 DOM / React / 存储完全解耦，
 * 仅使用可擦除语法（无 enum 等），可被 node --experimental-strip-types 直跑断言。
 */

/* 关卡几何与挖空数配置 */
export interface LevelConfig {
  size: number;
  boxRows: number;
  boxCols: number;
  blanks: number;
}

/* 题面给定值（挖洞后保留的提示格） */
export interface GivenCell {
  index: number;
  value: number;
}

/* 一关完整题面：给定值 + 完整解 + 棋盘几何 */
export interface Puzzle {
  givens: GivenCell[];
  solution: number[];
  size: number;
  boxRows: number;
  boxCols: number;
}

/* 随机源接口：可注入种子随机以便复现与断言 */
export type RandomSource = () => number;

export const LEVEL_COUNT = 12;
export const BASE_SEED = 20261010;
/* 每关挖空数内置表：1-6 关 4×4（4→8），7-12 关 6×6（6→14），各自档位内单调不减 */
export const LEVEL_BLANKS: readonly number[] = [4, 5, 6, 7, 7, 8, 6, 8, 9, 11, 12, 14];
/* 单轮挖洞没挖到目标数时，换派生种子整轮重来的最大尝试次数 */
export const GENERATE_ATTEMPTS = 16;
/* 4×4 用 4 种动物、6×6 用 6 种水果，图案数量与棋盘阶数一致 */
export const EMOJIS: Readonly<Record<number, readonly string[]>> = {
  4: ["🐱", "🐶", "🐰", "🦊"],
  6: ["🍓", "🍋", "🍇", "🍉", "🍑", "🥝"],
};

/* mulberry32 种子随机数，保证同种子关卡布局可复现 */
export function createSeededRandom(seed: number): RandomSource {
  let a = seed >>> 0;
  return function random(): number {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Fisher-Yates 洗牌：候选取值顺序与挖洞顺序随机化，用于完整解生成与挖洞选格 */
export function shuffleValues<T>(list: readonly T[], random: RandomSource): T[] {
  const values = list.slice();
  for (let i = values.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = values[i];
    values[i] = values[j];
    values[j] = tmp;
  }
  return values;
}

/* 关卡配置：1-6 关 4×4（2×2 宫）、7-12 关 6×6（2 行 3 列宫），挖空数查内置表，越界关卡双向夹取 */
export function levelConfig(level: number): LevelConfig {
  const safeLevel = Math.min(Math.max(1, level), LEVEL_COUNT);
  const size = safeLevel <= 6 ? 4 : 6;
  return {
    size,
    boxRows: 2,
    boxCols: size === 4 ? 2 : 3,
    blanks: LEVEL_BLANKS[safeLevel - 1],
  };
}

/* 关卡种子：同关恒定，保证关卡布局可复现 */
export function levelSeed(level: number): number {
  return (BASE_SEED + level * 6271) >>> 0;
}

/* 格子所在宫编号：宫按先行后列排列（4×4 为 2×2 四宫，6×6 为 2 行 3 列六宫） */
export function boxIndexOf(index: number, size: number, boxRows: number, boxCols: number): number {
  const row = Math.floor(index / size);
  const col = index % size;
  return Math.floor(row / boxRows) * (size / boxCols) + Math.floor(col / boxCols);
}

/* 某格候选值：剔除同行、同列、同宫已出现的值（0 表示空格不参与；自身格跳过，不因已有值排除候选） */
export function candidatesFor(
  grid: readonly number[],
  size: number,
  boxRows: number,
  boxCols: number,
  index: number,
): number[] {
  const row = Math.floor(index / size);
  const col = index % size;
  const box = boxIndexOf(index, size, boxRows, boxCols);
  const used = new Array<boolean>(size + 1).fill(false);
  for (let i = 0; i < grid.length; i += 1) {
    const value = grid[i];
    if (!value || i === index) continue;
    if (Math.floor(i / size) === row || i % size === col || boxIndexOf(i, size, boxRows, boxCols) === box) {
      used[value] = true;
    }
  }
  const candidates: number[] = [];
  for (let value = 1; value <= size; value += 1) {
    if (!used[value]) candidates.push(value);
  }
  return candidates;
}

/* 回溯生成完整解：每步选候选最少的空格（MRV），取值顺序由随机源打乱 */
export function generateFullSolution(
  size: number,
  boxRows: number,
  boxCols: number,
  random: RandomSource,
): number[] {
  const total = size * size;
  const grid = new Array<number>(total).fill(0);

  function fill(): boolean {
    let target = -1;
    let options: number[] | null = null;
    for (let index = 0; index < total; index += 1) {
      if (grid[index] !== 0) continue;
      const candidates = candidatesFor(grid, size, boxRows, boxCols, index);
      if (candidates.length === 0) return false;
      if (options === null || candidates.length < options.length) {
        target = index;
        options = candidates;
        if (candidates.length === 1) break;
      }
    }
    if (options === null) return true;
    for (const value of shuffleValues(options, random)) {
      grid[target] = value;
      if (fill()) return true;
      grid[target] = 0;
    }
    return false;
  }

  fill();
  return grid;
}

/* 解数计数：MRV 选格回溯，数到 limit 即剪枝返回（默认上限 2）。
   给定值自带冲突的盘无解，入口先整体校验一次 */
export function countSolutions(
  grid: readonly number[],
  size: number,
  boxRows: number,
  boxCols: number,
  limit = 2,
): number {
  const safeLimit = limit > 0 ? limit : 2;
  if (conflictCells(grid, size, boxRows, boxCols).length > 0) return 0;
  const total = size * size;
  const work = grid.slice();
  let count = 0;

  function search(): boolean {
    let target = -1;
    let options: number[] | null = null;
    for (let index = 0; index < total; index += 1) {
      if (work[index] !== 0) continue;
      const candidates = candidatesFor(work, size, boxRows, boxCols, index);
      if (candidates.length === 0) return false;
      if (options === null || candidates.length < options.length) {
        target = index;
        options = candidates;
        if (candidates.length === 1) break;
      }
    }
    if (options === null) {
      count += 1;
      return count >= safeLimit;
    }
    for (const value of options) {
      work[target] = value;
      const stop = search();
      work[target] = 0;
      if (stop) return true;
    }
    return false;
  }

  search();
  return count;
}

/* 冲突格集合：同行/列/宫中出现 ≥2 个相同值时，这些格全部标记（0 为空格不参与），返回升序索引 */
export function conflictCells(
  grid: readonly number[],
  size: number,
  boxRows: number,
  boxCols: number,
): number[] {
  const marked = new Set<number>();

  function markGroup(indices: number[]): void {
    const firstSeen = new Array<number>(size + 1).fill(-1);
    for (const index of indices) {
      const value = grid[index];
      if (!value) continue;
      if (firstSeen[value] === -1) {
        firstSeen[value] = index;
      } else {
        marked.add(firstSeen[value]);
        marked.add(index);
      }
    }
  }

  for (let row = 0; row < size; row += 1) {
    const indices: number[] = [];
    for (let col = 0; col < size; col += 1) indices.push(row * size + col);
    markGroup(indices);
  }
  for (let col = 0; col < size; col += 1) {
    const indices: number[] = [];
    for (let row = 0; row < size; row += 1) indices.push(row * size + col);
    markGroup(indices);
  }
  const boxCount = (size / boxRows) * (size / boxCols);
  const boxGroups: number[][] = [];
  for (let box = 0; box < boxCount; box += 1) boxGroups.push([]);
  for (let index = 0; index < grid.length; index += 1) {
    boxGroups[boxIndexOf(index, size, boxRows, boxCols)].push(index);
  }
  for (const indices of boxGroups) markGroup(indices);

  return Array.from(marked).sort((a, b) => a - b);
}

/* 校验完整解：格数正确、全部填满且值合法、无任何冲突 */
export function validateGrid(
  grid: unknown,
  size: number,
  boxRows: number,
  boxCols: number,
): boolean {
  const total = size * size;
  if (!Array.isArray(grid) || grid.length !== total) return false;
  for (let index = 0; index < total; index += 1) {
    const value = grid[index];
    if (!Number.isInteger(value) || value < 1 || value > size) return false;
  }
  return conflictCells(grid, size, boxRows, boxCols).length === 0;
}

/* 过关判定：所有格填满且当前盘面无任何冲突（与静态线 isBoardComplete 口径一致） */
export function isBoardComplete(
  board: readonly number[],
  size: number,
  boxRows: number,
  boxCols: number,
): boolean {
  for (let index = 0; index < board.length; index += 1) {
    if (!board[index]) return false;
  }
  return conflictCells(board, size, boxRows, boxCols).length === 0;
}

/* 生成关卡：回溯完整解 → 随机顺序挖洞 → 逐格用解数计数器（上限 2）保证唯一解，
   不唯一则回填该格继续尝试其余格子；一轮没挖到目标数则换派生种子整轮重来。
   GENERATE_ATTEMPTS ≥ 1 保证循环至少执行一轮，用空题面占位避免可空返回 */
export function generatePuzzle(level: number, seed: number): Puzzle {
  const config = levelConfig(level);
  const total = config.size * config.size;
  let last: Puzzle = {
    givens: [],
    solution: [],
    size: config.size,
    boxRows: config.boxRows,
    boxCols: config.boxCols,
  };
  for (let attempt = 0; attempt < GENERATE_ATTEMPTS; attempt += 1) {
    const random = createSeededRandom((seed + attempt * 7919) >>> 0);
    const solution = generateFullSolution(config.size, config.boxRows, config.boxCols, random);
    const indices: number[] = [];
    for (let index = 0; index < total; index += 1) indices.push(index);
    const order = shuffleValues(indices, random);
    const puzzle = solution.slice();
    let removed = 0;
    for (const index of order) {
      if (removed >= config.blanks) break;
      const backup = puzzle[index];
      puzzle[index] = 0;
      if (countSolutions(puzzle, config.size, config.boxRows, config.boxCols, 2) === 1) {
        removed += 1;
      } else {
        puzzle[index] = backup;
      }
    }
    const givens: GivenCell[] = [];
    for (let index = 0; index < total; index += 1) {
      if (puzzle[index] !== 0) givens.push({ index, value: puzzle[index] });
    }
    last = { givens, solution, size: config.size, boxRows: config.boxRows, boxCols: config.boxCols };
    if (removed === config.blanks) return last;
  }
  return last;
}

/* 星级按填错次数：零失误 3 星，≤3 次 2 星，其余 1 星 */
export function starRating(mistakes: number): number {
  if (mistakes <= 0) return 3;
  if (mistakes <= 3) return 2;
  return 1;
}
