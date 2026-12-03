/*
 * 转管道（Pipes）纯逻辑层：管道掩码旋转、生成树关卡生成、连通性判定与星级评定。
 * 行为对齐静态线 src/pipes/script.js：mulberry32 种子随机保证同关布局可复现，
 * 关卡由「迭代随机 DFS 生成树」程序生成（生成树覆盖全格、天然全连通），树根即水源；
 * 算法与常量逐行照抄静态线，保证双线同关卡布局完全一致。
 * 与 DOM/React 完全解耦（零 import，可被 npx tsx / node --experimental-strip-types 直跑断言）。
 */

/* 方向掩码：上=1 右=2 下=4 左=8；opposite 为对面开口的掩码 */
export interface Dir {
  readonly bit: number;
  readonly dx: number;
  readonly dy: number;
  readonly opposite: number;
}

export const DIRS: readonly Dir[] = [
  { bit: 1, dx: 0, dy: -1, opposite: 4 },
  { bit: 2, dx: 1, dy: 0, opposite: 8 },
  { bit: 4, dx: 0, dy: 1, opposite: 1 },
  { bit: 8, dx: -1, dy: 0, opposite: 2 },
];

/* 关卡生成基础种子（与静态线一致，保证双线同关布局可复现） */
export const BASE_SEED = 20260726;

/* 注入式随机源：返回 [0, 1) 的伪随机数，测试可用固定序列替代 */
export type SeededRandom = () => number;

export interface LevelConfig {
  size: number;
}

/* generateTree 结果：每格连接掩码与树根（水源）下标 */
export interface GeneratedTree {
  masks: number[];
  source: number;
}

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

/* 关卡梯度：尺寸每 3 关 +1，封顶 7×7（与静态线 levelConfig 一致） */
export function levelConfig(level: number): LevelConfig {
  return { size: Math.min(7, 3 + Math.floor((level - 1) / 3)) };
}

/* 关卡种子：同一关卡每局生成同一布局 */
export function levelSeed(level: number): number {
  return (BASE_SEED + level * 7919) >>> 0;
}

/* 顺时针旋转管道掩码 times 次（负数逆时针、超 4 次取模），与静态 rotateMask 逐位一致 */
export function rotateMask(mask: number, times: number = 1): number {
  const count = ((times % 4) + 4) % 4;
  let result = mask & 15;
  for (let i = 0; i < count; i += 1) {
    result = ((result << 1) | (result >>> 3)) & 15;
  }
  return result;
}

/* 迭代随机 DFS 生成覆盖全格的生成树，返回每格连接掩码与树根（水源） */
export function generateTree(size: number, random: SeededRandom): GeneratedTree {
  const total = size * size;
  const masks = new Array<number>(total).fill(0);
  const visited = new Array<boolean>(total).fill(false);
  const source = Math.floor(random() * total);
  const stack: number[] = [source];
  visited[source] = true;

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const cx = current % size;
    const cy = Math.floor(current / size);
    const candidates: { dir: Dir; neighbor: number }[] = [];
    for (const dir of DIRS) {
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const neighbor = ny * size + nx;
      if (!visited[neighbor]) {
        candidates.push({ dir, neighbor });
      }
    }
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const picked = candidates[Math.floor(random() * candidates.length)];
    masks[current] |= picked.dir.bit;
    masks[picked.neighbor] |= picked.dir.opposite;
    visited[picked.neighbor] = true;
    stack.push(picked.neighbor);
  }

  return { masks, source };
}

/* 从 start 洪泛（BFS），返回与其连通的格子集合：开口必须与邻格开口双向对接才算连通 */
export function computeConnected(masks: number[], size: number, start: number): Set<number> {
  const reached = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    const cx = current % size;
    const cy = Math.floor(current / size);
    for (const dir of DIRS) {
      if ((masks[current] & dir.bit) === 0) continue;
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const neighbor = ny * size + nx;
      if (reached.has(neighbor)) continue;
      if ((masks[neighbor] & dir.opposite) === 0) continue;
      reached.add(neighbor);
      queue.push(neighbor);
    }
  }
  return reached;
}

/* 通关判定：所有开口都有邻格对接（无泄漏），且全部格子彼此连通 */
export function isSolved(masks: number[], size: number): boolean {
  const total = size * size;
  for (let index = 0; index < total; index += 1) {
    const cx = index % size;
    const cy = Math.floor(index / size);
    for (const dir of DIRS) {
      if ((masks[index] & dir.bit) === 0) continue;
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) return false;
      if ((masks[ny * size + nx] & dir.opposite) === 0) return false;
    }
  }
  return computeConnected(masks, size, 0).size === total;
}

/* 单格转回目标形状所需的最少顺时针次数 */
export function minimalCellSteps(currentMask: number, solvedMask: number): number {
  for (let k = 0; k < 4; k += 1) {
    if (rotateMask(currentMask, k) === solvedMask) return k;
  }
  return 0;
}

/* 打乱：每格随机旋转；若打乱结果恰好已解，则强制旋转一个非全对称格（四开口十字旋转不变，跳过） */
export function scrambleBoard(solvedMasks: number[], size: number, random: SeededRandom): number[] {
  const cells = solvedMasks.map((mask) => rotateMask(mask, Math.floor(random() * 4)));
  if (isSolved(cells, size)) {
    const target = cells.findIndex((mask) => mask !== 15);
    if (target >= 0) {
      cells[target] = rotateMask(cells[target], 1);
    }
  }
  return cells;
}

/* 汇总打乱后全盘距解的最少点击步数 */
export function minimalStepsForBoard(cells: number[], solvedMasks: number[]): number {
  let total = 0;
  for (let index = 0; index < cells.length; index += 1) {
    total += minimalCellSteps(cells[index], solvedMasks[index]);
  }
  return total;
}

/* 星级评定：达到最少步 3 星、1.6 倍以内 2 星、其余 1 星 */
export function starRating(steps: number, minSteps: number): number {
  if (steps <= minSteps) return 3;
  if (steps <= Math.ceil(minSteps * 1.6)) return 2;
  return 1;
}
