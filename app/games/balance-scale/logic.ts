/*
 * 天平称重纯逻辑层：有理数四则 / 等量代换求解 / 谜题生成（按档位构建推导链）/ 选项构造 / 星级评定。
 * 行为对齐静态线 src/balance-scale/script.js：mulberry32 种子随机保证同关同题完全可复现，
 * 任何题的答案恒为正整数且不超过 30，代换推导全程精确无浮点误差。
 * 与 DOM/React 完全解耦（零 import），可被 node --experimental-strip-types 直跑断言。
 */

/* 水果图鉴：柠檬固定作为“单位砝码”出现在链底，其他水果的重量都用柠檬数表达 */
export const FRUITS = { lemon: "🍋", apple: "🍎", banana: "🍌", grape: "🍇" } as const;
export type FruitKey = keyof typeof FRUITS;

/* 单台天平的等式：left / right 分别为左右托盘上的水果序列 */
export interface BalanceEquation {
  left: FruitKey[];
  right: FruitKey[];
}

/* 提问方向：1 个 target 等于几个 unit */
export interface BalanceQuestionDirection {
  target: FruitKey;
  unit: FruitKey;
}

/* 生成的单题：answer 恒为正整数且 ≤ 30 */
export interface BalanceQuestion {
  equations: BalanceEquation[];
  question: BalanceQuestionDirection;
  answer: number;
}

/* 有理数：den 恒正且与 num 已约分 */
export interface Ratio {
  num: number;
  den: number;
}

/* 档位号：1 单天平直接倍数、2 两步推导、3 双天平组合、4 三元链推理 */
export type Tier = 1 | 2 | 3 | 4;

export interface LevelConfig {
  tier: Tier;
  maxMultiplier: number;
}

export const BASE_SEED = 20261010;
export const QUESTIONS_PER_LEVEL = 4;
export const LEVEL_COUNT = 12;

/* 每关单段倍数上限：档位内逐关放宽，保证任何题的答案（倍数乘积或加权和）不超过 30 */
export const LEVEL_MULTIPLIER_MAX: Record<number, number> = {
  1: 3,
  2: 4,
  3: 5,
  4: 3,
  5: 3,
  6: 4,
  7: 4,
  8: 5,
  9: 5,
  10: 3,
  11: 4,
  12: 5,
};

/* 档位角标文案：告诉小朋友这一题要看几台天平、推理几步 */
export const TIER_LABELS: Record<Tier, string> = {
  1: "单天平 · 直接倍数",
  2: "两步推导",
  3: "双天平组合",
  4: "三元链推理",
};

/* mulberry32 种子随机数，保证同种子题目完全可复现 */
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

/* ---------- 有理数四则：den 恒正且已约分，代换推导全程精确无浮点误差 ---------- */

function ratioGcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function makeRatio(num: number, den: number): Ratio {
  const sign = den < 0 ? -1 : 1;
  const divisor = ratioGcd(num, den);
  return { num: (sign * num) / divisor, den: (sign * den) / divisor };
}

const RATIO_ZERO: Ratio = { num: 0, den: 1 };
const RATIO_ONE: Ratio = { num: 1, den: 1 };

function ratioAdd(a: Ratio, b: Ratio): Ratio {
  return makeRatio(a.num * b.den + b.num * a.den, a.den * b.den);
}

function ratioSub(a: Ratio, b: Ratio): Ratio {
  return makeRatio(a.num * b.den - b.num * a.den, a.den * b.den);
}

function ratioNeg(a: Ratio): Ratio {
  return { num: -a.num, den: a.den };
}

function ratioDiv(a: Ratio, b: Ratio): Ratio | null {
  if (b.num === 0) return null;
  return makeRatio(a.num * b.den, a.den * b.num);
}

/* 累加一组水果的已知重量；遇到未解水果返回 null（前置检查已排除，仅为类型完整性兜底） */
function sumKnown(keys: FruitKey[], values: Map<FruitKey, Ratio>): Ratio | null {
  let total = RATIO_ZERO;
  for (const key of keys) {
    const value = values.get(key);
    if (!value) return null;
    total = ratioAdd(total, value);
  }
  return total;
}

/* ---------- 代换法求解：把 unit 固定为 1，反复挑选“只含一个未知水果”的等式把它解出来；
   全部解出后回代校验能校验的等式两侧平衡。目标无法解出、非正整数或等式矛盾时返回 null ---------- */
export function solveEquation(equations: BalanceEquation[], target: FruitKey, unit: FruitKey): number | null {
  const values = new Map<FruitKey, Ratio>([[unit, RATIO_ONE]]);
  let progress = true;
  while (progress) {
    progress = false;
    for (const eq of equations) {
      const fruits = Array.from(new Set<FruitKey>([...eq.left, ...eq.right]));
      const unknowns = fruits.filter((fruit) => !values.has(fruit));
      if (unknowns.length !== 1) continue;
      const unknown = unknowns[0];
      let coef = RATIO_ZERO;
      let rest = RATIO_ZERO;
      for (const key of eq.left) {
        if (key === unknown) {
          coef = ratioAdd(coef, RATIO_ONE);
        } else {
          const known = values.get(key);
          /* unknowns.length === 1 已保证其余水果均有解，此分支按构造不可达 */
          if (!known) return null;
          rest = ratioAdd(rest, known);
        }
      }
      for (const key of eq.right) {
        if (key === unknown) {
          coef = ratioSub(coef, RATIO_ONE);
        } else {
          const known = values.get(key);
          if (!known) return null;
          rest = ratioSub(rest, known);
        }
      }
      /* coef × v + rest = 0 → v = −rest / coef */
      const solved = ratioDiv(ratioNeg(rest), coef);
      if (!solved) return null;
      values.set(unknown, solved);
      progress = true;
    }
  }
  const result = values.get(target);
  if (!result || result.den !== 1 || result.num <= 0) return null;
  /* 含无法求解水果的等式属于无关冗余，跳过；能校验的等式必须两侧平衡 */
  for (const eq of equations) {
    const fruits = [...eq.left, ...eq.right];
    if (fruits.some((fruit) => !values.has(fruit))) continue;
    const leftSum = sumKnown(eq.left, values);
    const rightSum = sumKnown(eq.right, values);
    if (!leftSum || !rightSum || ratioSub(leftSum, rightSum).num !== 0) return null;
  }
  return result.num;
}

/* ---------- 题目生成：按档位构建“推导链”，联立恰有唯一整数解且无循环引用 ---------- */

/* 关卡档位：1-3 单天平直接倍数、4-6 两步推导、7-9 双天平组合、10-12 三元链 */
export function levelConfig(level: number): LevelConfig {
  const tier: Tier = level <= 3 ? 1 : level <= 6 ? 2 : level <= 9 ? 3 : 4;
  return { tier, maxMultiplier: LEVEL_MULTIPLIER_MAX[level] ?? 5 };
}

/* 题目种子 = 基础种子 + 关卡/题号各自乘奇数 */
export function questionSeed(level: number, index: number): number {
  return (BASE_SEED + level * 3571 + index * 97) >>> 0;
}

function repeatFruit(fruit: FruitKey, count: number): FruitKey[] {
  return new Array<FruitKey>(count).fill(fruit);
}

/* 档位一：单条等式直接倍数。柠檬随机放在轻侧或重侧，形成 1🍎=?🍋 / 1🍋=?🍎 两种提问方向，
   两种方向的答案都等于倍数 k，天然满足“只出整除题” */
function generateTierOne(config: LevelConfig, random: () => number): BalanceQuestion {
  const pool: FruitKey[] = ["apple", "banana", "grape"];
  const partner = pool[Math.floor(random() * pool.length)];
  const multiplier = 2 + Math.floor(random() * (config.maxMultiplier - 1));
  const lemonHeavy = random() < 0.5;
  const heavy: FruitKey = lemonHeavy ? "lemon" : partner;
  const light: FruitKey = lemonHeavy ? partner : "lemon";
  return {
    equations: [{ left: [heavy], right: repeatFruit(light, multiplier) }],
    question: { target: heavy, unit: light },
    answer: multiplier,
  };
}

/* 档位二/三：柠檬 → 中间水果 → 重物 的两段倍数链，两台天平各锁一段；
   档位二固定问“重物 = ?柠檬”（两步连乘），档位三扩展到任意可整除的提问方向 */
function generateChain(config: LevelConfig, random: () => number, askProductOnly: boolean): BalanceQuestion {
  const pool: FruitKey[] = ["apple", "banana", "grape"];
  const mid = pool[Math.floor(random() * pool.length)];
  let heavy: FruitKey = pool[Math.floor(random() * pool.length)];
  while (heavy === mid) {
    heavy = pool[Math.floor(random() * pool.length)];
  }
  const midMultiplier = 2 + Math.floor(random() * (config.maxMultiplier - 1));
  const heavyMultiplier = 2 + Math.floor(random() * (config.maxMultiplier - 1));
  const equations: BalanceEquation[] = [
    { left: [mid], right: repeatFruit("lemon", midMultiplier) },
    { left: [heavy], right: repeatFruit(mid, heavyMultiplier) },
  ];
  const directions: { target: FruitKey; unit: FruitKey; answer: number }[] = [
    { target: heavy, unit: "lemon", answer: midMultiplier * heavyMultiplier },
    { target: heavy, unit: mid, answer: heavyMultiplier },
    { target: mid, unit: "lemon", answer: midMultiplier },
  ];
  const direction = askProductOnly ? directions[0] : directions[Math.floor(random() * directions.length)];
  return {
    equations,
    question: { target: direction.target, unit: direction.unit },
    answer: direction.answer,
  };
}

/* 档位四：三元链 —— 🍎=a🍋、🍌=b🍎、🍇=🍌+c🍋（和式），三台天平；
   答案直接由代换法解出，保持“生成器与求解器同一口径” */
function generateTierFour(config: LevelConfig, random: () => number): BalanceQuestion {
  const appleTimes = 2 + Math.floor(random() * (config.maxMultiplier - 1));
  const bananaTimes = 2 + Math.floor(random() * (config.maxMultiplier - 1));
  const extraLemons = 1 + Math.floor(random() * 2);
  const equations: BalanceEquation[] = [
    { left: ["apple"], right: repeatFruit("lemon", appleTimes) },
    { left: ["banana"], right: repeatFruit("apple", bananaTimes) },
    { left: ["grape"], right: ["banana", ...repeatFruit("lemon", extraLemons)] },
  ];
  const choices: BalanceQuestionDirection[] = [
    { target: "grape", unit: "lemon" },
    { target: "banana", unit: "lemon" },
    { target: "apple", unit: "lemon" },
  ];
  const question = choices[Math.floor(random() * choices.length)];
  const solved = solveEquation(equations, question.target, question.unit);
  /* 三条等式恰好覆盖全部水果且无环，代换必然得到正整数解；此分支按构造不可达，
     真触发说明生成器被改动破坏，直接抛错而不是悄悄产出坏题 */
  if (solved === null) {
    throw new Error("balance-scale: tier-4 chain must always be solvable");
  }
  return { equations, question, answer: solved };
}

/* 生成单题：answer 恒为正整数且 ≤ 30 */
export function generateEquation(level: number, seed: number): BalanceQuestion {
  const config = levelConfig(level);
  const random = createSeededRandom(seed);
  if (config.tier === 1) return generateTierOne(config, random);
  if (config.tier === 2) return generateChain(config, random, true);
  if (config.tier === 3) return generateChain(config, random, false);
  return generateTierFour(config, random);
}

/* 构造 4 个互异非负选项：候选取 answer±1/±2/±3，过滤负数与重复后随机抽 3 个，
   不足时从 answer+4 向后补齐，最后 Fisher-Yates 洗牌打乱正确项位置 */
export function generateOptions(answer: number, seed: number): number[] {
  const random = createSeededRandom(seed);
  const pool: number[] = [];
  for (const delta of [-3, -2, -1, 1, 2, 3]) {
    const candidate = answer + delta;
    if (candidate >= 0 && candidate !== answer && !pool.includes(candidate)) {
      pool.push(candidate);
    }
  }
  const options = [answer];
  while (options.length < 4 && pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    options.push(pool.splice(index, 1)[0]);
  }
  let extra = answer + 4;
  while (options.length < 4) {
    if (!options.includes(extra)) options.push(extra);
    extra += 1;
  }
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = options[i];
    options[i] = options[j];
    options[j] = tmp;
  }
  return options;
}

/* 星级：4 题全对 3 星，首答正确 ≥75%（4 题即 ≥3 题）2 星，其余 1 星 */
export function starRating(correct: number, total: number): number {
  if (correct >= total) return 3;
  if (correct >= Math.ceil(total * 0.75)) return 2;
  return 1;
}

/* ---------- 文案渲染 ---------- */

/* 等式的 emoji 文案：同组水果重复展示（超过 6 个折叠为 ×n 兜底），组和之间用 + 连接 */
export function groupFruits(fruits: FruitKey[]): string {
  const counts = new Map<FruitKey, number>();
  for (const fruit of fruits) {
    counts.set(fruit, (counts.get(fruit) ?? 0) + 1);
  }
  const parts: string[] = [];
  for (const [fruit, count] of counts) {
    parts.push(count > 6 ? `${FRUITS[fruit]}×${count}` : FRUITS[fruit].repeat(count));
  }
  return parts.join(" + ");
}

export function formatEquation(equation: BalanceEquation): string {
  return `${groupFruits(equation.left)} = ${groupFruits(equation.right)}`;
}

/* 题面提问文案 */
export function questionText(question: BalanceQuestionDirection): string {
  return `1 个${FRUITS[question.target]} = 几个${FRUITS[question.unit]}？`;
}

/* ---------- 存档值解析：输入一律视为不可信字符串，坏值兜底与静态线读写口径一致 ---------- */

/* 解锁进度：缺失 / 负数 / 坏值按第 1 关，越界收敛到 [1, LEVEL_COUNT] */
export function parseUnlockedLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, LEVEL_COUNT) : 1;
}

/* 星级：缺失 / 负数 / 坏值按 0（正常生成值恒为 1~3，与静态线一致不设上限） */
export function parseStars(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
