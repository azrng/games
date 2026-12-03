/*
 * 图案找规律纯逻辑层：题库题型与关卡档位表（静态线同源）、mulberry32 种子随机、
 * 序列规律求值（cycle / grow / combo）、备选卡片生成、星级评定与存档值解析。
 * 行为对齐静态线 src/pattern-quest/script.js：同 (关卡, 题号) 种子完全可复现，
 * 答案严格由规律推导；cycle 题型的展示项数量取循环节整数倍，避免孩子把已展示序列
 * 整体当循环节读通后推出与正解不同的“两可答案”。
 * 与 DOM/React 完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/* 单个图案项：shape 为 emoji 字符或纯 CSS 图形名；tint 非空表示纯 CSS 有色图形（count 恒为 1） */
export interface Tile {
  shape: string;
  tint: string | null;
  count: number;
}

/* 规律求值方式：cycle 循环节原样重复；grow 数量按 start + step × index 递增；
   combo 形状按循环节循环、数量按 countStart + countStep × index 递增 */
export type PuzzleRule =
  | { kind: "cycle" }
  | { kind: "grow"; start: number; step: number }
  | { kind: "combo"; countStart: number; countStep: number };

/* 一道完整题目：sequence 为已展示序列，answer 为「?」处正解，options 为 4 张备选（含 1 张正解） */
export interface Puzzle {
  level: number;
  type: string;
  kind: "cycle" | "grow" | "combo";
  rule: PuzzleRule;
  unit: Tile[];
  sequence: Tile[];
  answer: Tile;
  options: Tile[];
  patternDesc: string;
}

export const SLUG = "pattern-quest";
/* 每关 6 题，共 12 关；种子基数保证题库跨会话可复现 */
export const BASE_SEED = 20261010;
export const PUZZLES_PER_LEVEL = 6;
export const TOTAL_LEVELS = 12;
/* 存档键与静态线逐字一致（双线互通，裸键直存，无 app_ 前缀） */
export const UNLOCK_KEY = "pattern-quest-unlocked-level";
export const STARS_KEY_PREFIX = "pattern-quest-stars-";
/* 首次进入玩法提示文案（与静态线 game-tip 的 data-text 逐字一致） */
export const HOWTO_TIP_TEXT =
  "看清卡片排列的规律，从下面的备选里点出下一张正确的卡片；点错了再换一张试试。";

/* —— 图案素材：emoji 动物 / 水果，以及纯 CSS 图形（用于“同形状变色”关卡）—— */
export const POOL_ANIMALS = ["🐶", "🐱", "🐰", "🐻", "🐼", "🐨", "🐷", "🦊", "🐸", "🐵"];
export const POOL_FRUITS = ["🍎", "🍌", "🍇", "🍓", "🍊", "🍉", "🍍", "🥝", "🍑", "🍒"];
export const CSS_SHAPES = ["circle", "square", "triangle", "diamond"];
export const TINT_KEYS = ["red", "blue", "green", "amber", "purple"];
export const TINT_LABELS: Record<string, string> = {
  red: "红色",
  blue: "蓝色",
  green: "绿色",
  amber: "黄色",
  purple: "紫色",
};
export const SHAPE_LABELS: Record<string, string> = {
  circle: "圆形",
  square: "方形",
  triangle: "三角形",
  diamond: "菱形",
};

/* 题型声明：kind 为规律求值方式；show 为展示项数量（数组表示随机区间）；desc 是给孩子看的规律提示 */
interface PatternTypeSpec {
  kind: "cycle" | "grow" | "combo";
  show: number | [number, number];
  desc: string;
}

const PATTERN_TYPES: Record<string, PatternTypeSpec> = {
  ab: { kind: "cycle", show: 4, desc: "两个图案轮流出现" },
  aabb: { kind: "cycle", show: 4, desc: "两个一组重复出现" },
  abc: { kind: "cycle", show: 6, desc: "三个图案依次循环" },
  grow: { kind: "grow", show: 3, desc: "数量一次比一次多 1" },
  tint: { kind: "cycle", show: 6, desc: "颜色交替出现" },
  mixed: { kind: "cycle", show: 6, desc: "形状轮流出现，数量 1、2 交替" },
  abcd: { kind: "cycle", show: 8, desc: "四个图案依次循环" },
  combo: { kind: "combo", show: 4, desc: "形状轮流出现，数量每次加 1" },
  long: { kind: "cycle", show: 9, desc: "找规律，补上下一张" },
};

/* 12 关题型档位（题目只会从对应集合里抽取，难度逐档递进） */
const LEVEL_TYPES: Record<number, string[]> = {
  1: ["ab"],
  2: ["ab", "aabb"],
  3: ["ab", "aabb"],
  4: ["abc"],
  5: ["abc", "grow"],
  6: ["abc", "grow"],
  7: ["tint"],
  8: ["tint", "mixed"],
  9: ["tint", "mixed"],
  10: ["abcd", "combo"],
  11: ["abcd", "combo", "long"],
  12: ["abcd", "combo", "long"],
};

/* 各档位展示项数量契约：band → { showMin, showMax }，范围需覆盖档位内全部题型的 show */
export const BAND_SHOW: Record<number, { showMin: number; showMax: number }> = {
  1: { showMin: 4, showMax: 4 },
  2: { showMin: 3, showMax: 6 },
  3: { showMin: 4, showMax: 6 },
  4: { showMin: 4, showMax: 9 },
};

/* mulberry32 种子随机数，保证同种子题目完全可复现 */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return function random() {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 关卡号兜底：越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  const parsed = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.min(Math.max(parsed, 1), TOTAL_LEVELS);
}

/* 难度档位：1-3 关第 1 档，4-6 关第 2 档，7-9 关第 3 档，10-12 关第 4 档 */
export function bandOf(level: number): number {
  const safe = clampLevel(level);
  if (safe <= 3) return 1;
  if (safe <= 6) return 2;
  if (safe <= 9) return 3;
  return 4;
}

export function levelCount(): number {
  return TOTAL_LEVELS;
}

/* 每关题型档位声明（返回副本，避免外部改动影响内部表） */
export function patternTypesForLevel(level: number): string[] {
  return LEVEL_TYPES[clampLevel(level)].slice();
}

export interface LevelConfig {
  level: number;
  band: number;
  puzzles: number;
  types: string[];
  showMin: number;
  showMax: number;
}

/* 关卡综合配置（题库契约视图，供校验与调试） */
export function levelConfig(level: number): LevelConfig {
  const safe = clampLevel(level);
  const band = bandOf(safe);
  return {
    level: safe,
    band,
    puzzles: PUZZLES_PER_LEVEL,
    types: patternTypesForLevel(safe),
    showMin: BAND_SHOW[band].showMin,
    showMax: BAND_SHOW[band].showMax,
  };
}

/* 关内第 questionIndex 题（0 起）的确定性种子 */
export function puzzleSeed(level: number, questionIndex: number): number {
  return (BASE_SEED + clampLevel(level) * 7919 + questionIndex * 613) >>> 0;
}

function pickIndex(random: () => number, length: number): number {
  return Math.floor(random() * length);
}

function pickOne<T>(random: () => number, list: T[]): T {
  return list[pickIndex(random, list.length)];
}

/* 不重复抽取 n 个元素 */
function pickDistinct<T>(random: () => number, list: T[], n: number): T[] {
  const remaining = list.slice();
  const picked: T[] = [];
  while (picked.length < n && remaining.length > 0) {
    const at = pickIndex(random, remaining.length);
    picked.push(remaining.splice(at, 1)[0]);
  }
  return picked;
}

function shuffleInPlace<T>(list: T[], random: () => number): void {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = pickIndex(random, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
}

/* 图案项唯一键：色调 | 形状 | 数量 */
export function tileKey(tile: Tile): string {
  return `${tile.tint || "none"}|${tile.shape}|${tile.count}`;
}

export function tilesEqual(a: Tile, b: Tile): boolean {
  return tileKey(a) === tileKey(b);
}

/* 规律求值：items 为循环节（grow 时是单元素数组），index 从 0 计 */
export function applyRule(rule: PuzzleRule, items: Tile[], index: number): Tile {
  const base = items[index % items.length];
  if (rule.kind === "grow") {
    return { shape: base.shape, tint: base.tint || null, count: rule.start + rule.step * index };
  }
  if (rule.kind === "combo") {
    return { shape: base.shape, tint: base.tint || null, count: rule.countStart + rule.countStep * index };
  }
  return { shape: base.shape, tint: base.tint || null, count: base.count };
}

/* 按题型构造循环节与规律对象 */
function buildUnit(typeId: string, random: () => number): { unit: Tile[]; rule: PuzzleRule } {
  if (typeId === "grow") {
    return {
      unit: [{ shape: pickOne(random, POOL_FRUITS), tint: null, count: 1 }],
      rule: { kind: "grow", start: 1, step: 1 },
    };
  }
  if (typeId === "combo") {
    const shapes = pickDistinct(random, POOL_FRUITS, 2);
    return {
      unit: shapes.map((shape) => ({ shape, tint: null, count: 1 })),
      rule: { kind: "combo", countStart: 1, countStep: 1 },
    };
  }
  if (typeId === "tint") {
    const shape = pickOne(random, CSS_SHAPES);
    const tints = pickDistinct(random, TINT_KEYS, 2);
    return {
      unit: tints.map((tint) => ({ shape, tint, count: 1 })),
      rule: { kind: "cycle" },
    };
  }
  if (typeId === "aabb") {
    const shapes = pickDistinct(random, POOL_ANIMALS, 2);
    return {
      unit: [
        { shape: shapes[0], tint: null, count: 1 },
        { shape: shapes[0], tint: null, count: 1 },
        { shape: shapes[1], tint: null, count: 1 },
        { shape: shapes[1], tint: null, count: 1 },
      ],
      rule: { kind: "cycle" },
    };
  }
  if (typeId === "mixed") {
    const shapes = pickDistinct(random, POOL_ANIMALS, 2);
    return {
      unit: [
        { shape: shapes[0], tint: null, count: 1 },
        { shape: shapes[1], tint: null, count: 2 },
      ],
      rule: { kind: "cycle" },
    };
  }
  /* 剩余题型：ab / abc / abcd / long */
  const pool = typeId === "abc" || typeId === "long" ? POOL_FRUITS : pickOne(random, [POOL_ANIMALS, POOL_FRUITS]);
  const period = typeId === "abc" ? 3 : typeId === "abcd" ? 4 : typeId === "long" ? 3 : 2;
  const shapes = pickDistinct(random, pool, period);
  return {
    unit: shapes.map((shape) => ({ shape, tint: null, count: 1 })),
    rule: { kind: "cycle" },
  };
}

function resolveShow(show: number | [number, number], random: () => number): number {
  if (Array.isArray(show)) {
    return show[0] + pickIndex(random, show[1] - show[0] + 1);
  }
  return show;
}

function findPool(shape: string): string[] | null {
  if (POOL_ANIMALS.indexOf(shape) >= 0) return POOL_ANIMALS;
  if (POOL_FRUITS.indexOf(shape) >= 0) return POOL_FRUITS;
  return null;
}

/* 选项生成：正确项 + 3 个干扰项。
   干扰项策略：同形状不同数量 / 同数量不同形状（或同形状不同色调）/ 序列外元素；
   全程按 key 去重，保证彼此互异且都不等于正确项 */
function generateOptions(answer: Tile, seed: number): Tile[] {
  const random = createSeededRandom(seed >>> 0);
  const seen = new Set<string>([tileKey(answer)]);
  const picked: Tile[] = [];
  const tryPush = (tile: Tile) => {
    const key = tileKey(tile);
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(tile);
  };

  const sameShapeDiff: Tile[] = [];
  const sameCountDiff: Tile[] = [];
  const outside: Tile[] = [];
  if (answer.tint) {
    for (const tint of TINT_KEYS) {
      if (tint === answer.tint) continue;
      sameShapeDiff.push({ shape: answer.shape, tint, count: 1 });
    }
    for (const shape of CSS_SHAPES) {
      if (shape === answer.shape) continue;
      sameCountDiff.push({ shape, tint: answer.tint, count: 1 });
      for (const tint of TINT_KEYS) {
        outside.push({ shape, tint, count: 1 });
      }
    }
  } else {
    const pool = findPool(answer.shape) || POOL_ANIMALS;
    const other = pool === POOL_ANIMALS ? POOL_FRUITS : POOL_ANIMALS;
    for (const delta of [-2, -1, 1, 2]) {
      const count = answer.count + delta;
      if (count >= 1) sameShapeDiff.push({ shape: answer.shape, tint: null, count });
    }
    for (const shape of pool) {
      if (shape === answer.shape) continue;
      sameCountDiff.push({ shape, tint: null, count: answer.count });
    }
    for (const shape of other) {
      outside.push({ shape, tint: null, count: Math.max(1, answer.count - 1) });
      outside.push({ shape, tint: null, count: answer.count + 1 });
    }
  }

  const buckets = [sameShapeDiff, sameCountDiff, outside];
  for (const bucket of buckets) {
    shuffleInPlace(bucket, random);
    if (bucket.length > 0) tryPush(bucket[0]);
  }
  for (const bucket of buckets) {
    for (const tile of bucket) {
      if (picked.length >= 3) break;
      tryPush(tile);
    }
  }
  /* 防御兜底：极小概率候选不足时从全素材库补齐（正常路径不会走到） */
  if (picked.length < 3) {
    for (const pool of [POOL_ANIMALS, POOL_FRUITS]) {
      for (const shape of pool) {
        for (let count = 1; count <= 5 && picked.length < 3; count += 1) {
          tryPush({ shape, tint: null, count });
        }
      }
    }
  }
  const options: Tile[] = [{ shape: answer.shape, tint: answer.tint || null, count: answer.count }, ...picked];
  shuffleInPlace(options, random);
  return options;
}

/* 生成一道题目：同 (level, seed) 完全可复现，answer 严格由 applyRule 推导 */
export function generatePuzzle(level: number, seed: number): Puzzle {
  const safeLevel = clampLevel(level);
  const random = createSeededRandom(seed >>> 0);
  const typeId = pickOne(random, patternTypesForLevel(safeLevel));
  const spec = PATTERN_TYPES[typeId];
  const built = buildUnit(typeId, random);
  const show = resolveShow(spec.show, random);
  const sequence: Tile[] = [];
  for (let index = 0; index < show; index += 1) {
    sequence.push(applyRule(built.rule, built.unit, index));
  }
  const answer = applyRule(built.rule, built.unit, show);
  const options = generateOptions(answer, (seed >>> 0) + 40503);
  return {
    level: safeLevel,
    type: typeId,
    kind: spec.kind,
    rule: built.rule,
    unit: built.unit,
    sequence,
    answer,
    options,
    patternDesc: spec.desc,
  };
}

/* 星级：首答全部答对 3 星，正确率不低于三分之二 2 星，其余 1 星 */
export function starRating(correct: number, total: number): number {
  if (!(total > 0)) return 1;
  const safe = Math.min(Math.max(correct, 0), total);
  if (safe === total) return 3;
  if (safe * 3 >= total * 2) return 2;
  return 1;
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底（与静态线读写代码语义一致）—— */

/* 已解锁关数解析：缺失 / 非数字收敛到 1，越界收敛到 [1, 关卡总数] */
export function parseUnlockedLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? clampLevel(parsed) : 1;
}

/* 星级解析：缺失 / 非正数按 0，超过 3 收敛到 3 */
export function parseStarsValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(parsed, 3);
}

/* 图案项的可读描述（备选 / 序列卡的 aria-label 用）：有色图形报“色调 + 形状”，
   emoji 图案数量大于 1 时报“emoji × 数量” */
export function describeTile(tile: Tile): string {
  if (tile.tint) {
    return `${TINT_LABELS[tile.tint] || tile.tint}${SHAPE_LABELS[tile.shape] || tile.shape}`;
  }
  return tile.count > 1 ? `${tile.shape} × ${tile.count}` : tile.shape;
}
