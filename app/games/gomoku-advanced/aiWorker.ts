/*
 * 五子棋 AI Web Worker：静态线 src/gomoku-advanced/ai-worker.js 的 TypeScript 逐行搬迁。
 * 引擎分层与命名承接静态版（config / patterns / shapes、Evaluate / Board、minmax 工厂与
 * VCT / VCF 变体、Zobrist 缓存、LRU Cache），仅按 TS 严格模式收紧类型并禁用 var/==；
 * 除类型注释外不改行为（含静态版保留的边界写法与无用符号，见各处中文说明）。
 *
 * worker 消息协议与静态版逐字一致：
 *   请求 { action, payload }，应答 { action, payload }；
 *   action ∈ start | move | undo | restore | end | hint；
 *   board 类应答 payload = { board, winner, current_player, history, size, score, bestPath, currentDepth }；
 *   hint 应答 payload = { move, score, path }。
 * 由 useGomoku 以 new Worker(new URL("./aiWorker.ts", import.meta.url), { type: "module" }) 加载。
 */

/* ===== config.js ===== */
const config = {
  enableCache: true,
  pointsLimit: 20,
  onlyInLine: false,
  inlineCount: 4,
  inLineDistance: 5,
};

/* ===== shape.js ===== */
const patterns = {
  five: new RegExp("11111"),
  blockfive: new RegExp("211111|111112"),
  four: new RegExp("011110"),
  blockFour: new RegExp("10111|11011|11101|211110|211101|211011|210111|011112|101112|110112|111012"),
  three: new RegExp("011100|011010|010110|001110"),
  blockThree: new RegExp("211100|211010|210110|001112|010112|011012"),
  two: new RegExp("001100|011000|000110|010100|001010"),
};

const shapes = {
  FIVE: 5,
  BLOCK_FIVE: 50,
  FOUR: 4,
  FOUR_FOUR: 44,
  FOUR_THREE: 43,
  THREE_THREE: 33,
  BLOCK_FOUR: 40,
  THREE: 3,
  BLOCK_THREE: 30,
  TWO_TWO: 22,
  TWO: 2,
  NONE: 0,
};

const shapePerformance = {
  five: 0,
  blockFive: 0,
  four: 0,
  blockFour: 0,
  three: 0,
  blockThree: 0,
  two: 0,
  none: 0,
  total: 0,
};

/*
 * 字符串匹配版棋型识别（静态版 getShape 原样保留；当前搜索主链路走 getShapeFast，
 * 本函数在静态版中未被调用，为逐行承接保留并以导出避免 TS noUnusedLocals 报错）。
 */
export const getShape = (board: number[][], x: number, y: number, offsetX: number, offsetY: number, role: number): [number, number, number, number] => {
  const opponent = -role;
  let emptyCount = 0;
  let selfCount = 1;
  let opponentCount = 0;
  let shape = shapes.NONE;

  if (
    board[x + offsetX + 1][y + offsetY + 1] === 0 &&
    board[x - offsetX + 1][y - offsetY + 1] === 0 &&
    board[x + 2 * offsetX + 1][y + 2 * offsetY + 1] === 0 &&
    board[x - 2 * offsetX + 1][y - 2 * offsetY + 1] === 0
  ) {
    return [shapes.NONE, selfCount, opponentCount, emptyCount];
  }

  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const [nx, ny] = [x + i * offsetX + 1, y + i * offsetY + 1];
    // 静态版双条件防越界（padding 棋盘线性索引可能出界）
    const row: number[] | undefined = board[nx];
    const cell: number | undefined = row === undefined ? undefined : row[ny];
    if (cell === undefined) continue;
    const currentRole = cell;
    if (currentRole === 2) {
      opponentCount++;
    } else if (currentRole === role) {
      selfCount++;
    } else if (currentRole === 0) {
      emptyCount++;
    }
  }
  if (selfCount === 2) {
    if (!opponentCount) {
      return [shapes.TWO, selfCount, opponentCount, emptyCount];
    }
    return [shapes.NONE, selfCount, opponentCount, emptyCount];
  }

  emptyCount = 0;
  selfCount = 1;
  opponentCount = 0;
  let resultString = "1";

  for (let i = 1; i <= 5; i++) {
    const [nx, ny] = [x + i * offsetX + 1, y + i * offsetY + 1];
    const currentRole = board[nx][ny];
    if (currentRole === 2) resultString += "2";
    else if (currentRole === 0) resultString += "0";
    else resultString += currentRole === role ? "1" : "2";
    if (currentRole === 2 || currentRole === opponent) {
      opponentCount++;
      break;
    }
    if (currentRole === 0) {
      emptyCount++;
    }
    if (currentRole === role) {
      selfCount++;
    }
  }
  for (let i = 1; i <= 5; i++) {
    const [nx, ny] = [x - i * offsetX + 1, y - i * offsetY + 1];
    const currentRole = board[nx][ny];
    if (currentRole === 2) resultString = "2" + resultString;
    else if (currentRole === 0) resultString = "0" + resultString;
    else resultString = (currentRole === role ? "1" : "2") + resultString;
    if (currentRole === 2 || currentRole === opponent) {
      opponentCount++;
      break;
    }
    if (currentRole === 0) {
      emptyCount++;
    }
    if (currentRole === role) {
      selfCount++;
    }
  }
  if (patterns.five.test(resultString)) {
    shape = shapes.FIVE;
    shapePerformance.five++;
    shapePerformance.total++;
  } else if (patterns.four.test(resultString)) {
    shape = shapes.FOUR;
    shapePerformance.four++;
    shapePerformance.total++;
  } else if (patterns.blockFour.test(resultString)) {
    shape = shapes.BLOCK_FOUR;
    shapePerformance.blockFour++;
    shapePerformance.total++;
  } else if (patterns.three.test(resultString)) {
    shape = shapes.THREE;
    shapePerformance.three++;
    shapePerformance.total++;
  } else if (patterns.blockThree.test(resultString)) {
    shape = shapes.BLOCK_THREE;
    shapePerformance.blockThree++;
    shapePerformance.total++;
  } else if (patterns.two.test(resultString)) {
    shape = shapes.TWO;
    shapePerformance.two++;
    shapePerformance.total++;
  }
  if (selfCount <= 1 || resultString.length < 5) return [shape, selfCount, opponentCount, emptyCount];

  return [shape, selfCount, opponentCount, emptyCount];
};

const countShape = (board: number[][], x: number, y: number, offsetX: number, offsetY: number, role: number) => {
  const opponent = -role;

  let innerEmptyCount = 0;
  let tempEmptyCount = 0;
  let selfCount = 0;
  let totalLength = 0;

  let sideEmptyCount = 0;
  let noEmptySelfCount = 0;
  let OneEmptySelfCount = 0;

  for (let i = 1; i <= 5; i++) {
    const [nx, ny] = [x + i * offsetX + 1, y + i * offsetY + 1];
    const currentRole = board[nx][ny];
    if (currentRole === 2 || currentRole === opponent) {
      break;
    }
    if (currentRole === role) {
      selfCount++;
      sideEmptyCount = 0;
      if (tempEmptyCount) {
        innerEmptyCount += tempEmptyCount;
        tempEmptyCount = 0;
      }
      if (innerEmptyCount === 0) {
        noEmptySelfCount++;
        OneEmptySelfCount++;
      } else if (innerEmptyCount === 1) {
        OneEmptySelfCount++;
      }
    }
    totalLength++;
    if (currentRole === 0) {
      tempEmptyCount++;
      sideEmptyCount++;
    }
    if (sideEmptyCount >= 2) {
      break;
    }
  }
  if (!innerEmptyCount) OneEmptySelfCount = 0;
  return { selfCount, totalLength, noEmptySelfCount, OneEmptySelfCount, innerEmptyCount, sideEmptyCount };
};

/* 快速棋型识别（搜索主链路）：线性游走受 padding 边界哨兵（值 2）保护，先触边先 break */
const getShapeFast = (board: number[][], x: number, y: number, offsetX: number, offsetY: number, role: number): [number, number] => {
  if (
    board[x + offsetX + 1][y + offsetY + 1] === 0 &&
    board[x - offsetX + 1][y - offsetY + 1] === 0 &&
    board[x + 2 * offsetX + 1][y + 2 * offsetY + 1] === 0 &&
    board[x - 2 * offsetX + 1][y - 2 * offsetY + 1] === 0
  ) {
    return [shapes.NONE, 1];
  }

  let selfCount = 1;
  let totalLength = 1;
  let shape = shapes.NONE;

  let leftEmpty = 0;
  let rightEmpty = 0;
  let noEmptySelfCount = 1;
  let OneEmptySelfCount = 1;

  const left = countShape(board, x, y, -offsetX, -offsetY, role);
  const right = countShape(board, x, y, offsetX, offsetY, role);

  selfCount = left.selfCount + right.selfCount + 1;
  totalLength = left.totalLength + right.totalLength + 1;
  noEmptySelfCount = left.noEmptySelfCount + right.noEmptySelfCount + 1;
  OneEmptySelfCount = Math.max(left.OneEmptySelfCount + right.noEmptySelfCount, left.noEmptySelfCount + right.OneEmptySelfCount) + 1;
  rightEmpty = right.sideEmptyCount;
  leftEmpty = left.sideEmptyCount;

  if (totalLength < 5) return [shape, selfCount];
  if (noEmptySelfCount >= 5) {
    if (rightEmpty > 0 && leftEmpty > 0) {
      return [shapes.FIVE, selfCount];
    }
    return [shapes.BLOCK_FIVE, selfCount];
  }
  if (noEmptySelfCount === 4) {
    if ((rightEmpty >= 1 || right.OneEmptySelfCount > right.noEmptySelfCount) && (leftEmpty >= 1 || left.OneEmptySelfCount > left.noEmptySelfCount)) {
      return [shapes.FOUR, selfCount];
    } else if (!(rightEmpty === 0 && leftEmpty === 0)) {
      return [shapes.BLOCK_FOUR, selfCount];
    }
  }
  if (OneEmptySelfCount === 4) {
    return [shapes.BLOCK_FOUR, selfCount];
  }
  if (noEmptySelfCount === 3) {
    if ((rightEmpty >= 2 && leftEmpty >= 1) || (rightEmpty >= 1 && leftEmpty >= 2)) {
      return [shapes.THREE, selfCount];
    }
    return [shapes.BLOCK_THREE, selfCount];
  }
  if (OneEmptySelfCount === 3) {
    if (rightEmpty >= 1 && leftEmpty >= 1) {
      return [shapes.THREE, selfCount];
    }
    return [shapes.BLOCK_THREE, selfCount];
  }
  if ((noEmptySelfCount === 2 || OneEmptySelfCount === 2) && totalLength > 5) {
    shape = shapes.TWO;
  }

  return [shape, selfCount];
};

const isFive = (shape: number): boolean => {
  return shape === shapes.FIVE || shape === shapes.BLOCK_FIVE;
};

const isFourFn = (shape: number): boolean => {
  return shape === shapes.FOUR || shape === shapes.BLOCK_FOUR;
};

const getAllShapesOfPoint = (shapeCache: Record<number, Record<number, number[][]>>, x: number, y: number, role?: number): number[] => {
  const roles = role ? [role] : [1, -1];
  const result: number[] = [];
  for (const r of roles) {
    for (const d of [0, 1, 2, 3]) {
      const shape = shapeCache[r][d][x][y];
      if (shape > 0) {
        result.push(shape);
      }
    }
  }
  return result;
};

/* ===== zobrist.js ===== */
class ZobristCache {
  size: number;
  zobristTable: Record<number, bigint>[][];
  hash: bigint;

  constructor(size: number) {
    this.size = size;
    this.zobristTable = this.initializeZobristTable(size);
    this.hash = BigInt(0);
  }

  initializeZobristTable(size: number): Record<number, bigint>[][] {
    const table: Record<number, bigint>[][] = [];
    for (let i = 0; i < size; i++) {
      table[i] = [];
      for (let j = 0; j < size; j++) {
        table[i][j] = {
          1: BigInt(this.randomBitString(64)),
          [-1]: BigInt(this.randomBitString(64)),
        };
      }
    }
    return table;
  }

  randomBitString(length: number): string {
    let str = "0b";
    for (let i = 0; i < length; i++) {
      str += Math.round(Math.random()).toString();
    }
    return str;
  }

  togglePiece(x: number, y: number, role: number): void {
    this.hash ^= this.zobristTable[x][y][role];
  }

  getHash(): bigint {
    return this.hash;
  }
}

/* ===== cache.js ===== */
class Cache<T> {
  capacity: number;
  cache: bigint[] = [];
  map: Map<bigint, T> = new Map();

  constructor(capacity = 1000000) {
    this.capacity = capacity;
  }

  /* 静态版开关关闭时返回 false，开关恒为 true，这里统一返回 null，语义一致（falsy） */
  get(key: bigint): T | null {
    if (!config.enableCache) return null;
    if (this.map.has(key)) {
      return this.map.get(key) as T;
    }
    return null;
  }

  put(key: bigint, value: T): void {
    if (!config.enableCache) return;
    if (this.cache.length >= this.capacity) {
      const oldestKey = this.cache.shift();
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }

    if (!this.map.has(key)) {
      this.cache.push(key);
    }
    this.map.set(key, value);
  }

  has(key: bigint): boolean {
    if (!config.enableCache) return false;
    return this.map.has(key);
  }
}

/* ===== position.js ===== */
export const position2Coordinate = (position: number, size: number): [number, number] => {
  return [Math.floor(position / size), position % size];
};

const coordinate2Position = (x: number, y: number, size: number): number => {
  return x * size + y;
};

/* 静态版原样保留：Math.abs(y1 - y1) 恒为 0（原实现笔误），逐行承接不改 */
export const isLine = (a: number, b: number, size: number): boolean => {
  const maxDistance = config.inLineDistance;
  const [x1, y1] = position2Coordinate(a, size);
  const [x2, y2] = position2Coordinate(b, size);
  return (
    (x1 === x2 && Math.abs(y1 - y1) < maxDistance) ||
    (y1 === y2 && Math.abs(x1 - x2) < maxDistance) ||
    (Math.abs(x1 - x2) === Math.abs(y1 - y2) && Math.abs(x1 - x2) < maxDistance)
  );
};

/* 静态版未被调用，逐行承接保留并以导出避免 TS noUnusedLocals 报错 */
export const isAllInLine = (p: number, arr: number[], size: number): boolean => {
  for (let i = 0; i < arr.length; i++) {
    if (!isLine(p, arr[i], size)) {
      return false;
    }
  }
  return true;
};

const hasInLine = (p: number, arr: number[], size: number): boolean => {
  for (let i = 0; i < arr.length; i++) {
    if (isLine(p, arr[i], size)) {
      return true;
    }
  }
  return false;
};

/* ===== eval.js ===== */
/* 静态版定义的部分分值常量在搜索链路未被直接引用，逐行承接保留并以导出防 TS noUnusedLocals 报错 */
export const FIVE = 10000000;
export const BLOCK_FIVE = FIVE;
export const FOUR = 100000;
export const FOUR_FOUR = FOUR;
export const FOUR_THREE = FOUR;
export const THREE_THREE = FOUR / 2;
export const BLOCK_FOUR = 1500;
export const THREE = 1000;
export const BLOCK_THREE = 150;
export const TWO_TWO = 200;
export const TWO = 100;
export const BLOCK_TWO = 15;
export const ONE = 10;
export const BLOCK_ONE = 1;

const getRealShapeScore = (shape: number): number => {
  switch (shape) {
    case shapes.FIVE:
      return FOUR;
    case shapes.BLOCK_FIVE:
      return BLOCK_FOUR;
    case shapes.FOUR:
      return THREE;
    case shapes.FOUR_FOUR:
      return THREE;
    case shapes.FOUR_THREE:
      return THREE;
    case shapes.BLOCK_FOUR:
      return BLOCK_THREE;
    case shapes.THREE:
      return TWO;
    case shapes.THREE_THREE:
      return THREE_THREE / 10;
    case shapes.BLOCK_THREE:
      return BLOCK_TWO;
    case shapes.TWO:
      return ONE;
    case shapes.TWO_TWO:
      return TWO_TWO / 10;
    default:
      return 0;
  }
};

const allDirections: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

const direction2index = (ox: number, oy: number): number => {
  if (ox === 0) return 0;
  if (oy === 0) return 1;
  if (ox === oy) return 2;
  if (ox !== oy) return 3;
  return 0; // 不可达：调用方仅传单位方向向量
};

const evalPerformance = {
  updateTime: 0,
  getPointsTime: 0,
};

/* 评估器：padding 棋盘（最外圈值 2 作哨兵）+ 双方棋型缓存 + 增量更新 */
class Evaluate {
  size: number;
  board: number[][];
  blackScores: number[][];
  whiteScores: number[][];
  shapeCache: Record<number, Record<number, number[][]>> = {};
  pointsCache: Record<number, Record<number, Set<number>>> = {};
  history: [number, number][] = [];

  constructor(size = 15) {
    this.size = size;
    this.board = Array.from({ length: size + 2 }, (_, i) =>
      Array.from({ length: size + 2 }, (_, j) => (i === 0 || j === 0 || i === size + 1 || j === size + 1 ? 2 : 0)),
    );
    this.blackScores = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
    this.whiteScores = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
    this.initPoints();
    this.history = [];
  }

  move(x: number, y: number, role: number): void {
    for (const d of [0, 1, 2, 3]) {
      this.shapeCache[role][d][x][y] = 0;
      this.shapeCache[-role][d][x][y] = 0;
    }
    this.blackScores[x][y] = 0;
    this.whiteScores[x][y] = 0;

    this.board[x + 1][y + 1] = role;
    this.updatePoint(x, y);
    this.history.push([coordinate2Position(x, y, this.size), role]);
  }

  undo(x: number, y: number): void {
    this.board[x + 1][y + 1] = 0;
    this.updatePoint(x, y);
    this.history.pop();
  }

  initPoints(): void {
    this.shapeCache = {};
    for (const role of [1, -1]) {
      this.shapeCache[role] = {};
      for (const direction of [0, 1, 2, 3]) {
        this.shapeCache[role][direction] = Array.from({ length: this.size }, () =>
          Array.from({ length: this.size }, () => shapes.NONE),
        );
      }
    }
    this.pointsCache = {};
    for (const role of [1, -1]) {
      this.pointsCache[role] = {};
      for (const shape of Object.values(shapes)) {
        this.pointsCache[role][shape] = new Set();
      }
    }
  }

  getPointsInLine(role: number): Record<number, Set<number>> | false {
    const pointsInLine: Record<number, Set<number>> = {};
    let hasPointsInLine = false;
    for (const shape of Object.values(shapes)) {
      pointsInLine[shape] = new Set();
    }
    const last2Points = this.history.slice(-config.inlineCount).map((entry) => entry[0]);
    const processed: Record<number, number> = {};
    for (const r of [role, -role]) {
      for (const point of last2Points) {
        const [x, y] = position2Coordinate(point, this.size);
        for (const dir of allDirections) {
          for (const sign of [1, -1]) {
            for (let step = 1; step <= config.inLineDistance; step++) {
              const [nx, ny] = [x + sign * step * dir[0], y + sign * step * dir[1]];
              const position = coordinate2Position(nx, ny, this.size);

              if (nx < 0 || nx >= this.size || ny < 0 || ny >= this.size) {
                break;
              }
              if (this.board[nx + 1][ny + 1] !== 0) {
                continue;
              }
              if (processed[position] === r) continue;
              processed[position] = r;
              for (const direction of [0, 1, 2, 3]) {
                const shape = this.shapeCache[r][direction][nx][ny];
                if (shape) {
                  pointsInLine[shape].add(coordinate2Position(nx, ny, this.size));
                  hasPointsInLine = true;
                }
              }
            }
          }
        }
      }
    }
    if (hasPointsInLine) {
      return pointsInLine;
    }
    return false;
  }

  getPoints(role: number, depth: number, vct?: boolean, vcf?: boolean): Record<number, Set<number>> {
    const first = depth % 2 === 0 ? role : -role;
    const start = Date.now();
    if (config.onlyInLine && this.history.length >= config.inlineCount) {
      const pointsInLine = this.getPointsInLine(role);
      if (pointsInLine) {
        evalPerformance.getPointsTime += Date.now() - start;
        return pointsInLine;
      }
    }

    const points: Record<number, Set<number>> = {};
    for (const shape of Object.values(shapes)) {
      points[shape] = new Set();
    }

    const lastPoints = this.history.slice(-4).map((entry) => entry[0]);

    for (const r of [role, -role]) {
      for (let i = 0; i < this.size; i++) {
        for (let j = 0; j < this.size; j++) {
          let fourCount = 0;
          let blockFourCount = 0;
          let threeCount = 0;
          for (const direction of [0, 1, 2, 3]) {
            if (this.board[i + 1][j + 1] !== 0) continue;
            const shape = this.shapeCache[r][direction][i][j];
            if (!shape) continue;
            if (vcf) {
              if (r === first && !isFourFn(shape) && !isFive(shape)) continue;
              if (r === -first && isFive(shape)) continue;
            }
            const point = i * this.size + j;
            if (vct) {
              if (depth % 2 === 0) {
                if (depth === 0 && r !== first) continue;
                if (shape !== shapes.THREE && !isFourFn(shape) && !isFive(shape)) continue;
                if (shape === shapes.THREE && r !== first) continue;
                if (depth === 0 && r !== first) continue;
                if (depth > 0) {
                  if (shape === shapes.THREE && getAllShapesOfPoint(this.shapeCache, i, j, r).length === 1) continue;
                  if (shape === shapes.BLOCK_FOUR && getAllShapesOfPoint(this.shapeCache, i, j, r).length === 1) continue;
                }
              } else {
                if (shape !== shapes.THREE && !isFourFn(shape) && !isFive(shape)) continue;
                if (shape === shapes.THREE && r === -first) continue;
                if (depth > 1) {
                  // 静态版此处漏传 role，逐行承接（role 缺省即按双方统计）
                  if (shape === shapes.BLOCK_FOUR && getAllShapesOfPoint(this.shapeCache, i, j).length === 1) continue;
                  if (shape === shapes.BLOCK_FOUR && !hasInLine(point, lastPoints, this.size)) continue;
                }
              }
            }
            if (vcf) {
              if (!isFourFn(shape) && !isFive(shape)) continue;
            }
            if (depth > 2 && (shape === shapes.TWO || shape === shapes.TWO_TWO || shape === shapes.BLOCK_THREE) && !hasInLine(point, lastPoints, this.size)) continue;
            points[shape].add(point);
            if (shape === shapes.FOUR) fourCount++;
            else if (shape === shapes.BLOCK_FOUR) blockFourCount++;
            else if (shape === shapes.THREE) threeCount++;
            let unionShape: number | undefined = undefined;
            if (fourCount >= 2) {
              unionShape = shapes.FOUR_FOUR;
            } else if (blockFourCount && threeCount) {
              unionShape = shapes.FOUR_THREE;
            } else if (threeCount >= 2) {
              unionShape = shapes.THREE_THREE;
            }
            if (unionShape) {
              points[unionShape].add(point);
            }
          }
        }
      }
    }

    evalPerformance.getPointsTime += Date.now() - start;

    return points;
  }

  updatePoint(x: number, y: number): void {
    const start = Date.now();
    this.updateSinglePoint(x, y, 1);
    this.updateSinglePoint(x, y, -1);

    for (const dir of allDirections) {
      for (const sign of [1, -1]) {
        for (let step = 1; step <= 5; step++) {
          let reachEdge = false;
          for (const role of [1, -1]) {
            const [nx, ny] = [x + sign * step * dir[0] + 1, y + sign * step * dir[1] + 1];
            if (this.board[nx][ny] === 2) {
              reachEdge = true;
              break;
            } else if (this.board[nx][ny] === -role) {
              continue;
            } else if (this.board[nx][ny] === 0) {
              this.updateSinglePoint(nx - 1, ny - 1, role, [sign * dir[0], sign * dir[1]]);
            }
          }
          if (reachEdge) break;
        }
      }
    }
    evalPerformance.updateTime += Date.now() - start;
  }

  /* 静态版入口处返回 undefined，调用方不读返回值，这里统一返回 0 */
  updateSinglePoint(x: number, y: number, role: number, direction?: [number, number]): number {
    if (this.board[x + 1][y + 1] !== 0) return 0;

    this.board[x + 1][y + 1] = role;

    let directions: [number, number][];
    if (direction) {
      directions = [direction];
    } else {
      directions = allDirections;
    }
    const shapeCache = this.shapeCache[role];

    for (const dir of directions) {
      shapeCache[direction2index(dir[0], dir[1])][x][y] = shapes.NONE;
    }

    let score = 0;
    let blockfourCount = 0;
    let threeCount = 0;
    let twoCount = 0;
    for (const intDirection of [0, 1, 2, 3]) {
      const shape = shapeCache[intDirection][x][y];
      if (shape > shapes.NONE) {
        score += getRealShapeScore(shape);
        if (shape === shapes.BLOCK_FOUR) blockfourCount += 1;
        if (shape === shapes.THREE) threeCount += 1;
        if (shape === shapes.TWO) twoCount += 1;
      }
    }
    for (const dir of directions) {
      const intDirection = direction2index(dir[0], dir[1]);
      // 静态版解构出的 selfCount 未被使用，这里不再解构
      const shapeResult = getShapeFast(this.board, x, y, dir[0], dir[1], role);
      let shape = shapeResult[0];
      if (!shape) continue;
      if (shape) {
        shapeCache[intDirection][x][y] = shape;
        if (shape === shapes.BLOCK_FOUR) blockfourCount += 1;
        if (shape === shapes.THREE) threeCount += 1;
        if (shape === shapes.TWO) twoCount += 1;
        if (blockfourCount >= 2) {
          shape = shapes.FOUR_FOUR;
        } else if (blockfourCount && threeCount) {
          shape = shapes.FOUR_THREE;
        } else if (threeCount >= 2) {
          shape = shapes.THREE_THREE;
        } else if (twoCount >= 2) {
          shape = shapes.TWO_TWO;
        }
        score += getRealShapeScore(shape);
      }
    }

    this.board[x + 1][y + 1] = 0;

    if (role === 1) {
      this.blackScores[x][y] = score;
    } else {
      this.whiteScores[x][y] = score;
    }

    return score;
  }

  evaluate(role: number): number {
    let blackScore = 0;
    let whiteScore = 0;
    for (let i = 0; i < this.blackScores.length; i++) {
      for (let j = 0; j < this.blackScores[i].length; j++) {
        blackScore += this.blackScores[i][j];
      }
    }
    for (let i = 0; i < this.whiteScores.length; i++) {
      for (let j = 0; j < this.whiteScores[i].length; j++) {
        whiteScore += this.whiteScores[i][j];
      }
    }
    const score = role === 1 ? blackScore - whiteScore : whiteScore - blackScore;
    return score;
  }

  getMoves(role: number, depth: number, onThree?: boolean, onlyFour?: boolean): number[][] {
    return Array.from(this._getMoves(role, depth, onThree, onlyFour)).map((move) => [Math.floor(move / this.size), move % this.size]);
  }

  _getMoves(role: number, depth: number, onlyThree?: boolean, onlyFour?: boolean): Set<number> {
    const points = this.getPoints(role, depth, onlyThree, onlyFour);
    const fives = points[shapes.FIVE];
    const blockFives = points[shapes.BLOCK_FIVE];
    if (fives?.size || blockFives?.size) return new Set([...fives, ...blockFives]);
    const fours = points[shapes.FOUR];
    const blockfours = points[shapes.BLOCK_FOUR];
    if (onlyFour || fours?.size) {
      return new Set([...fours, ...blockfours]);
    }
    const four_fours = points[shapes.FOUR_FOUR];
    if (four_fours.size) return new Set([...four_fours, ...blockfours]);

    const threes = points[shapes.THREE];
    const four_threes = points[shapes.FOUR_THREE];
    if (four_threes?.size) return new Set([...four_threes, ...blockfours, ...threes]);
    const three_threes = points[shapes.THREE_THREE];
    if (three_threes?.size) return new Set([...three_threes, ...blockfours, ...threes]);

    if (onlyThree) return new Set([...blockfours, ...threes]);

    const blockthrees = points[shapes.BLOCK_THREE];
    const two_twos = points[shapes.TWO_TWO];
    const twos = points[shapes.TWO];
    const res = new Set([...blockfours, ...threes, ...blockthrees, ...two_twos, ...twos].slice(0, config.pointsLimit));
    return res;
  }

  display(): void {
    let result = "";
    for (let i = 1; i < this.size + 1; i++) {
      for (let j = 1; j < this.size + 1; j++) {
        switch (this.board[i][j]) {
          case 1:
            result += "O ";
            break;
          case -1:
            result += "X ";
            break;
          default:
            result += "- ";
            break;
        }
      }
      result += "\n";
    }
    console.log(result);
  }
}

/* ===== board.js ===== */
interface ValuableMovesEntry {
  role: number;
  moves: number[][];
  depth: number;
  onlyThree: boolean;
  onlyFour: boolean;
}

interface EvaluateCacheEntry {
  role: number;
  score: number;
}

class Board {
  size: number;
  board: number[][];
  firstRole: number;
  role: number;
  history: { i: number; j: number; role: number }[];
  zobrist: ZobristCache;
  winnerCache: Cache<number>;
  gameoverCache: Cache<boolean>;
  evaluateCache: Cache<EvaluateCacheEntry>;
  valuableMovesCache: Cache<ValuableMovesEntry>;
  evaluateTime: number;
  evaluator: Evaluate;

  constructor(size = 15, firstRole = 1) {
    this.size = size;
    this.board = Array.from({ length: this.size }, () => Array.from({ length: this.size }, () => 0));
    this.firstRole = firstRole;
    this.role = firstRole;
    this.history = [];
    this.zobrist = new ZobristCache(this.size);
    this.winnerCache = new Cache<number>();
    this.gameoverCache = new Cache<boolean>();
    this.evaluateCache = new Cache<EvaluateCacheEntry>();
    this.valuableMovesCache = new Cache<ValuableMovesEntry>();
    this.evaluateTime = 0;
    this.evaluator = new Evaluate(this.size);
  }

  isGameOver(): boolean {
    const hash = this.hash();
    const cached = this.gameoverCache.get(hash);
    if (cached) {
      return cached;
    }
    if (this.getWinner() !== 0) {
      this.gameoverCache.put(hash, true);
      return true;
    }
    for (let i = 0; i < this.size; i++) {
      for (let j = 0; j < this.size; j++) {
        if (this.board[i][j] === 0) {
          this.gameoverCache.put(hash, false);
          return false;
        }
      }
    }
    this.gameoverCache.put(hash, true);
    return true;
  }

  getWinner(): number {
    const hash = this.hash();
    const cached = this.winnerCache.get(hash);
    if (cached) {
      return cached;
    }
    const directions: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (let i = 0; i < this.size; i++) {
      for (let j = 0; j < this.size; j++) {
        if (this.board[i][j] === 0) continue;
        for (const direction of directions) {
          let count = 0;
          while (
            i + direction[0] * count >= 0 &&
            i + direction[0] * count < this.size &&
            j + direction[1] * count >= 0 &&
            j + direction[1] * count < this.size &&
            this.board[i + direction[0] * count][j + direction[1] * count] === this.board[i][j]
          ) {
            count++;
          }
          if (count >= 5) {
            this.winnerCache.put(hash, this.board[i][j]);
            return this.board[i][j];
          }
        }
      }
    }
    this.winnerCache.put(hash, 0);
    return 0;
  }

  getValidMoves(): number[][] {
    const moves: number[][] = [];
    for (let i = 0; i < this.size; i++) {
      for (let j = 0; j < this.size; j++) {
        if (this.board[i][j] === 0) {
          moves.push([i, j]);
        }
      }
    }
    return moves;
  }

  put(i: number, j: number, role?: number): boolean {
    if (role === undefined) {
      role = this.role;
    }
    if (isNaN(i) || isNaN(j)) {
      console.log("Invalid move Not Number!", i, j);
      return false;
    }
    if (this.board[i][j] !== 0) {
      console.log("Invalid move!", i, j);
      return false;
    }
    this.board[i][j] = role;
    this.history.push({ i, j, role });
    this.zobrist.togglePiece(i, j, role);
    this.evaluator.move(i, j, role);
    this.role *= -1;
    return true;
  }

  undo(): boolean {
    if (this.history.length === 0) {
      console.log("No moves to undo!");
      return false;
    }

    const lastMove = this.history.pop();
    if (!lastMove) return false;
    this.board[lastMove.i][lastMove.j] = 0;
    this.role = lastMove.role;
    this.zobrist.togglePiece(lastMove.i, lastMove.j, lastMove.role);
    this.evaluator.undo(lastMove.i, lastMove.j);
    return true;
  }

  position2coordinate(position: number): [number, number] {
    const row = Math.floor(position / this.size);
    const col = position % this.size;
    return [row, col];
  }

  coordinate2position(coordinate: [number, number]): number {
    return coordinate[0] * this.size + coordinate[1];
  }

  getValuableMoves(role: number, depth = 0, onlyThree = false, onlyFour = false): number[][] {
    const hash = this.hash();
    const prev = this.valuableMovesCache.get(hash);
    if (prev && prev.role === role && prev.depth === depth && prev.onlyThree === onlyThree && prev.onlyFour === onlyFour) {
      return prev.moves;
    }
    const moves = this.evaluator.getMoves(role, depth, onlyThree, onlyFour);
    if (!onlyThree && !onlyFour) {
      const center = Math.floor(this.size / 2);
      if (this.board[center][center] === 0) moves.push([center, center]);
    }
    this.valuableMovesCache.put(hash, {
      role,
      moves,
      depth,
      onlyThree,
      onlyFour,
    });
    return moves;
  }

  display(extraPoints?: number[][]): string {
    if (!extraPoints) extraPoints = [];
    const extraPosition = extraPoints.map((point) => this.coordinate2position([point[0], point[1]]));
    let result = "";
    for (let i = 0; i < this.size; i++) {
      for (let j = 0; j < this.size; j++) {
        const position = this.coordinate2position([i, j]);
        if (extraPosition.includes(position)) {
          result += "? ";
          continue;
        }
        switch (this.board[i][j]) {
          case 1:
            result += "O ";
            break;
          case -1:
            result += "X ";
            break;
          default:
            result += "- ";
            break;
        }
      }
      result += "\n";
    }
    return result;
  }

  hash(): bigint {
    return this.zobrist.getHash();
  }

  evaluate(role: number): number {
    const hash = this.hash();
    const prev = this.evaluateCache.get(hash);
    if (prev) {
      if (prev.role === role) {
        return prev.score;
      }
    }
    const winner = this.getWinner();
    let score = 0;
    if (winner !== 0) {
      score = FIVE * winner * role;
    } else {
      score = this.evaluator.evaluate(role);
    }
    this.evaluateCache.put(hash, { role, score });
    return score;
  }

  reverse(): Board {
    const newBoard = new Board(this.size, -this.firstRole);
    for (let i = 0; i < this.history.length; i++) {
      const entry = this.history[i];
      const x = entry.i;
      const y = entry.j;
      const role = entry.role;
      newBoard.put(x, y, -role);
    }
    return newBoard;
  }

  toString(): string {
    return this.board.map((row) => row.join("")).join("");
  }
}

/* ===== minmax.js ===== */
const cacheHits = {
  search: 0,
  total: 0,
  hit: 0,
};

const onlyThreeThreshold = 6;

interface MinmaxCacheEntry {
  depth: number;
  value: number;
  move: number[] | null;
  role: number;
  path: number[][];
  onlyThree: boolean;
  onlyFour: boolean;
}

const minmaxCache = new Cache<MinmaxCacheEntry>();

/* 搜索结果：[分值, 最佳落点, 最佳路径]（静态版数组返回形状） */
type AiSearchResult = [number, number[] | null, number[][]];

const factory = (onlyThree: boolean, onlyFour: boolean) => {
  const MAX = 1000000000;

  const helper = (
    board: Board,
    role: number,
    depth: number,
    cDepth = 0,
    path: number[][] = [],
    alpha = -MAX,
    beta = MAX,
  ): AiSearchResult => {
    cacheHits.search++;
    if (cDepth >= depth || board.isGameOver()) {
      return [board.evaluate(role), null, path.slice()];
    }
    const hash = board.hash();
    const prev = minmaxCache.get(hash);
    if (prev && prev.role === role) {
      if ((Math.abs(prev.value) >= FIVE || prev.depth >= depth - cDepth) && prev.onlyThree === onlyThree && prev.onlyFour === onlyFour) {
        cacheHits.hit++;
        return [prev.value, prev.move, path.concat(prev.path)];
      }
    }
    let value = -MAX;
    let move: number[] | null = null;
    let bestPath = path.slice();
    let bestDepth = 0;
    const points = board.getValuableMoves(role, cDepth, onlyThree || cDepth > onlyThreeThreshold, onlyFour);
    if (!points.length) {
      return [board.evaluate(role), null, path.slice()];
    }
    for (let d = cDepth + 1; d <= depth; d += 1) {
      if (d % 2 !== 0) continue;
      let breakAll = false;
      for (let i = 0; i < points.length; i++) {
        const point = points[i];
        board.put(point[0], point[1], role);
        const newPath = path.concat([point]);
        const result = helper(board, -role, d, cDepth + 1, newPath, -beta, -alpha);
        const currentValue = -result[0];
        const currentPath = result[2];
        board.undo();
        if (currentValue >= FIVE || d === depth) {
          if (
            (currentValue > value) ||
            (currentValue <= -FIVE && value <= -FIVE && currentPath.length > bestDepth)
          ) {
            value = currentValue;
            move = point;
            bestPath = currentPath;
            bestDepth = currentPath.length;
          }
        }
        alpha = Math.max(alpha, value);
        if (alpha >= FIVE) {
          breakAll = true;
          break;
        }
        if (alpha >= beta) {
          break;
        }
      }
      if (breakAll) {
        break;
      }
    }
    if ((cDepth < onlyThreeThreshold || onlyThree || onlyFour) && (!prev || prev.depth < depth - cDepth)) {
      cacheHits.total += 1;
      minmaxCache.put(hash, {
        depth: depth - cDepth,
        value,
        move,
        role,
        path: bestPath.slice(cDepth),
        onlyThree,
        onlyFour,
      });
    }
    return [value, move, bestPath];
  };
  return helper;
};

/* 静态版三个搜索变体：_minmax / vct / vcf（vcf 在静态版中未被调用，逐行承接保留并以导出防报错） */
export const minmaxSearch = factory(false, false);
export const vct = factory(true, false);
export const vcf = factory(false, true);

function minmax(board: Board, role: number, depth = 4, enableVCT = true): AiSearchResult {
  if (enableVCT) {
    const vctDepth = depth + 8;
    let result = vct(board, role, vctDepth);
    const value = result[0];
    const move = result[1];
    const bestPath = result[2];
    if (value >= FIVE) {
      return [value, move, bestPath];
    }
    result = minmaxSearch(board, role, depth);
    const value2nd = result[0];
    const move2nd = result[1];
    const bestPath2nd = result[2];
    // 静态版同款假设：搜索深度 >= 2 时必有落点（move 为 null 属不可能分支）
    board.put(move2nd![0], move2nd![1], role);
    const result2 = vct(board.reverse(), role, vctDepth);
    const value2 = result2[0];
    const move2 = result2[1];
    const bestPath2 = result2[2];
    board.undo();
    if (value2nd < FIVE && value2 === FIVE && bestPath2.length > bestPath.length) {
      const result3 = vct(board.reverse(), role, vctDepth);
      const bestPath3 = result3[2];
      if (bestPath2.length <= bestPath3.length) {
        return [value2nd, move2, bestPath2];
      }
    }
    return [value2nd, move2nd, bestPath2nd];
  }
  return minmaxSearch(board, role, depth);
}

/* ===== worker handler ===== */

/* —— worker 消息协议（与静态版逐字一致） —— */
export interface GomokuMoveEntry {
  i: number;
  j: number;
  role: number;
}

/* board 类应答 payload */
export interface WorkerBoardData {
  board: number[][];
  winner: number;
  current_player: number;
  history: GomokuMoveEntry[];
  size: number;
  score: number;
  bestPath: number[][];
  currentDepth?: number;
}

/* hint 应答 payload */
export interface WorkerHintData {
  move: number[] | null;
  score: number;
  path: number[][];
}

export type WorkerResponsePayload = WorkerBoardData | WorkerHintData | null;

/* 主线程 → worker 请求（静态版 switch 各分支的 payload 形状） */
export type WorkerRequest =
  | { action: "start"; payload: { board_size: number; aiFirst: boolean; depth: number } }
  | { action: "move"; payload: { position: number[]; depth: number } }
  | { action: "undo"; payload?: undefined }
  | { action: "restore"; payload: { size: number; history: GomokuMoveEntry[] } }
  | { action: "end"; payload?: undefined }
  | { action: "hint"; payload: { depth: number } };

/* worker 全局作用域：模块内声明遮蔽 lib.dom 的全局 self，仅声明用到的成员 */
declare const self: {
  onmessage: ((event: { data: WorkerRequest }) => void) | null;
  postMessage: (message: { action: string; payload: WorkerResponsePayload }) => void;
};

const board_size = 15;
let board = new Board(board_size);
let aiScore = 0;
let bestPath: number[][] = [];
let currentDepth: number | undefined = 0;

function getBoardData(): WorkerBoardData {
  return {
    board: JSON.parse(JSON.stringify(board.board)),
    winner: board.getWinner(),
    current_player: board.role,
    history: JSON.parse(JSON.stringify(board.history)),
    size: board.size,
    score: aiScore,
    bestPath,
    currentDepth,
  };
}

self.onmessage = function (event: { data: WorkerRequest }) {
  const message = event.data;
  let res: WorkerResponsePayload = null;
  switch (message.action) {
    case "start":
      res = startFn(message.payload.board_size, message.payload.aiFirst, message.payload.depth);
      break;
    case "move":
      res = moveFn(message.payload.position, message.payload.depth);
      break;
    case "undo":
      res = undoFn();
      break;
    case "restore":
      res = restoreFn(message.payload.size, message.payload.history);
      break;
    case "end":
      res = endFn();
      break;
    case "hint":
      res = hintFn(message.payload.depth);
      break;
    default:
      break;
  }
  self.postMessage({
    action: message.action,
    payload: res,
  });
};

function startFn(size: number, aiFirst: boolean, depth: number): WorkerBoardData {
  board = new Board(size);
  aiScore = 0;
  bestPath = [];
  currentDepth = 0;
  try {
    if (aiFirst) {
      const res = minmax(board, board.role, depth);
      const move = res[1];
      aiScore = res[0];
      bestPath = res[2];
      // 静态版读取 res[3]（不存在，恒 undefined），保留同款赋值
      currentDepth = (res as unknown[])[3] as number | undefined;
      board.put(move![0], move![1]);
    }
  } catch (e) {
    console.log(e);
  }
  return getBoardData();
}

function moveFn(position: number[], depth: number): WorkerBoardData {
  try {
    board.put(position[0], position[1]);
  } catch (e) {
    console.log(e);
  }
  if (!board.isGameOver()) {
    const res = minmax(board, board.role, depth);
    const move = res[1];
    aiScore = res[0];
    bestPath = res[2];
    // 静态版读取 res[3]（不存在，恒 undefined），保留同款赋值
    currentDepth = (res as unknown[])[3] as number | undefined;
    board.put(move![0], move![1]);
  }
  return getBoardData();
}

function undoFn(): WorkerBoardData {
  board.undo();
  board.undo();
  return getBoardData();
}

// 从主线程存档恢复对局：重放全部落子历史，
// zobrist 哈希与评估器缓存随 put() 一并重建。
function restoreFn(size: number, history: GomokuMoveEntry[]): WorkerBoardData {
  board = new Board(size);
  aiScore = 0;
  bestPath = [];
  currentDepth = 0;
  try {
    for (let i = 0; i < history.length; i++) {
      const entry = history[i];
      board.put(entry.i, entry.j, entry.role);
    }
  } catch (e) {
    console.log(e);
  }
  return getBoardData();
}

function endFn(): WorkerBoardData {
  return getBoardData();
}

function hintFn(depth: number): WorkerHintData {
  const role = board.role;
  const res = minmax(board, role, depth);
  return {
    move: res[1],
    score: res[0],
    path: res[2],
  };
}
