/*
 * 24 点纯逻辑层：精确分数运算、求解器、出题与难度档定义。
 * 行为对齐静态线 src/math-24/script.js：全程有理数精确求值（无浮点、无容差），
 * 除以 0 返回 null 表示非法合成，解法排序为整数值路径优先、短表达式优先。
 * 与 DOM/React 完全解耦且零 import，可直接被 node --experimental-strip-types 脚本断言。
 */

export type Tier = "easy" | "normal" | "hard";
export type OpName = "add" | "sub" | "mul" | "div";

/* 精确分数：n/d 已约分且 d > 0 */
export interface Frac {
  n: number;
  d: number;
}

/* 牌面：value 为精确分数，expr 为展示用的表达式串 */
export interface Card {
  value: Frac;
  expr: string;
}

/* 一条解法：expr 为完整表达式串，usedFrac 表示路径出现过非整数中间值 */
export interface Solution {
  expr: string;
  usedFrac: boolean;
}

export interface Puzzle {
  tier: Tier;
  cards: Frac[];
  solutions: Solution[];
}

export interface TierMeta {
  label: string;
  min: number;
  max: number;
  hardOnly: boolean;
}

export interface Operation {
  op: OpName;
  symbol: string;
  commutative: boolean;
  apply: (a: Frac, b: Frac) => Frac | null;
}

export const TARGET: Frac = { n: 24, d: 1 };
export const GENERATE_BUDGET = 400;
export const TIER_ORDER: Tier[] = ["easy", "normal", "hard"];

export const TIER_META: Record<Tier, TierMeta> = {
  easy: { label: "入门档", min: 1, max: 10, hardOnly: false },
  normal: { label: "进阶档", min: 1, max: 13, hardOnly: false },
  hard: { label: "大师档", min: 1, max: 13, hardOnly: true },
};

/* 存档键拼接：与静态线 bestTimeKey/streakKey 逐字一致（双线互通） */
export function bestTimeKey(tier: Tier): string {
  return "math24-best-time-" + tier;
}

export function streakKey(tier: Tier): string {
  return "math24-streak-" + tier;
}

export function formatSeconds(seconds: number): string {
  return seconds.toFixed(1) + "s";
}

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/** 构造并约分；分母为 0 返回 null，负分母归一到正分母 */
export function frac(n: number, d: number): Frac | null {
  if (d === 0) return null;
  if (d < 0) {
    n = -n;
    d = -d;
  }
  const g = gcd(Math.abs(n), d) || 1;
  return { n: n / g, d: d / g };
}

/* 整数牌构造：分母恒为 1，等价于静态线 frac(x, 1) */
function intFrac(value: number): Frac {
  return { n: value, d: 1 };
}

export const fAdd = (a: Frac, b: Frac): Frac | null => frac(a.n * b.d + b.n * a.d, a.d * b.d);
export const fSub = (a: Frac, b: Frac): Frac | null => frac(a.n * b.d - b.n * a.d, a.d * b.d);
export const fMul = (a: Frac, b: Frac): Frac | null => frac(a.n * b.n, a.d * b.d);
export const fDiv = (a: Frac, b: Frac): Frac | null => (b.n === 0 ? null : frac(a.n * b.d, a.d * b.n));
export const fEq = (a: Frac, b: Frac): boolean => a.n === b.n && a.d === b.d;
export const fIsInt = (a: Frac): boolean => a.d === 1;

/** 分数的展示形式：整数直接显示，分数用 a/b */
export function fracToStr(f: Frac): string {
  return f.d === 1 ? String(f.n) : f.n + "/" + f.d;
}

export const OPERATIONS: Operation[] = [
  { op: "add", apply: fAdd, symbol: "+", commutative: true },
  { op: "sub", apply: fSub, symbol: "−", commutative: false },
  { op: "mul", apply: fMul, symbol: "×", commutative: true },
  { op: "div", apply: fDiv, symbol: "÷", commutative: false },
];

export function findOperation(opName: OpName): Operation | undefined {
  return OPERATIONS.find((item) => item.op === opName);
}

/** 由原始牌构造带表达式的卡面（新题与重置共用） */
export function toCards(cards: Frac[]): Card[] {
  return cards.map((value) => ({ value, expr: fracToStr(value) }));
}

/* 求解器内部条目：key 为按值规范化的表达式树串，用于去重 */
interface SearchItem {
  value: Frac;
  expr: string;
  key: string;
  usedFrac: boolean;
}

/** 规范化子树键：交换律节点两子树按字典序排序，保证 a+b 与 b+a 同键 */
function treeKey(a: SearchItem, b: SearchItem, operation: Operation): string {
  if (operation.commutative && a.key > b.key) {
    return "(" + b.key + operation.symbol + a.key + ")";
  }
  return "(" + a.key + operation.symbol + b.key + ")";
}

/** 复合表达式一律加括号，保证字符串无歧义 */
function wrapExpr(a: SearchItem, b: SearchItem, symbol: string): string {
  return "(" + a.expr + symbol + b.expr + ")";
}

/**
 * 求解 24 点。cards 为分数数组（长度 4）。
 * 返回去重后的全部本质不同解法：usedFrac 表示该解法路径出现过非整数中间值
 * （大师档难度依据）；排序为整数值路径优先、短表达式优先。
 * 去重键 = 按值规范化的表达式树串：叶子记牌值，交换律节点的两棵子树按字典序
 * 排序后序列化。重复牌的不同下标来源会得到同一棵树（只留一条），而本质不同
 * 的表达式树键必然不同（不会被误合并漏解）。
 */
export function solve24(cards: Frac[]): Solution[] {
  const items: SearchItem[] = cards.map((value) => ({
    value,
    expr: fracToStr(value),
    key: fracToStr(value),
    usedFrac: !fIsInt(value),
  }));
  const found: Solution[] = [];
  const seen = new Set<string>();

  /* 两两归约搜索：每次任取两张合成一张，递归到只剩一张时判定是否等于 24 */
  const search = (list: SearchItem[]): void => {
    if (list.length === 1) {
      const last = list[0];
      if (!fEq(last.value, TARGET)) return;
      if (seen.has(last.key)) return;
      seen.add(last.key);
      found.push({ expr: last.expr, usedFrac: last.usedFrac });
      return;
    }
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const rest: SearchItem[] = [];
        for (let k = 0; k < list.length; k += 1) {
          if (k !== i && k !== j) rest.push(list[k]);
        }
        for (const operation of OPERATIONS) {
          // 先按“定义方向”试 a∘b；不可交换的运算再补试 b∘a
          const orders: [SearchItem, SearchItem][] = operation.commutative
            ? [[list[i], list[j]]]
            : [
                [list[i], list[j]],
                [list[j], list[i]],
              ];
          for (const pair of orders) {
            const value = operation.apply(pair[0].value, pair[1].value);
            if (!value) continue;
            search([
              ...rest,
              {
                value,
                expr: wrapExpr(pair[0], pair[1], operation.symbol),
                key: treeKey(pair[0], pair[1], operation),
                usedFrac: pair[0].usedFrac || pair[1].usedFrac || !fIsInt(value),
              },
            ]);
          }
        }
      }
    }
  };

  search(items);
  found.sort((a, b) => {
    if (a.usedFrac !== b.usedFrac) return a.usedFrac ? 1 : -1;
    return a.expr.length - b.expr.length;
  });
  return found;
}

/**
 * 出题：随机源可注入以便断言。预算内抽 4 张牌并求解，
 * - 普通档：必有解即返回；
 * - 大师档：要求全部解法都含分数中间值；预算耗尽前退而取“存在分数技巧解法”的题；
 * - 极端兜底（概率近乎为零）：退回经典题 3 3 8 8。
 */
export function generatePuzzle(tier: Tier, random: () => number = Math.random): Puzzle {
  const meta = TIER_META[tier] ?? TIER_META.normal;
  let fallback: Puzzle | null = null;
  for (let attempt = 0; attempt < GENERATE_BUDGET; attempt += 1) {
    const cards: Frac[] = [];
    for (let i = 0; i < 4; i += 1) {
      cards.push(intFrac(meta.min + Math.floor(random() * (meta.max - meta.min + 1))));
    }
    const solutions = solve24(cards);
    if (solutions.length === 0) continue;
    if (!meta.hardOnly) {
      return { tier, cards, solutions };
    }
    if (solutions.every((solution) => solution.usedFrac)) {
      return { tier, cards, solutions };
    }
    // 预算耗尽前的最优兜底：存在含分数中间值解法的题
    if (solutions.some((solution) => solution.usedFrac)) {
      fallback = { tier, cards, solutions };
    }
  }
  if (fallback) return fallback;
  const classic = [intFrac(3), intFrac(3), intFrac(8), intFrac(8)];
  return { tier, cards: classic, solutions: solve24(classic) };
}

/** 两组牌是否为同一多重集（值与张数完全一致） */
export function sameCards(a: Frac[], b: Frac[]): boolean {
  if (a.length !== b.length) return false;
  const keyOf = (cards: Frac[]): string =>
    cards
      .map((value) => fracToStr(value))
      .sort()
      .join(",");
  return keyOf(a) === keyOf(b);
}
