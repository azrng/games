/*
 * 俄罗斯方块纯逻辑层：SRS 旋转与踢墙、7-bag 随机、碰撞检测、消行与计分
 * （T-spin / Back-to-Back / 连击）、锁定延迟与重力推进。
 * 行为逐行对齐静态线 src/tetris/script.js 的 createTetrisCore（可独立测试的引擎分层），
 * 不依赖 React / DOM / canvas；渲染与输入见 useTetris.ts 与 TetrisPage.tsx。
 */

/* ==================== 常量 ==================== */

export const TETRIS_COLS = 10;
export const TETRIS_ROWS = 20; // 可见行数
export const TETRIS_HIDDEN = 2; // 顶部隐藏行（出生区）

export const TETRIS_LOCK_DELAY = 0.5; // 落地后锁定延迟（秒）
export const TETRIS_LOCK_RESETS = 15; // 锁定延迟最多重置次数
export const TETRIS_CLEAR_TIME = 0.22; // 消行闪烁时长（秒）

/* 输入连发与主循环参数（静态版 initTetrisPage 内的同名常量，随逻辑层导出共用） */
export const TETRIS_DAS = 0.17; // 方向键按住后开始连发的延迟（秒）
export const TETRIS_ARR = 0.04; // 方向键连发间隔（秒）
export const TETRIS_SOFT_REPEAT = 0.04; // 软降连发间隔（秒）
export const TETRIS_MAX_DT = 0.05; // 单帧时间上限（秒），防切后台后追帧

/* 各方块出生态坐标（y 向下为正）与旋转矩阵边长；其余旋转态由代码生成 */
const TETRIS_SPAWN: Record<PieceType, { size: number; cells: [number, number][] }> = {
  I: { size: 4, cells: [[0, 1], [1, 1], [2, 1], [3, 1]] },
  O: { size: 4, cells: [[1, 0], [2, 0], [1, 1], [2, 1]] },
  T: { size: 3, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  J: { size: 3, cells: [[0, 0], [0, 1], [1, 1], [2, 1]] },
  L: { size: 3, cells: [[2, 0], [0, 1], [1, 1], [2, 1]] },
  S: { size: 3, cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  Z: { size: 3, cells: [[0, 0], [1, 0], [1, 1], [2, 1]] },
};

/* 预计算 4 个旋转态：顺时针 (x, y) -> (size-1-y, x) */
const buildRotations = (): Record<PieceType, [number, number][][]> => {
  const table = {} as Record<PieceType, [number, number][][]>;
  for (const type of Object.keys(TETRIS_SPAWN) as PieceType[]) {
    const { size, cells } = TETRIS_SPAWN[type];
    const rots: [number, number][][] = [cells];
    for (let r = 1; r < 4; r++) {
      rots.push(rots[r - 1].map(([x, y]) => [size - 1 - y, x] as [number, number]));
    }
    table[type] = rots;
  }
  return table;
};

export const TETRIS_ROTATIONS = buildRotations();

/* SRS 踢墙表（y 向下为正，由标准表翻转 y 得到）。键：起始态>目标态 */
export const TETRIS_KICKS_JLSTZ: Record<string, [number, number][]> = {
  "0>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "1>0": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "1>2": [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  "2>1": [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  "2>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  "3>2": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "3>0": [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  "0>3": [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

export const TETRIS_KICKS_I: Record<string, [number, number][]> = {
  "0>1": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "1>0": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "1>2": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  "2>1": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "2>3": [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  "3>2": [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  "3>0": [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  "0>3": [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

/* Guideline 重力曲线：level 对应的每行下落秒数 */
export function tetrisGravitySeconds(level: number): number {
  return Math.pow(0.8 - (level - 1) * 0.007, level - 1);
}

/* ==================== 类型 ==================== */

export type PieceType = "I" | "O" | "T" | "J" | "L" | "S" | "Z";
export type BoardCell = PieceType | null;
export type TetrisBoard = BoardCell[][];
export type TSpinKind = "full" | "mini";

/* 活动方块：rot 为旋转态 0-3，(x, y) 为旋转矩阵左上角在棋盘上的坐标 */
export interface ActivePiece {
  type: PieceType;
  rot: number;
  x: number;
  y: number;
}

/* 锁定结算：clears 消行数、rows 满行号、tspin 判定、points 本步得分 */
export interface LockResult {
  clears: number;
  rows: number[];
  tspin: TSpinKind | null;
  points: number;
}

/* 引擎可变状态（对齐静态版 core 对象的逐个字段） */
export interface TetrisCore {
  board: TetrisBoard;
  queue: PieceType[]; // 后续方块队列（预告区取前 1）
  active: ActivePiece | null;
  hold: PieceType | null;
  canHold: boolean;
  score: number;
  lines: number;
  level: number;
  combo: number; // 连击计数，-1 表示无连击
  b2b: boolean; // 上一次消行是否为「难消」（Tetris 或 T-spin）
  over: boolean;
  lastLock: LockResult | null; // 锁定后填写的本步结算
  clearingRows: number[] | null; // 消行动画进行中的满行号数组
  clearingT: number;
  lockTimer: number;
  lockResets: number;
  gravityAcc: number; // 重力下落累积器（秒）
  lastAction: "" | "rotate" | "move"; // 供 T-spin 判定
}

/* 引擎接口：除 core 外均为操作方法（行为对齐静态版 createTetrisCore 返回值） */
export interface TetrisGame {
  core: TetrisCore;
  /** 开始新的一局 */
  start(): void;
  /** 水平移动，返回是否成功 */
  tryMove(dx: number): boolean;
  /** 旋转（dir: 1 顺时针 / -1 逆时针），SRS 踢墙，返回是否成功 */
  rotate(dir: number): boolean;
  /** 软降一行：成功时 +1 分，返回是否下移 */
  softDrop(): boolean;
  /** 落点投影 y（ghost 所在行） */
  ghostY(): number;
  /** 硬降：直接落到投影位置并锁定，返回下降格数 */
  hardDrop(): number;
  /** 暂存 / 换回：每块锁定前只能用一次 */
  doHold(): boolean;
  /** T-spin 判定（3 角规则） */
  detectTSpin(): TSpinKind | null;
  /** 锁定当前方块：写入棋盘 → 结算消行/得分 → 进入消行动画或直接发牌 */
  lockPiece(): void;
  /** 推进时间：消行动画 + 重力下落 + 锁定延迟。dt 单位秒 */
  advance(dt: number): void;
}

/* ==================== 引擎工厂 ==================== */

/**
 * 创建一局俄罗斯方块的纯逻辑实例。
 * @param rng 返回 [0,1) 的随机数，测试可注入种子
 */
export function createTetrisCore(rng: () => number = Math.random): TetrisGame {
  const totalRows = TETRIS_ROWS + TETRIS_HIDDEN;
  const board: TetrisBoard = Array.from({ length: totalRows }, () => Array<BoardCell>(TETRIS_COLS).fill(null));
  const bag: PieceType[] = [];
  const queue: PieceType[] = [];

  const core: TetrisCore = {
    board,
    queue,
    active: null,
    hold: null,
    canHold: true,
    score: 0,
    lines: 0,
    level: 1,
    combo: -1,
    b2b: false,
    over: false,
    lastLock: null,
    clearingRows: null,
    clearingT: 0,
    lockTimer: 0,
    lockResets: 0,
    gravityAcc: 0,
    lastAction: "",
  };

  function refillQueue(): void {
    while (queue.length < 5) {
      if (!bag.length) {
        for (const t of ["I", "J", "L", "O", "S", "T", "Z"] as PieceType[]) bag.push(t);
        // 洗牌（Fisher–Yates）
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      queue.push(bag.shift() as PieceType);
    }
  }

  function collides(type: PieceType, rot: number, px: number, py: number): boolean {
    for (const [cx, cy] of TETRIS_ROTATIONS[type][rot]) {
      const x = px + cx;
      const y = py + cy;
      if (x < 0 || x >= TETRIS_COLS || y >= totalRows) return true;
      if (y >= 0 && board[y][x]) return true;
    }
    return false;
  }

  function spawn(type: PieceType): ActivePiece | null {
    const piece: ActivePiece = { type, rot: 0, x: 3, y: 0 };
    if (collides(type, 0, piece.x, piece.y)) {
      core.over = true;
      core.active = piece; // 结束画面仍保留卡死的方块信息
      return null;
    }
    core.active = piece;
    core.lockTimer = 0;
    core.lockResets = 0;
    core.gravityAcc = 0;
    core.lastAction = "";
    return piece;
  }

  function spawnNext(): ActivePiece | null {
    refillQueue();
    const type = queue.shift() as PieceType;
    refillQueue();
    return spawn(type);
  }

  /** 沿用锁定延迟重置规则：仅落地状态下成功操作可重置计时（有次数上限）；
   * 悬空时不消耗重置额度，否则下落途中移动/旋转会白白烧掉 15 次额度 */
  function onSuccessfulMove(): void {
    const a = core.active;
    if (!a || !collides(a.type, a.rot, a.x, a.y + 1)) return; // 未落地
    if (core.lockResets < TETRIS_LOCK_RESETS) {
      core.lockTimer = 0;
      core.lockResets += 1;
    }
  }

  const game: TetrisGame = {
    core,

    start() {
      board.forEach((row) => row.fill(null));
      bag.length = 0;
      queue.length = 0;
      core.active = null;
      core.hold = null;
      core.canHold = true;
      core.score = 0;
      core.lines = 0;
      core.level = 1;
      core.combo = -1;
      core.b2b = false;
      core.over = false;
      core.lastLock = null;
      core.clearingRows = null;
      core.clearingT = 0;
      spawnNext();
    },

    tryMove(dx) {
      const a = core.active;
      if (!a || core.over || core.clearingRows) return false;
      if (!collides(a.type, a.rot, a.x + dx, a.y)) {
        a.x += dx;
        core.lastAction = "move";
        onSuccessfulMove();
        return true;
      }
      return false;
    },

    rotate(dir) {
      const a = core.active;
      if (!a || core.over || core.clearingRows) return false;
      if (a.type === "O") return true; // O 旋转无变化，视为成功
      const from = a.rot;
      const to = (from + (dir === 1 ? 1 : 3)) % 4;
      const table = a.type === "I" ? TETRIS_KICKS_I : TETRIS_KICKS_JLSTZ;
      const kicks = table[`${from}>${to}`];
      for (const [kx, ky] of kicks) {
        if (!collides(a.type, to, a.x + kx, a.y + ky)) {
          a.rot = to;
          a.x += kx;
          a.y += ky;
          core.lastAction = "rotate";
          onSuccessfulMove();
          return true;
        }
      }
      return false;
    },

    softDrop() {
      const a = core.active;
      if (!a || core.over || core.clearingRows) return false;
      if (!collides(a.type, a.rot, a.x, a.y + 1)) {
        a.y += 1;
        core.lastAction = "move";
        core.score += 1;
        core.lockTimer = 0;
        core.gravityAcc = 0;
        return true;
      }
      return false;
    },

    ghostY() {
      const a = core.active;
      if (!a) return -1;
      let y = a.y;
      while (!collides(a.type, a.rot, a.x, y + 1)) y += 1;
      return y;
    },

    hardDrop() {
      const a = core.active;
      if (!a || core.over || core.clearingRows) return 0;
      const target = game.ghostY();
      const dist = target - a.y;
      core.score += dist * 2;
      a.y = target;
      game.lockPiece();
      return dist;
    },

    doHold() {
      const a = core.active;
      if (!a || core.over || core.clearingRows || !core.canHold) return false;
      const prev = core.hold;
      core.hold = a.type;
      core.canHold = false;
      if (prev) spawn(prev);
      else spawnNext();
      return true;
    },

    detectTSpin() {
      const a = core.active;
      if (!a || a.type !== "T" || core.lastAction !== "rotate") return null;
      const occupied = (x: number, y: number): boolean =>
        x < 0 || x >= TETRIS_COLS || y >= totalRows || (y >= 0 && !!board[y][x]);
      // T 中心位于 (x+1, y+1)，四角按 [左上, 右上, 左下, 右下]
      const corners = [occupied(a.x, a.y), occupied(a.x + 2, a.y), occupied(a.x, a.y + 2), occupied(a.x + 2, a.y + 2)];
      const filled = corners.filter(Boolean).length;
      if (filled < 3) return null;
      // 尖端朝向的两个侧角：rot0 朝上取上两角，顺时针依次转
      const tipCorners = [[0, 1], [1, 3], [2, 3], [0, 2]][a.rot];
      const frontBoth = corners[tipCorners[0]] && corners[tipCorners[1]];
      return frontBoth ? "full" : "mini";
    },

    lockPiece() {
      const a = core.active;
      if (!a) return;
      const tspin = game.detectTSpin();
      for (const [cx, cy] of TETRIS_ROTATIONS[a.type][a.rot]) {
        const y = a.y + cy;
        if (y >= 0) board[y][a.x + cx] = a.type;
      }
      core.active = null;
      core.canHold = true; // 新块解锁暂存

      // 满行检测（含隐藏行）
      const rows: number[] = [];
      for (let y = 0; y < totalRows; y++) {
        if (board[y].every(Boolean)) rows.push(y);
      }
      const clears = rows.length;

      // 计分：基础分 × 等级，难消（Tetris / T-spin 消行）吃 Back-to-Back 加成
      let base = 0;
      if (tspin === "full") base = [400, 800, 1200, 1600][clears];
      else if (tspin === "mini") base = [100, 200, 400][clears];
      else base = [0, 100, 300, 500, 800][clears];
      const difficult = clears === 4 || (tspin !== null && clears > 0);
      if (base > 0 && difficult && core.b2b) base *= 1.5;
      core.b2b = clears === 0 ? core.b2b : difficult;
      let points = base * core.level;

      if (clears > 0) {
        core.combo += 1;
        if (core.combo >= 1) points += 50 * core.combo * core.level;
      } else {
        core.combo = -1;
      }
      core.score += points;
      core.lines += clears;
      core.level = 1 + Math.floor(core.lines / 10);

      core.lastLock = { clears, rows, tspin, points };

      if (clears > 0) {
        core.clearingRows = rows;
        core.clearingT = 0;
      } else {
        spawnNext();
      }
    },

    advance(dt) {
      if (core.over) return;
      if (core.clearingRows) {
        core.clearingT += dt;
        if (core.clearingT >= TETRIS_CLEAR_TIME) {
          // 从大到小删行，行号不受前面删行影响
          const rowsDesc = core.clearingRows.slice().sort((x, y) => y - x);
          for (const y of rowsDesc) {
            board.splice(y, 1);
            board.unshift(Array<BoardCell>(TETRIS_COLS).fill(null));
          }
          core.clearingRows = null;
          spawnNext();
        }
        return;
      }
      const a = core.active;
      if (!a) return;

      if (collides(a.type, a.rot, a.x, a.y + 1)) {
        // 已落地：推进锁定延迟，耗尽即锁
        core.lockTimer += dt;
        if (core.lockTimer >= TETRIS_LOCK_DELAY) game.lockPiece();
        return;
      }
      // 悬空：按重力节奏自由下落（独立累积器，与锁定延迟无关）
      core.gravityAcc += dt;
      const gravity = tetrisGravitySeconds(core.level);
      while (core.gravityAcc >= gravity && !collides(a.type, a.rot, a.x, a.y + 1)) {
        core.gravityAcc -= gravity;
        a.y += 1;
        core.lastAction = "move";
      }
      if (collides(a.type, a.rot, a.x, a.y + 1)) core.gravityAcc = 0;
    },
  };

  return game;
}
