/*
 * 汉字拼字纯逻辑层：组合规范键 / 题库配对查找 / 种子随机与洗牌 / 关卡生成 / 星级评定 / 存档值解析。
 * 行为对齐静态线 src/hanzi-parts/script.js：mulberry32 种子随机保证同种子关卡完全可复现；
 * 关卡目标字的部件两两互不相交（部件池每部件仅一张卡，共用部件会让关卡必然无法通关）；
 * 题库作为参数传入（不 import data.ts），与 DOM/React 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言。
 */

/* 题库条目：两个部件直观组合的合体字，字段与静态线 hanndata.js 一致 */
export interface HanziEntry {
  char: string;
  parts: [string, string];
  pinyin: string;
  word: string;
}

/* 关卡档位：目标字数量与部件池规模 */
export interface LevelConfig {
  targetCount: number;
  poolSize: number;
}

export interface GeneratedLevel {
  /* 本关目标字（互不相同且部件互不相交） */
  targets: HanziEntry[];
  /* 部件池：全部所需部件（去重）+ 干扰部件，已整体打乱 */
  pool: string[];
}

/* 注入式随机源：返回 [0, 1) 的伪随机数，测试可用固定序列替代 */
export type SeededRandom = () => number;

export const SLUG = "hanzi-parts";
/* 关卡种子基数：同一关卡每局生成同一布局 */
export const BASE_SEED = 20261010;
/* 关卡总数 */
export const LEVEL_TOTAL = 12;
/* 双部件飞入合成台的动画时长（毫秒），期间锁定输入，结束后才结算拼字结果 */
export const FLY_DURATION_MS = 340;
/* 拼错抖动提示时长（毫秒），结束后清空选择并解锁 */
export const SHAKE_DURATION_MS = 480;
/* 全部拼中后等待结算弹窗弹出的延时（毫秒），对齐静态线 setTimeout(showWinModal, 650) */
export const WIN_MODAL_DELAY_MS = 650;

/* mulberry32 种子随机数，保证同种子关卡可复现 */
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

export function levelCount(): number {
  return LEVEL_TOTAL;
}

/* 关卡档位：1-4 关 3 字（池 6）、5-8 关 4 字（池 8）、9-12 关 5 字（池 10） */
export function levelConfig(level: number): LevelConfig {
  if (level <= 4) return { targetCount: 3, poolSize: 6 };
  if (level <= 8) return { targetCount: 4, poolSize: 8 };
  return { targetCount: 5, poolSize: 10 };
}

export function levelSeed(level: number): number {
  return (BASE_SEED + level * 6271) >>> 0;
}

/* 关卡号收敛到 [1, 关卡总数]，对齐静态线 startLevel 的 Math.min(Math.max(1, level), levelCount()) */
export function clampLevel(level: number): number {
  return Math.min(Math.max(1, level), LEVEL_TOTAL);
}

/* 组合规范键：部件按字典序排序后拼接，保证 日+月 与 月+日 等价 */
export function combinationKey(a: string, b: string): string {
  return [a, b].slice().sort().join("+");
}

/* 在给定字库中查找两部件能组成的字条目，顺序无关；找不到返回 null */
export function tryCombine(data: HanziEntry[], a: string, b: string): HanziEntry | null {
  const key = combinationKey(a, b);
  for (const entry of data) {
    if (combinationKey(entry.parts[0], entry.parts[1]) === key) return entry;
  }
  return null;
}

/* 星级只看失误次数：0 失误三星、不超过 3 次两星、其余一星 */
export function starRating(mistakes: number): number {
  if (mistakes <= 0) return 3;
  if (mistakes <= 3) return 2;
  return 1;
}

/* 用种子随机打乱数组副本（Fisher-Yates），不修改原数组 */
export function seededShuffle<T>(list: T[], random: SeededRandom): T[] {
  const next = list.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

/* 关卡生成：抽目标字（组合键互异且部件跨目标唯一）+ 干扰部件，同种子结果完全一致。
   目标只取两个部件不同的字：部件池要求互异，林=木+木这类同部件字需要两张相同部件卡才能拼出。
   部件还必须跨目标唯一：共用部件在池里只出一张卡，拼掉一个目标后另一目标就永远缺卡，关卡必然无法通关；
   贪心抽取在约束下可能凑不满目标数，用 attempt 递增派生种子确定性重抽 */
export function generateLevel(data: HanziEntry[], level: number, seed: number): GeneratedLevel {
  const config = levelConfig(level);
  const candidates: HanziEntry[] = [];
  for (const entry of data) {
    if (entry.parts[0] !== entry.parts[1]) candidates.push(entry);
  }

  const MAX_ATTEMPTS = 200;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const random = createSeededRandom(((seed >>> 0) + level * 7919 + attempt * 104729) >>> 0);
    const targets: HanziEntry[] = [];
    const usedKeys = new Set<string>();
    const usedParts = new Set<string>();
    for (const entry of seededShuffle(candidates, random)) {
      const key = combinationKey(entry.parts[0], entry.parts[1]);
      if (usedKeys.has(key)) continue;
      /* 部件跨目标唯一：任一部件已被先前目标占用就跳过，避免共用部件卡被拼废 */
      if (usedParts.has(entry.parts[0]) || usedParts.has(entry.parts[1])) continue;
      usedKeys.add(key);
      usedParts.add(entry.parts[0]);
      usedParts.add(entry.parts[1]);
      targets.push(entry);
      if (targets.length === config.targetCount) break;
    }
    if (targets.length < config.targetCount) continue;

    /* 部件池 = 全部所需部件（去重）+ 干扰部件，整体打乱后输出 */
    const pool: string[] = [];
    const inPool = new Set<string>();
    const addPart = (part: string) => {
      if (!inPool.has(part)) {
        inPool.add(part);
        pool.push(part);
      }
    };
    for (const entry of targets) {
      addPart(entry.parts[0]);
      addPart(entry.parts[1]);
    }
    const bankParts: string[] = [];
    for (const entry of data) {
      for (const part of entry.parts) {
        if (!inPool.has(part)) bankParts.push(part);
      }
    }
    const shuffledBank = seededShuffle(bankParts, random);
    const distractorCount = Math.max(0, config.poolSize - pool.length);
    for (let i = 0; i < distractorCount && i < shuffledBank.length; i += 1) {
      addPart(shuffledBank[i]);
    }
    return { targets, pool: seededShuffle(pool, random) };
  }
  /* 正常题库不会走到这里；兜底报错避免静默生成无法通关的关卡 */
  throw new Error(
    `hanzi-parts: 第 ${level} 关重试 ${MAX_ATTEMPTS} 次仍凑不满 ${config.targetCount} 个部件互不相交的目标字`,
  );
}

/* 解析已解锁关卡：正整数有效，否则回退第 1 关（口径与静态线 loadUnlockedLevel 一致） */
export function parseUnlockedLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/* 解析关卡星级：1-3 有效，其余（含未玩过的缺失值）返回 0（口径与静态线 loadStars 一致） */
export function parseStars(raw: string | null): number {
  const parsed = Number.parseInt(raw || "", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 3 ? parsed : 0;
}
