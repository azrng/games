/*
 * 七巧板纯逻辑层：板块定义 / 12 关剪影数据（程序精确覆盖搜索产物，原样搬迁）/
 * 多边形几何（鞋带面积 / 射线法含点 / 质心 / 采样覆盖判定）/ 托盘种子洗牌（mulberry32）/
 * 存档键与读写策略（依赖注入式读写函数，便于 Node 断言真实实现）。
 * 行为对齐静态线 src/tangram/script.js，与 DOM/React 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言（不使用 enum / namespace 等不可擦除语法）。
 */

/* 板块 / 槽位类型：L 大三角、M 中三角、S 小三角、Q 正方、P 平行四边形 */
export type PieceType = "L" | "M" | "S" | "Q" | "P";

/* 二维坐标点（关卡坐标系为真实尺寸的 2 倍刻度） */
export type Point = [number, number];

/* 板块 / 槽位定义：类型 + 多边形顶点（按绘制顺序） */
export interface PieceDef {
  t: PieceType;
  pts: Point[];
}

/* 单关剪影数据：拼板宽高（2 倍刻度）/ 提示模式 / 期望采样数 / 七个槽位 */
export interface TangramLevel {
  name: string;
  w: number;
  h: number;
  /* 0 按颜色拼、1 按灰影拼、2 纯剪影挑战 */
  hint: number;
  samples: number;
  slots: PieceDef[];
}

export const SLUG = "tangram";
/* 存档键：双线互通，与静态线逐字一致，禁改 */
export const UNLOCKED_KEY = "tangram-unlocked-level";
export const STARS_KEY_PREFIX = "tangram-stars-";

/* 板块类型色：同类型板块与槽位共用一色，配色提示不会误导（两大三角可互换） */
export const TYPE_COLORS: Record<PieceType, string> = {
  L: "#ff8a5c",
  M: "#58b368",
  S: "#4da3ff",
  Q: "#b56cd9",
  P: "#f5c93f",
};

/* 板块类型中文名（托盘按钮 aria-label 用） */
export const TYPE_NAMES: Record<PieceType, string> = {
  L: "大三角",
  M: "中三角",
  S: "小三角",
  Q: "正方",
  P: "平行四边形",
};

/* 三种提示模式的常态提示前缀文案 */
export const HINT_MODE_TEXT = ["按颜色拼", "按灰影拼", "纯剪影挑战"];

/* 玩法提示文案：与静态线 index.html 挂载 game-tip.js 的 data-text 逐字一致 */
export const HOWTO_TIP_TEXT =
  "先在下方托盘点选一块板，再点拼板上的对应位置放入；形状不对会抖一抖提醒，拼满剪影就过关。";

/* 托盘用的七块标准形态（坐标为关卡坐标系的 2 倍刻度，面积：L16/M8/S4/Q8/P8） */
export const PIECE_DEFS: PieceDef[] = [
  { t: "L", pts: [[0, 0], [8, 0], [4, 4]] },
  { t: "L", pts: [[0, 0], [8, 0], [4, 4]] },
  { t: "M", pts: [[0, 0], [4, 0], [0, 4]] },
  { t: "S", pts: [[0, 0], [4, 0], [2, 2]] },
  { t: "S", pts: [[0, 0], [4, 0], [2, 2]] },
  { t: "Q", pts: [[2, 0], [4, 2], [2, 4], [0, 2]] },
  { t: "P", pts: [[0, 2], [2, 0], [6, 0], [4, 2]] },
];

/* 12 关剪影数据：由精确覆盖搜索生成并经采样校验的合法七块拼法（坐标为 2 倍刻度） */
export const LEVELS: TangramLevel[] = [
  {name:"正方形",w:8,h:8,hint:0,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[0,0],[0,8],[4,4]]},{"t":"M","pts":[[8,8],[8,4],[4,8]]},{"t":"Q","pts":[[6,6],[4,4],[2,6],[4,8]]},{"t":"P","pts":[[6,6],[8,4],[8,0],[6,2]]},{"t":"S","pts":[[4,8],[2,6],[0,8]]},{"t":"S","pts":[[6,2],[4,4],[6,6]]}]},
  {name:"大三角形",w:16,h:8,hint:0,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[8,8],[12,4]]},{"t":"Q","pts":[[8,4],[6,2],[4,4],[6,6]]},{"t":"P","pts":[[6,2],[8,4],[12,4],[10,2]]},{"t":"S","pts":[[10,2],[8,0],[6,2]]},{"t":"S","pts":[[8,4],[6,6],[8,8]]}]},
  {name:"正方形",w:8,h:8,hint:0,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[0,0],[0,8],[4,4]]},{"t":"M","pts":[[8,8],[8,4],[4,8]]},{"t":"Q","pts":[[8,4],[6,2],[4,4],[6,6]]},{"t":"P","pts":[[6,6],[4,8],[0,8],[2,6]]},{"t":"S","pts":[[6,6],[4,4],[2,6]]},{"t":"S","pts":[[8,0],[6,2],[8,4]]}]},
  {name:"大三角形",w:16,h:8,hint:0,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[8,8],[12,4]]},{"t":"Q","pts":[[10,2],[8,0],[6,2],[8,4]]},{"t":"P","pts":[[6,2],[8,4],[8,8],[6,6]]},{"t":"S","pts":[[12,4],[10,2],[8,4]]},{"t":"S","pts":[[6,2],[4,4],[6,6]]}]},
  {name:"大三角形",w:16,h:8,hint:1,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[12,4],[8,0]]},{"t":"Q","pts":[[8,4],[6,2],[4,4],[6,6]]},{"t":"P","pts":[[12,4],[10,6],[6,6],[8,4]]},{"t":"S","pts":[[8,0],[6,2],[8,4]]},{"t":"S","pts":[[6,6],[8,8],[10,6]]}]},
  {name:"正方形",w:8,h:8,hint:1,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[8,8],[8,0],[4,4]]},{"t":"M","pts":[[0,8],[4,8],[0,4]]},{"t":"Q","pts":[[4,4],[2,2],[0,4],[2,6]]},{"t":"P","pts":[[2,6],[4,8],[8,8],[6,6]]},{"t":"S","pts":[[0,4],[2,2],[0,0]]},{"t":"S","pts":[[6,6],[4,4],[2,6]]}]},
  {name:"大三角形",w:16,h:8,hint:1,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[12,4],[8,0]]},{"t":"Q","pts":[[10,6],[8,4],[6,6],[8,8]]},{"t":"P","pts":[[6,6],[8,4],[8,0],[6,2]]},{"t":"S","pts":[[6,2],[4,4],[6,6]]},{"t":"S","pts":[[8,4],[10,6],[12,4]]}]},
  {name:"正方形",w:8,h:8,hint:1,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[8,8],[8,0],[4,4]]},{"t":"M","pts":[[0,8],[4,8],[0,4]]},{"t":"Q","pts":[[6,6],[4,4],[2,6],[4,8]]},{"t":"P","pts":[[0,0],[2,2],[2,6],[0,4]]},{"t":"S","pts":[[2,6],[4,4],[2,2]]},{"t":"S","pts":[[8,8],[6,6],[4,8]]}]},
  {name:"大三角形",w:16,h:8,hint:2,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[8,0],[4,4]]},{"t":"Q","pts":[[10,6],[8,4],[6,6],[8,8]]},{"t":"P","pts":[[8,0],[10,2],[10,6],[8,4]]},{"t":"S","pts":[[10,6],[12,4],[10,2]]},{"t":"S","pts":[[4,4],[6,6],[8,4]]}]},
  {name:"正方形",w:8,h:8,hint:2,samples:64,slots:[{"t":"L","pts":[[0,0],[0,8],[4,4]]},{"t":"L","pts":[[0,8],[8,8],[4,4]]},{"t":"M","pts":[[8,0],[4,0],[8,4]]},{"t":"Q","pts":[[6,2],[4,0],[2,2],[4,4]]},{"t":"P","pts":[[6,2],[8,4],[8,8],[6,6]]},{"t":"S","pts":[[6,2],[4,4],[6,6]]},{"t":"S","pts":[[0,0],[2,2],[4,0]]}]},
  {name:"大三角形",w:16,h:8,hint:2,samples:64,slots:[{"t":"L","pts":[[8,0],[0,0],[4,4]]},{"t":"L","pts":[[16,0],[8,0],[12,4]]},{"t":"M","pts":[[8,4],[8,0],[4,4]]},{"t":"Q","pts":[[12,4],[10,2],[8,4],[10,6]]},{"t":"P","pts":[[4,4],[6,6],[10,6],[8,4]]},{"t":"S","pts":[[8,4],[10,2],[8,0]]},{"t":"S","pts":[[6,6],[8,8],[10,6]]}]},
  {name:"正方形",w:8,h:8,hint:2,samples:64,slots:[{"t":"L","pts":[[0,0],[0,8],[4,4]]},{"t":"L","pts":[[0,8],[8,8],[4,4]]},{"t":"M","pts":[[8,0],[4,0],[8,4]]},{"t":"Q","pts":[[8,4],[6,2],[4,4],[6,6]]},{"t":"P","pts":[[0,0],[2,2],[6,2],[4,0]]},{"t":"S","pts":[[8,4],[6,6],[8,8]]},{"t":"S","pts":[[2,2],[4,4],[6,2]]}]},
];

export const TOTAL_LEVELS = LEVELS.length;

/* 关卡号兜底：越界收敛到 [1, 关卡总数]（与静态线 startLevel 的夹取一致） */
export function clampLevel(level: number): number {
  return Math.min(Math.max(level, 1), TOTAL_LEVELS);
}

/* 关卡数据查找：1 起算，越界夹取（与静态线 levelData 一致） */
export function levelData(level: number): TangramLevel {
  return LEVELS[clampLevel(level) - 1];
}

/* 类型匹配：同型即可互填（两大三角、两小三角各自可互换） */
export function matchPiece(slotType: PieceType, pieceType: PieceType): boolean {
  return slotType === pieceType;
}

/* 鞋带公式面积（关卡坐标系为真实尺寸的 2 倍刻度，面积是真值的 4 倍） */
export function polygonArea(pts: Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/* 射线法含点判定（采样口径避开多边形边界，边界上的浮点抖动不影响校验结论） */
export function pointInPolygon(x: number, y: number, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/* 槽位质心：顶点平均值（纯剪影模式最近槽位判定的距离锚点，与静态线一致） */
export function slotCentroid(slot: PieceDef): Point {
  const pts = slot.pts;
  let x = 0;
  let y = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
  }
  return [x / pts.length, y / pts.length];
}

/*
 * 采样覆盖统计：步长 1、偏移 (0.37, 0.61)，统计每个采样点被几个槽位覆盖。
 * 与静态线 smoke.test.js 的 sampleCoverage 同口径：single 应等于 samples、multi 应为 0
 * （七块精确覆盖、互不重叠），供关卡数据完整性断言使用。
 */
export function sampleCoverage(level: TangramLevel): { single: number; multi: number } {
  let single = 0;
  let multi = 0;
  for (let i = 0; i < level.w; i += 1) {
    for (let j = 0; j < level.h; j += 1) {
      const x = i + 0.37;
      const y = j + 0.61;
      let hits = 0;
      for (const slot of level.slots) {
        if (pointInPolygon(x, y, slot.pts)) hits += 1;
      }
      if (hits === 1) single += 1;
      if (hits >= 2) multi += 1;
    }
  }
  return { single, multi };
}

/* mulberry32 种子随机，保证托盘顺序同种子可复现（与静态线逐运算一致） */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function random(): number {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 纯剪影模式：点击处取最近的未填槽位（质心欧氏距离，未填时返回 -1） */
export function placeAtNearest(level: number, filledIndexes: number[], x: number, y: number): number {
  const data = levelData(level);
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < data.slots.length; i += 1) {
    if (filledIndexes.indexOf(i) !== -1) continue;
    const c = slotCentroid(data.slots[i]);
    const dist = (c[0] - x) * (c[0] - x) + (c[1] - y) * (c[1] - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/* 托盘顺序：七块下标的标准洗牌（Fisher-Yates，从尾向头交换），同种子可复现 */
export function shuffleTray(seed: number): number[] {
  const order = [0, 1, 2, 3, 4, 5, 6];
  const random = createSeededRandom(seed);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}

/* 零失败设计：拼错只做形状反馈，不计失误；通关即三星 */
export function starRating(): number {
  return 3;
}

/* 星级展示串：★×n + ☆×(3-n) */
export function starsText(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}

/* ===== 存档读写策略（读写函数注入式，hook 绑定 @/lib/storage 的 safeGet/safeSet） ===== */

/* 存档读写函数签名：与 @/lib/storage 的 safeGet / safeSet 一致 */
export type StorageRead = (key: string) => string | null;
export type StorageWrite = (key: string, value: string) => void;

/* 星级存档键：tangram-stars-<关卡号> */
export function starKey(level: number): string {
  return `${STARS_KEY_PREFIX}${level}`;
}

/* 解锁进度解析：非数字 / 小于 1 一律按 1（与静态线 getUnlockedLevel 一致） */
export function loadUnlockedLevel(read: StorageRead): number {
  const parsed = Number.parseInt(read(UNLOCKED_KEY) ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

/* 解锁进度只增不减：超过当前进度才写盘（与静态线 saveUnlockedLevel 一致） */
export function storeUnlockedLevel(level: number, read: StorageRead, write: StorageWrite): void {
  if (level > loadUnlockedLevel(read)) write(UNLOCKED_KEY, String(level));
}

/* 星级解析：仅接受 1..3，其余按 0（与静态线 getStars 一致） */
export function loadStars(level: number, read: StorageRead): number {
  const parsed = Number.parseInt(read(starKey(level)) ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 3 ? parsed : 0;
}

/* 星级保留历史最大值：更高才写盘（与静态线 saveStars 一致） */
export function storeStars(level: number, stars: number, read: StorageRead, write: StorageWrite): void {
  if (stars > loadStars(level, read)) write(starKey(level), String(stars));
}
