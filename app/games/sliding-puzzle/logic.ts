/*
 * 滑块数字华容道纯逻辑层：棋盘运算（移动 / 相邻判定）、可解性校验（逆序数奇偶）、
 * 随机移动打乱（从完成局面出发，天然可解）、IDA* 提示求解（曼哈顿距离 + 线性冲突启发式）、
 * 贪心行列锁定退化策略、星级评定、计时格式化与存档键 / 存档值解析。
 * 行为对齐静态线 src/sliding-puzzle/script.js：3×3 提示完整求解（最优解），
 * 4×4/5×5 提示带节点 / 耗时预算，超预算退化为贪心行列锁定法。
 * 与 DOM/React 完全解耦、零 import，可被 npx tsx 直跑断言。
 */

/* 提示建议中方块滑向空格的方向 */
export type HintDirection = "up" | "down" | "left" | "right";

/* 一步提示：建议移动的方块编号 + 当前坐标 + 滑动方向 */
export interface HintInfo {
  tile: number;
  row: number;
  col: number;
  direction: HintDirection;
}

/* 尺寸档位配置：展示名与打乱随机移动步数 */
export interface SizeConfig {
  label: string;
  shuffleMoves: number;
}

/* 各尺寸最佳纪录：0 表示尚无记录（与静态线读写语义一致） */
export interface PuzzleRecord {
  bestSteps: number;
  bestTime: number;
}

export const SLUG = "sliding-puzzle";

/* 尺寸档位与打乱步数（对齐静态线 SIZE_CONFIGS） */
export const SIZE_CONFIGS: Record<number, SizeConfig> = {
  3: { label: "3×3 入门", shuffleMoves: 24 },
  4: { label: "4×4 经典", shuffleMoves: 90 },
  5: { label: "5×5 挑战", shuffleMoves: 170 },
};

/* 每局可用提示次数（与平台其他游戏保持一致） */
export const HINTS_PER_ROUND = 3;
/* 提示高亮展示时长（毫秒），到点自动消退 */
export const HINT_VISIBLE_MS = 2000;
/* IDA* 预算：节点数与耗时取小者，超出后退化为贪心行列锁定法 */
export const IDA_NODE_BUDGET = 200000;
export const IDA_TIME_BUDGET_MS = 200;

/* 尺寸配置兜底：未知尺寸收敛到 4×4（与静态线 newGame 一致） */
export function sizeConfigOf(size: number): SizeConfig {
  return SIZE_CONFIGS[size] ?? SIZE_CONFIGS[4];
}

/* 完成局面：1..n-1 顺序排列，最后一格为空（0） */
export function createSolvedBoard(size: number): number[] {
  const total = size * size;
  return Array.from({ length: total }, (_, index) => (index + 1) % total);
}

/* 完成判定：前 n-1 格按序，末格为空格 */
export function isSolved(board: number[]): boolean {
  for (let index = 0; index < board.length - 1; index += 1) {
    if (board[index] !== index + 1) {
      return false;
    }
  }
  return board[board.length - 1] === 0;
}

/* 一维下标 → 行号 / 列号 */
export function getRow(index: number, size: number): number {
  return Math.floor(index / size);
}

export function getCol(index: number, size: number): number {
  return index % size;
}

/* 两格是否上下左右相邻（曼哈顿距离为 1） */
export function areAdjacent(firstIndex: number, secondIndex: number, size: number): boolean {
  const rowDiff = Math.abs(getRow(firstIndex, size) - getRow(secondIndex, size));
  const colDiff = Math.abs(getCol(firstIndex, size) - getCol(secondIndex, size));
  return rowDiff + colDiff === 1;
}

/* 方块是否可移动：与空格相邻即可滑入 */
export function canMove(board: number[], tile: number, size: number): boolean {
  const tileIndex = board.indexOf(tile);
  const emptyIndex = board.indexOf(0);
  return tileIndex >= 0 && areAdjacent(tileIndex, emptyIndex, size);
}

/* 滑动方块进空格：不与空格相邻时原样返回副本（调用方以引用判断无效动作） */
export function moveTile(board: number[], tile: number, size: number): number[] {
  if (!canMove(board, tile, size)) {
    return board.slice();
  }

  const nextBoard = board.slice();
  const tileIndex = nextBoard.indexOf(tile);
  const emptyIndex = nextBoard.indexOf(0);
  nextBoard[emptyIndex] = tile;
  nextBoard[tileIndex] = 0;
  return nextBoard;
}

/* 逆序数：忽略空格后，前块大于后块的对数 */
export function countInversions(board: number[]): number {
  const values = board.filter((value) => value !== 0);
  let inversions = 0;

  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      if (values[i] > values[j]) {
        inversions += 1;
      }
    }
  }

  return inversions;
}

/* 可解性校验（奇偶性）：
   奇数边长 → 逆序数为偶即可解；
   偶数边长 → 逆序数奇偶与空格所在行（自底向上数）奇偶相异即可解。
   静态线仅导出供测试用，打乱本身走随机移动法，不依赖本函数 */
export function isSolvable(board: number[], size: number): boolean {
  const inversions = countInversions(board);

  if (size % 2 === 1) {
    return inversions % 2 === 0;
  }

  const emptyRowFromBottom = size - getRow(board.indexOf(0), size);
  return (emptyRowFromBottom % 2 === 0) !== (inversions % 2 === 0);
}

/* 空格四周可滑动的方块列表；previousTile 传上一步方块号可排除立即回退 */
export function getMovableTiles(board: number[], size: number, previousTile: number): number[] {
  const emptyIndex = board.indexOf(0);
  const candidates: number[] = [];
  const row = getRow(emptyIndex, size);
  const col = getCol(emptyIndex, size);
  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  offsets.forEach(([rowOffset, colOffset]) => {
    const nextRow = row + rowOffset;
    const nextCol = col + colOffset;
    if (nextRow < 0 || nextRow >= size || nextCol < 0 || nextCol >= size) {
      return;
    }

    const tile = board[nextRow * size + nextCol];
    if (tile !== previousTile) {
      candidates.push(tile);
    }
  });

  return candidates;
}

/* 打乱：从完成局面随机移动 moves 步（不立刻撤销上一步），
   结果必然可解；若打乱后仍是完成局面则加一步重打（与静态线递归等价的循环写法）。
   random 参数仅供断言脚本注入受控随机源，默认 Math.random 与静态线一致 */
export function shuffleBoard(size: number, moves: number, random: () => number = Math.random): number[] {
  let board = createSolvedBoard(size);
  let attempt = moves;
  while (isSolved(board)) {
    let previousTile = -1;
    for (let step = 0; step < attempt; step += 1) {
      const candidates = getMovableTiles(board, size, previousTile);
      const tile = candidates[Math.floor(random() * candidates.length)];
      board = moveTile(board, tile, size);
      previousTile = tile;
    }
    attempt += 1;
  }
  return board;
}

/* ===================== 提示求解器（纯函数，供 UI 与测试共用） ===================== */

/* 曼哈顿距离：所有方块到目标格的行列距离之和 */
export function manhattanDistance(board: number[], size: number): number {
  let total = 0;
  for (let index = 0; index < board.length; index += 1) {
    const tile = board[index];
    if (tile === 0) {
      continue;
    }
    const goal = tile - 1;
    total += Math.abs(getRow(index, size) - getRow(goal, size));
    total += Math.abs(getCol(index, size) - getCol(goal, size));
  }
  return total;
}

/* 线性冲突：同行（列）中目标也在该行（列）的方块出现相对逆序时，
   每移除一个冲突方块额外 +2（贪心移除冲突数最多者），估值仍不低于真实剩余步数 */
export function linearConflicts(board: number[], size: number): number {
  let conflicts = 0;

  /* lineTiles：按当前顺序排列的同行（列）方块目标列号（行号），
     统计每个方块与多少方块构成逆序，移除冲突数最大者并计 2 步额外代价 */
  const resolveLine = (lineTiles: number[]) => {
    const remaining = lineTiles.slice();
    while (true) {
      let worst = -1;
      let worstCount = 0;
      for (let i = 0; i < remaining.length; i += 1) {
        let count = 0;
        for (let j = 0; j < remaining.length; j += 1) {
          const inverted = i < j ? remaining[i] > remaining[j] : remaining[j] > remaining[i];
          if (i !== j && inverted) {
            count += 1;
          }
        }
        if (count > worstCount) {
          worstCount = count;
          worst = i;
        }
      }
      if (worst < 0) {
        return;
      }
      remaining.splice(worst, 1);
      conflicts += 2;
    }
  };

  for (let row = 0; row < size; row += 1) {
    const lineTiles: number[] = [];
    for (let index = row * size; index < row * size + size; index += 1) {
      const tile = board[index];
      if (tile !== 0 && getRow(tile - 1, size) === row) {
        lineTiles.push(getCol(tile - 1, size));
      }
    }
    resolveLine(lineTiles);
  }
  for (let col = 0; col < size; col += 1) {
    const lineTiles: number[] = [];
    for (let index = col; index < board.length; index += size) {
      const tile = board[index];
      if (tile !== 0 && getCol(tile - 1, size) === col) {
        lineTiles.push(getRow(tile - 1, size));
      }
    }
    resolveLine(lineTiles);
  }
  return conflicts;
}

/* 启发式估值：曼哈顿距离 + 线性冲突 */
export function heuristic(board: number[], size: number): number {
  return manhattanDistance(board, size) + linearConflicts(board, size);
}

const IDA_FOUND = -1;

/* IDA* 单轮深度限制搜索的统计与预算 */
interface IdaStats {
  nodes: number;
  busted: boolean;
}

interface IdaBudget {
  nodeBudget: number;
  timeBudget: number;
  startTime: number;
}

/* IDA* 深度优先搜索：返回 IDA_FOUND 或本边界内被剪枝节点的最小 f 值。
   board 会被原地修改（找到解时不回退），调用方必须传入副本 */
function idaSearch(
  board: number[],
  size: number,
  emptyIndex: number,
  g: number,
  bound: number,
  prevEmpty: number,
  path: number[],
  stats: IdaStats,
  budget: IdaBudget,
): number {
  stats.nodes += 1;
  /* 每 64 个节点才查一次时钟，降低预算检查开销 */
  if (
    stats.nodes > budget.nodeBudget ||
    (stats.nodes % 64 === 0 && Date.now() - budget.startTime > budget.timeBudget)
  ) {
    stats.busted = true;
    return Number.POSITIVE_INFINITY;
  }

  const h = heuristic(board, size);
  if (g + h > bound) {
    return g + h;
  }
  if (h === 0) {
    return IDA_FOUND;
  }

  let minNext = Number.POSITIVE_INFINITY;
  const row = getRow(emptyIndex, size);
  const col = getCol(emptyIndex, size);
  const offsets = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let i = 0; i < offsets.length; i += 1) {
    const nextRow = row + offsets[i][0];
    const nextCol = col + offsets[i][1];
    if (nextRow < 0 || nextRow >= size || nextCol < 0 || nextCol >= size) {
      continue;
    }
    const nextEmpty = nextRow * size + nextCol;
    if (nextEmpty === prevEmpty) {
      continue; // 不立刻撤销上一步
    }
    if (stats.busted) {
      return Number.POSITIVE_INFINITY;
    }

    const tile = board[nextEmpty];
    board[nextEmpty] = 0;
    board[emptyIndex] = tile;
    path.push(tile);

    const result = idaSearch(board, size, nextEmpty, g + 1, bound, emptyIndex, path, stats, budget);
    if (result === IDA_FOUND) {
      return IDA_FOUND; // 完整解路径保留在 path 中，不回退
    }
    path.pop();
    board[emptyIndex] = 0;
    board[nextEmpty] = tile;

    if (stats.busted) {
      return Number.POSITIVE_INFINITY;
    }
    if (result < minNext) {
      minNext = result;
    }
  }
  return minNext;
}

/* IDA* 求下一步提示：nodeBudget/timeBudget 传 Number.POSITIVE_INFINITY 表示不限（3×3 完整求解），
   超预算返回 null，由调用方退化为贪心策略 */
export function idaHint(board: number[], size: number, nodeBudget: number, timeBudget: number): HintInfo | null {
  const work = board.slice();
  if (isSolved(work)) {
    return null;
  }
  const stats: IdaStats = { nodes: 0, busted: false };
  const budget: IdaBudget = { nodeBudget, timeBudget, startTime: Date.now() };
  const path: number[] = [];
  let bound = heuristic(work, size);

  while (true) {
    const result = idaSearch(work, size, work.indexOf(0), 0, bound, -1, path, stats, budget);
    if (stats.busted) {
      return null;
    }
    if (result === IDA_FOUND) {
      return makeHintFromTile(board, size, path[0]);
    }
    if (result === Number.POSITIVE_INFINITY) {
      return null; // 搜索空间耗尽（仅不可解局面会出现）
    }
    bound = result;
  }
}

/* 由待移动方块推导提示对象：方块当前坐标 + 滑向空格的方向 */
export function makeHintFromTile(board: number[], size: number, tile: number): HintInfo {
  const tileIndex = board.indexOf(tile);
  const emptyIndex = board.indexOf(0);
  const rowDiff = getRow(emptyIndex, size) - getRow(tileIndex, size);
  const colDiff = getCol(emptyIndex, size) - getCol(tileIndex, size);
  const direction: HintDirection =
    rowDiff === -1 ? "up" : rowDiff === 1 ? "down" : colDiff === -1 ? "left" : "right";
  return { tile, row: getRow(tileIndex, size), col: getCol(tileIndex, size), direction };
}

/* ===================== 贪心行列锁定法（IDA* 超预算后的退化策略） ===================== */

/* 锁定顺序：先逐行归位（每行行尾两块必须成对处理），再在最后两行逐列成对归位，
   最后 2×2 不进锁定表（旋转收尾）。成对处理是关键：行/列末块单独归位会死锁 */
export function greedyLockOrder(size: number): number[] {
  const order: number[] = [];
  for (let row = 0; row <= size - 3; row += 1) {
    for (let col = 0; col <= size - 3; col += 1) {
      order.push(row * size + col);
    }
    order.push(row * size + size - 2);
    order.push(row * size + size - 1);
  }
  for (let col = 0; col <= size - 3; col += 1) {
    order.push((size - 2) * size + col);
    order.push((size - 1) * size + col);
  }
  return order;
}

/* 当前已按序归位（锁定、不可再移动）的格子列表。
   行尾/列对子按「成对单位」锁定：两格同时归位才一起计入，
   避免「对子半格已锁、另一半无处安放」的经典口袋死锁 */
export function greedyLockedCells(board: number[], size: number): number[] {
  const order = greedyLockOrder(size);
  const locked: number[] = [];
  let i = 0;
  while (i < order.length) {
    const cell = order[i];
    const row = getRow(cell, size);
    const col = getCol(cell, size);
    /* 对子头部：行尾第一格，或最后两行阶段的列上格 */
    const isPairHead = (row <= size - 3 && col === size - 2) || (row === size - 2 && col <= size - 3);
    if (isPairHead && i + 1 < order.length) {
      if (board[cell] === cell + 1 && board[order[i + 1]] === order[i + 1] + 1) {
        locked.push(cell, order[i + 1]);
        i += 2;
        continue;
      }
      break;
    }
    if (board[cell] !== cell + 1) {
      break;
    }
    locked.push(cell);
    i += 1;
  }
  return locked;
}

/* 在（关键方块位置 × 空格位置）状态空间上 BFS 推进：锁定格视为墙，
   空格每步与相邻非锁定格交换。trackB 传 -1 表示只跟踪单个方块；
   goalEmpty 传 -1 表示空格落点随意。返回移动路径（仅 path[0] 的方块号
   与真实局面一致，贪心只取第一步），无路可达返回 null */
function bfsPlan(
  board: number[],
  size: number,
  trackA: number,
  trackB: number,
  goalA: number,
  goalB: number,
  goalEmpty: number,
  locked: Set<number>,
): number[] | null {
  const hasB = trackB > 0;
  const startA = board.indexOf(trackA);
  const startB = hasB ? board.indexOf(trackB) : -1;
  const startEmpty = board.indexOf(0);
  const encode = (a: number, b: number, empty: number) => `${a}|${b}|${empty}`;
  const isGoal = (a: number, b: number, empty: number) =>
    a === goalA && (!hasB || b === goalB) && (goalEmpty < 0 || empty === goalEmpty);

  const queue: { a: number; b: number; empty: number; path: number[] }[] = [
    { a: startA, b: startB, empty: startEmpty, path: [] },
  ];
  const visited = new Set([encode(startA, startB, startEmpty)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      return null;
    }
    if (isGoal(current.a, current.b, current.empty)) {
      return current.path;
    }
    const row = getRow(current.empty, size);
    const col = getCol(current.empty, size);
    const offsets = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (let i = 0; i < offsets.length; i += 1) {
      const nextRow = row + offsets[i][0];
      const nextCol = col + offsets[i][1];
      if (nextRow < 0 || nextRow >= size || nextCol < 0 || nextCol >= size) {
        continue;
      }
      const cell = nextRow * size + nextCol;
      if (locked.has(cell)) {
        continue; // 锁定格是墙，保证已归位块不被移动
      }
      const nextA = cell === current.a ? current.empty : current.a;
      const nextB = cell === current.b ? current.empty : current.b;
      const key = encode(nextA, nextB, cell);
      if (visited.has(key)) {
        continue;
      }
      visited.add(key);
      queue.push({
        a: nextA,
        b: nextB,
        empty: cell,
        path: current.path.concat(board[cell]),
      });
    }
  }
  return null;
}

/* 对子收尾两步的中间状态识别：已处摆位（A、B、空格就位）则推 A；
   A 已借道归位（空格在 setupA、A 在目标格）则推 B。识别不到返回 null，
   交由通用摆位 BFS。单步建议 + 重规划的模式下必须识别这两个中间态，
   否则 BFS 会把已挪到目标格的 A 又摆回 setupA，造成两步振荡 */
function pairSequenceHint(
  board: number[],
  size: number,
  plan: { aTile: number; bTile: number; setupA: number; setupB: number; setupEmpty: number },
): HintInfo | null {
  if (
    board[plan.setupA] === plan.aTile &&
    board[plan.setupB] === plan.bTile &&
    board[plan.setupEmpty] === 0
  ) {
    return makeHintFromTile(board, size, plan.aTile);
  }
  if (
    board[plan.setupA] === 0 &&
    board[plan.setupB] === plan.bTile &&
    board[plan.setupEmpty] === plan.aTile
  ) {
    return makeHintFromTile(board, size, plan.bTile);
  }
  return null;
}

/* 最后 2×2 收尾：状态空间极小，直接 BFS 旋转归位 */
function greedyLastSquareHint(board: number[], size: number): HintInfo | null {
  const cells = [
    (size - 2) * size + (size - 2),
    (size - 2) * size + (size - 1),
    (size - 1) * size + (size - 2),
    (size - 1) * size + (size - 1),
  ];
  const goalKey = [cells[0] + 1, cells[1] + 1, cells[2] + 1, 0].join(",");
  /* 2×2 内四格的相邻关系 */
  const neighborsOf = [
    [1, 2],
    [0, 3],
    [0, 3],
    [1, 2],
  ];
  const startSlice = cells.map((cell) => board[cell]);
  const queue: { slice: number[]; path: number[] }[] = [{ slice: startSlice, path: [] }];
  const seen = new Set([startSlice.join(",")]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) {
      return null;
    }
    const key = current.slice.join(",");
    if (key === goalKey) {
      return current.path.length > 0 ? makeHintFromTile(board, size, current.path[0]) : null;
    }
    const emptyPos = current.slice.indexOf(0);
    for (let i = 0; i < neighborsOf[emptyPos].length; i += 1) {
      const other = neighborsOf[emptyPos][i];
      const nextSlice = current.slice.slice();
      nextSlice[emptyPos] = nextSlice[other];
      nextSlice[other] = 0;
      const nextKey = nextSlice.join(",");
      if (seen.has(nextKey)) {
        continue;
      }
      seen.add(nextKey);
      queue.push({ slice: nextSlice, path: current.path.concat(nextSlice[emptyPos]) });
    }
  }
  return null;
}

/* 贪心提示：给出下一步建议（合法移动且绝不移动已锁定方块），无解可给时返回 null */
export function greedyHint(board: number[], size: number): HintInfo | null {
  if (isSolved(board)) {
    return null;
  }
  const order = greedyLockOrder(size);
  const lockedCells = greedyLockedCells(board, size);
  const locked = new Set(lockedCells);

  if (lockedCells.length < order.length) {
    const cell = order[lockedCells.length];
    const row = getRow(cell, size);
    const col = getCol(cell, size);

    if (row <= size - 3 && col <= size - 3) {
      /* 行首单块：直接把目标方块推入目标格 */
      const path = bfsPlan(board, size, cell + 1, -1, cell, -1, -1, locked);
      if (!path || path.length === 0) {
        return null;
      }
      return makeHintFromTile(board, size, path[0]);
    }

    if (row <= size - 3) {
      /* 行尾对子（无论哪半格未归位都按对子整体处理）：
         摆位 A→(r,size-1)、B→(r+1,size-1)、空格→(r,size-2)，
         随后 A 左移、B 上移先后归位。对子未成对归位前两格都不锁定，
         A 即使暂在目标格也可挪出重摆 */
      const aTile = cell + 1;
      const bTile = cell + 2;
      const setupA = row * size + (size - 1);
      const setupB = (row + 1) * size + (size - 1);
      const setupEmpty = row * size + (size - 2);
      const pairHint = pairSequenceHint(board, size, { aTile, bTile, setupA, setupB, setupEmpty });
      if (pairHint) {
        return pairHint;
      }
      const path = bfsPlan(board, size, aTile, bTile, setupA, setupB, setupEmpty, locked) ?? [];
      return makeHintFromTile(board, size, path[0]);
    }

    /* 列对子（最后两行阶段）：摆位 A→(size-1,c)、B→(size-1,c+1)、
       空格→(size-2,c)，随后 A 上移、B 左移先后归位 */
    const aTile = cell + 1;
    const bTile = cell + 1 + size;
    const setupA = (size - 1) * size + col;
    const setupB = (size - 1) * size + col + 1;
    const setupEmpty = (size - 2) * size + col;
    const pairHint = pairSequenceHint(board, size, { aTile, bTile, setupA, setupB, setupEmpty });
    if (pairHint) {
      return pairHint;
    }
    const path = bfsPlan(board, size, aTile, bTile, setupA, setupB, setupEmpty, locked) ?? [];
    return makeHintFromTile(board, size, path[0]);
  }

  /* 锁定表全部满足，仅剩 2×2 旋转收尾 */
  return greedyLastSquareHint(board, size);
}

/* 提示入口：3×3 用 IDA* 完整求解（最优解）；
   4×4/5×5 用带预算 IDA*，超预算退化为贪心行列锁定法 */
export function computeHint(board: number[], size: number): HintInfo | null {
  if (isSolved(board)) {
    return null;
  }
  if (size === 3) {
    return idaHint(board, size, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
  }
  return idaHint(board, size, IDA_NODE_BUDGET, IDA_TIME_BUDGET_MS) ?? greedyHint(board, size);
}

/* 秒数 → mm:ss（与静态线 formatTime 一致） */
export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

/* 存档键构造（与静态线 recordKey 一致）：sliding-puzzle-<size>-<field> */
export function recordKey(size: number, field: string): string {
  return `${SLUG}-${size}-${field}`;
}

/* 存档值解析：缺失 / 非数字一律回退 0（0 表示无记录，与静态线 getStorageNumber 一致） */
export function parseStoredNumber(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/* 结算星级：追平或打破个人最佳 3 星，1.5 倍以内 2 星，其余 1 星；
   本局用过提示则封顶降一级（3→2、2→1、1 保底） */
export function starRating(steps: number, bestSteps: number, usedHint: boolean): number {
  let stars = 3;
  if (bestSteps > 0 && steps > bestSteps) {
    stars = steps <= Math.ceil(bestSteps * 1.5) ? 2 : 1;
  }
  return usedHint ? Math.max(1, stars - 1) : stars;
}
