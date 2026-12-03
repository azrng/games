/*
 * 扫雷纯逻辑层：雷区生成（首点保护 + 无猜重试）、开格洪泛、胜负判定、3BV 计算、
 * 难度配置与存档键构造。行为逐值对齐静态线 src/minesweeper/script.js（React 线重写）。
 * 与 DOM/React 完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/* 难度键：与静态线 data-diff 取值一致，同时作为存档键后缀 */
export type DifficultyKey = "easy" | "medium" | "hard";

/* 单档难度配置：cols 为列数、rows 为行数（竖屏比例，与静态线一致） */
export interface DifficultyConfig {
  label: string;
  cols: number;
  rows: number;
  mines: number;
}

/* 三档难度表（逐值对齐静态线 DIFFICULTIES） */
export const DIFFICULTIES: Record<DifficultyKey, DifficultyConfig> = {
  easy: { label: "初级", cols: 9, rows: 9, mines: 10 },
  medium: { label: "中级", cols: 10, rows: 13, mines: 22 },
  hard: { label: "高级", cols: 12, rows: 16, mines: 40 },
};

/* 难度键兜底：存档坏值 / 越界一律回退 easy（与静态线启动逻辑一致） */
export function isDifficultyKey(value: string | null): value is DifficultyKey {
  return value === "easy" || value === "medium" || value === "hard";
}

/* 触屏长按判定时长（毫秒），静态线 LONG_PRESS_MS 同值 */
export const LONG_PRESS_MS = 350;

/* 无猜生成重试上限：超过后回退最后一次布雷，本局允许猜测（静态线 NO_GUESS_MAX_ATTEMPTS） */
export const NO_GUESS_MAX_ATTEMPTS = 60;

/* —— 存档键：与静态线逐字一致，保证 react 线与静态线存档互通 —— */
export const DIFF_KEY = "minesweeper-difficulty";
export const BEST_KEY_PREFIX = "minesweeper-best-";
export const WINS_KEY_PREFIX = "minesweeper-wins-";

/* 各难度最佳用时 / 胜场计数键：裸键直存十进制字符串（静态线 saveBest / addWin 同构） */
export function bestKey(difficulty: DifficultyKey): string {
  return BEST_KEY_PREFIX + difficulty;
}

export function winsKey(difficulty: DifficultyKey): string {
  return WINS_KEY_PREFIX + difficulty;
}

/* —— 棋盘几何 —— */

/* 八邻域下标（行列边界裁剪，不含自身），静态线 neighborsOf 逐值对齐 */
export function neighborsOf(index: number, rows: number, cols: number): number[] {
  const cx = index % cols;
  const cy = Math.floor(index / cols);
  const result: number[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      result.push(ny * cols + nx);
    }
  }
  return result;
}

/* 首点后布雷：排除首点及其八邻域，Fisher-Yates 洗牌后取前 mineCount 个。
   保证首点安全且必开出一片；random 参数化便于断言脚本固定结果（默认 Math.random） */
export function placeMines(
  rows: number,
  cols: number,
  mineCount: number,
  safeIndex: number,
  random: () => number = Math.random,
): Set<number> {
  const total = rows * cols;
  const excluded = new Set<number>([safeIndex, ...neighborsOf(safeIndex, rows, cols)]);
  const candidates: number[] = [];
  for (let index = 0; index < total; index += 1) {
    if (!excluded.has(index)) candidates.push(index);
  }
  for (let i = candidates.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }
  return new Set(candidates.slice(0, Math.min(mineCount, candidates.length)));
}

/* 每格数字：雷格记 -1，其余为八邻域雷数（静态线 computeCounts 同构） */
export function computeCounts(mines: Set<number>, rows: number, cols: number): number[] {
  const total = rows * cols;
  const counts = new Array<number>(total).fill(0);
  for (let index = 0; index < total; index += 1) {
    if (mines.has(index)) {
      counts[index] = -1;
      continue;
    }
    let count = 0;
    for (const neighbor of neighborsOf(index, rows, cols)) {
      if (mines.has(neighbor)) count += 1;
    }
    counts[index] = count;
  }
  return counts;
}

/* 迭代洪泛翻开：空白格自动展开周围；旗格与雷格不翻。
   与静态线一致直接修改传入的 revealed 数组并返回本次打开的下标列表——调用方传副本 */
export function floodReveal(
  start: number,
  mines: Set<number>,
  counts: number[],
  revealed: boolean[],
  flagged: boolean[],
  rows: number,
  cols: number,
): number[] {
  const opened: number[] = [];
  const stack = [start];
  while (stack.length > 0) {
    const index = stack.pop() as number;
    if (revealed[index] || flagged[index] || mines.has(index)) continue;
    revealed[index] = true;
    opened.push(index);
    if (counts[index] === 0) {
      for (const neighbor of neighborsOf(index, rows, cols)) {
        if (!revealed[neighbor] && !flagged[neighbor]) stack.push(neighbor);
      }
    }
  }
  return opened;
}

/* 3BV：盘面最少必要开格数。标准算法：空白（数字 0）洪泛连通块每块计 1；
   不与任何空白区相邻的数字格需单独点开，每格计 1（静态线 compute3BV 逐值对齐） */
export function compute3BV(mines: Set<number>, rows: number, cols: number): number {
  const counts = computeCounts(mines, rows, cols);
  const total = rows * cols;
  const visited = new Array<boolean>(total).fill(false);
  let bv = 0;

  for (let index = 0; index < total; index += 1) {
    if (mines.has(index) || counts[index] !== 0 || visited[index]) continue;
    bv += 1;
    const stack = [index];
    visited[index] = true;
    while (stack.length > 0) {
      const current = stack.pop() as number;
      for (const neighbor of neighborsOf(current, rows, cols)) {
        if (visited[neighbor] || mines.has(neighbor) || counts[neighbor] !== 0) continue;
        visited[neighbor] = true;
        stack.push(neighbor);
      }
    }
  }

  for (let index = 0; index < total; index += 1) {
    if (mines.has(index) || counts[index] === 0) continue;
    const adjacentToZero = neighborsOf(index, rows, cols).some(
      (neighbor) => !mines.has(neighbor) && counts[neighbor] === 0,
    );
    if (!adjacentToZero) bv += 1;
  }
  return bv;
}

/* —— 无猜求解器：仅凭数字约束推理能否开完所有安全格 —— */

/* 逻辑求解器：从首开局面出发推理。规则两级：
   (a) 单格约束——数字格剩余雷数为 0 则未知邻域全安全；未知邻域数等于剩余雷数则全标雷；
   (b) 子集化简——A 的未知邻域是 B 的真子集时，差集的雷数 = B 剩余雷数 - A 剩余雷数。
   另用全局剩余雷数收尾（终局常用）。推理停滞且仍有安全格未开即为不可解。
   （静态线 isSolvableByLogic 逐值对齐） */
export function isSolvableByLogic(
  mines: Set<number>,
  counts: number[],
  rows: number,
  cols: number,
  openedIndices: number[],
): boolean {
  const total = rows * cols;
  const revealed = new Array<boolean>(total).fill(false);
  const knownMines = new Array<boolean>(total).fill(false);
  let revealedCount = 0;

  /* 翻开一格；空白格按洪泛规则连带翻开周围 */
  function solverReveal(startIndex: number): void {
    const stack = [startIndex];
    while (stack.length > 0) {
      const index = stack.pop() as number;
      if (revealed[index] || knownMines[index]) continue;
      revealed[index] = true;
      revealedCount += 1;
      if (counts[index] === 0) {
        for (const neighbor of neighborsOf(index, rows, cols)) stack.push(neighbor);
      }
    }
  }

  for (const index of openedIndices) solverReveal(index);
  const targetCount = total - mines.size;

  while (revealedCount < targetCount) {
    let progress = false;

    /* 收集边界数字格：未知邻域与剩余雷数 */
    const frontier: { unknown: number[]; remaining: number }[] = [];
    for (let index = 0; index < total; index += 1) {
      if (!revealed[index] || counts[index] <= 0) continue;
      const unknown: number[] = [];
      let knownMineCount = 0;
      for (const neighbor of neighborsOf(index, rows, cols)) {
        if (knownMines[neighbor]) knownMineCount += 1;
        else if (!revealed[neighbor]) unknown.push(neighbor);
      }
      frontier.push({ unknown, remaining: counts[index] - knownMineCount });
    }

    function markSafe(index: number): void {
      if (revealed[index] || knownMines[index]) return;
      solverReveal(index);
      progress = true;
    }

    function markMine(index: number): void {
      if (revealed[index] || knownMines[index]) return;
      knownMines[index] = true;
      progress = true;
    }

    /* 规则 a：单格约束推理 */
    for (const cell of frontier) {
      if (cell.remaining === 0) {
        for (const index of cell.unknown) markSafe(index);
      } else if (cell.unknown.length > 0 && cell.unknown.length === cell.remaining) {
        for (const index of cell.unknown) markMine(index);
      }
    }

    /* 规则 b：子集化简 */
    if (!progress) {
      for (let i = 0; i < frontier.length && !progress; i += 1) {
        for (let j = 0; j < frontier.length && !progress; j += 1) {
          if (i === j) continue;
          const a = frontier[i];
          const b = frontier[j];
          if (a.unknown.length === 0 || a.unknown.length >= b.unknown.length) continue;
          let isSubset = true;
          for (const index of a.unknown) {
            if (!b.unknown.includes(index)) {
              isSubset = false;
              break;
            }
          }
          if (!isSubset) continue;
          const diff = b.unknown.filter((index) => !a.unknown.includes(index));
          const diffMines = b.remaining - a.remaining;
          if (diffMines === 0) {
            for (const index of diff) markSafe(index);
          } else if (diffMines === diff.length) {
            for (const index of diff) markMine(index);
          }
        }
      }
    }

    /* 全局剩余雷数收尾：剩余未开格全部必为雷或全部安全 */
    if (!progress) {
      let knownMineTotal = 0;
      let unknownTotal = 0;
      for (let index = 0; index < total; index += 1) {
        if (knownMines[index]) knownMineTotal += 1;
        else if (!revealed[index]) unknownTotal += 1;
      }
      const remainingMines = mines.size - knownMineTotal;
      if (unknownTotal > 0 && remainingMines === 0) {
        for (let index = 0; index < total; index += 1) {
          if (!revealed[index]) markSafe(index);
        }
      } else if (unknownTotal > 0 && unknownTotal === remainingMines) {
        for (let index = 0; index < total; index += 1) {
          if (!revealed[index]) markMine(index);
        }
      }
    }

    if (!progress) return false;
  }
  return true;
}

/* 无猜布雷结果：mines / counts 为最终盘面，solvable=false 表示重试超限回退（本局允许猜测） */
export interface BoardGeneration {
  mines: Set<number>;
  counts: number[];
  solvable: boolean;
}

/* 无猜布雷：重铺直到首开局面可全程推理；超限回退最后一次盘面（静态线 generateNoGuessBoard 逐值对齐） */
export function generateNoGuessBoard(
  rows: number,
  cols: number,
  mineCount: number,
  safeIndex: number,
  random: () => number = Math.random,
): BoardGeneration {
  let mines: Set<number> | null = null;
  let counts: number[] | null = null;
  let solvable = false;
  for (let attempt = 0; attempt < NO_GUESS_MAX_ATTEMPTS; attempt += 1) {
    mines = placeMines(rows, cols, mineCount, safeIndex, random);
    counts = computeCounts(mines, rows, cols);
    const revealed = new Array<boolean>(rows * cols).fill(false);
    const flagged = new Array<boolean>(rows * cols).fill(false);
    const opened = floodReveal(safeIndex, mines, counts, revealed, flagged, rows, cols);
    if (isSolvableByLogic(mines, counts, rows, cols, opened)) {
      solvable = true;
      break;
    }
  }
  return { mines: mines as Set<number>, counts: counts as number[], solvable };
}

/* —— 展示与存档值解析 —— */

/* 用时格式化 m:ss（静态线 formatTime 同构） */
export function formatTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/* 最佳用时解析：缺失 / 坏值 / 非正数按 0（0 = 无记录，静态线 loadBest 语义一致） */
export function parseBestValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/* 胜场计数解析：缺失 / 坏值按 0，负数无效（静态线 loadWins 语义一致） */
export function parseWinsValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
