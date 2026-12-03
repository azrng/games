/*
 * 打砖块纯逻辑层：关卡布局、球物理步进、胜负与存档数值规则。
 * 行为逐值对齐静态线 src/breakout/script.js（同种子同布局、位移分片防穿透、
 * 挡板反弹角线性映射），与 React / DOM / canvas 解耦，便于 Node 断言。
 */

/* ---------- 存档键：与静态线逐字一致，双线互通 ---------- */
export const BEST_KEY = "breakout-best";
export const UNLOCK_KEY = "breakout-unlocked-level";

/* ---------- 常量配置 ---------- */
export const BASE_SEED = 20261010;
export const TOTAL_LEVELS = 6;
export const INITIAL_LIVES = 3;
export const SCORE_PER_BRICK = 10;

/* 逻辑画布 480×640：全部游戏逻辑基于逻辑坐标，渲染时按容器宽度整体缩放 */
export const BOARD_WIDTH = 480;
export const BOARD_HEIGHT = 640;

/* 砖阵几何：格距 = 砖宽 + 缝隙；10 列砖阵左右各留 12px 边距 */
export const BRICK_WIDTH = 42;
export const BRICK_HEIGHT = 22;
export const BRICK_GAP = 4;
export const BRICK_CELL_W = BRICK_WIDTH + BRICK_GAP;
export const BRICK_CELL_H = BRICK_HEIGHT + BRICK_GAP;
export const GRID_LEFT = 12;
export const GRID_TOP = 64;
export const SLICE_LENGTH = BRICK_HEIGHT / 2; // 分片步进上限取砖厚一半，杜绝高速穿透

export const BALL_RADIUS = 7;
export const PADDLE_WIDTH = 76;
export const PADDLE_HEIGHT = 14;
export const PADDLE_Y = 592; // 挡板顶边 y（逻辑坐标）
export const PADDLE_SPEED = 460; // 方向键控板速度（px/s）

/* 球速：基础值随关卡上浮 6%/关，随存活时间缓增，封顶 560px/s */
export const BASE_SPEED = 320;
export const LEVEL_SPEED_FACTOR = 0.06;
export const SPEED_RAMP = 8; // 每存活 1 秒增加的球速（px/s）
export const MAX_SPEED = 560;

/* ---------- 类型 ---------- */

export interface Velocity {
  vx: number;
  vy: number;
}

export interface BallState extends Velocity {
  x: number;
  y: number;
}

/* 关卡砖阵：bricks[row][col] 为真表示该砖存活 */
export interface Layout {
  rows: number;
  cols: number;
  bricks: boolean[][];
}

export type CollisionAxis = "x" | "y";

/* 一次砖块命中：axis 为本次应反转的速度轴 */
export interface BrickHit {
  row: number;
  col: number;
  axis: CollisionAxis;
}

export interface StepBallInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dt: number;
  paddleX: number;
  paddleWidth?: number;
  bricks: boolean[][];
}

export interface StepBallResult {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bricks: boolean[][];
  brickHit: BrickHit | null;
  paddleHit: boolean;
  bottom: boolean;
}

/* ---------- 种子随机与关卡布局 ---------- */

/* mulberry32 种子随机数，保证同关卡布局可复现 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 关卡种子 = 基础种子 + 关卡号 × 6271 */
export function levelSeed(level: number, seedBase: number = BASE_SEED): number {
  const base = Number.isFinite(seedBase) ? seedBase : BASE_SEED;
  return (base + level * 6271) >>> 0;
}

/* 确定性生成砖阵：行数 min(3+level, 7)、固定 10 列、密度 0.55+level×0.06；
   第 2 行起隔行强制留一条空道，避免砖阵封死出现打不到的死角 */
export function generateLayout(level: number, seedBase: number = BASE_SEED): Layout {
  const rows = Math.min(3 + level, 7);
  const cols = 10;
  const density = 0.55 + level * 0.06;
  const random = mulberry32(levelSeed(level, seedBase));
  const bricks: boolean[][] = [];
  for (let row = 0; row < rows; row += 1) {
    const cells = new Array<boolean>(cols).fill(false);
    /* 奇数行（第 2、4、6 行）按种子随机选一列留空 */
    const laneCol = row >= 1 && row % 2 === 1 ? Math.floor(random() * cols) : -1;
    for (let col = 0; col < cols; col += 1) {
      if (col === laneCol) continue;
      cells[col] = random() < density;
    }
    bricks.push(cells);
  }
  return { rows, cols, bricks };
}

/* ---------- 物理判定 ---------- */

/* 挡板反弹角：offset ∈ [-1,1]（命中点相对挡板中心的偏移比例）→ 出射速度方向角（弧度）。
   采用 canvas 坐标（y 向下）：-90° 为竖直向上；offset 从 -1 到 1 线性映射到 -150°~-30°，
   即出射方向与水平方向的夹角恒在 [30°,150°] 区间内，垂直分量绝对值 ≥ sin(30°) = 0.5，
   天然杜绝水平死循环 */
export function reflectAngle(offset: number): number {
  const clamped = Math.max(-1, Math.min(1, Number(offset) || 0));
  return ((clamped * 60 - 90) * Math.PI) / 180;
}

/* 球（圆）与砖（矩形）相交检测：取砖上离球心最近的点，距离 ≤ 半径即命中 */
export function hitsBrick(x: number, y: number, brickX: number, brickY: number): boolean {
  const nearestX = Math.max(brickX, Math.min(x, brickX + BRICK_WIDTH));
  const nearestY = Math.max(brickY, Math.min(y, brickY + BRICK_HEIGHT));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
}

/* 位移分片推进球：每片位移 ≤ 砖厚一半，高速也不穿透。
   入参不做修改，返回新位置 / 新砖阵与本次碰撞信息：
   - brickHit：axis 按进入前位置判定——进入前球整体在砖左右侧之外 → 横向撞入反 x，否则纵向撞入反 y
   - paddleHit：是否触碰挡板（仅球下行时判定防粘连），命中后按 reflectAngle 出射
   - bottom：球是否落出底边（含半径完全越出） */
export function stepBall(input: StepBallInput): StepBallResult {
  const bricks = input.bricks.map((row) => row.slice());
  const paddleWidth = input.paddleWidth ?? PADDLE_WIDTH;
  const paddleHalf = paddleWidth / 2;
  let x = input.x;
  let y = input.y;
  let vx = input.vx;
  let vy = input.vy;
  const distance = Math.hypot(vx, vy) * input.dt;
  const slices = Math.max(1, Math.ceil(distance / SLICE_LENGTH));
  const stepDt = input.dt / slices;
  let brickHit: BrickHit | null = null;
  let paddleHit = false;
  let bottom = false;

  for (let slice = 0; slice < slices && !bottom; slice += 1) {
    /* prevX 记录本片进入前位置：撞砖轴向判定只依赖水平进入方向（与静态线一致） */
    const prevX = x;
    x += vx * stepDt;
    y += vy * stepDt;

    /* 左右墙与顶墙反弹 */
    if (x - BALL_RADIUS < 0) {
      x = BALL_RADIUS;
      vx = Math.abs(vx);
    } else if (x + BALL_RADIUS > BOARD_WIDTH) {
      x = BOARD_WIDTH - BALL_RADIUS;
      vx = -Math.abs(vx);
    }
    if (y - BALL_RADIUS < 0) {
      y = BALL_RADIUS;
      vy = Math.abs(vy);
    }

    /* 撞砖：本片只处理第一块命中，相邻砖留给后续分片，避免一次反弹多块的方向歧义 */
    const colMin = Math.max(0, Math.floor((x - BALL_RADIUS - GRID_LEFT) / BRICK_CELL_W));
    const colMax = Math.min(
      bricks.length > 0 ? bricks[0].length - 1 : -1,
      Math.floor((x + BALL_RADIUS - GRID_LEFT) / BRICK_CELL_W),
    );
    const rowMin = Math.max(0, Math.floor((y - BALL_RADIUS - GRID_TOP) / BRICK_CELL_H));
    const rowMax = Math.min(bricks.length - 1, Math.floor((y + BALL_RADIUS - GRID_TOP) / BRICK_CELL_H));
    for (let row = rowMin; row <= rowMax && brickHit === null; row += 1) {
      for (let col = colMin; col <= colMax; col += 1) {
        if (!bricks[row] || !bricks[row][col]) continue;
        const brickX = GRID_LEFT + col * BRICK_CELL_W;
        const brickY = GRID_TOP + row * BRICK_CELL_H;
        if (!hitsBrick(x, y, brickX, brickY)) continue;
        bricks[row][col] = false;
        /* 轴判定用进入前位置：进入前在砖左右侧之外 → 横向撞入反 x，否则反 y */
        const enteredFromSide = prevX < brickX - BALL_RADIUS || prevX > brickX + BRICK_WIDTH + BALL_RADIUS;
        if (enteredFromSide) {
          vx = vx > 0 ? -Math.abs(vx) : Math.abs(vx);
          brickHit = { row, col, axis: "x" };
        } else {
          vy = vy > 0 ? -Math.abs(vy) : Math.abs(vy);
          brickHit = { row, col, axis: "y" };
        }
        break;
      }
    }

    /* 挡板：仅球下行时判定；命中后按命中偏移映射出射角，并把球抬回板顶防粘连 */
    if (
      vy > 0 &&
      y + BALL_RADIUS >= PADDLE_Y &&
      y - BALL_RADIUS <= PADDLE_Y + PADDLE_HEIGHT &&
      x >= input.paddleX - paddleHalf - BALL_RADIUS &&
      x <= input.paddleX + paddleHalf + BALL_RADIUS
    ) {
      const angle = reflectAngle((x - input.paddleX) / paddleHalf);
      const speed = Math.hypot(vx, vy);
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
      y = PADDLE_Y - BALL_RADIUS;
      paddleHit = true;
    }

    /* 落底：球整体越出底边 */
    if (y - BALL_RADIUS > BOARD_HEIGHT) {
      bottom = true;
    }
  }

  return { x, y, vx, vy, bricks, brickHit, paddleHit, bottom };
}

/* ---------- 球速派生 ---------- */

/* 本关基础球速：随关卡上浮 6%/关 */
export function baseSpeed(level: number): number {
  return BASE_SPEED * (1 + LEVEL_SPEED_FACTOR * (level - 1));
}

/* 目标球速 = 本关基础速度 + 存活时间缓增，封顶 MAX_SPEED */
export function targetSpeed(level: number, aliveTime: number): number {
  return Math.min(MAX_SPEED, baseSpeed(level) + SPEED_RAMP * aliveTime);
}

/* 按目标速率归一化速度向量（方向不变仅缩放；零向量按 1 兜底防除零） */
export function rampVelocity(vx: number, vy: number, speed: number): Velocity {
  const current = Math.hypot(vx, vy) || 1;
  const factor = speed / current;
  return { vx: vx * factor, vy: vy * factor };
}

/* ---------- 派生计算与流程规则 ---------- */

/* 统计存活砖数 */
export function countBricks(bricks: boolean[][]): number {
  let total = 0;
  for (const row of bricks) {
    for (const cell of row) {
      if (cell) total += 1;
    }
  }
  return total;
}

/* 挡板中心钳制在棋盘内（板宽一半为边距） */
export function clampPaddleCenter(x: number): number {
  const half = PADDLE_WIDTH / 2;
  return Math.max(half, Math.min(BOARD_WIDTH - half, x));
}

/* 球贴板待发：位于挡板中心上方 1px */
export function initialBall(paddleX: number = BOARD_WIDTH / 2): BallState {
  return { x: paddleX, y: PADDLE_Y - BALL_RADIUS - 1, vx: 0, vy: 0 };
}

/* 漏球扣 1 命，钳制到 0 */
export function applyBallLoss(lives: number): number {
  return Math.max(0, lives - 1);
}

/* 每块砖得分 = 基础分 × 当前关卡 */
export function scoreForBrick(level: number): number {
  return SCORE_PER_BRICK * level;
}

/* 破纪录判定：本局总分需高于开局时最高分且大于 0 */
export function isRecordScore(score: number, recordBase: number): boolean {
  return score > recordBase && score > 0;
}

/* 结算种类：末关通关为 win（庆祝结算），其余关卡过关为 clear */
export function resultKindFor(level: number): "win" | "clear" {
  return level >= TOTAL_LEVELS ? "win" : "clear";
}

/* ---------- 存档数值规则（与静态线 read/write 语义一致） ---------- */

/* 解锁进度解析：1 起整数，无存档或坏数据兜底 1 */
export function parsePositiveLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/* 历史最高分解析：无存档或坏数据兜底 0 */
export function parseBestScore(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/* 解锁进度只增不减 */
export function nextUnlocked(current: number, level: number): number {
  return Math.max(current, level);
}

/* 历史最高分只增不减 */
export function nextBest(current: number, score: number): number {
  return Math.max(current, score);
}
