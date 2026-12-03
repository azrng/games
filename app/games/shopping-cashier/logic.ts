/*
 * 购物小掌柜纯逻辑层：种子订单生成（mulberry32）、关卡档位、付款判定、找零判定、
 * 面额拆分、星级与失误减星规则。行为对齐静态线 src/shopping-cashier/script.js（T063 改造版）：
 * 12 关（L1-6 凑整支付 + L7-12 找零输入）、面额全关常开、单价 × 数量购物清单、500 元封顶。
 * 金额口径：全程整数元运算（静态线即如此，题面与面额均为整数元，加减乘除不产生小数），
 * 从源头规避浮点误差，无需转换为「分」。
 * 与 DOM/React 完全解耦、零 import，可被 npx tsx / node --experimental-strip-types 直跑断言。
 */

/* 顾客头像池：种子随机抽取 */
export const CUSTOMERS = ["🧒", "👧", "👦", "👵", "🧑", "👴"];

export const SLUG = "shopping-cashier";
/* 关卡总数与每关订单数 */
export const LEVEL_TOTAL = 12;
export const ORDERS_PER_LEVEL = 5;
/* 订单种子步进：同关相邻订单种子均匀错开 */
export const ORDER_SEED_STEP = 7919;
const BASE_SEED = 20261010;
/* 面额全关常开：1/5/10/20/50/100 元任意关卡都可点 */
export const ALL_DENOMINATIONS = [1, 5, 10, 20, 50, 100];
/* 星级 3 星起步每失误减一星：累计第 4 次（0 星后再错）触发本次回第 1 关 */
export const RUN_RESET_MISTAKES = 4;
/* 同一单找零答错 2 次后亮出正确答案，兜底不卡关 */
export const MAX_CHANGE_ATTEMPTS = 2;

/* 商品池条目：emoji 大图标 + 名称 + 量词 + 常见单价区间（整数元）+ 档位 */
export interface CashierItem {
  emoji: string;
  name: string;
  unit: string;
  minPrice: number;
  maxPrice: number;
  tier: "small" | "big";
}

/* 订单里的商品只保留展示需要的三项 */
export interface OrderItem {
  emoji: string;
  name: string;
  unit: string;
}

/* 一张订单：商品、单价、数量、总价与顾客，全部由种子决定，同种子完全可复现 */
export interface CashierOrder {
  item: OrderItem;
  unitPrice: number;
  qty: number;
  price: number;
  customer: string;
}

/* 关卡档位：凑整关（付正好）在前，找零关（付多了算找零）在后 */
export type LevelMode = "exact" | "change";

export interface CashierLevelConfig {
  mode: LevelMode;
  totalMin: number;
  totalMax: number;
  qtyMin: number;
  qtyMax: number;
  tier: "small" | "big";
}

/* 付款判定结果：exact 恰好 / over 多了 / short 还差，diff 恒为正的差额数值 */
export interface PaymentOutcome {
  result: "exact" | "over" | "short";
  diff: number;
  total: number;
}

/* 找零输入判定：invalid 输入无效（不计失误）/ correct 正确 / more 退多了 / less 退少了 */
export type ChangeCheckResult = "invalid" | "correct" | "more" | "less";

/* 面额张数汇总条目 */
export interface DenomCount {
  value: number;
  count: number;
}

/* 数量 × 单价区间可行组合 */
export interface PriceCombo {
  qty: number;
  low: number;
  high: number;
}

/* 商品池：小件为日用零食文具；大件为家电数码（单价贴近入门/特价档）。
   订单按「单价 × 数量」落进关卡总价值域，大金额不再靠单件虚高定价 */
export const ITEM_POOL: CashierItem[] = [
  { emoji: "🍭", name: "棒棒糖", unit: "支", minPrice: 1, maxPrice: 5, tier: "small" },
  { emoji: "✏️", name: "铅笔", unit: "支", minPrice: 1, maxPrice: 6, tier: "small" },
  { emoji: "🎈", name: "气球", unit: "个", minPrice: 2, maxPrice: 8, tier: "small" },
  { emoji: "🍪", name: "饼干", unit: "盒", minPrice: 2, maxPrice: 8, tier: "small" },
  { emoji: "🥕", name: "胡萝卜", unit: "根", minPrice: 2, maxPrice: 6, tier: "small" },
  { emoji: "🍎", name: "苹果", unit: "个", minPrice: 2, maxPrice: 8, tier: "small" },
  { emoji: "🥛", name: "牛奶", unit: "盒", minPrice: 3, maxPrice: 8, tier: "small" },
  { emoji: "🍌", name: "香蕉", unit: "根", minPrice: 3, maxPrice: 9, tier: "small" },
  { emoji: "🍞", name: "面包", unit: "个", minPrice: 3, maxPrice: 10, tier: "small" },
  { emoji: "🍦", name: "冰淇淋", unit: "个", minPrice: 3, maxPrice: 10, tier: "small" },
  { emoji: "🌽", name: "玉米", unit: "根", minPrice: 3, maxPrice: 8, tier: "small" },
  { emoji: "📓", name: "笔记本", unit: "本", minPrice: 3, maxPrice: 10, tier: "small" },
  { emoji: "🧃", name: "果汁", unit: "盒", minPrice: 4, maxPrice: 10, tier: "small" },
  { emoji: "🥚", name: "鸡蛋", unit: "个", minPrice: 4, maxPrice: 10, tier: "small" },
  { emoji: "🖍️", name: "蜡笔", unit: "盒", minPrice: 5, maxPrice: 12, tier: "small" },
  { emoji: "🧦", name: "袜子", unit: "双", minPrice: 5, maxPrice: 15, tier: "small" },
  { emoji: "🎱", name: "玩具球", unit: "个", minPrice: 5, maxPrice: 15, tier: "small" },
  { emoji: "🃏", name: "卡牌", unit: "张", minPrice: 6, maxPrice: 15, tier: "small" },
  { emoji: "🍇", name: "葡萄", unit: "串", minPrice: 6, maxPrice: 18, tier: "small" },
  { emoji: "🪀", name: "悠悠球", unit: "个", minPrice: 8, maxPrice: 20, tier: "small" },
  { emoji: "🍉", name: "西瓜", unit: "个", minPrice: 8, maxPrice: 25, tier: "small" },
  { emoji: "🧩", name: "拼图", unit: "盒", minPrice: 10, maxPrice: 30, tier: "small" },
  { emoji: "🚗", name: "玩具车", unit: "辆", minPrice: 10, maxPrice: 40, tier: "small" },
  { emoji: "🎁", name: "礼物盒", unit: "个", minPrice: 12, maxPrice: 45, tier: "small" },
  { emoji: "🧢", name: "帽子", unit: "顶", minPrice: 15, maxPrice: 40, tier: "small" },
  { emoji: "🪁", name: "风筝", unit: "只", minPrice: 15, maxPrice: 35, tier: "small" },
  { emoji: "📚", name: "故事书", unit: "本", minPrice: 15, maxPrice: 45, tier: "small" },
  { emoji: "🧸", name: "玩偶熊", unit: "只", minPrice: 15, maxPrice: 50, tier: "small" },
  { emoji: "⚽", name: "足球", unit: "个", minPrice: 20, maxPrice: 60, tier: "small" },
  { emoji: "🎨", name: "画板", unit: "套", minPrice: 20, maxPrice: 60, tier: "small" },
  { emoji: "🏀", name: "篮球", unit: "个", minPrice: 25, maxPrice: 70, tier: "small" },
  { emoji: "🤖", name: "机器人", unit: "个", minPrice: 35, maxPrice: 80, tier: "small" },
  { emoji: "🎹", name: "玩具琴", unit: "台", minPrice: 40, maxPrice: 90, tier: "small" },
  { emoji: "🎒", name: "书包", unit: "个", minPrice: 30, maxPrice: 90, tier: "small" },
  { emoji: "🌬️", name: "电风扇", unit: "台", minPrice: 60, maxPrice: 140, tier: "big" },
  { emoji: "🎧", name: "耳机", unit: "副", minPrice: 80, maxPrice: 250, tier: "big" },
  { emoji: "🍚", name: "电饭煲", unit: "台", minPrice: 120, maxPrice: 260, tier: "big" },
  { emoji: "⌚", name: "电话手表", unit: "块", minPrice: 120, maxPrice: 300, tier: "big" },
  { emoji: "💾", name: "内存条", unit: "条", minPrice: 150, maxPrice: 280, tier: "big" },
  { emoji: "🛴", name: "滑板车", unit: "辆", minPrice: 150, maxPrice: 300, tier: "big" },
  { emoji: "🎮", name: "游戏机", unit: "台", minPrice: 280, maxPrice: 500, tier: "big" },
  { emoji: "📺", name: "电视", unit: "台", minPrice: 300, maxPrice: 500, tier: "big" },
  { emoji: "🎛️", name: "显卡", unit: "块", minPrice: 300, maxPrice: 500, tier: "big" },
  { emoji: "🧊", name: "冰箱", unit: "台", minPrice: 330, maxPrice: 500, tier: "big" },
  { emoji: "🧺", name: "洗衣机", unit: "台", minPrice: 350, maxPrice: 500, tier: "big" },
  { emoji: "❄️", name: "空调", unit: "台", minPrice: 350, maxPrice: 500, tier: "big" },
];

/* mulberry32 种子随机数，保证同种子订单完全可复现 */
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

export function levelSeed(level: number): number {
  return (BASE_SEED + level * 6271) >>> 0;
}

export function orderSeed(level: number, orderIndex: number): number {
  return (levelSeed(level) + orderIndex * ORDER_SEED_STEP) >>> 0;
}

export function levelCount(): number {
  return LEVEL_TOTAL;
}

/* 关卡号兜底：越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  return Math.min(Math.max(level, 1), LEVEL_TOTAL);
}

/* 关卡档位：总价随关卡通升，大金额由「单价 × 数量」与家电数码大件承担 */
export function levelConfig(level: number): CashierLevelConfig {
  if (level <= 3) {
    const floorByLevel = [0, 1, 2, 4];
    return { mode: "exact", totalMin: floorByLevel[level], totalMax: 10, qtyMin: 1, qtyMax: 2, tier: "small" };
  }
  if (level <= 6) {
    const floorByLevel = [0, 0, 0, 0, 6, 8, 10];
    return { mode: "exact", totalMin: floorByLevel[level], totalMax: 30, qtyMin: 1, qtyMax: 5, tier: "small" };
  }
  if (level <= 8) {
    const floorByLevel = [0, 0, 0, 0, 0, 0, 0, 10, 15];
    return { mode: "change", totalMin: floorByLevel[level], totalMax: 50, qtyMin: 1, qtyMax: 6, tier: "small" };
  }
  if (level <= 10) {
    const floorByLevel = [0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 30];
    return { mode: "change", totalMin: floorByLevel[level], totalMax: 99, qtyMin: 1, qtyMax: 10, tier: "small" };
  }
  if (level === 11) {
    return { mode: "change", totalMin: 100, totalMax: 300, qtyMin: 1, qtyMax: 3, tier: "big" };
  }
  return { mode: "change", totalMin: 300, totalMax: 500, qtyMin: 1, qtyMax: 2, tier: "big" };
}

/* 枚举商品在关卡总价值域内可行的「数量 × 单价区间」组合 */
export function unitPriceCombos(item: CashierItem, config: CashierLevelConfig): PriceCombo[] {
  const combos: PriceCombo[] = [];
  for (let qty = config.qtyMin; qty <= config.qtyMax; qty += 1) {
    const low = Math.max(item.minPrice, Math.ceil(config.totalMin / qty));
    const high = Math.min(item.maxPrice, Math.floor(config.totalMax / qty));
    if (low <= high) {
      combos.push({ qty, low, high });
    }
  }
  return combos;
}

/* 大件取整十单价更贴近真实标价、找零更好算，区间内无整十数时回退任意整数 */
export function pickUnitPrice(combo: PriceCombo, tier: "small" | "big", random: () => number): number {
  if (tier === "big") {
    const low10 = Math.ceil(combo.low / 10) * 10;
    const high10 = Math.floor(combo.high / 10) * 10;
    if (low10 <= high10) {
      return low10 + 10 * Math.floor(random() * ((high10 - low10) / 10 + 1));
    }
  }
  return combo.low + Math.floor(random() * (combo.high - combo.low + 1));
}

/* 生成订单：商品、数量、单价、顾客都由种子决定，同种子完全可复现 */
export function generateOrder(level: number, seed: number): CashierOrder {
  const config = levelConfig(level);
  const random = createSeededRandom((seed >>> 0) || orderSeed(level, 0));
  const pool = ITEM_POOL.filter((item) => item.tier === config.tier);
  const candidates = pool.filter((item) => unitPriceCombos(item, config).length > 0);
  const list = candidates.length > 0 ? candidates : pool;
  const item = list[Math.floor(random() * list.length)];
  const combos = unitPriceCombos(item, config);
  const customer = CUSTOMERS[Math.floor(random() * CUSTOMERS.length)];
  if (combos.length === 0) {
    /* 防御分支：整档无可行组合时按 1 件、值域下限出题 */
    return {
      item: { emoji: item.emoji, name: item.name, unit: item.unit },
      unitPrice: config.totalMin,
      qty: 1,
      price: config.totalMin,
      customer,
    };
  }
  const combo = combos[Math.floor(random() * combos.length)];
  const unitPrice = pickUnitPrice(combo, config.tier, random);
  return {
    item: { emoji: item.emoji, name: item.name, unit: item.unit },
    unitPrice,
    qty: combo.qty,
    price: unitPrice * combo.qty,
    customer,
  };
}

export function computeChange(paid: number, price: number): number {
  return paid - price;
}

/* 付款阶段目标恒为价签总价，找零在独立阶段处理 */
export function orderDue(order: CashierOrder): number {
  return order.price;
}

export function sumPayment(selected: number[]): number {
  return selected.reduce((sum, value) => sum + value, 0);
}

/* 付账判定：找零关 over 不算错，由调用方转入找零阶段 */
export function evaluatePayment(selected: number[], due: number): PaymentOutcome {
  const total = sumPayment(selected);
  if (total === due) {
    return { result: "exact", diff: 0, total };
  }
  if (total > due) {
    return { result: "over", diff: total - due, total };
  }
  return { result: "short", diff: due - total, total };
}

/* 找零输入判定：空/负数/非整数视为无效输入不计失误，多退少退给方向提示 */
export function checkChangeInput(raw: string | null | undefined, expected: number): ChangeCheckResult {
  const text = String(raw ?? "").trim();
  if (text === "") {
    return "invalid";
  }
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0) {
    return "invalid";
  }
  if (value === expected) {
    return "correct";
  }
  return value > expected ? "more" : "less";
}

/* 付款台面额张数汇总：按面额从大到小排列 */
export function coinCountSummary(selected: number[]): DenomCount[] {
  const counts = new Map<number, number>();
  for (const value of selected) {
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map((entry) => ({ value: entry[0], count: entry[1] }))
    .sort((a, b) => b.value - a.value);
}

/* 贪心拆分金额：返回 [{value, count}]（面额降序），无法精确表示时返回 null */
export function greedyBreakdown(amount: number, openDenominations: number[]): DenomCount[] | null {
  const sorted = openDenominations.slice().sort((a, b) => b - a);
  let rest = amount;
  const breakdown: DenomCount[] = [];
  for (const value of sorted) {
    if (rest <= 0) break;
    const count = Math.floor(rest / value);
    if (count > 0) {
      breakdown.push({ value, count });
      rest -= count * value;
    }
  }
  return rest === 0 ? breakdown : null;
}

/* 星级只看本关累计失误次数：3 星起步，每失误减一星，最低 0 星 */
export function starRating(mistakes: number): number {
  return Math.max(0, 3 - mistakes);
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底（与静态线读写代码语义一致）—— */

/* 正整数解析（解锁进度）：缺失、非数字或非正数回退 fallback */
export function parsePositiveInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/* 星级解析（静态线 loadStars 语义）：1-3 有效，缺失 / 坏值 / 0 一律按 0 星 */
export function parseStarsValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return parsed >= 1 && parsed <= 3 ? parsed : 0;
}
