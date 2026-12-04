/*
 * 游戏目录：唯一事实源为 src/data/games.js（静态线同源，由 index.html 先行加载挂到 window）。
 * 此处只做类型化、兜底归一化，并合并散落在静态线的卡片视觉元数据
 * （app.js 的 gameMeta emoji/分类、custom.css 的按 slug 渐变配色），视觉取值不变。
 */

export type AgeFilter = "all" | "kids" | "adult";
export type DeviceFilter = "all" | "desktop" | "mobile";

/* Tab 定义与取值域，与静态线 app.js 及 games.js 的 meta 字段一致 */
export const AGE_TABS = [
  { value: "all", label: "全部" },
  { value: "kids", label: "儿童" },
  { value: "adult", label: "成人" },
] as const;

export const DEVICE_TABS = [
  { value: "all", label: "全部" },
  { value: "desktop", label: "电脑端" },
  { value: "mobile", label: "移动端" },
] as const;

export type AgeTabValue = (typeof AGE_TABS)[number]["value"];
export type DeviceTabValue = (typeof DEVICE_TABS)[number]["value"];

/* 每款游戏的 banner 图标与分类标签（沿用静态线 app.js gameMeta，缺失时兜底 🎮/游戏） */
const GAME_META: Record<string, { icon: string; tag: string }> = {
  "2048": { icon: "🎲", tag: "休闲" },
  "gomoku-advanced": { icon: "♟️", tag: "策略" },
  tetris: { icon: "🧩", tag: "经典" },
  maze: { icon: "🌊", tag: "冒险" },
  "color-challenge": { icon: "🎨", tag: "休闲" },
  "sliding-puzzle": { icon: "8️⃣", tag: "益智" },
  "hidden-cats": { icon: "🐱", tag: "休闲" },
  yibihua: { icon: "✏️", tag: "益智" },
  "animal-flip-chess": { icon: "🐘", tag: "策略" },
  pipes: { icon: "🚰", tag: "益智" },
  "lights-out": { icon: "💡", tag: "益智" },
  minesweeper: { icon: "💣", tag: "经典" },
  "typing-cannon": { icon: "🔤", tag: "学习" },
  "math-hero": { icon: "🛡️", tag: "学习" },
  "zh-poem": { icon: "📜", tag: "学习" },
  "pinyin-typing": { icon: "⌨️", tag: "学习" },
  tangram: { icon: "🔺", tag: "益智" },
  "clock-learning": { icon: "🕐", tag: "学习" },
  "shopping-cashier": { icon: "🛒", tag: "学习" },
  "pattern-quest": { icon: "🔀", tag: "学习" },
  "code-robot": { icon: "🤖", tag: "益智" },
  "balance-scale": { icon: "⚖️", tag: "学习" },
  "water-pour": { icon: "🥛", tag: "益智" },
  "hanzi-parts": { icon: "✍️", tag: "学习" },
  "mini-sudoku": { icon: "🔢", tag: "益智" },
  "memory-match": { icon: "🧠", tag: "益智" },
  snake: { icon: "🐍", tag: "休闲" },
  breakout: { icon: "🧱", tag: "经典" },
  "math-24": { icon: "🧮", tag: "益智" },
  nonogram: { icon: "🖼️", tag: "益智" },
  sokoban: { icon: "📦", tag: "益智" },
  "idiom-guess": { icon: "🀄", tag: "学习" },
  "flappy-bird": { icon: "🐦", tag: "休闲" },
  "plane-battle": { icon: "✈️", tag: "射击" },
};

/* 按 slug 的卡片 banner 渐变与标签配色（取值沿用静态线 custom.css，视觉基线不变；缺失时白底展示） */
const CARD_PALETTE: Record<string, { banner: string; tagBg: string; tagColor: string }> = {
  "2048": { banner: "linear-gradient(135deg, #fef3c7, #fde68a)", tagBg: "#fef3c7", tagColor: "#92400e" },
  "gomoku-advanced": { banner: "linear-gradient(135deg, #e8efff, #c7d7fe)", tagBg: "#e8efff", tagColor: "#1e40af" },
  tetris: { banner: "linear-gradient(135deg, #e6fbee, #bbf7d0)", tagBg: "#e6fbee", tagColor: "#166534" },
  maze: { banner: "linear-gradient(135deg, #fef3c7, #fed7aa)", tagBg: "#fff7ed", tagColor: "#9a3412" },
  "color-challenge": { banner: "linear-gradient(135deg, #fce7f3, #fbcfe8)", tagBg: "#fce7f3", tagColor: "#9d174d" },
  "sliding-puzzle": { banner: "linear-gradient(135deg, #ede9fe, #ddd6fe)", tagBg: "#ede9fe", tagColor: "#5b21b6" },
  "hidden-cats": { banner: "linear-gradient(135deg, #ecfdf5, #d1fae5)", tagBg: "#ecfdf5", tagColor: "#065f46" },
  yibihua: { banner: "linear-gradient(135deg, #e0f2fe, #bae6fd)", tagBg: "#e0f2fe", tagColor: "#0c4a6e" },
  "animal-flip-chess": { banner: "linear-gradient(135deg, #ffedd5, #fed7aa)", tagBg: "#ffedd5", tagColor: "#9a3412" },
  pipes: { banner: "linear-gradient(135deg, #cffafe, #a5f3fc)", tagBg: "#cffafe", tagColor: "#155e75" },
  "lights-out": { banner: "linear-gradient(135deg, #e0e7ff, #c7d2fe)", tagBg: "#e0e7ff", tagColor: "#3730a3" },
  minesweeper: { banner: "linear-gradient(135deg, #fee2e2, #fecaca)", tagBg: "#fee2e2", tagColor: "#991b1b" },
  "typing-cannon": { banner: "linear-gradient(135deg, #ecfccb, #d9f99d)", tagBg: "#ecfccb", tagColor: "#3f6212" },
  "math-hero": { banner: "linear-gradient(135deg, #dbeafe, #bfdbfe)", tagBg: "#dbeafe", tagColor: "#1e40af" },
  "zh-poem": { banner: "linear-gradient(135deg, #fae8ff, #f5d0fe)", tagBg: "#fae8ff", tagColor: "#86198f" },
  "pinyin-typing": { banner: "linear-gradient(135deg, #d1fae5, #a7f3d0)", tagBg: "#d1fae5", tagColor: "#065f46" },
  snake: { banner: "linear-gradient(135deg, #dcfce7, #86efac)", tagBg: "#dcfce7", tagColor: "#14532d" },
  breakout: { banner: "linear-gradient(135deg, #dbeafe, #93c5fd)", tagBg: "#dbeafe", tagColor: "#1e3a8a" },
  "math-24": { banner: "linear-gradient(135deg, #fef3c7, #fde68a)", tagBg: "#fef3c7", tagColor: "#92400e" },
  nonogram: { banner: "linear-gradient(135deg, #ede9fe, #c4b5fd)", tagBg: "#ede9fe", tagColor: "#4c1d95" },
  sokoban: { banner: "linear-gradient(135deg, #ffedd5, #fdba74)", tagBg: "#ffedd5", tagColor: "#7c2d12" },
  "idiom-guess": { banner: "linear-gradient(135deg, #ffe4e6, #fecdd3)", tagBg: "#ffe4e6", tagColor: "#881337" },
  "flappy-bird": { banner: "linear-gradient(135deg, #cffafe, #67e8f9)", tagBg: "#cffafe", tagColor: "#155e75" },
  "plane-battle": { banner: "linear-gradient(135deg, #e0f2fe, #7dd3fc)", tagBg: "#e0f2fe", tagColor: "#0c4a6e" },
  /* —— 后期上架十款的主题配色补齐（2026-12-04，与静态线 custom.css 同步，渐变取各款游戏自身底色系） —— */
  "balance-scale": { banner: "linear-gradient(135deg, #ecfdf5, #6ee7b7)", tagBg: "#ecfdf5", tagColor: "#065f46" },
  "clock-learning": { banner: "linear-gradient(135deg, #fffbeb, #fcd34d)", tagBg: "#fffbeb", tagColor: "#b45309" },
  "code-robot": { banner: "linear-gradient(135deg, #dbeafe, #60a5fa)", tagBg: "#dbeafe", tagColor: "#1d4ed8" },
  "hanzi-parts": { banner: "linear-gradient(135deg, #fef6e7, #fdba74)", tagBg: "#fef6e7", tagColor: "#9a3412" },
  "memory-match": { banner: "linear-gradient(135deg, #e0e7ff, #818cf8)", tagBg: "#e0e7ff", tagColor: "#3730a3" },
  "mini-sudoku": { banner: "linear-gradient(135deg, #ccfbf1, #2dd4bf)", tagBg: "#ccfbf1", tagColor: "#0f766e" },
  "pattern-quest": { banner: "linear-gradient(135deg, #fef3c7, #fbbf24)", tagBg: "#fef9c3", tagColor: "#a16207" },
  "shopping-cashier": { banner: "linear-gradient(135deg, #ffedd5, #f97316)", tagBg: "#fff7ed", tagColor: "#c2410c" },
  tangram: { banner: "linear-gradient(135deg, #fef3c7, #d97706)", tagBg: "#fff7ed", tagColor: "#b45309" },
  "water-pour": { banner: "linear-gradient(135deg, #e0f2fe, #38bdf8)", tagBg: "#e0f2fe", tagColor: "#0369a1" },
};

const DEFAULT_META = { icon: "🎮", tag: "游戏" };

interface RawGame {
  slug?: string;
  title?: string;
  path?: string;
  mobilePath?: string | null;
  desc?: string;
  meta?: { age?: string; device?: string };
}

export interface GameEntry {
  slug: string;
  title: string;
  path: string;
  mobilePath: string | null;
  desc: string;
  age: AgeFilter;
  device: DeviceFilter;
  icon: string;
  tag: string;
  banner: string | null;
  tagBg: string | null;
  tagColor: string | null;
}

function isAgeFilter(value: unknown): value is AgeFilter {
  return AGE_TABS.some((tab) => tab.value === value);
}

function isDeviceFilter(value: unknown): value is DeviceFilter {
  return DEVICE_TABS.some((tab) => tab.value === value);
}

/* 目录数据缺失或为空：按可恢复错误抛出，大厅捕获后展示错误态（DES-GH004） */
export class CatalogError extends Error {}

let catalogCache: GameEntry[] | null = null;

export function getCatalog(): GameEntry[] {
  if (catalogCache) return catalogCache;
  const raw = (window as unknown as { GAME_CATALOG?: unknown }).GAME_CATALOG;
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new CatalogError("游戏目录数据缺失");
  }
  catalogCache = raw.map((item) => {
    const game = (item ?? {}) as RawGame;
    const slug = game.slug ?? "";
    const meta = GAME_META[slug] ?? DEFAULT_META;
    const palette = CARD_PALETTE[slug] ?? null;
    return {
      slug,
      title: game.title ?? "",
      path: game.path ?? "",
      mobilePath: game.mobilePath ?? null,
      desc: game.desc ?? "",
      age: isAgeFilter(game.meta?.age) ? game.meta.age : "all",
      device: isDeviceFilter(game.meta?.device) ? game.meta.device : "all",
      icon: meta.icon,
      tag: meta.tag,
      banner: palette?.banner ?? null,
      tagBg: palette?.tagBg ?? null,
      tagColor: palette?.tagColor ?? null,
    } satisfies GameEntry;
  });
  return catalogCache;
}

/* React 线已转换游戏注册表：每转换一款登记一个 slug，未注册的由大厅走静态页跳转 */
export const CONVERTED_GAMES: ReadonlySet<string> = new Set([
  "2048",
  "snake",
  "color-challenge",
  "idiom-guess",
  "lights-out",
  "math-24",
  "memory-match",
  "mini-sudoku",
  "clock-learning",
  "hanzi-parts",
  "water-pour",
  "balance-scale",
  "yibihua",
  "minesweeper",
  "nonogram",
  "pattern-quest",
  "code-robot",
  "sliding-puzzle",
  "math-hero",
  "tetris",
  "breakout",
  "maze",
  "zh-poem",
  "shopping-cashier",
  "pipes",
  "sokoban",
  "pinyin-typing",
  "typing-cannon",
  "tangram",
  "gomoku-advanced",
  "animal-flip-chess",
  "hidden-cats",
  "flappy-bird",
  "plane-battle",
]);
