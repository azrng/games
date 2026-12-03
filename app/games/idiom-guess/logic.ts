/*
 * 成语猜猜 纯逻辑层：输入清洗、Wordle 两遍扫描判定、抽题、提示揭示、
 * 题库校验与统计结算。行为对齐静态线 src/idiom-guess/script.js，
 * 与 DOM/React 完全解耦、零 import，可被 node --experimental-strip-types 直跑。
 */

/* 单个格子判定结果：绿=字和位置都对，橙=字对位置错，灰=没有这个字 */
export type Tone = "green" | "orange" | "gray";

/* 一次猜测的四格判定（长度恒为 4） */
export type Feedback = Tone[];

/* 题库条目：w=成语，p=四字拼音，e=释义，s=出处（可为空） */
export interface IdiomEntry {
  w: string;
  p: string[];
  e: string;
  s: string;
}

/* 一次已提交的猜测：清洗后的四个字 + 判定 */
export interface GuessAttempt {
  guess: string[];
  feedback: Feedback;
}

/* 统计存档结构：version 固定 1，last=当前连胜，best=最高连胜，total=累计猜中局数 */
export interface IdiomStats {
  version: number;
  last: number;
  best: number;
  total: number;
}

/* 存档键与静态线完全一致（裸键，无 app 前缀），双线互通 */
export const STATS_KEY = "idiom-stats";
export const MAX_ATTEMPTS = 9;
export const HINTS_PER_ROUND = 2;

/* 题库缺失/损坏时的保底题库（常态下由 data.ts 提供 1000 条），与静态线 script.js 一字不差 */
export const FALLBACK_BANK: IdiomEntry[] = [
  { w: "一心一意", p: ["yī", "xīn", "yī", "yì"], e: "只有一个心眼儿，没有别的考虑。", s: "" },
  { w: "十全十美", p: ["shí", "quán", "shí", "měi"], e: "各方面都非常完美，毫无缺陷。", s: "" },
  { w: "万象更新", p: ["wàn", "xiàng", "gēng", "xīn"], e: "一切事物都改换了样子，出现了一番新气象。", s: "" },
  { w: "三心二意", p: ["sān", "xīn", "èr", "yì"], e: "犹豫不决或意志不坚定。", s: "" },
  { w: "不约而同", p: ["bù", "yuē", "ér", "tóng"], e: "事先没有商量，彼此的意见或行动却完全一致。", s: "" },
  { w: "不可思议", p: ["bù", "kě", "sī", "yì"], e: "不可想象，不能理解。", s: "" },
  { w: "东张西望", p: ["dōng", "zhāng", "xī", "wàng"], e: "向四处张望，形容心神不安地到处看。", s: "" },
  { w: "举世闻名", p: ["jǔ", "shì", "wén", "míng"], e: "全世界都有名。", s: "" },
  { w: "亡羊补牢", p: ["wáng", "yáng", "bǔ", "láo"], e: "羊丢失后再修补羊圈，比喻出了问题以后想办法补救。", s: "" },
  { w: "井底之蛙", p: ["jǐng", "dǐ", "zhī", "wā"], e: "比喻见识短浅的人。", s: "" },
  { w: "画蛇添足", p: ["huà", "shé", "tiān", "zú"], e: "蛇画好了又添上脚，比喻做多余的事反而坏事。", s: "" },
  { w: "守株待兔", p: ["shǒu", "zhū", "dài", "tù"], e: "比喻死守经验不知变通，妄想不劳而获。", s: "" },
  { w: "掩耳盗铃", p: ["yǎn", "ěr", "dào", "líng"], e: "捂住耳朵偷铃铛，比喻自己欺骗自己。", s: "" },
  { w: "杯弓蛇影", p: ["bēi", "gōng", "shé", "yǐng"], e: "把酒杯里的弓影当成蛇，比喻疑神疑鬼自相惊扰。", s: "" },
  { w: "水滴石穿", p: ["shuǐ", "dī", "shí", "chuān"], e: "水不停滴石头能滴穿，比喻坚持不懈终有成效。", s: "" },
  { w: "百发百中", p: ["bǎi", "fā", "bǎi", "zhòng"], e: "每次都命中目标，形容射箭或射击非常准。", s: "" },
  { w: "目瞪口呆", p: ["mù", "dèng", "kǒu", "dāi"], e: "瞪着眼睛说不出话，形容受惊而愣住的样子。", s: "" },
  { w: "破釜沉舟", p: ["pò", "fǔ", "chén", "zhōu"], e: "砸锅沉船，比喻下定决心不留退路。", s: "" },
  { w: "胸有成竹", p: ["xiōng", "yǒu", "chéng", "zhú"], e: "画竹前心中已有竹的形象，比喻做事之前已有主张。", s: "" },
  { w: "自相矛盾", p: ["zì", "xiāng", "máo", "dùn"], e: "比喻言行前后抵触。", s: "" },
  { w: "叶公好龙", p: ["yè", "gōng", "hào", "lóng"], e: "比喻口头上说爱好某事物，实际并不真爱好。", s: "" },
  { w: "对牛弹琴", p: ["duì", "niú", "tán", "qín"], e: "比喻对不懂道理的人讲道理，白费口舌。", s: "" },
  { w: "愚公移山", p: ["yú", "gōng", "yí", "shān"], e: "下定决心不怕困难，坚持不懈就一定能成功。", s: "" },
  { w: "惊弓之鸟", p: ["jīng", "gōng", "zhī", "niǎo"], e: "被弓箭吓怕了的鸟，比喻受过惊吓遇事惶恐的人。", s: "" },
  { w: "雪中送炭", p: ["xuě", "zhōng", "sòng", "tàn"], e: "下雪天送炭取暖，比喻在别人急需时给以帮助。", s: "" },
  { w: "鹤立鸡群", p: ["hè", "lì", "jī", "qún"], e: "像鹤站在鸡群中，比喻才能或仪表十分出众。", s: "" },
  { w: "画龙点睛", p: ["huà", "lóng", "diǎn", "jīng"], e: "比喻写文章或讲话在关键处点明要旨使之生动。", s: "" },
  { w: "刻舟求剑", p: ["kè", "zhōu", "qiú", "jiàn"], e: "比喻拘泥固执，不懂随着情势变化处理问题。", s: "" },
  { w: "望梅止渴", p: ["wàng", "méi", "zhǐ", "kě"], e: "想到梅子生津止渴，比喻用空想安慰自己。", s: "" },
  { w: "塞翁失马", p: ["sài", "wēng", "shī", "mǎ"], e: "比喻坏事在一定条件下可以变成好事。", s: "" }
];

/** 输入清洗：只保留汉字并截前 4 个；不足 4 个汉字 ok=false（与静态线 normalizeInput 一致） */
export function normalizeInput(text: string): { chars: string[]; ok: boolean } {
  const chars = (text || "").match(/[\u4e00-\u9fa5]/g) || [];
  return { chars: chars.slice(0, 4), ok: chars.length >= 4 };
}

/** 标准 Wordle 两遍扫描判定：先定绿并统计答案剩余字频，再派橙（与静态线 judge 一致） */
export function judge(guess: string[], answer: string): Feedback {
  const result: Feedback = ["gray", "gray", "gray", "gray"];
  const remain = new Map<string, number>();
  for (let i = 0; i < 4; i += 1) {
    if (guess[i] === answer[i]) {
      result[i] = "green";
    } else {
      remain.set(answer[i], (remain.get(answer[i]) || 0) + 1);
    }
  }
  for (let i = 0; i < 4; i += 1) {
    if (result[i] === "green") continue;
    if ((remain.get(guess[i]) || 0) > 0) {
      result[i] = "orange";
      remain.set(guess[i], (remain.get(guess[i]) || 0) - 1);
    }
  }
  return result;
}

/** 从题库随机抽一题；random 可注入便于测试（与静态线 pickAnswer 一致） */
export function pickAnswer(bank: IdiomEntry[], random: () => number = Math.random): IdiomEntry {
  return bank[Math.floor(random() * bank.length)];
}

/** 提示：随机揭示一个尚未猜中（非绿）且未揭示过的位置下标；无可揭示返回 -1（与静态线 revealHint 一致） */
export function revealHint(greens: Feedback, hintSet?: Set<number>): number {
  const revealed = hintSet ?? new Set<number>();
  const candidates: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    if (greens[i] !== "green" && !revealed.has(i)) candidates.push(i);
  }
  if (candidates.length === 0) return -1;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/** 题库条目校验：w 为四个汉字、p 为 4 个非空拼音、e 非空；s 允许为空（与静态线 entryValid 一致） */
export function entryValid(entry: unknown): boolean {
  if (typeof entry !== "object" || entry === null) return false;
  const candidate = entry as Partial<IdiomEntry>;
  return (
    typeof candidate.w === "string" && /^[\u4e00-\u9fa5]{4}$/.test(candidate.w)
    && Array.isArray(candidate.p) && candidate.p.length === 4
    && candidate.p.every((p) => typeof p === "string" && p.length > 0)
    && typeof candidate.e === "string" && candidate.e.length > 0
  );
}

/** 题库加载与兜底：有效条目不足 30 条时退回保底题库（与静态线 getBank 一致） */
export function getBank(bank: IdiomEntry[]): IdiomEntry[] {
  if (Array.isArray(bank) && bank.length > 0) {
    const valid = bank.filter(entryValid);
    if (valid.length >= 30) return valid;
  }
  return FALLBACK_BANK;
}

/** 由题库构建「字 → 拼音」映射：同字以先出现的条目为准（与静态线 buildCharPinyin 一致） */
export function buildCharPinyin(bank: IdiomEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  bank.forEach((entry) => {
    for (let i = 0; i < 4; i += 1) {
      const ch = entry.w[i];
      if (!map.has(ch)) map.set(ch, entry.p[i]);
    }
  });
  return map;
}

/** 猜测行的整行拼音：查不到的字用 ? 占位（与静态线 pinyinOfGuess 一致） */
export function pinyinOfGuess(guess: string[], charPinyin: Map<string, string>): string {
  return guess.map((ch) => charPinyin.get(ch) || "?").join(" ");
}

/** 统计存档解析与兜底：缺字段/非法值（负数、非有限数、非数字）一律按 0 处理（对齐静态线 readStats） */
export function normalizeStats(raw: unknown): IdiomStats {
  const record = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const stat = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);
  return { version: 1, last: stat(record.last), best: stat(record.best), total: stat(record.total) };
}

/** 一局结算：胜则连胜 +1 并刷新最高、累计 +1；负则连胜清零、累计不变（对齐静态线 finish 的统计分支） */
export function applyRoundResult(stats: IdiomStats, won: boolean): IdiomStats {
  const last = won ? stats.last + 1 : 0;
  return { version: 1, last, best: Math.max(stats.best, last), total: stats.total + (won ? 1 : 0) };
}
