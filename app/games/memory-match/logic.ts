/*
 * 记忆翻牌纯逻辑层：主题池 / 关卡梯度表 / 种子随机与洗牌 / 牌阵构造 / 配对与星级判定 / 存档值解析合并。
 * 行为对齐静态线 src/memory-match/script.js，与 DOM/React 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言（不使用 enum / 构造函数参数属性）。
 */

/* 单张卡牌：pairId 相等即为同款 */
export interface MemoryCard {
  emoji: string;
  pairId: number;
}

/* 关卡配置：pairs 对数 × cols 列数，行数 = 卡数 / 列数 */
export interface LevelConfig {
  level: number;
  pairs: number;
  cols: number;
  rows: number;
}

export interface MemoryTheme {
  key: string;
  name: string;
  emoji: string[];
}

/* 不配对时正面展示时长（毫秒），期间锁定点击防连点 */
export const FLIP_BACK_DELAY = 800;
/* 全部配对后等弹跳动画播完再弹结算（毫秒） */
export const WIN_DELAY = 700;
/* 关卡牌阵的基础种子，保证同种子牌阵完全可复现 */
export const BASE_SEED = 20261010;
/* 星级上限 */
export const TOTAL_STARS = 3;

/* —— 主题池：按关轮换抽取，每组至少 18 个不同 emoji（最多一关要 18 对）—— */
export const THEMES: MemoryTheme[] = [
  {
    key: "animals",
    name: "动物",
    emoji: ["🐱", "🐶", "🐰", "🦊", "🐻", "🐼", "🦁", "🐸", "🐵", "🐷", "🐨", "🐯", "🐔", "🦉", "🐴", "🦄", "🐢", "🐝", "🐘"],
  },
  {
    key: "fruits",
    name: "水果",
    emoji: ["🍎", "🍇", "🍓", "🍋", "🍑", "🍉", "🍒", "🍍", "🥝", "🍌", "🥑", "🍐", "🥭", "🥥", "🍅", "🫐", "🌽", "🥕", "🍊", "🍈", "🥒"],
  },
  {
    key: "transport",
    name: "交通",
    emoji: ["🚗", "🚌", "🚒", "🚓", "🚲", "✈️", "🚂", "🚁", "🚕", "🛵", "🚀", "⛵", "🚛", "🏎️", "🚑", "🛴", "🚤", "🛸", "🚚", "🚜"],
  },
  {
    key: "foods",
    name: "食物",
    emoji: ["🍔", "🍟", "🍕", "🍝", "🍩", "🍰", "🌮", "🧁", "🍦", "🥨", "🍿", "🥞", "🌭", "🥐", "🍢", "🍡", "🥟", "🍫", "🍪", "🍯", "🍭"],
  },
  {
    key: "ocean",
    name: "海洋",
    emoji: ["🐠", "🐟", "🐬", "🐳", "🐙", "🦀", "🦞", "🦐", "🦑", "🦪", "🦈", "🐡", "🦭", "🐢", "🐚", "🐊", "🐧", "🌊"],
  },
];

/* —— 12 关卡阵递进表：pairs 对数 × cols 列数，行数 = 卡数 / 列数 —— */
export const LEVEL_TABLE: { pairs: number; cols: number }[] = [
  { pairs: 6, cols: 3 },
  { pairs: 6, cols: 3 },
  { pairs: 8, cols: 4 },
  { pairs: 8, cols: 4 },
  { pairs: 10, cols: 4 },
  { pairs: 10, cols: 4 },
  { pairs: 12, cols: 4 },
  { pairs: 12, cols: 4 },
  { pairs: 15, cols: 5 },
  { pairs: 15, cols: 5 },
  { pairs: 18, cols: 6 },
  { pairs: 18, cols: 6 },
];

export function levelCount(): number {
  return LEVEL_TABLE.length;
}

/* 关卡号兜底：非有限数按第 1 关，越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  const parsed = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.min(Math.max(parsed, 1), LEVEL_TABLE.length);
}

export function levelConfig(level: number): LevelConfig {
  const safe = clampLevel(level);
  const base = LEVEL_TABLE[safe - 1];
  return {
    level: safe,
    pairs: base.pairs,
    cols: base.cols,
    rows: (base.pairs * 2) / base.cols,
  };
}

/* 关卡主题按 12 关顺序在主题池上轮换 */
export function themeForLevel(level: number): MemoryTheme {
  return THEMES[(clampLevel(level) - 1) % THEMES.length];
}

/* 关卡牌阵的确定性种子 */
export function levelSeed(level: number): number {
  return (BASE_SEED + clampLevel(level) * 6271) >>> 0;
}

/* mulberry32 种子随机数，保证同种子牌阵完全可复现 */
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

/* Fisher-Yates 种子洗牌：就地打乱并返回原数组 */
export function seededShuffle<T>(list: T[], random: () => number): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/*
 * 构造牌阵：先种子洗牌主题池抽出本关图案，再复制成对后整体洗牌。
 * 返回 [{ emoji, pairId }]，长度恒为 2 × pairs，每个 pairId 恰好 2 张。
 */
export function buildDeck(themeKey: string, pairs: number, seed: number): MemoryCard[] {
  const theme = THEMES.find((item) => item.key === themeKey) ?? THEMES[0];
  const safePairs = Math.min(Math.max(Math.floor(pairs) || 0, 1), theme.emoji.length);
  const random = createSeededRandom(seed >>> 0);
  const pool = seededShuffle(theme.emoji.slice(), random);
  const deck: MemoryCard[] = [];
  for (let pairId = 0; pairId < safePairs; pairId += 1) {
    deck.push({ emoji: pool[pairId], pairId });
    deck.push({ emoji: pool[pairId], pairId });
  }
  return seededShuffle(deck, random);
}

/* 配对判定：pairId 相等即为同款 */
export function evaluatePair(a: MemoryCard | null, b: MemoryCard | null): boolean {
  if (!a || !b) return false;
  return a.pairId === b.pairId;
}

/* 星级：翻两张记 1 次。≤ 对数×2 三星（零失误完美），≤ 对数×2.5 两星，其余一星 */
export function starRating(flips: number, pairs: number): number {
  const safePairs = Math.max(Math.floor(pairs) || 0, 1);
  const safeFlips = Math.max(Math.floor(flips) || 0, 0);
  if (safeFlips <= safePairs * 2) return 3;
  if (safeFlips <= safePairs * 2.5) return 2;
  return 1;
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底为零值（与静态线读写代码语义一致）—— */

/* 解锁进度：缺失 / 坏值按第 1 关，越界收敛 */
export function parseUnlockedLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? clampLevel(parsed) : 1;
}

/* 星级：缺失 / 非正数按 0（0 = 未挑战），上限 3 */
export function parseStars(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(parsed, TOTAL_STARS);
}

/* 本关最佳（最少翻牌次数）：缺失 / 非正数按 0（0 = 尚无记录） */
export function parseBest(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/* 解锁进度合并：只增不减 */
export function mergeUnlocked(previous: number, clearedLevel: number): number {
  return Math.max(clampLevel(previous), clampLevel(clearedLevel));
}

/* 星级合并：保留历史最大值 */
export function mergeStars(previous: number, stars: number): number {
  const safe = Math.min(Math.max(Math.floor(stars) || 0, 0), TOTAL_STARS);
  return Math.max(previous, safe);
}

/* 最佳成绩合并：保留历史最少翻牌次数，非正数视为无效不覆盖 */
export function mergeBest(previous: number, flips: number): number {
  const safe = Math.max(Math.floor(flips) || 0, 0);
  if (safe <= 0) return previous;
  return previous > 0 ? Math.min(previous, safe) : safe;
}
