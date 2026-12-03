/*
 * 找猫咪纯逻辑层：种子随机序列、关卡难度表、场景模板轮换、猫咪点位与干扰物生成
 * （与静态线 src/hidden-cats/script.js 同 seed 逐位一致）、点击命中判定、连击、
 * 星级评定、通关文案与存档键 / JSON 结构解析兜底。
 * 与 DOM / canvas / React 完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/* ===== 类型 ===== */

/* 猫咪点位：画布坐标 + 命中半径 + 姿势变体（0-7）与旋转角 */
export interface CatPoint {
  x: number;
  y: number;
  r: number;
  found: boolean;
  variant: number;
  rotation: number;
  region: string;
}

/* 干扰物：场景里装饰性的简笔小物件（树 / 房 / 花 / 瓶等） */
export interface Obstacle {
  x: number;
  y: number;
  type: string;
  size: number;
  scale: number;
  rotation: number;
}

/* 难度档位：from 为起始关卡，其余为该档的生成参数 */
export interface DifficultyTier {
  from: number;
  cats: number;
  size: number;
  obstaclePerCat: number;
  extraObstacles: number;
  textureBoost: number;
  decoyBase: number;
  minCatSpacing: number;
  candidateMultiplier: number;
}

/* 一局的全部生成数据：由 generateLevelData 一次算出，渲染层只负责画 */
export interface LevelData {
  level: number;
  size: number;
  levelSeed: number;
  sceneTemplate: string;
  difficulty: DifficultyTier;
  sceneSeed: number;
  catSeed: number;
  obstacleSeed: number;
  hintSeed: number;
  cats: CatPoint[];
  obstacles: Obstacle[];
  totalCats: number;
  hints: number;
}

/* 通关记录：level-records 存档的单关结构（与静态线 saveLevelRecord 一致） */
export interface LevelRecord {
  stars: number;
  steps: number;
  elapsed: number;
  scene: string;
  cats: number;
  maxCombo: number;
  updatedAt: string;
}

/* ===== 常量与配置（与静态线逐值一致） ===== */

export const STORAGE_PREFIX = "hidden-cats-";
/* 存档键（与静态线双线互通，必须逐字一致） */
export const BEST_LEVEL_KEY = `${STORAGE_PREFIX}best-level`;
export const LEVEL_RECORDS_KEY = `${STORAGE_PREFIX}level-records`;
/* 新手引导标记键（静态线第三键，随行为规格一并保留） */
export const INTRO_SEEN_KEY = `${STORAGE_PREFIX}intro-seen`;

export const MIN_SCALE = 0.4;
export const MAX_SCALE = 3.0;
export const HIT_RADIUS_MULT = 1.3;
/* 猫咪姿势数量：0-3 基础姿势（坐/蹲/蜷/站），4-7 扩展姿势（伸懒腰/拱背/趴平/回望） */
export const CAT_POSE_COUNT = 8;

export const SCENE_TEMPLATES = ["travel", "harbor", "library", "garden", "kitchen", "museum"];

export const LEVEL_DIFFICULTY: DifficultyTier[] = [
  { from: 1, cats: 3, size: 1120, obstaclePerCat: 3, extraObstacles: 10, textureBoost: 0.72, decoyBase: 10, minCatSpacing: 0.13, candidateMultiplier: 5 },
  { from: 4, cats: 4, size: 1280, obstaclePerCat: 4, extraObstacles: 13, textureBoost: 0.84, decoyBase: 13, minCatSpacing: 0.12, candidateMultiplier: 5 },
  { from: 7, cats: 5, size: 1440, obstaclePerCat: 4, extraObstacles: 15, textureBoost: 0.94, decoyBase: 16, minCatSpacing: 0.11, candidateMultiplier: 6 },
  { from: 11, cats: 7, size: 1640, obstaclePerCat: 5, extraObstacles: 18, textureBoost: 1.04, decoyBase: 19, minCatSpacing: 0.1, candidateMultiplier: 6 },
  { from: 16, cats: 9, size: 1840, obstaclePerCat: 5, extraObstacles: 22, textureBoost: 1.14, decoyBase: 22, minCatSpacing: 0.09, candidateMultiplier: 7 },
];

export const OBSTACLE_TYPES = ["tree", "house", "flower", "bottle", "book", "star", "cloud", "fish", "mushroom", "window", "plate", "leaf"];

export const SCENE_OBSTACLES: Record<string, string[]> = {
  travel: ["house", "tree", "cloud", "star", "window", "flower", "leaf", "book"],
  harbor: ["fish", "cloud", "bottle", "star", "window", "house", "plate"],
  library: ["book", "bottle", "star", "cloud", "window", "leaf", "plate"],
  garden: ["tree", "flower", "leaf", "mushroom", "cloud", "star"],
  kitchen: ["bottle", "plate", "book", "star", "leaf", "window"],
  museum: ["book", "plate", "window", "star", "leaf", "bottle"],
};

/* 猫形干扰线稿的出没区域（按场景区分） */
export const SCENE_DECOY_REGIONS: Record<string, { xMin: number; xMax: number; yMin: number; yMax: number }[]> = {
  travel: [{ xMin: 0.04, xMax: 0.94, yMin: 0.18, yMax: 0.92 }],
  harbor: [
    { xMin: 0.08, xMax: 0.9, yMin: 0.18, yMax: 0.64 },
    { xMin: 0.05, xMax: 0.94, yMin: 0.62, yMax: 0.9 },
  ],
  library: [
    { xMin: 0.08, xMax: 0.92, yMin: 0.12, yMax: 0.72 },
    { xMin: 0.18, xMax: 0.82, yMin: 0.72, yMax: 0.9 },
  ],
  garden: [
    { xMin: 0.08, xMax: 0.92, yMin: 0.28, yMax: 0.58 },
    { xMin: 0.07, xMax: 0.92, yMin: 0.68, yMax: 0.94 },
  ],
  kitchen: [
    { xMin: 0.08, xMax: 0.92, yMin: 0.16, yMax: 0.62 },
    { xMin: 0.18, xMax: 0.84, yMin: 0.66, yMax: 0.88 },
  ],
  museum: [
    { xMin: 0.14, xMax: 0.86, yMin: 0.24, yMax: 0.72 },
    { xMin: 0.16, xMax: 0.86, yMin: 0.72, yMax: 0.9 },
  ],
};

/* ===== 种子随机 ===== */

/* 规范种子到 [1, 2147483646]，保证乘同余序列可用 */
export function normalizeSeed(seed: number): number {
  let value = Math.floor(seed) % 2147483647;
  if (value <= 0) value += 2147483646;
  return value;
}

/* 新一局种子：时间 + 关卡混淆 + 随机分量 */
export function createLevelSeed(level: number): number {
  return normalizeSeed(Date.now() + level * 2654435761 + Math.floor(Math.random() * 1000000));
}

/* 由关卡种子派生子序列种子（场景 / 猫咪 / 干扰物 / 提示各自独立） */
export function deriveSeed(seed: number, salt: number): number {
  return normalizeSeed(seed + salt * 1000003 + (seed % 9973) * (salt + 17));
}

/* 乘同余随机数发生器：同 seed 序列可复现 */
export function seededRandom(seed: number): () => number {
  let value = seed % 2147483647;
  if (value <= 0) value += 2147483646;
  return () => {
    value = (value * 16807) % 2147483647;
    return (value - 1) / 2147483646;
  };
}

/* 随机整数 [min, max]（默认退化为 Math.random） */
export function randInt(min: number, max: number, random: () => number = Math.random): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

/* 随机浮点 [min, max) */
export function randFloat(min: number, max: number, random: () => number = Math.random): number {
  return random() * (max - min) + min;
}

export function pickFrom<T>(list: T[], random: () => number): T {
  return list[Math.floor(random() * list.length)];
}

/* ===== 难度与关卡结构 ===== */

/* 关卡难度：按 LEVEL_DIFFICULTY 取档，档内按关卡进度线性增大画布（上限 2200） */
export function levelDifficulty(level: number): DifficultyTier {
  let tier = LEVEL_DIFFICULTY[0];
  for (const item of LEVEL_DIFFICULTY) {
    if (level >= item.from) tier = item;
  }
  const nextTier = LEVEL_DIFFICULTY.find((item) => item.from > tier.from);
  const tierProgress = nextTier ? Math.min(level - tier.from, nextTier.from - tier.from - 1) : Math.min(level - tier.from, 8);
  return {
    ...tier,
    size: Math.min(tier.size + tierProgress * 52, 2200),
  };
}

/* 每关场景模板：按周期洗牌轮换，且相邻周期同位不同景 */
function rawShuffledSceneTemplatesForCycle(cycle: number): string[] {
  const shuffled = SCENE_TEMPLATES.slice();
  const random = seededRandom(deriveSeed((cycle + 1) * 2654435761, 71));
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function shuffledSceneTemplatesForCycle(cycle: number): string[] {
  const shuffled = rawShuffledSceneTemplatesForCycle(cycle);
  if (cycle > 0) {
    const previous = shuffledSceneTemplatesForCycle(cycle - 1);
    for (let i = 0; i < shuffled.length; i++) {
      if (shuffled[i] !== previous[i]) continue;
      const swapIndex = shuffled.findIndex((item, candidateIndex) => (
        candidateIndex !== i &&
        item !== previous[i] &&
        shuffled[i] !== previous[candidateIndex]
      ));
      if (swapIndex >= 0) {
        [shuffled[i], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[i]];
      }
    }
  }
  return shuffled;
}

export function sceneTemplateForLevel(level: number): string {
  const cycle = Math.floor((level - 1) / SCENE_TEMPLATES.length);
  const index = (level - 1) % SCENE_TEMPLATES.length;
  return shuffledSceneTemplatesForCycle(cycle)[index];
}

/* 每关猫咪数量由难度配置表控制 */
export function catCount(level: number): number {
  return Math.min(levelDifficulty(level).cats, 10);
}

/* 画布尺寸随难度配置递增 */
export function canvasSize(level: number): number {
  return levelDifficulty(level).size;
}

/* 干扰物数量 */
export function obstacleCount(cats: number, level: number): number {
  const difficulty = levelDifficulty(level);
  return cats * difficulty.obstaclePerCat + difficulty.extraObstacles;
}

/* 每关可用提示次数 */
export function hintsForLevel(cats: number, level: number): number {
  return Math.max(2, Math.min(5, Math.ceil(cats / 3) + (level >= 10 ? 1 : 0)));
}

/* ===== 场景猫咪锚点与语义区域 ===== */

/* 候选点：锚点无 region（落点时回退 "anchor"），语义候选带区域名 */
interface CatCandidate {
  x: number;
  y: number;
  r: number;
  variant: number;
  rotation: number;
  region?: string;
}

/* 语义区域与锚点只配置基础姿势(0-3)；按种子一半概率升级为对应扩展姿势(4-7) */
export function expandCatPose(base: number, random: () => number): number {
  return random() < 0.5 ? base : base + (CAT_POSE_COUNT / 2);
}

/* 固定锚点集（按场景区分）：位置带种子抖动，保证同 seed 可复现 */
export function sceneCatAnchors(template: string, sceneSeed: number, size: number): CatCandidate[] {
  const random = seededRandom(sceneSeed + 31);
  const jitter = (value: number, spread: number): number => value + (random() - 0.5) * spread;
  const anchorSets: Record<string, CatCandidate[]> = {
    travel: [
      { x: jitter(size * 0.08, size * 0.03), y: jitter(size * 0.58, size * 0.04), r: size * 0.017, variant: 0, rotation: -0.18 },
      { x: jitter(size * 0.16, size * 0.05), y: jitter(size * 0.43, size * 0.05), r: size * 0.016, variant: 2, rotation: 0.12 },
      { x: jitter(size * 0.23, size * 0.04), y: jitter(size * 0.67, size * 0.04), r: size * 0.018, variant: 1, rotation: 0.04 },
      { x: jitter(size * 0.34, size * 0.04), y: jitter(size * 0.31, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.08 },
      { x: jitter(size * 0.37, size * 0.04), y: jitter(size * 0.62, size * 0.04), r: size * 0.017, variant: 3, rotation: 0.3 },
      { x: jitter(size * 0.48, size * 0.05), y: jitter(size * 0.42, size * 0.04), r: size * 0.015, variant: 0, rotation: 0.05 },
      { x: jitter(size * 0.55, size * 0.05), y: jitter(size * 0.51, size * 0.04), r: size * 0.017, variant: 1, rotation: -0.2 },
      { x: jitter(size * 0.61, size * 0.05), y: jitter(size * 0.22, size * 0.04), r: size * 0.015, variant: 3, rotation: 0.18 },
      { x: jitter(size * 0.72, size * 0.05), y: jitter(size * 0.56, size * 0.04), r: size * 0.016, variant: 0, rotation: -0.08 },
      { x: jitter(size * 0.79, size * 0.05), y: jitter(size * 0.33, size * 0.04), r: size * 0.017, variant: 1, rotation: 0.2 },
      { x: jitter(size * 0.86, size * 0.04), y: jitter(size * 0.68, size * 0.04), r: size * 0.016, variant: 2, rotation: 0.16 },
      { x: jitter(size * 0.93, size * 0.04), y: jitter(size * 0.48, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.25 },
      { x: jitter(size * 0.44, size * 0.05), y: jitter(size * 0.76, size * 0.04), r: size * 0.016, variant: 2, rotation: 0.1 },
      { x: jitter(size * 0.64, size * 0.05), y: jitter(size * 0.73, size * 0.04), r: size * 0.015, variant: 3, rotation: -0.18 },
    ],
    harbor: [
      { x: jitter(size * 0.18, size * 0.05), y: jitter(size * 0.52, size * 0.04), r: size * 0.016, variant: 1, rotation: -0.1 },
      { x: jitter(size * 0.32, size * 0.05), y: jitter(size * 0.31, size * 0.04), r: size * 0.014, variant: 3, rotation: 0.16 },
      { x: jitter(size * 0.47, size * 0.05), y: jitter(size * 0.62, size * 0.04), r: size * 0.017, variant: 0, rotation: -0.18 },
      { x: jitter(size * 0.64, size * 0.05), y: jitter(size * 0.42, size * 0.04), r: size * 0.015, variant: 2, rotation: 0.12 },
      { x: jitter(size * 0.78, size * 0.05), y: jitter(size * 0.56, size * 0.04), r: size * 0.016, variant: 1, rotation: 0.2 },
      { x: jitter(size * 0.18, size * 0.05), y: jitter(size * 0.78, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.24 },
      { x: jitter(size * 0.39, size * 0.05), y: jitter(size * 0.82, size * 0.04), r: size * 0.015, variant: 3, rotation: 0.08 },
      { x: jitter(size * 0.72, size * 0.05), y: jitter(size * 0.76, size * 0.04), r: size * 0.016, variant: 2, rotation: -0.14 },
    ],
    library: [
      { x: jitter(size * 0.12, size * 0.04), y: jitter(size * 0.22, size * 0.03), r: size * 0.014, variant: 0, rotation: -0.08 },
      { x: jitter(size * 0.29, size * 0.04), y: jitter(size * 0.38, size * 0.03), r: size * 0.015, variant: 2, rotation: 0.12 },
      { x: jitter(size * 0.48, size * 0.04), y: jitter(size * 0.2, size * 0.03), r: size * 0.014, variant: 3, rotation: -0.18 },
      { x: jitter(size * 0.68, size * 0.04), y: jitter(size * 0.53, size * 0.03), r: size * 0.015, variant: 1, rotation: 0.18 },
      { x: jitter(size * 0.86, size * 0.04), y: jitter(size * 0.36, size * 0.03), r: size * 0.014, variant: 0, rotation: -0.12 },
      { x: jitter(size * 0.24, size * 0.05), y: jitter(size * 0.8, size * 0.04), r: size * 0.016, variant: 2, rotation: 0.22 },
      { x: jitter(size * 0.52, size * 0.05), y: jitter(size * 0.77, size * 0.04), r: size * 0.016, variant: 1, rotation: -0.16 },
      { x: jitter(size * 0.78, size * 0.05), y: jitter(size * 0.83, size * 0.04), r: size * 0.015, variant: 3, rotation: 0.1 },
    ],
    garden: [
      { x: jitter(size * 0.14, size * 0.05), y: jitter(size * 0.5, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.16 },
      { x: jitter(size * 0.31, size * 0.05), y: jitter(size * 0.36, size * 0.04), r: size * 0.014, variant: 2, rotation: 0.18 },
      { x: jitter(size * 0.49, size * 0.05), y: jitter(size * 0.58, size * 0.04), r: size * 0.016, variant: 1, rotation: -0.08 },
      { x: jitter(size * 0.72, size * 0.05), y: jitter(size * 0.39, size * 0.04), r: size * 0.015, variant: 3, rotation: 0.2 },
      { x: jitter(size * 0.82, size * 0.04), y: jitter(size * 0.78, size * 0.04), r: size * 0.016, variant: 2, rotation: -0.22 },
      { x: jitter(size * 0.28, size * 0.05), y: jitter(size * 0.82, size * 0.04), r: size * 0.015, variant: 0, rotation: 0.12 },
      { x: jitter(size * 0.58, size * 0.05), y: jitter(size * 0.86, size * 0.04), r: size * 0.014, variant: 3, rotation: -0.1 },
    ],
    kitchen: [
      { x: jitter(size * 0.16, size * 0.04), y: jitter(size * 0.25, size * 0.04), r: size * 0.014, variant: 1, rotation: 0.12 },
      { x: jitter(size * 0.34, size * 0.04), y: jitter(size * 0.48, size * 0.04), r: size * 0.015, variant: 2, rotation: -0.18 },
      { x: jitter(size * 0.56, size * 0.04), y: jitter(size * 0.29, size * 0.04), r: size * 0.014, variant: 3, rotation: 0.16 },
      { x: jitter(size * 0.78, size * 0.04), y: jitter(size * 0.5, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.12 },
      { x: jitter(size * 0.25, size * 0.05), y: jitter(size * 0.72, size * 0.04), r: size * 0.016, variant: 1, rotation: 0.22 },
      { x: jitter(size * 0.52, size * 0.05), y: jitter(size * 0.68, size * 0.04), r: size * 0.016, variant: 3, rotation: -0.16 },
      { x: jitter(size * 0.78, size * 0.05), y: jitter(size * 0.78, size * 0.04), r: size * 0.015, variant: 2, rotation: 0.1 },
    ],
    museum: [
      { x: jitter(size * 0.18, size * 0.04), y: jitter(size * 0.34, size * 0.04), r: size * 0.014, variant: 0, rotation: -0.08 },
      { x: jitter(size * 0.34, size * 0.04), y: jitter(size * 0.63, size * 0.04), r: size * 0.015, variant: 2, rotation: 0.18 },
      { x: jitter(size * 0.5, size * 0.04), y: jitter(size * 0.2, size * 0.04), r: size * 0.014, variant: 3, rotation: -0.14 },
      { x: jitter(size * 0.64, size * 0.04), y: jitter(size * 0.42, size * 0.04), r: size * 0.015, variant: 1, rotation: 0.12 },
      { x: jitter(size * 0.82, size * 0.04), y: jitter(size * 0.62, size * 0.04), r: size * 0.015, variant: 0, rotation: -0.22 },
      { x: jitter(size * 0.28, size * 0.05), y: jitter(size * 0.82, size * 0.04), r: size * 0.016, variant: 3, rotation: 0.2 },
      { x: jitter(size * 0.7, size * 0.05), y: jitter(size * 0.81, size * 0.04), r: size * 0.016, variant: 2, rotation: -0.1 },
    ],
  };
  return anchorSets[template] || anchorSets.travel;
}

interface SemanticRegion {
  name: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  r: number;
  variants: number[];
  rot: [number, number];
}

/* 场景语义区域：猫咪藏在与画面语义相符的位置（画框 / 书架 / 花坛等） */
export function semanticCatRegions(template: string): SemanticRegion[] {
  const regionsByScene: Record<string, SemanticRegion[]> = {
    travel: [
      { name: "colosseum-arches", xMin: 0.06, xMax: 0.28, yMin: 0.38, yMax: 0.7, r: 0.016, variants: [0, 1], rot: [-0.22, 0.18] },
      { name: "tower-windows", xMin: 0.3, xMax: 0.43, yMin: 0.22, yMax: 0.62, r: 0.014, variants: [2, 3], rot: [-0.18, 0.24] },
      { name: "street-roofs", xMin: 0.43, xMax: 0.76, yMin: 0.31, yMax: 0.5, r: 0.015, variants: [0, 2], rot: [-0.12, 0.16] },
      { name: "cloud-edges", xMin: 0.12, xMax: 0.85, yMin: 0.08, yMax: 0.2, r: 0.013, variants: [1, 3], rot: [-0.28, 0.28] },
      { name: "road-lines", xMin: 0.44, xMax: 0.7, yMin: 0.62, yMax: 0.9, r: 0.015, variants: [0, 1, 2], rot: [-0.32, 0.22] },
      { name: "table-objects", xMin: 0.64, xMax: 0.94, yMin: 0.58, yMax: 0.86, r: 0.016, variants: [1, 2, 3], rot: [-0.2, 0.32] },
      { name: "artist-lines", xMin: 0.75, xMax: 0.9, yMin: 0.17, yMax: 0.45, r: 0.014, variants: [0, 3], rot: [-0.24, 0.2] },
      { name: "hills-texture", xMin: 0.24, xMax: 0.72, yMin: 0.52, yMax: 0.76, r: 0.015, variants: [0, 1, 2, 3], rot: [-0.2, 0.2] },
    ],
    harbor: [
      { name: "harbor-sails", xMin: 0.16, xMax: 0.82, yMin: 0.18, yMax: 0.46, r: 0.014, variants: [0, 3], rot: [-0.28, 0.22] },
      { name: "boat-hulls", xMin: 0.08, xMax: 0.9, yMin: 0.48, yMax: 0.64, r: 0.016, variants: [1, 2], rot: [-0.2, 0.24] },
      { name: "pier-posts", xMin: 0.06, xMax: 0.94, yMin: 0.62, yMax: 0.9, r: 0.015, variants: [0, 1, 3], rot: [-0.18, 0.2] },
      { name: "wave-lines", xMin: 0.05, xMax: 0.94, yMin: 0.38, yMax: 0.78, r: 0.014, variants: [1, 2, 3], rot: [-0.24, 0.24] },
      { name: "rope-coils", xMin: 0.12, xMax: 0.86, yMin: 0.72, yMax: 0.92, r: 0.015, variants: [0, 2], rot: [-0.3, 0.28] },
      { name: "sky-birds", xMin: 0.12, xMax: 0.88, yMin: 0.08, yMax: 0.22, r: 0.013, variants: [2, 3], rot: [-0.26, 0.26] },
    ],
    library: [
      { name: "top-shelves", xMin: 0.08, xMax: 0.92, yMin: 0.13, yMax: 0.29, r: 0.014, variants: [0, 2], rot: [-0.18, 0.18] },
      { name: "middle-shelves", xMin: 0.08, xMax: 0.92, yMin: 0.32, yMax: 0.55, r: 0.015, variants: [1, 3], rot: [-0.2, 0.22] },
      { name: "lower-shelves", xMin: 0.08, xMax: 0.92, yMin: 0.5, yMax: 0.72, r: 0.015, variants: [0, 1, 2], rot: [-0.16, 0.2] },
      { name: "desk-books", xMin: 0.18, xMax: 0.82, yMin: 0.72, yMax: 0.86, r: 0.016, variants: [1, 2, 3], rot: [-0.28, 0.28] },
      { name: "floor-notes", xMin: 0.12, xMax: 0.88, yMin: 0.82, yMax: 0.94, r: 0.014, variants: [0, 3], rot: [-0.24, 0.24] },
    ],
    garden: [
      { name: "flower-beds", xMin: 0.07, xMax: 0.92, yMin: 0.68, yMax: 0.92, r: 0.015, variants: [0, 1, 2], rot: [-0.24, 0.24] },
      { name: "tree-branches", xMin: 0.08, xMax: 0.9, yMin: 0.28, yMax: 0.58, r: 0.014, variants: [1, 3], rot: [-0.22, 0.22] },
      { name: "garden-path", xMin: 0.12, xMax: 0.88, yMin: 0.78, yMax: 0.94, r: 0.015, variants: [0, 2, 3], rot: [-0.3, 0.28] },
      { name: "birdhouse", xMin: 0.68, xMax: 0.88, yMin: 0.25, yMax: 0.48, r: 0.014, variants: [1, 2], rot: [-0.18, 0.2] },
      { name: "cloud-garden", xMin: 0.1, xMax: 0.86, yMin: 0.08, yMax: 0.2, r: 0.013, variants: [2, 3], rot: [-0.24, 0.24] },
    ],
    kitchen: [
      { name: "upper-cabinets", xMin: 0.08, xMax: 0.92, yMin: 0.16, yMax: 0.36, r: 0.014, variants: [0, 2], rot: [-0.2, 0.2] },
      { name: "counter-objects", xMin: 0.1, xMax: 0.9, yMin: 0.42, yMax: 0.62, r: 0.015, variants: [1, 2, 3], rot: [-0.24, 0.24] },
      { name: "tableware", xMin: 0.18, xMax: 0.82, yMin: 0.66, yMax: 0.82, r: 0.016, variants: [0, 1, 3], rot: [-0.28, 0.28] },
      { name: "tile-lines", xMin: 0.06, xMax: 0.94, yMin: 0.04, yMax: 0.62, r: 0.013, variants: [2, 3], rot: [-0.16, 0.18] },
      { name: "table-legs", xMin: 0.16, xMax: 0.84, yMin: 0.78, yMax: 0.94, r: 0.015, variants: [0, 2], rot: [-0.22, 0.22] },
    ],
    museum: [
      { name: "painting-frames", xMin: 0.14, xMax: 0.84, yMin: 0.3, yMax: 0.52, r: 0.014, variants: [0, 1, 3], rot: [-0.2, 0.2] },
      { name: "columns", xMin: 0.16, xMax: 0.86, yMin: 0.24, yMax: 0.72, r: 0.015, variants: [1, 2], rot: [-0.18, 0.18] },
      { name: "pedestals", xMin: 0.18, xMax: 0.84, yMin: 0.72, yMax: 0.88, r: 0.016, variants: [0, 2, 3], rot: [-0.24, 0.24] },
      { name: "museum-floor", xMin: 0.1, xMax: 0.92, yMin: 0.78, yMax: 0.94, r: 0.014, variants: [1, 3], rot: [-0.28, 0.28] },
      { name: "roof-lines", xMin: 0.12, xMax: 0.88, yMin: 0.08, yMax: 0.24, r: 0.013, variants: [0, 2], rot: [-0.2, 0.2] },
    ],
  };
  return regionsByScene[template] || regionsByScene.travel;
}

export function sceneObstacleTypes(template: string): string[] {
  return SCENE_OBSTACLES[template] || OBSTACLE_TYPES;
}

export function decoyRegionsForScene(template: string) {
  return SCENE_DECOY_REGIONS[template] || SCENE_DECOY_REGIONS.travel;
}

/* ===== 猫咪点位选择 ===== */

function shuffleWithRandom<T>(items: T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = randInt(0, i, random);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/* 从语义区域采样候选点：数量按难度放大，保证拒绝采样后仍够挑 */
function candidateCatsFromRegions(template: string, difficulty: DifficultyTier, size: number, random: () => number, count: number): CatCandidate[] {
  const regions = semanticCatRegions(template);
  const targetCount = Math.max(count * difficulty.candidateMultiplier, 24);
  const candidates: CatCandidate[] = [];
  for (let i = 0; i < targetCount; i++) {
    const region = pickFrom(regions, random);
    const r = size * (region.r + (random() - 0.5) * 0.004);
    candidates.push({
      x: size * (region.xMin + random() * (region.xMax - region.xMin)),
      y: size * (region.yMin + random() * (region.yMax - region.yMin)),
      r,
      variant: expandCatPose(pickFrom(region.variants, random), random),
      rotation: region.rot[0] + random() * (region.rot[1] - region.rot[0]),
      region: region.name,
    });
  }
  return candidates;
}

/* 锚点 + 语义候选混合后按最小间距挑选：先做边界与间距过滤，不够再放宽补齐 */
function pickCatCandidates(template: string, difficulty: DifficultyTier, sceneSeed: number, size: number, cats: number, random: () => number): CatCandidate[] {
  const anchors = sceneCatAnchors(template, sceneSeed, size);
  const candidates = shuffleWithRandom(anchors.concat(candidateCatsFromRegions(template, difficulty, size, random, cats)), random);
  const selected: CatCandidate[] = [];
  const minDist = size * difficulty.minCatSpacing;
  const padding = size * 0.045;

  for (const candidate of candidates) {
    if (candidate.x < padding || candidate.x > size - padding || candidate.y < padding || candidate.y > size - padding) continue;
    if (selected.some((item) => Math.hypot(item.x - candidate.x, item.y - candidate.y) < minDist)) continue;
    selected.push(candidate);
    if (selected.length >= cats) break;
  }

  if (selected.length < cats) {
    for (const candidate of candidates) {
      if (selected.includes(candidate)) continue;
      selected.push(candidate);
      if (selected.length >= cats) break;
    }
  }

  return selected;
}

/* ===== 一局数据生成（与静态线 generateLevel 的数据段逐位一致） ===== */

export function generateLevelData(level: number, levelSeed: number = createLevelSeed(level)): LevelData {
  const size = canvasSize(level);
  const cats = catCount(level);
  const stableSeed = normalizeSeed(levelSeed || createLevelSeed(level));
  const sceneTemplate = sceneTemplateForLevel(level);
  const difficulty = levelDifficulty(level);
  const sceneSeed = deriveSeed(stableSeed, 11);
  const catSeed = deriveSeed(stableSeed, 23);
  const obstacleSeed = deriveSeed(stableSeed, 37);
  const hintSeed = deriveSeed(stableSeed, 53);

  const catRandom = seededRandom(catSeed);
  const obstacleRandom = seededRandom(obstacleSeed);
  const obstacleTypes = sceneObstacleTypes(sceneTemplate);

  /* 生成猫咪位置：从固定锚点和场景语义区域共同取样，保持同一 seed 可复现。 */
  const anchors = pickCatCandidates(sceneTemplate, difficulty, sceneSeed, size, cats, catRandom);
  const catPoints: CatPoint[] = anchors.map((anchor) => ({
    x: anchor.x + randFloat(-size * 0.006, size * 0.006, catRandom),
    y: anchor.y + randFloat(-size * 0.006, size * 0.006, catRandom),
    r: Math.max(26, Math.min(44, anchor.r * 1.35)),
    found: false,
    variant: expandCatPose(anchor.variant, catRandom),
    rotation: anchor.rotation + randFloat(-0.1, 0.1, catRandom),
    region: anchor.region || "anchor",
  }));

  /* 生成干扰物：带最小间距的拒绝采样，避免画框等矩形物互相叠压成脏区 */
  const obs = obstacleCount(cats, level);
  const padding = size * 0.08;
  const minGap = size * 0.1;
  const placed: { x: number; y: number }[] = [];
  const obstacles: Obstacle[] = [];
  for (let i = 0; i < obs; i++) {
    let ox = 0;
    let oy = 0;
    for (let attempt = 0; attempt < 8; attempt++) {
      ox = randFloat(padding * 0.5, size - padding * 0.5, obstacleRandom);
      oy = randFloat(padding * 0.5, size - padding * 0.5, obstacleRandom);
      if (placed.every((p) => Math.hypot(p.x - ox, p.y - oy) >= minGap)) break;
    }
    placed.push({ x: ox, y: oy });
    obstacles.push({
      x: ox,
      y: oy,
      type: obstacleTypes[randInt(0, obstacleTypes.length - 1, obstacleRandom)],
      size: randInt(35, 65, obstacleRandom),
      scale: randFloat(0.7, 1.3, obstacleRandom),
      rotation: randFloat(-0.6, 0.6, obstacleRandom),
    });
  }

  return {
    level,
    size,
    levelSeed: stableSeed,
    sceneTemplate,
    difficulty,
    sceneSeed,
    catSeed,
    obstacleSeed,
    hintSeed,
    cats: catPoints,
    obstacles,
    totalCats: cats,
    hints: hintsForLevel(cats, level),
  };
}

/* ===== 点击判定与反馈 ===== */

/* 命中判定：未找到的猫里找最近一个距离 <= r * 倍率的（与静态线 handleTap 一致） */
export function hitTest(cats: CatPoint[], x: number, y: number): CatPoint | null {
  for (const c of cats) {
    if (c.found) continue;
    const dist = Math.hypot(c.x - x, c.y - y);
    if (dist <= c.r * HIT_RADIUS_MULT) {
      return c;
    }
  }
  return null;
}

/* 未命中时找最近未找到的猫，供距离提示文案使用 */
export function nearestUnfoundCat(cats: CatPoint[], x: number, y: number): { cat: CatPoint; dist: number } | null {
  let nearest: { cat: CatPoint; dist: number } | null = null;
  for (const cat of cats) {
    if (cat.found) continue;
    const dist = Math.hypot(cat.x - x, cat.y - y);
    if (!nearest || dist < nearest.dist) nearest = { cat, dist };
  }
  return nearest;
}

/* 距离提示文案：near / warm / 远三档（与静态线 showProximityFeedback 一致） */
export function proximityMessage(dist: number, r: number): string {
  const near = dist <= r * 4.2;
  const warm = dist <= r * 8;
  return near ? "很近了，小猫就在旁边！" : warm ? "有点接近啦，再找找看～" : "离小猫还远，换个地方找找吧";
}

/* 连击：3 秒内连续找到则累加，否则重置为 1（与静态线 registerCombo 一致） */
export function nextCombo(lastFoundAt: number, comboCount: number, now: number): number {
  return lastFoundAt && now - lastFoundAt <= 3000 ? comboCount + 1 : 1;
}

/* ===== 星级与结算文案 ===== */

export function starTargets(level: number, cats: number) {
  return {
    steps3: cats + Math.ceil(cats * 1.25) + 1 + Math.floor(level / 3),
    steps2: cats + Math.ceil(cats * 2.35) + 2 + Math.floor(level / 2),
    time3: 22 + cats * 8 + level * 2,
    time2: 42 + cats * 12 + level * 3,
  };
}

/* 星级：步数与用时双门槛，连击按最多抵 2 次误点折算有效步数 */
export function calculateStars(level: number, cats: number, steps: number, elapsed: number, maxCombo = 0): number {
  const targets = starTargets(level, cats);
  const comboBonus = Math.min(2, Math.max(0, maxCombo - 1));
  const effectiveSteps = Math.max(cats, steps - comboBonus);
  if (effectiveSteps <= targets.steps3 && elapsed <= targets.time3) return 3;
  if (effectiveSteps <= targets.steps2 && elapsed <= targets.time2) return 2;
  return 1;
}

export function starText(stars: number): string {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}

export function ratingText(stars: number): string {
  if (stars >= 3) return "满星通关。点击和用时都控制得很好。";
  if (stars === 2) return "表现不错，再减少误点或更快找到猫咪可冲击满星。";
  return "已通关。熟悉场景后再来一次，可以争取更高星级。";
}

/* ===== 场景与时间文案 ===== */

export function sceneLabel(template: string): string {
  const labels: Record<string, string> = {
    travel: "旅行线稿",
    harbor: "港口线稿",
    library: "图书馆线稿",
    garden: "花园线稿",
    kitchen: "厨房线稿",
    museum: "博物馆线稿",
  };
  return labels[template] || "线稿场景";
}

export function formatTime(sec: number): string {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/* ===== 存档解析（输入一律视为不可信字符串，坏值兜底为零值） ===== */

/* 最高关卡解析：与静态线 parseInt(...) || 0 语义一致 */
export function parseBestLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isLevelRecord(value: unknown): value is LevelRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<LevelRecord>;
  return (
    typeof record.stars === "number" &&
    typeof record.steps === "number" &&
    typeof record.elapsed === "number" &&
    typeof record.scene === "string" &&
    typeof record.cats === "number" &&
    typeof record.maxCombo === "number" &&
    typeof record.updatedAt === "string"
  );
}

/* 关卡记录表解析：坏 JSON 或字段缺失时丢弃对应条目，返回干净对象 */
export function parseLevelRecords(raw: string | null): Record<string, LevelRecord> {
  if (raw === null) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  const records: Record<string, LevelRecord> = {};
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (isLevelRecord(value)) records[key] = value;
  }
  return records;
}

/* 记录比较：星级优先、其次用时短、最后点击少（与静态线 isBetterRecord 一致） */
export function isBetterRecord(next: LevelRecord, prev: LevelRecord | undefined): boolean {
  if (!prev) return true;
  if (next.stars !== prev.stars) return next.stars > prev.stars;
  if (next.elapsed !== prev.elapsed) return next.elapsed < prev.elapsed;
  return next.steps < prev.steps;
}

/* 写入单关记录：只在更优时覆盖，返回写入后的该关记录（与静态线 saveLevelRecord 一致） */
export function upsertLevelRecord(records: Record<string, LevelRecord>, level: number, record: LevelRecord): Record<string, LevelRecord> {
  const key = String(level);
  if (!isBetterRecord(record, records[key])) return records;
  const next = { ...records, [key]: record };
  return next;
}
