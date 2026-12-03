/*
 * 拼音打字乐园 纯逻辑层：存档结构与坏数据兜底、常规/错题特训取字、声调标注、
 * 打字判键推进、星级与连击结算、贴纸集齐判定、选档/结算统计汇总。
 * 行为对齐静态线 src/pinyin-typing/script.js（存储契约 CON-PT001），
 * 与 DOM/React 完全解耦、零 import，随机源可注入便于 Node 断言测试。
 */

/* 静态线 wordbank.js 字库条目结构（wordbankData.ts 机械转换的目标类型）：
 * h 汉字（档内唯一）/ p 拼音字母（小写无调）/ t 声调 0-4 / e 插图 emoji（可空）/ w 例词（可空） */
export interface PtEntry {
  h: string;
  p: string;
  t: number;
  e: string;
  w: string;
}

/* 四档 id：sprout 启蒙 / basic 基础 / rocket 挑战 / advanced 进阶（各档词表独立） */
export type PtTierId = "sprout" | "basic" | "rocket" | "advanced";

/* 四档字库（wordbankData.ts 机械转换的容器类型） */
export interface PtWordbank {
  sprout: PtEntry[];
  basic: PtEntry[];
  rocket: PtEntry[];
  advanced: PtEntry[];
}

/* 五屏（与静态线 switchScreen 的 screen 名一一对应） */
export type PtScreen = "menu" | "play" | "result" | "album" | "review";

/* 档位配置（与静态线 PT_TIERS 逐字一致）：combo 标记挑战/进阶档展示并记录连击 */
export interface PtTier {
  id: PtTierId;
  icon: string;
  name: string;
  age: string;
  combo: boolean;
}

export const PT_TIERS: PtTier[] = [
  { id: "sprout", icon: "🌱", name: "启蒙档", age: "5-6 岁", combo: false },
  { id: "basic", icon: "🌟", name: "基础档", age: "6-7 岁", combo: false },
  { id: "rocket", icon: "🚀", name: "挑战档", age: "7-8 岁", combo: true },
  { id: "advanced", icon: "🎓", name: "进阶档", age: "8-9 岁", combo: true },
];

/* 存档键与静态线逐字一致（双线互通，裸键直存） */
export const PT_SAVE_KEY = "pinyin_typing_save_v1";

/* 每局字数（错题特训为绊过的字不足 8 个时的短局） */
export const PT_ROUND_SIZE = 8;

/* 屏幕键位图三行（QWERTY 布局，展示用） */
export const PT_KB_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;

/* 声调符号表（仅展示，不参与输入判定） */
export const PT_TONE_VOWELS: Record<string, string> = {
  a: "āáǎà",
  o: "ōóǒò",
  e: "ēéěè",
  i: "īíǐì",
  u: "ūúǔù",
};

/* 庆祝彩点与夸奖语（与静态线逐字一致） */
export const PT_CELEBRATION_EMOJIS = ["⭐", "✨", "🌸", "🎉", "💫", "🌈"];
export const PT_PRAISE = ["真棒！", "太厉害了！", "你真聪明！", "继续加油！"];

/* 挑战/进阶档显示连击统计（与静态线 isComboTier 一致） */
export function isComboTier(tierId: PtTierId | null | undefined): boolean {
  const tier = PT_TIERS.find((t) => t.id === tierId);
  return !!(tier && tier.combo);
}

/* 本地存档结构（CON-PT001，字段与静态线 JSON 一一对应，双线互通） */
export interface PtSave {
  version: number;
  muted: boolean;
  /* 各档每字历史最佳星级（1-3） */
  stars: Record<string, Record<string, number>>;
  /* 各档历史最高连击（仅挑战/进阶档写入） */
  bestCombo: Record<string, number>;
  /* 各档每字累计按错次数（小绊脚石，3 星清零） */
  misses: Record<string, Record<string, number>>;
  updatedAt: string;
}

/* 全新默认存档（档位键随 PT_TIERS 扩展，与静态线 defaultSave 一致） */
export function defaultSave(): PtSave {
  const stars: Record<string, Record<string, number>> = {};
  const bestCombo: Record<string, number> = {};
  const misses: Record<string, Record<string, number>> = {};
  for (const tier of PT_TIERS) {
    stars[tier.id] = {};
    bestCombo[tier.id] = 0;
    misses[tier.id] = {};
  }
  return { version: 1, muted: false, stars, bestCombo, misses, updatedAt: "" };
}

/*
 * 存档读取兜底（与静态线 loadSave 的解析段一致；localStorage / JSON.parse 由上层负责）：
 * 非对象或版本不符一律重置默认；星级只收 1-3、连击只收正数（向下取整）、
 * 按错只收正整数，越界值静默丢弃；旧存档缺字段保持默认空表（自动补档位键）。
 */
export function normalizeSave(raw: unknown): PtSave {
  const save = defaultSave();
  if (!raw || typeof raw !== "object") return defaultSave();
  const parsed = raw as {
    version?: unknown;
    muted?: unknown;
    stars?: Record<string, unknown>;
    bestCombo?: Record<string, unknown>;
    misses?: Record<string, unknown>;
  };
  if (parsed.version !== 1) return defaultSave();
  if (typeof parsed.muted === "boolean") save.muted = parsed.muted;
  for (const tier of PT_TIERS) {
    const tierStars = parsed.stars && parsed.stars[tier.id];
    if (tierStars && typeof tierStars === "object") {
      for (const [hanzi, value] of Object.entries(tierStars as Record<string, unknown>)) {
        const v = Number(value);
        if (v >= 1 && v <= 3) save.stars[tier.id][hanzi] = v;
      }
    }
    const best = Number(parsed.bestCombo && parsed.bestCombo[tier.id]);
    if (best > 0) save.bestCombo[tier.id] = Math.floor(best);
    // 小绊脚石：旧存档缺字段时保持默认空表；只收正整数
    const tierMisses = parsed.misses && parsed.misses[tier.id];
    if (tierMisses && typeof tierMisses === "object") {
      for (const [hanzi, value] of Object.entries(tierMisses as Record<string, unknown>)) {
        const v = Number(value);
        if (v > 0 && Number.isInteger(v)) save.misses[tier.id][hanzi] = v;
      }
    }
  }
  return save;
}

/* 某字历史最佳星级（0 = 未打过，与静态线 bestStars 一致） */
export function bestStars(save: PtSave, tierId: PtTierId, hanzi: string): number {
  const tier = save.stars[tierId];
  return (tier && tier[hanzi]) || 0;
}

/* 某字是否已点亮贴纸（打过，与静态线 hasStar 一致） */
export function hasStar(save: PtSave, tierId: PtTierId, hanzi: string): boolean {
  return bestStars(save, tierId, hanzi) > 0;
}

/* 某字累计按错次数（小绊脚石，0 = 没绊过，与静态线 missCount 一致） */
export function missCount(save: PtSave, tierId: PtTierId, hanzi: string): number {
  const tier = save.misses[tierId];
  return (tier && tier[hanzi]) || 0;
}

/* 记一笔按错（与静态线 recordMiss 一致；只改内存，完成字时统一落盘）：返回新存档，不原地改 */
export function bumpMiss(save: PtSave, tierId: PtTierId | null, hanzi: string): PtSave {
  if (!tierId || !hanzi) return save;
  const prev = missCount(save, tierId, hanzi);
  return {
    ...save,
    misses: { ...save.misses, [tierId]: { ...save.misses[tierId], [hanzi]: prev + 1 } },
  };
}

/*
 * 单字完成后的存档并入（与静态线 completeWord 的写档段一致）：
 * 星级只增不减；3 星 = 本局零按错，搬走绊脚石（清零重算，给掌握正反馈）；
 * 连击档写入历史最高连击。返回新存档与「此前未点亮」标记（供新贴纸判定）。
 */
export function applyWordResult(
  save: PtSave,
  tierId: PtTierId,
  hanzi: string,
  stars: number,
  comboTier: boolean,
  bestCombo: number,
): { save: PtSave; hadStarBefore: boolean } {
  const hadStarBefore = hasStar(save, tierId, hanzi);
  const next: PtSave = {
    ...save,
    stars: {
      ...save.stars,
      [tierId]: { ...save.stars[tierId], [hanzi]: Math.max(bestStars(save, tierId, hanzi), stars) },
    },
  };
  if (stars === 3) {
    const tierMisses = { ...next.misses[tierId] };
    delete tierMisses[hanzi];
    next.misses = { ...next.misses, [tierId]: tierMisses };
  }
  if (comboTier) {
    next.bestCombo = { ...next.bestCombo, [tierId]: Math.max(next.bestCombo[tierId] || 0, bestCombo) };
  }
  return { save: next, hadStarBefore };
}

/* 某档贴纸是否全部点亮（集齐；空字库不算集齐，与静态线 isTierComplete 一致） */
export function isTierComplete(bank: PtEntry[], isLearned: (hanzi: string) => boolean): boolean {
  return bank.length > 0 && bank.every((entry) => isLearned(entry.h));
}

/* 原地 Fisher-Yates 洗牌（与静态线 shuffle 同算法），随机源可注入 */
export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* 取一局字数（与静态线 pickQueue 一致）：优先未点亮贴纸的字，不足时用已掌握字随机补齐 */
export function pickQueue(
  bank: PtEntry[],
  isLearned: (hanzi: string) => boolean,
  size: number,
  random: () => number = Math.random,
): PtEntry[] {
  const fresh: PtEntry[] = [];
  const learned: PtEntry[] = [];
  bank.forEach((entry) => {
    (isLearned(entry.h) ? learned : fresh).push(entry);
  });
  shuffle(fresh, random);
  shuffle(learned, random);
  return fresh.slice(0, size).concat(learned.slice(0, Math.max(0, size - fresh.length)));
}

/* 错题特训取字（与静态线 pickMissQueue 一致）：绊过的字按累计次数降序（并列按字库顺序）取前 size 个 */
export function pickMissQueue(bank: PtEntry[], missOf: (hanzi: string) => number, size: number): PtEntry[] {
  return bank
    .filter((entry) => missOf(entry.h) > 0)
    .sort((a, b) => missOf(b.h) - missOf(a.h))
    .slice(0, size);
}

/*
 * 给无声调拼音加声调符号（与静态线 toneMark 一致；仅展示，不参与输入判定）：
 * t=0 或双字词原样返回；韵母优先级 a > o > e > iu 标后 > ui 标前 > 末位元音。
 */
export function toneMark(p: string, tone: number): string {
  const t = Number(tone) || 0;
  if (t < 1 || t > 4) return p;
  let target = "";
  if (p.indexOf("a") >= 0) target = "a";
  else if (p.indexOf("o") >= 0) target = "o";
  else if (p.indexOf("e") >= 0) target = "e";
  else if (p.slice(-2) === "iu") target = "u"; // iu 组标后：liù
  else if (p.slice(-2) === "ui") target = "i"; // ui 组标前：shuǐ
  else {
    for (let i = p.length - 1; i >= 0; i -= 1) {
      if ("aeiou".indexOf(p[i]) >= 0) {
        target = p[i];
        break;
      }
    }
  }
  if (!target) return p;
  return p.replace(target, PT_TONE_VOWELS[target][t - 1]);
}

/* 星级规则（与静态线 computeStars 一致）：本字零按错 3 星，1-2 次按错 2 星，更多 1 星 */
export function computeStars(wrongCount: number): number {
  if (wrongCount === 0) return 3;
  if (wrongCount <= 2) return 2;
  return 1;
}

/* 判键状态切片：槽位推进、按错累计、连击与最高连击 */
export interface PtKeyState {
  slotIdx: number;
  wrongCount: number;
  combo: number;
  bestCombo: number;
}

/* 一次按键判定结果：ignored 非字母键忽略 / hit 命中 / miss 按错；finished = 本字打完 */
export interface PtKeyStep {
  verdict: "ignored" | "hit" | "miss";
  finished: boolean;
  next: PtKeyState;
}

/*
 * 打字判键推进（与静态线 handleKey 一致，是否在对局中的门槛由上层把守）：
 * 非小写单字母键直接忽略（不计按错，大写键由调用方统一转小写）；
 * 命中推进槽位并连击 +1（连击超过历史则刷新）；按错只累计 wrongCount、清零连击。
 */
export function stepKey(entry: PtEntry, key: string, state: PtKeyState): PtKeyStep {
  if (!/^[a-z]$/.test(key)) return { verdict: "ignored", finished: false, next: state };
  if (key === entry.p[state.slotIdx]) {
    const combo = state.combo + 1;
    const next: PtKeyState = {
      slotIdx: state.slotIdx + 1,
      wrongCount: state.wrongCount,
      combo,
      bestCombo: Math.max(state.bestCombo, combo),
    };
    return { verdict: "hit", finished: next.slotIdx >= entry.p.length, next };
  }
  return {
    verdict: "miss",
    finished: false,
    next: { ...state, wrongCount: state.wrongCount + 1, combo: 0 },
  };
}

/* 大字卡信息行（与静态线 renderWord 一致）：单字展示带调拼音（+例词，若有）；双字词直接展示拼音 */
export function cardInfoText(entry: PtEntry): string {
  return entry.h.length > 1 ? entry.p : entry.w ? `${toneMark(entry.p, entry.t)} · ${entry.w}` : toneMark(entry.p, entry.t);
}

/* 小绊脚石行拼音（与静态线 renderReview 一致）：单字带调、双字词原样 */
export function reviewPinyinText(entry: PtEntry): string {
  return entry.h.length > 1 ? entry.p : toneMark(entry.p, entry.t);
}

/* 朗读文案（与静态线 speakEntry 一致）：单字念「字，例词」（无例词只念字），双字词直接念词 */
export function speakTextFor(entry: PtEntry): string {
  return entry.h.length > 1 ? entry.h : entry.w ? `${entry.h}，${entry.w}` : entry.h;
}

/* 结算标题判定（与静态线 renderResult 一致）：本局打满且每字都 3 星为满分 */
export function isPerfectRound(roundStars: number[]): boolean {
  return roundStars.length > 0 && roundStars.every((s) => s === 3);
}

/* 单档统计（与静态线 renderMenu 口径一致）：已收贴纸数与星星总数 */
export function tierStats(save: PtSave, tierId: PtTierId, bank: PtEntry[]): { got: number; starSum: number } {
  let got = 0;
  let starSum = 0;
  bank.forEach((entry) => {
    const s = bestStars(save, tierId, entry.h);
    if (s > 0) got += 1;
    starSum += s;
  });
  return { got, starSum };
}

/* 三档星星总数（全档累计，跨档也计入，给孩子总量感；与静态线 totalStars 一致） */
export function totalStars(save: PtSave, banks: PtWordbank): number {
  let sum = 0;
  for (const tier of PT_TIERS) {
    for (const entry of banks[tier.id]) sum += bestStars(save, tier.id, entry.h);
  }
  return sum;
}
