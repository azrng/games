/*
 * 数学小勇士纯逻辑层：12 关题库生成器（运算范围与静态线 src/math-hero/script.js 逐值一致）、
 * 出题策略（错题间隔复习 + 近期题目去重）、答案判定、连对得分与下落速度成长、
 * 星级 / 解锁判定、存档 mathHeroSaveV1 的结构与坏数据兜底、每日挑战配置。
 * 与 DOM / React 完全解耦、零 import，可被 npx tsx 直跑断言。
 */

/* 单道题目：text 为展示算式（乘除用 × ÷、减号用 −），ans 为整数答案 */
export interface Question {
  text: string;
  ans: number;
}

/* 题目生成器签名 */
export type QuestionGen = () => Question;

/* 关卡配置：speed 为怪兽每秒下落高度（占战场高度百分比），goal 为过关所需答对题数；
   count 在静态线定义但未被消费，保留字段完整性 */
export interface LevelConfig {
  name: string;
  icon: string;
  count: number;
  speed: number;
  goal: number;
  gen: QuestionGen;
}

/* —— 基础随机工具（与静态线 rnd / pick / clamp 语义一致）—— */

/* 闭区间随机整数 [a, b] */
export function rnd(a: number, b: number): number {
  return Math.floor(Math.random() * (b - a + 1)) + a;
}

/* 随机取一个元素 */
export function pick<T>(arr: readonly T[]): T {
  return arr[rnd(0, arr.length - 1)];
}

/* 数值夹取 */
export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

/* —— 12 个题目生成器：运算范围逐值照抄静态线 —— */

/* 10 以内加法：和不超过 10 */
export function genAdd10(): Question {
  const a = rnd(1, 9), b = rnd(1, 10 - a);
  return { text: `${a} + ${b}`, ans: a + b };
}

/* 10 以内减法：差不为负 */
export function genSub10(): Question {
  const a = rnd(1, 10), b = rnd(1, a);
  return { text: `${a} − ${b}`, ans: a - b };
}

/* 10 以内混合：加减各半 */
export function genMix10(): Question {
  return Math.random() < 0.5 ? genAdd10() : genSub10();
}

/* 20 以内加法：60% 出进位加法（和 11~20），其余和不超过 20 */
export function genAdd20(): Question {
  if (Math.random() < 0.6) {
    const a = rnd(3, 9), b = rnd(11 - a, 20 - a);
    return { text: `${a} + ${b}`, ans: a + b };
  }
  const a = rnd(2, 9), b = rnd(2, 20 - a);
  return { text: `${a} + ${b}`, ans: a + b };
}

/* 20 以内减法：被减数 11~18，减数 1~9，差为一位数 */
export function genSub20(): Question {
  const a = rnd(11, 18), b = rnd(a - 9, 9);
  return { text: `${a} − ${b}`, ans: a - b };
}

/* 20 以内混合：加减各半 */
export function genMix20(): Question {
  return Math.random() < 0.5 ? genAdd20() : genSub20();
}

/* 乘法口诀 1~5：两数都在 2~5 / 2~9 内 */
export function genMul15(): Question {
  const a = rnd(2, 5), b = rnd(2, 9);
  return { text: `${a} × ${b}`, ans: a * b };
}

/* 乘法口诀 6~9：首数 6~9 */
export function genMul69(): Question {
  const a = rnd(6, 9), b = rnd(2, 9);
  return { text: `${a} × ${b}`, ans: a * b };
}

/* 表内除法：商与除数都在 2~9，被除数为乘积 */
export function genDiv(): Question {
  const d = rnd(2, 9), t = rnd(2, 9);
  return { text: `${d * t} ÷ ${d}`, ans: t };
}

/* 两位数加法：和不超过 100 且两数均两位 */
export function genAdd100(): Question {
  const a = rnd(11, 79), b = rnd(11, 100 - a);
  return { text: `${a} + ${b}`, ans: a + b };
}

/* 两位数减法：被减数 31~99，减数 11~（被减数-10），差至少 10 */
export function genSub100(): Question {
  const a = rnd(31, 99), b = rnd(11, a - 10);
  return { text: `${a} − ${b}`, ans: a - b };
}

/* 混合大挑战：乘加 / 乘减 / 连加减四类三步算式 */
export function genMixBig(): Question {
  const r = Math.random();
  if (r < 0.35) {
    const a = rnd(2, 9), b = rnd(2, 9), c = rnd(2, 30);
    return { text: `${a} × ${b} + ${c}`, ans: a * b + c };
  }
  if (r < 0.6) {
    const a = rnd(2, 9), b = rnd(2, 9), c = rnd(2, a * b - 1);
    return { text: `${a} × ${b} − ${c}`, ans: a * b - c };
  }
  if (r < 0.8) {
    const a = rnd(11, 49), b = rnd(11, 49), c = rnd(2, 20);
    return { text: `${a} + ${b} − ${c}`, ans: a + b - c };
  }
  const a = rnd(21, 60), b = rnd(2, 20), c = rnd(2, 20);
  return { text: `${a} − ${b} + ${c}`, ans: a - b + c };
}

/* 12 个关卡：顺序 / 名称 / 图标 / 速度 / 目标题数照抄静态线 LEVELS */
export const LEVELS: LevelConfig[] = [
  { name: '10以内加法', icon: '➕', count: 3, speed: 7, goal: 8, gen: genAdd10 },
  { name: '10以内减法', icon: '➖', count: 3, speed: 7, goal: 8, gen: genSub10 },
  { name: '10以内混合', icon: '🎈', count: 3, speed: 7.5, goal: 8, gen: genMix10 },
  { name: '20以内加法', icon: '🧮', count: 3, speed: 8, goal: 9, gen: genAdd20 },
  { name: '20以内减法', icon: '🪄', count: 3, speed: 8, goal: 9, gen: genSub20 },
  { name: '20以内混合', icon: '⚡', count: 4, speed: 8.5, goal: 9, gen: genMix20 },
  { name: '乘法口诀1~5', icon: '✖️', count: 3, speed: 8.5, goal: 10, gen: genMul15 },
  { name: '乘法口诀6~9', icon: '🔥', count: 4, speed: 9, goal: 10, gen: genMul69 },
  { name: '表内除法', icon: '🍎', count: 4, speed: 9, goal: 10, gen: genDiv },
  { name: '两位数加法', icon: '🚀', count: 3, speed: 9.5, goal: 10, gen: genAdd100 },
  { name: '两位数减法', icon: '🎯', count: 3, speed: 9.5, goal: 10, gen: genSub100 },
  { name: '混合大挑战', icon: '👑', count: 4, speed: 10.5, goal: 12, gen: genMixBig },
];

export const LEVEL_COUNT = LEVELS.length;
/* 每关满星 3 颗 */
export const MAX_STARS_PER_LEVEL = 3;
/* 全部关卡总星数（首页 ⭐ x/36） */
export const TOTAL_STARS = LEVEL_COUNT * MAX_STARS_PER_LEVEL;

/* 选关分组标题：[起始关下标, 标题] */
export const GROUPS: ReadonlyArray<readonly [number, string]> = [
  [0, '🌱 入门（第1~3关）'],
  [3, '🚀 进阶（第4~6关）'],
  [6, '✖️ 乘除法（第7~9关）'],
  [9, '🏆 大挑战（第10~12关）'],
];

/* 怪兽造型池 */
export const MONSTERS: readonly string[] = ['👾', '🐙', '👻', '🤖', '👹', '🐸', '🦊', '🐷', '🐲', '🦖', '🐵', '🦉'];

/* 每日挑战参数（静态线 mStart daily 分支） */
export const DAILY_COUNT = 4;
export const DAILY_SPEED = 9;

/* 本地日期 YYYY-MM-DD（与静态线 dateStr 一致，作每日挑战记录键） */
export function dateStr(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/* —— 存档：键 mathHeroSaveV1，与静态线双线互通 —— */

/* 存档结构：字段名与缺省值逐字段照抄静态线；额外字段合并保留，React 写回不丢数据 */
export interface MathHeroSave {
  /* 各关历史最高星级：键为关卡下标的十进制字符串（"0"~"11"），值 0~3 */
  stars: Record<string, number>;
  /* 音效开关（缺省开） */
  sound: boolean;
  /* 语音读题开关（缺省关） */
  speech: boolean;
  /* 第 1 关首次开始时的新手提示是否已展示 */
  seenTip: boolean;
  /* 每日挑战最佳答对题数：键为 YYYY-MM-DD */
  daily: Record<string, number>;
  /* 静态线 Object.assign 合并写入的未知字段原样保留 */
  [key: string]: unknown;
}

export const MATH_HERO_SAVE_KEY = 'mathHeroSaveV1';

/* 缺省存档（与静态线初始值一致） */
export function createDefaultSave(): MathHeroSave {
  return { stars: {}, sound: true, speech: false, seenTip: false, daily: {} };
}

/* 判定是否为普通对象（数组不算，避免 stars/daily 被塞进数组后行为异常） */
function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/* 数字映射清洗：只保留有限数值项（JSON 里不会出现 NaN/Infinity，非数值项丢弃） */
function sanitizeNumberRecord(v: unknown): Record<string, number> {
  if (!isPlainObject(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, n] of Object.entries(v)) {
    if (typeof n === 'number' && Number.isFinite(n)) out[k] = n;
  }
  return out;
}

/*
 * 存档解析：语义对齐静态线——JSON 解析失败或非对象时整份用缺省值；
 * 是对象时浅合并到缺省值上（Object.assign），再对五个已知字段做类型兜底
 * （静态线遇坏字段会直接崩溃，React 线回退该字段缺省值，结构不受影响）。
 */
export function loadMathHeroSave(raw: string | null): MathHeroSave {
  const defaults = createDefaultSave();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw ?? 'null');
  } catch {
    parsed = null;
  }
  if (!isPlainObject(parsed)) return defaults;
  const merged = { ...defaults, ...parsed } as Record<string, unknown>;
  return {
    ...merged,
    stars: sanitizeNumberRecord(merged.stars),
    sound: typeof merged.sound === 'boolean' ? merged.sound : defaults.sound,
    speech: typeof merged.speech === 'boolean' ? merged.speech : defaults.speech,
    seenTip: typeof merged.seenTip === 'boolean' ? merged.seenTip : defaults.seenTip,
    daily: sanitizeNumberRecord(merged.daily),
  } as MathHeroSave;
}

/* 取某关星级：缺失 / 非有限数按 0（与静态线 save.stars[i] || 0 兜底一致） */
export function levelStars(save: MathHeroSave, levelIdx: number): number {
  const v = save.stars[String(levelIdx)];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/* 解锁判定：第 1 关恒开放，其余要求上一关拿过星（>0） */
export function isUnlocked(save: MathHeroSave, levelIdx: number): boolean {
  return levelIdx === 0 || levelStars(save, levelIdx - 1) > 0;
}

/* 已获总星数（首页 ⭐ x/36） */
export function totalStars(save: MathHeroSave): number {
  let sum = 0;
  for (const v of Object.values(save.stars)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) sum += v;
  }
  return sum;
}

/* 记录关卡星级：只保留历史最高（返回新对象，不改动入参） */
export function withLevelStars(save: MathHeroSave, levelIdx: number, stars: number): MathHeroSave {
  const next = clamp(Math.round(stars), 0, MAX_STARS_PER_LEVEL);
  const best = Math.max(levelStars(save, levelIdx), next);
  return { ...save, stars: { ...save.stars, [String(levelIdx)]: best } };
}

/* 取某日每日挑战最佳题数 */
export function dailyBest(save: MathHeroSave, key: string): number {
  const v = save.daily[key];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0;
}

/* 记录每日挑战最佳：只保留历史最高（返回新对象，不改动入参） */
export function withDailyBest(save: MathHeroSave, key: string, solved: number): MathHeroSave {
  const best = Math.max(dailyBest(save, key), solved);
  return { ...save, daily: { ...save.daily, [key]: best } };
}

/* 重置进度：只清星星与每日记录，保留开关与新手提示（与静态线重置一致） */
export function withResetProgress(save: MathHeroSave): MathHeroSave {
  return { ...save, stars: {}, daily: {} };
}

/* 每日挑战题目池：所有已解锁关卡的生成器 */
export function dailyGens(save: MathHeroSave): QuestionGen[] {
  return LEVELS.filter((_, i) => isUnlocked(save, i)).map((l) => l.gen);
}

/* 每日挑战配置：goal 为 Infinity（不限题数，答完 3 颗心为止） */
export function makeDailyConfig(save: MathHeroSave): LevelConfig {
  const gens = dailyGens(save);
  return {
    name: '每日挑战',
    icon: '🎁',
    count: DAILY_COUNT,
    speed: DAILY_SPEED,
    goal: Number.POSITIVE_INFINITY,
    gen: () => pick(gens)(),
  };
}

/* —— 出题：错题间隔复习 + 近期去重（与静态线 nextQuestion 一致）—— */

/* 出题结果：q 为新题，lastTexts 为滚动更新后的近期题目文本（保留最多 10 条） */
export interface NextQuestionResult {
  q: Question;
  lastTexts: string[];
}

export function nextQuestion(
  cfg: Pick<LevelConfig, 'gen'>,
  lastTexts: string[],
  wrongQueue: Question[],
): NextQuestionResult {
  let q: Question | null = null;
  /* 30% 概率复习之前做错的题（排除最近 3 题），做间隔重复 */
  if (wrongQueue.length > 0 && Math.random() < 0.3) {
    const pool = wrongQueue.filter((w) => !lastTexts.slice(-3).includes(w.text));
    if (pool.length > 0) q = pick(pool);
  }
  if (!q) {
    /* 最多重试 15 次避免与近期题目重复，实在撞满就随便出一道 */
    for (let i = 0; i < 15; i++) {
      const c = cfg.gen();
      if (!lastTexts.includes(c.text)) {
        q = c;
        break;
      }
    }
    if (!q) q = cfg.gen();
  }
  const nextTexts = [...lastTexts, q.text];
  if (nextTexts.length > 10) nextTexts.shift();
  return { q, lastTexts: nextTexts };
}

/* 登记做错题：按题目对象去重，队列最多保留 6 条（与静态线 rememberWrong 一致） */
export function rememberWrong(queue: Question[], q: Question): Question[] {
  if (queue.includes(q)) return queue;
  const next = [...queue, q];
  if (next.length > 6) next.shift();
  return next;
}

/* —— 判定与成长 —— */

/* 答案判定：与静态线 +input === q.ans 等价；空输入直接判不通过
 * （静态线在判定前拦截空输入，此处兜底避免 Number('') === 0 的歧义） */
export function isAnswerCorrect(input: string, ans: number): boolean {
  if (input === "") return false;
  return Number(input) === ans;
}

/* 连对得分：10 + min(连对数-1, 8) × 2 */
export function comboPoints(combo: number): number {
  return 10 + Math.min(combo - 1, 8) * 2;
}

/* 下落速度系数范围：开局长时间保持 1，连对加速 / 破防减速都被夹在区间内 */
export const SPEED_FACTOR_MIN = 0.8;
export const SPEED_FACTOR_MAX = 1.8;

/* 计算新的下落速度系数：答对 +0.05、破防 −0.2，夹取到 [0.8, 1.8] */
export function nextSpeedFactor(current: number, delta: number): number {
  return clamp(current + delta, SPEED_FACTOR_MIN, SPEED_FACTOR_MAX);
}

/* 过关星级 = 剩余心数（0~3） */
export function starsFromHearts(hearts: number): number {
  return clamp(hearts, 0, MAX_STARS_PER_LEVEL);
}

/* 怪兽出生参数：横向位置 / 初始高度 / 下落抖动 / 造型 */
export interface SpawnPlan {
  leftPct: number;
  startY: number;
  jitter: number;
  emoji: string;
}

/* 掷一只怪兽：横向 25%~75%，纵向 -(12%~22%)，抖动 -10%~10% */
export function makeSpawnPlan(): SpawnPlan {
  return {
    leftPct: rnd(25, 75),
    startY: -(12 + rnd(0, 10)),
    jitter: rnd(-10, 10) / 100,
    emoji: pick(MONSTERS),
  };
}
