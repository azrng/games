/*
 * 点灯（Lights Out）纯逻辑层：十字翻转、可解关卡生成、GF(2) 最优求解与星级评定。
 * 行为对齐静态线 src/lights-out/script.js：种子随机 mulberry32 保证同关布局可复现，
 * 关卡从全亮状态反向按压生成（天然必有解），求解走按压影响矩阵 + 高斯消元 + 核空间枚举。
 * 与 DOM/React 完全解耦（零 import，可被 node --experimental-strip-types 直跑）。
 */

export type Board = boolean[];

/* 注入式随机源：返回 [0, 1) 的伪随机数，测试可用固定序列替代 */
export type SeededRandom = () => number;

export interface LevelConfig {
  size: number;
  presses: number;
}

export interface GeneratedLevel {
  board: Board;
  /* 打乱时反向按压过的格子集合（升序），即从全亮出发的一组已知解 */
  scrambleSet: number[];
}

export interface Gf2Solution {
  /* 特解（位掩码）：自由变量置 0 的一组解 */
  solution: number;
  /* 核空间基（位掩码数组），枚举其组合可得全部解 */
  kernel: number[];
}

export const BASE_SEED = 20260727;
export const HINTS_PER_LEVEL = 3;

/* mulberry32 种子随机数，保证同关卡布局可复现 */
export function createSeededRandom(seed: number): SeededRandom {
  let a = seed >>> 0;
  return function random(): number {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 关卡梯度：1-4 关 3×3、5-9 关 4×4、之后 5×5；打乱按压数随关卡递增（封顶 size²-1） */
export function levelConfig(level: number): LevelConfig {
  const size = level <= 4 ? 3 : level <= 9 ? 4 : 5;
  const presses = Math.min(size * size - 1, 2 + level);
  return { size, presses };
}

/* 关卡种子：同一关卡每局生成同一布局 */
export function levelSeed(level: number): number {
  return (BASE_SEED + level * 6271) >>> 0;
}

/* 按下一盏灯：翻转自身与上下左右相邻灯，返回新数组 */
export function toggleAt(board: Board, size: number, index: number): Board {
  const next = board.slice();
  const cx = index % size;
  const cy = Math.floor(index / size);
  const flip = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = y * size + x;
    next[i] = !next[i];
  };
  flip(cx, cy);
  flip(cx, cy - 1);
  flip(cx + 1, cy);
  flip(cx, cy + 1);
  flip(cx - 1, cy);
  return next;
}

/* 过关判定：所有灯全亮 */
export function isAllLit(board: Board): boolean {
  return board.every(Boolean);
}

/* 从全亮状态反向按压 K 个互不重复的格子生成关卡，天然必有解 */
export function generateLevel(size: number, presses: number, random: SeededRandom): GeneratedLevel {
  const total = size * size;
  let scrambleSet: number[] = [];
  let board: Board = [];
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const indices: number[] = [];
    for (let i = 0; i < total; i += 1) indices.push(i);
    /* Fisher-Yates 洗牌后取前 presses 个作为按压集合 */
    for (let i = total - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    scrambleSet = indices.slice(0, presses).sort((a, b) => a - b);
    board = new Array<boolean>(total).fill(true);
    for (const index of scrambleSet) {
      board = toggleAt(board, size, index);
    }
    /* 5×5 灯板存在静默按压组合，极小概率打乱后仍为全亮，此时重新抽取 */
    if (!isAllLit(board)) {
      return { board, scrambleSet };
    }
  }
  /* 兜底：连续抽中静默组合时追加一次未按过的按压，保证局面未解且解集合同步 */
  let extra = 0;
  const used = new Set(scrambleSet);
  while (used.has(extra)) extra += 1;
  board = toggleAt(board, size, extra);
  scrambleSet = scrambleSet.concat(extra).sort((a, b) => a - b);
  return { board, scrambleSet };
}

/* 统计位掩码中 1 的个数，用于比较按压方案所需步数 */
function popcount(mask: number): number {
  let count = 0;
  let rest = mask;
  while (rest) {
    rest &= rest - 1;
    count += 1;
  }
  return count;
}

const pressMatrixCache = new Map<number, number[]>();

/* 构造 n×n 棋盘的按压影响矩阵：rows[k] 是按压格 k 时被翻转格子的位掩码，按尺寸缓存复用 */
export function buildPressMatrix(size: number): number[] {
  const cached = pressMatrixCache.get(size);
  if (cached) return cached;
  const total = size * size;
  const rows = new Array<number>(total).fill(0);
  for (let index = 0; index < total; index += 1) {
    const cx = index % size;
    const cy = Math.floor(index / size);
    const flip = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= size || y >= size) return;
      rows[index] |= 1 << (y * size + x);
    };
    flip(cx, cy);
    flip(cx, cy - 1);
    flip(cx + 1, cy);
    flip(cx, cy + 1);
    flip(cx - 1, cy);
  }
  pressMatrixCache.set(size, rows);
  return rows;
}

/* GF(2) 高斯消元：求 影响矩阵 · x = target 的特解与核空间基（均为位掩码）。
   先化为行最简形：主元变量取所在行常数项、自由变量置 0 得特解；
   每个自由列对应一个核基，主元变量按主元行内自由列系数回代；出现 0 = 1 矛盾行则无解返回 null */
export function solveGf2(matrix: number[], target: number): Gf2Solution | null {
  const total = matrix.length;
  const rows = matrix.slice();
  const rhs = new Array<number>(total).fill(0);
  for (let index = 0; index < total; index += 1) {
    rhs[index] = (target >>> index) & 1;
  }
  const pivotCols: number[] = [];
  let rank = 0;
  for (let col = 0; col < total; col += 1) {
    let pivot = -1;
    for (let r = rank; r < total; r += 1) {
      if ((rows[r] >>> col) & 1) {
        pivot = r;
        break;
      }
    }
    if (pivot < 0) continue;
    const tmpRow = rows[rank];
    rows[rank] = rows[pivot];
    rows[pivot] = tmpRow;
    const tmpRhs = rhs[rank];
    rhs[rank] = rhs[pivot];
    rhs[pivot] = tmpRhs;
    for (let r = 0; r < total; r += 1) {
      if (r !== rank && (rows[r] >>> col) & 1) {
        rows[r] ^= rows[rank];
        rhs[r] ^= rhs[rank];
      }
    }
    pivotCols.push(col);
    rank += 1;
  }
  for (let r = rank; r < total; r += 1) {
    if (rhs[r] === 1) return null;
  }
  let solution = 0;
  for (let r = 0; r < rank; r += 1) {
    if (rhs[r] === 1) solution |= 1 << pivotCols[r];
  }
  const kernel: number[] = [];
  let pivotCursor = 0;
  for (let col = 0; col < total; col += 1) {
    if (pivotCursor < rank && pivotCols[pivotCursor] === col) {
      pivotCursor += 1;
      continue;
    }
    let basis = 1 << col;
    for (let r = 0; r < rank; r += 1) {
      if ((rows[r] >>> col) & 1) basis |= 1 << pivotCols[r];
    }
    kernel.push(basis);
  }
  return { solution, kernel };
}

/* 纯函数求解：返回把 board 变为全亮的最小按按压集合（下标数组）。
   先解 A·x = 暗格掩码得特解，再枚举核空间 2^k 个组合，取汉明重量最小的解 */
export function solveBoard(board: Board, size: number): number[] {
  const total = size * size;
  let target = 0;
  for (let index = 0; index < total; index += 1) {
    if (!board[index]) target |= 1 << index;
  }
  const solved = solveGf2(buildPressMatrix(size), target);
  if (!solved) return [];
  let bestMask = solved.solution;
  let bestWeight = popcount(bestMask);
  const combos = 1 << solved.kernel.length;
  for (let combo = 1; combo < combos; combo += 1) {
    let candidate = solved.solution;
    for (let k = 0; k < solved.kernel.length; k += 1) {
      if ((combo >>> k) & 1) candidate ^= solved.kernel[k];
    }
    const weight = popcount(candidate);
    if (weight < bestWeight) {
      bestWeight = weight;
      bestMask = candidate;
    }
  }
  const presses: number[] = [];
  for (let index = 0; index < total; index += 1) {
    if ((bestMask >>> index) & 1) presses.push(index);
  }
  return presses;
}

/* 星级评定：达到最少步 3 星、1.6 倍以内 2 星、其余 1 星 */
export function starRating(steps: number, minSteps: number): number {
  if (steps <= minSteps) return 3;
  if (steps <= Math.ceil(minSteps * 1.6)) return 2;
  return 1;
}
