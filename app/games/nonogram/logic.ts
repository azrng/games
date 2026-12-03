/*
 * 数织（Nonogram）纯逻辑层：种子随机与关卡生成（算法与静态线 src/nonogram/script.js
 * 逐行一致，同关卡号双线布局完全相同）、行/列提示组计算、单线求解与唯一解校验、
 * 填色/标记判胜（宽松判定：按行列连续段序列比对，不逐格对答案）、
 * 提示组满足判定、星级评定与时间格式化、存档数字解析。
 * 与 DOM/React 完全解耦、零 import，可被 tsx 直跑断言。
 */

/* 关卡提示数据：rows / cols 为各行列的连续段长度数组（空行 / 空列为 [0]） */
export interface ClueData {
  rows: number[][];
  cols: number[][];
}

/* 生成的关卡：solution 为 0/1 底图方阵，clues 为行列提示 */
export interface NonogramLevel {
  size: number;
  solution: number[][];
  clues: ClueData;
}

/* 单线求解结果：fill / empty 为所有合法摆放交集中的必填 / 必空下标 */
export interface LineSolveResult {
  fill: number[];
  empty: number[];
}

/* 行列交替传播的结论：solved = 唯一解；stuck = 推不完（按不唯一处理）；contradiction = 矛盾 */
export type SolveOutcome = "solved" | "stuck" | "contradiction";

/* 关卡种子基数与步长（与静态线一致，保证同关布局可复现且双线一致） */
export const BASE_SEED = 20261010;
export const LEVEL_SEED_STEP = 104729;
/* 单关生成预算：最多尝试的种子派生次数 */
export const GENERATE_BUDGET = 2000;
/* 每关可用提示次数 */
export const HINTS_PER_LEVEL = 3;
/* 各棋盘规格的 3 星用时预算（毫秒），键为边长 */
export const STAR_TIME_BUDGET: Record<number, number> = { 5: 30000, 10: 150000, 15: 420000 };

/* mulberry32 种子随机：与静态线 createSeededRandom 完全一致（含 >>> 0 / Math.imul 位运算语义） */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 棋盘规格随关卡递进：1-8 关 5×5，9-20 关 10×10，21 关起 15×15（关卡无上限） */
export function levelSize(level: number): number {
  if (level <= 8) return 5;
  if (level <= 20) return 10;
  return 15;
}

/* 行/列提示组：连续填格段长度序列，全空线为 [0] */
export function computeClues(line: number[]): number[] {
  const clues: number[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === 1) {
      run += 1;
    } else if (run > 0) {
      clues.push(run);
      run = 0;
    }
  }
  if (run > 0) clues.push(run);
  return clues.length > 0 ? clues : [0];
}

/*
 * 单线求解：枚举提示组的全部合法摆放，求所有摆放交集。
 * line 取值 -1 未定 / 1 填 / 0 空；返回必填 / 必空下标，无合法摆放（矛盾）返回 null。
 * 位运算掩码与静态线逐行一致（线长 ≤ 31，本游戏最大 15，安全）。
 */
export function solveLine(clues: number[], line: number[]): LineSolveResult | null {
  const n = line.length;
  if (clues.length === 1 && clues[0] === 0) {
    for (let i = 0; i < n; i += 1) {
      if (line[i] === 1) return null;
    }
    return { fill: [], empty: line.map((_, i) => i).filter((i) => line[i] === -1) };
  }
  const k = clues.length;
  const starts = new Array<number>(k).fill(0);
  let fillMask = 0;
  let emptyMask = 0;
  let count = 0;

  function place(idx: number, from: number): void {
    if (idx === k) {
      let fMask = 0;
      let eMask = 0;
      let p = 0;
      for (let s = 0; s < k; s += 1) {
        for (; p < starts[s]; p += 1) {
          if (line[p] === 1) return;
          if (line[p] === -1) eMask |= 1 << p;
        }
        for (let q = 0; q < clues[s]; q += 1, p += 1) {
          if (line[p] === 0) return;
          if (line[p] === -1) fMask |= 1 << p;
        }
        if (s < k - 1) {
          if (line[p] === 1) return;
          if (line[p] === -1) eMask |= 1 << p;
          p += 1;
        }
      }
      for (; p < n; p += 1) {
        if (line[p] === 1) return;
        if (line[p] === -1) eMask |= 1 << p;
      }
      count += 1;
      if (count === 1) {
        fillMask = fMask;
        emptyMask = eMask;
      } else {
        fillMask &= fMask;
        emptyMask &= eMask;
      }
      return;
    }
    let restMin = 0;
    for (let s = idx; s < k; s += 1) restMin += clues[s] + 1;
    restMin -= 1;
    for (let s = from; s + restMin <= n; s += 1) {
      starts[idx] = s;
      place(idx + 1, s + clues[idx] + 1);
    }
  }

  place(0, 0);
  if (count === 0) return null;
  const fill: number[] = [];
  const empty: number[] = [];
  for (let i = 0; i < n; i += 1) {
    if (fillMask & (1 << i)) fill.push(i);
    if (emptyMask & (1 << i)) empty.push(i);
  }
  return { fill, empty };
}

/*
 * 行列交替传播推理。返回 "solved"（全部确定 = 唯一解）| "stuck"（推不完 = 按不唯一处理）
 * | "contradiction"（矛盾）。"solved" 必为唯一解。
 */
export function solveUnique(solution: number[][]): SolveOutcome {
  const n = solution.length;
  const grid: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  const rowClues = solution.map(computeClues);
  const colClues: number[][] = [];
  for (let c = 0; c < n; c += 1) {
    colClues.push(computeClues(solution.map((row) => row[c])));
  }
  for (let iter = 0; iter < 200; iter += 1) {
    let changed = false;
    for (let r = 0; r < n; r += 1) {
      const result = solveLine(rowClues[r], grid[r]);
      if (!result) return "contradiction";
      result.fill.forEach((c) => {
        if (grid[r][c] === -1) {
          grid[r][c] = 1;
          changed = true;
        }
      });
      result.empty.forEach((c) => {
        if (grid[r][c] === -1) {
          grid[r][c] = 0;
          changed = true;
        }
      });
    }
    for (let c = 0; c < n; c += 1) {
      const column = grid.map((row) => row[c]);
      const result = solveLine(colClues[c], column);
      if (!result) return "contradiction";
      result.fill.forEach((r) => {
        if (grid[r][c] === -1) {
          grid[r][c] = 1;
          changed = true;
        }
      });
      result.empty.forEach((r) => {
        if (grid[r][c] === -1) {
          grid[r][c] = 0;
          changed = true;
        }
      });
    }
    if (!changed) break;
  }
  return grid.every((row) => row.every((cell) => cell !== -1)) ? "solved" : "stuck";
}

/*
 * 关卡生成：从关卡种子起派生种子逐个尝试，直到传播完全确定（唯一解）。
 * 确定性保证同关布局可复现且与静态线完全一致。
 */
export function generateLevel(level: number): NonogramLevel {
  const size = levelSize(level);
  const density = size >= 15 ? 0.65 : 0.62;
  const baseSeed = (BASE_SEED + level * LEVEL_SEED_STEP) >>> 0;
  for (let attempt = 0; attempt < GENERATE_BUDGET; attempt += 1) {
    const random = createSeededRandom((baseSeed + attempt * 7919) >>> 0);
    const solution: number[][] = [];
    for (let r = 0; r < size; r += 1) {
      const row: number[] = [];
      for (let c = 0; c < size; c += 1) {
        row.push(random() < density ? 1 : 0);
      }
      solution.push(row);
    }
    if (solveUnique(solution) !== "solved") continue;
    const rows = solution.map(computeClues);
    const cols: number[][] = [];
    for (let c = 0; c < size; c += 1) {
      cols.push(computeClues(solution.map((row) => row[c])));
    }
    return { size, solution, clues: { rows, cols } };
  }
  /* 预算内失败兜底（实测不会触发）：退化为全对角线图案（天然唯一解） */
  const solution = Array.from({ length: size }, (_, r) =>
    Array.from({ length: size }, (_, c) => (r === c ? 1 : 0)),
  );
  const rows = solution.map(computeClues);
  const cols: number[][] = [];
  for (let c = 0; c < size; c += 1) {
    cols.push(computeClues(solution.map((row) => row[c])));
  }
  return { size, solution, clues: { rows, cols } };
}

/* 棋盘行 / 列取值 → 0/1 线：填色（1）与提示锁定格（3）均视为填 */
export function lineFromCells(values: number[]): number[] {
  return values.map((v) => (v === 1 || v === 3 ? 1 : 0));
}

/* 提示组序列比对 */
function clueGroupEqual(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/*
 * 胜判：所有行列的当前填格段序列与提示组一致（宽松判定，不逐格报错）。
 * 与静态线一致：同一提示组的另一种摆法同样判胜。
 */
export function checkWin(cells: number[][], clues: ClueData): boolean {
  const size = clues.rows.length;
  for (let r = 0; r < size; r += 1) {
    if (!clueGroupEqual(computeClues(lineFromCells(cells[r])), clues.rows[r])) return false;
  }
  for (let c = 0; c < size; c += 1) {
    const column = cells.map((row) => row[c]);
    if (!clueGroupEqual(computeClues(lineFromCells(column)), clues.cols[c])) return false;
  }
  return true;
}

/* 行/列提示是否已满足（用于提示组变灰，仅表示数量已满，不判对错） */
export function lineSatisfied(line: number[], clue: number[]): boolean {
  return clueGroupEqual(computeClues(line), clue);
}

/* 星级：3 星 = 未用提示且达标用时；2 星 = 未用提示；1 星 = 完成 */
export function starFor(level: number, timeMs: number, hintsUsed: number): number {
  const size = levelSize(level);
  if (hintsUsed === 0 && timeMs <= STAR_TIME_BUDGET[size]) return 3;
  if (hintsUsed === 0) return 2;
  return 1;
}

/* 用时格式化：mm:ss，不足两位补零 */
export function formatTime(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return (minutes < 10 ? "0" : "") + minutes + ":" + (seconds < 10 ? "0" : "") + seconds;
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底（与静态线 getStorageNumber 语义一致）—— */

/* 正整数解析（解锁进度 / 当前关 / 最快纪录 / 星级）：缺失、非数字或非正数回退 fallback */
export function parsePositiveInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
