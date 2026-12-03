/*
 * 单词大炮 纯逻辑层：词包类型与导航、错词本 SM-2 简化版间隔重复调度、
 * 闯关星星存档（按词包分命名空间 + 旧档数字键迁移）、无尽荣耀榜、
 * 掉落难度曲线、打字目标选择（盲拼锁定优先）、命中检测与结算文案。
 * 行为对齐静态线 src/typing-cannon/script.js（T073 精调后状态），
 * 与 DOM/React 完全解耦、零 import，随机源可注入便于断言测试。
 */

/* ==================== 类型 ==================== */

/* 词元：w 单词（小写）、emoji 图标（recall/听写/复习词为 null）、ipa 音标、zh 中文释义 */
export interface WordEntry {
  w: string;
  emoji: string | null;
  ipa: string | null;
  zh: string | null;
}

/* 关卡：copy 显示英文抄写，recall 显示中文释义回忆拼写 */
export interface LevelDef {
  name: string;
  icon: string;
  /* 掉落速度 px/s */
  fall: number;
  /* 出生间隔秒 */
  spawn: number;
  /* 过关词数 */
  goal: number;
  direction: "copy" | "recall";
  words: WordEntry[];
}

/* 词包（desc 仅词包数据携带；复习局合成的虚拟包没有 desc） */
export interface PackDef {
  id: string;
  name: string;
  icon: string;
  tone: "kid" | "adult";
  desc?: string;
  levels: LevelDef[];
}

/* 一局的词条（闯关直接用关卡；复习/听写运行时合成，direction 可为 dictation） */
export interface RunEntry {
  name: string;
  icon: string;
  fall: number;
  spawn: number;
  goal: number;
  direction: "copy" | "recall" | "dictation";
  words: WordEntry[];
}

/* 场上词条方向：copy 抄写 / recall 词义回忆 / dictation 听写 / letter 字母练习 */
export type WordDir = "copy" | "recall" | "dictation" | "letter";

/* 游戏模式：endless 无尽 / level 闯关 / practice 字母练习 / review 错词复习 / dictation 听写 */
export type Mode = "endless" | "level" | "practice" | "review" | "dictation";

/* 打字目标选择 / 命中检测所需的最小字段（hook 里场上词条是其结构超集） */
export interface ItemRef {
  id: number;
  word: string;
  typed: number;
  x: number;
  y: number;
  dir: WordDir;
}

/* ==================== 词包导航 ==================== */

/* 儿童包 id（旧档迁移与无尽模式词表都锚定它） */
export const KID_PACK_ID = "kid-core";

/* 儿童包沿用拆分前的 4 段分组标签；其余包整体一个分组 */
export const KID_GROUP_LABELS: Array<{ start: number; label: string }> = [
  { start: 0, label: "🌱 入门（第1~3关）" },
  { start: 3, label: "🌟 成长（第4~6关）" },
  { start: 6, label: "🚀 冒险（第7~9关）" },
  { start: 9, label: "👑 终极（第10~12关）" },
];

/* 按 id 找词包，找不到返回 null */
export function packById(packs: PackDef[], id: string): PackDef | null {
  return packs.find((p) => p.id === id) ?? null;
}

/* 无尽模式词表来源：儿童包关卡；包缺失时兜底为全部包关卡平铺 */
export function kidLevels(packs: PackDef[]): LevelDef[] {
  const kp = packById(packs, KID_PACK_ID);
  return kp ? kp.levels : packs.flatMap((p) => p.levels);
}

/* 字母练习：A~Z 单个字母（emoji 为 null 表示按字母牌绘制） */
export const LETTER_POOL: WordEntry[] = "abcdefghijklmnopqrstuvwxyz"
  .split("")
  .map((ch) => ({ w: ch, emoji: null, ipa: null, zh: null }));

/* 复习局虚拟词包（不落选关网格，只承载 mode/pack 语义） */
export const REVIEW_PACK: PackDef = {
  id: "review",
  name: "错词复习",
  icon: "📖",
  tone: "adult",
  levels: [],
};

/* ==================== 错词本（SM-2 简化版间隔重复） ==================== */

/* 错词本存档键 */
export const REVIEW_KEY = "typcannon_review_v1";
/* 单局复习词数上限 */
export const REVIEW_TAKE = 10;
/* 一天的毫秒数 */
export const DAY_MS = 86400000;
/* 初始难度系数 */
export const REVIEW_EASE_INIT = 2.5;
/* 答错后的难度下限 */
export const REVIEW_EASE_MIN = 1.3;
/* 连对后的难度上限 */
export const REVIEW_EASE_MAX = 3.0;
/* 单次复习间隔上限（天） */
export const REVIEW_INTERVAL_MAX = 60;
/* 毕业间隔（天）：达到即移出特训队列，记录保留 */
export const REVIEW_GRADUATE_DAYS = 21;

/* 错词本词条：w/packId/ipa/zh/right/ts 为原字段，其余为调度字段 */
export interface ReviewEntry {
  w: string;
  packId: string;
  ipa: string | null;
  zh: string | null;
  right: number;
  ts: number;
  ease: number;
  interval: number;
  due: number;
  reps: number;
  lapses: number;
}

export type ReviewBook = Record<string, ReviewEntry>;

/*
 * 错词本加载清洗 + 旧结构迁移：缺失的调度字段按默认值补齐（due=0 即立即到期），
 * 原字段（w/packId/ipa/zh/right/ts）原样保留；缺词名的垃圾条目剔除，
 * 非法 right 归零、ease/interval 夹回有效区间。项目存档无版本号字段，
 * 沿用「按数据形状检测 + 幂等补齐」的现有迁移惯例，老玩家错词不丢。
 */
export function normalizeReviewBook(raw: unknown): ReviewBook {
  const book: ReviewBook = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return book;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const e = value as Record<string, unknown>;
    if (typeof e.w !== "string") continue;
    const right = typeof e.right === "number" && Number.isFinite(e.right) ? e.right : 0;
    const rawEase = typeof e.ease === "number" && Number.isFinite(e.ease) ? e.ease : REVIEW_EASE_INIT;
    const ease = Math.min(REVIEW_EASE_MAX, Math.max(REVIEW_EASE_MIN, rawEase));
    const rawInterval = typeof e.interval === "number" && Number.isFinite(e.interval) ? e.interval : 0;
    const interval = Math.min(REVIEW_INTERVAL_MAX, Math.max(0, rawInterval));
    const due = typeof e.due === "number" && Number.isFinite(e.due) ? e.due : 0;
    const reps = typeof e.reps === "number" && Number.isFinite(e.reps) ? e.reps : 0;
    const lapses = typeof e.lapses === "number" && Number.isFinite(e.lapses) ? e.lapses : 0;
    /* 展开保留旧数据里项目未声明的扩展字段，只覆写调度相关字段 */
    book[key] = { ...e, w: e.w, right, ease, interval, due, reps, lapses } as ReviewEntry;
  }
  return book;
}

/* 毕业判定：复习间隔拉到 21 天以上 */
export function reviewGraduated(e: ReviewEntry): boolean {
  return e.interval >= REVIEW_GRADUATE_DAYS;
}

/* 特训队列 = 未毕业词条数；已毕业的只留记录，不计入按钮/结算数量 */
export function reviewCount(book: ReviewBook): number {
  return Object.values(book).filter((e) => !reviewGraduated(e)).length;
}

/*
 * SM-2 简化版调度（纯函数，返回新词条不改动入参）：
 * - 答对：首过 1 天，之后 interval*ease（封顶 60 天）；ease +0.05（封顶 3.0）
 * - 答错：interval 归 0、ease -0.2（下限 1.3）、lapses+1，立即重新到期
 */
export function scheduleReview(e: ReviewEntry, ok: boolean, now: number): ReviewEntry {
  const next: ReviewEntry = { ...e };
  if (ok) {
    next.interval = next.interval <= 0 ? 1 : Math.min(REVIEW_INTERVAL_MAX, next.interval * next.ease);
    next.ease = Math.min(REVIEW_EASE_MAX, next.ease + 0.05);
    next.due = now + next.interval * DAY_MS;
  } else {
    next.interval = 0;
    next.ease = Math.max(REVIEW_EASE_MIN, next.ease - 0.2);
    next.lapses += 1;
    next.due = now;
  }
  next.reps += 1;
  /* 旧连对字段继续维护，只作统计，不再驱动毕业 */
  next.right = ok ? next.right + 1 : 0;
  next.ts = now;
  return next;
}

/* 复习局词表：到期词(due≤now)优先且必出场，未到期词次之，已毕业词只作兜底补位 */
export function reviewTakeDue(book: ReviewBook, n = REVIEW_TAKE, now = Date.now()): WordEntry[] {
  const queue: ReviewEntry[] = [];
  const grown: ReviewEntry[] = [];
  for (const e of Object.values(book)) (reviewGraduated(e) ? grown : queue).push(e);
  const byDue = (a: ReviewEntry, b: ReviewEntry) => a.due - b.due || a.ts - b.ts;
  queue.sort(byDue);
  grown.sort(byDue);
  return [...queue.filter((e) => e.due <= now), ...queue.filter((e) => e.due > now), ...grown]
    .slice(0, n)
    .map((e) => ({ w: e.w, emoji: null, ipa: e.ipa, zh: e.zh }));
}

/* 词条轻量记忆状态文案（结算生词行用）：已毕业 / 待复习 / N 天后复习 */
export function reviewStatusText(e: ReviewEntry | undefined, now = Date.now()): string {
  if (!e) return "";
  if (reviewGraduated(e)) return "已毕业";
  if (e.due <= now) return "待复习";
  const days = Math.ceil((e.due - now) / DAY_MS);
  return days <= 1 ? "1 天后复习" : days + " 天后复习";
}

/* ==================== 闯关存档（星星按词包分命名空间） ==================== */

/* 闯关存档键 */
export const EN_SAVE_KEY = "typcannonLevelsV1";

export interface EnSave {
  stars: Record<string, Record<string, number>>;
}

/*
 * 闯关存档加载 + 旧档迁移：数字键（旧儿童关卡序号）一次性归入 kid-core 命名空间，
 * 已存在 kid-core 键或没有数字键时保持原样（幂等）；未知扩展字段原样保留。
 */
export function normalizeEnSave(raw: unknown): EnSave {
  const save: Record<string, unknown> = {};
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    Object.assign(save, raw as Record<string, unknown>);
  }
  /* 星星表兜底：新档形如 stars[包id][关卡序] = 0~3；旧档数字键直接是关卡星星 */
  const st = (save.stars && typeof save.stars === "object" && !Array.isArray(save.stars) ? save.stars : {}) as Record<string, unknown>;
  if (!st[KID_PACK_ID] && Object.keys(st).some((k) => /^\d+$/.test(k))) {
    /* 旧档迁移：数字键（旧儿童关卡序号）一次性归入 kid-core 命名空间 */
    const wrapped: Record<string, Record<string, number>> = {};
    wrapped[KID_PACK_ID] = st as Record<string, number>;
    save.stars = wrapped;
  } else {
    save.stars = st as Record<string, Record<string, number>>;
  }
  return save as unknown as EnSave;
}

/* 取某包某关的历史最高星（0~3） */
export function enStarsFor(save: EnSave, packId: string, i: number): number {
  const p = save.stars[packId];
  return (p && p[String(i)]) || 0;
}

/* 解锁判定：首关恒解锁；其余关需上一关拿过星 */
export function enUnlocked(save: EnSave, packId: string, i: number): boolean {
  return i === 0 || enStarsFor(save, packId, i - 1) > 0;
}

/* 星星总分：只统计当前词包，已下线词包/迁移残留键不计入，避免总分超过满分 */
export function enStarTotal(save: EnSave, packs: PackDef[]): number {
  let sum = 0;
  for (const p of packs) {
    const st = save.stars[p.id];
    if (!st) continue;
    for (const v of Object.values(st)) sum += v;
  }
  return sum;
}

/* 星星满分：全部包关卡数 × 3 */
export function enLevelTotal(packs: PackDef[]): number {
  return packs.reduce((a, p) => a + p.levels.length, 0);
}

/* ==================== 无尽荣耀榜 ==================== */

/* 荣耀榜存档键 */
export const TOP_KEY = "typcannon_top3";
/* 无尽最高分键 */
export const BEST_KEY = "typcannon_best";
/* 字母练习纪录键 */
export const PRAC_KEY = "typcannon_prac_best";
/* 朗读音色记忆键（存 utterance.voice.name；空缺 = 系统默认音色） */
export const VOICE_KEY = "typcannon_voice";

export interface TopEntry {
  score: number;
  level: number;
  date: string;
}

/* 荣耀榜加载清洗：非法条目剔除（静态线裸 JSON.parse，这里按 React 线惯例收紧） */
export function normalizeTopList(raw: unknown): TopEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: TopEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.score !== "number" || typeof rec.level !== "number" || typeof rec.date !== "string") continue;
    out.push({ score: rec.score, level: rec.level, date: rec.date });
  }
  return out;
}

/* 计分入榜（纯函数）：score≤0 不入榜；返回裁剪到前 3 的榜单与名次（未上榜 -1） */
export function applyScore(
  list: TopEntry[],
  score: number,
  level: number,
  date: string,
): { list: TopEntry[]; rank: number } {
  if (score <= 0) return { list, rank: -1 };
  const entry: TopEntry = { score, level, date };
  const next = [...list, entry].sort((a, b) => b.score - a.score).slice(0, 3);
  const rank = next.indexOf(entry);
  return { list: next, rank: rank < 3 ? rank : -1 };
}

/* ==================== 掉落难度（T073 精调值） ==================== */

/* 三种模式（闯关/复习/听写）共用一套关卡引擎 */
export function isLevelRunMode(mode: Mode): boolean {
  return mode === "level" || mode === "review" || mode === "dictation";
}

/* 词义卡类（recall/听写）：只给进度槽不给原词 */
export function isRecallLikeEntry(entry: RunEntry | null): boolean {
  return !!entry && (entry.direction === "recall" || entry.direction === "dictation");
}

/* 单词随机速度系数：闯关 ±12%、字母练习 ±18%、无尽 ±35% */
export function wordSpeedScale(mode: Mode, random: () => number = Math.random): number {
  return 1 + random() * (isLevelRunMode(mode) ? 0.12 : mode === "practice" ? 0.18 : 0.35);
}

/* 掉落速度 px/s：闯关用关卡参数；字母练习随时间轻微提速；无尽随关卡提速 */
export function fallSpeed(mode: Mode, entry: RunEntry | null, level: number, playTime: number): number {
  if (isLevelRunMode(mode)) return entry ? entry.fall : 0;
  if (mode === "practice") return Math.min(115, 82 + playTime * 0.6);
  return Math.min(120, 26 + level * 14);
}

/* 出生间隔秒：字母练习下限 0.85；无尽下限 0.45 */
export function spawnInterval(mode: Mode, entry: RunEntry | null, level: number, playTime: number): number {
  if (isLevelRunMode(mode)) return entry ? entry.spawn : 0;
  if (mode === "practice") return Math.max(0.85, 1.45 - playTime * 0.004);
  return Math.max(0.45, 1.9 - level * 0.16);
}

/* 无尽模式词表随关卡解锁的档位上限 */
export function unlockTier(level: number, kidLevelCount: number): number {
  return Math.min(kidLevelCount - 1, Math.floor(level * 1.2));
}

/* ==================== 出词 ==================== */

/* 单局听写词数 */
export const DICTATION_TAKE = 10;

/* 生成横坐标：避开场内已有词 95px 内重叠，重试至多 12 次后接受 */
export function spawnX(existingXs: number[], width: number, random: () => number = Math.random): number {
  let x = 0;
  let tries = 0;
  do {
    x = 60 + random() * (width - 120);
    tries += 1;
  } while (tries < 12 && existingXs.some((ox) => Math.abs(ox - x) < 95));
  return x;
}

/* 抽词：优先抽场上没有的词，全部在场时兜底重复使用（随机源可注入） */
export function pickWord(poolAll: WordEntry[], fieldWords: string[], random: () => number = Math.random): WordEntry {
  let pool = poolAll.filter((x) => !fieldWords.includes(x.w));
  if (!pool.length) pool = poolAll;
  return pool[Math.floor(random() * pool.length)];
}

/* 听写抽词：洗牌后按首字母去重（盲打场景同场首字母必须唯一，避免锁定歧义） */
export function pickDictationWords(pool: WordEntry[], take = DICTATION_TAKE, random: () => number = Math.random): WordEntry[] {
  const shuffled = pool.filter((x) => x.zh).sort(() => random() - 0.5);
  const initials = new Set<string>();
  const words: WordEntry[] = [];
  for (const x of shuffled) {
    if (initials.has(x.w[0])) continue;
    initials.add(x.w[0]);
    words.push({ w: x.w, emoji: null, ipa: x.ipa, zh: x.zh });
    if (words.length >= take) break;
  }
  return words;
}

/* ==================== 打字判定 ==================== */

/*
 * 按键目标选择（与静态线 handleChar 逐分支一致）：
 * 1. 盲拼场景（词义回忆/听写）：当前锁定词能继续就继续；无锁定时有进度的词
 *    优先于新词，同级再选最靠下的——中间字母撞车时若被新词抢走锁定，
 *    后续按键会被新词吞掉并误记错词本；
 * 2. 看词场景（copy/字母练习）：越靠下（y 越大，越接近地面）越优先。
 */
export function chooseTypingTarget<T extends ItemRef>(items: T[], lock: T | null, ch: string, recallLike: boolean): T | null {
  let best: T | null = null;
  if (recallLike) {
    if (lock && lock.word[lock.typed] === ch) return lock;
    for (const it of items) {
      if (it.typed >= it.word.length) continue;
      if (it.word[it.typed] !== ch) continue;
      if (!best) {
        best = it;
        continue;
      }
      const itStarted = it.typed > 0;
      const bestStarted = best.typed > 0;
      if (itStarted && !bestStarted) best = it;
      else if (itStarted === bestStarted && it.y > best.y) best = it;
    }
  } else {
    for (const it of items) {
      if (it.typed >= it.word.length) continue;
      if (it.word[it.typed] !== ch) continue;
      if (!best || it.y > best.y) best = it;
    }
  }
  return best;
}

/* 击碎得分：30 + 词长×12 + 连击加成（封顶 20 连击 ×3） */
export function killGain(wordLen: number, combo: number): number {
  return 30 + wordLen * 12 + Math.min(combo, 20) * 3;
}

/* WPM：按 5 键一词折算，时间下限 1 秒防除零 */
export function computeWpm(typedOk: number, playTime: number): number {
  const mins = Math.max(playTime, 1) / 60;
  return Math.round(typedOk / 5 / mins);
}

/* 准确率：无按键时 0% */
export function computeAcc(typedOk: number, mistakes: number): number {
  return typedOk + mistakes > 0 ? Math.round((typedOk * 100) / (typedOk + mistakes)) : 0;
}

/* 命中检测：返回覆盖点 (x,y) 的未打完掉落物（绘制在上的优先），供点击手动锁定 */
export function pickTargetAt<T extends ItemRef>(items: T[], x: number, y: number): T | null {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const it = items[i];
    if (it.typed >= it.word.length) continue;
    if (it.dir === "recall" || it.dir === "dictation") {
      /* 词义卡/听写卡是宽矩形（中心 y-13，宽自适应取保守值） */
      if (Math.abs(x - it.x) <= 72 && Math.abs(y - (it.y - 13)) <= 48) return it;
    } else if (Math.hypot(x - it.x, y - (it.y - 16)) <= 46) {
      /* 气泡/字母牌是圆形（圆心 y-16，半径约 33） */
      return it;
    }
  }
  return null;
}

/* 本局生词：漏接 + 打错过去重合并，附本关词表中的音标/释义 */
export function collectWords(entryWords: WordEntry[], missed: string[], wrong: string[]): WordEntry[] {
  const idx = new Map(entryWords.map((x) => [x.w, x]));
  return [...new Set([...missed, ...wrong])].map((x) => idx.get(x) ?? { w: x, emoji: null, ipa: null, zh: null });
}

/* ==================== 结算文案（与静态线逐字一致） ==================== */

/* 闯关成功问候：按词包语气与剩余星星分级 */
export function levelClearGreet(tone: "kid" | "adult", last: boolean, stars: number): string {
  if (last) {
    return tone === "adult" ? "👑 最后一个词包也通关了，这套词你已经拿下了。" : "👑 终极混战也通关了，你是单词大炮大师！";
  }
  if (stars === 3) return tone === "adult" ? "🌟 完美通关，零失误。" : "🌟 完美通关！一颗心都没掉！";
  if (stars === 2) return tone === "adult" ? "👍 不错，只掉了一颗心。" : "👍 太棒了，只掉了一颗心！";
  return tone === "adult" ? "过关了。看看生词再前进，星星会更多。" : "过关啦！下次少掉几颗心，星星会更多！";
}

/* 闯关失败问候：复习/听写/成人/儿童分文案 */
export function levelFailedGreet(mode: Mode, tone: "kid" | "adult"): string {
  if (mode === "review") return "复习中断也没关系，词还留在本子里。";
  if (mode === "dictation") return "听写中断没关系，没听出来的词已进错词本。";
  return tone === "adult" ? "别急，先看看本局生词，再来一定行。" : "💪 单词打进城堡啦…再来一次，一定能打光它们！";
}

/* 字母练习结算问候 */
export function practiceGreet(isNew: boolean, kills: number, rounds: number): string {
  if (isNew) return "🏆 打破纪录！这次一共打掉了 " + kills + " 个字母！";
  if (rounds >= 2) return "⭐ 好厉害，完整打完了 " + rounds + " 轮字母表！";
  if (kills > 0) return "💪 认识了 " + kills + " 个字母，再多练练就全认识啦！";
  return "别灰心，看着掉下来的字母按键盘就好啦！";
}

/* 无尽结算问候：rank 0 = 新纪录；rank > 0 = 上榜名次；否则按关卡给鼓励 */
export function endlessGreet(rank: number, level: number): string {
  if (rank === 0) return "🏆 太厉害了，刷新了最高纪录！";
  if (rank > 0) return "🎉 进入荣耀榜第 " + (rank + 1) + " 名！";
  if (level >= 5) return "⭐ 已经打到第 " + level + " 关啦，就差一点上榜！";
  return "再来一次会更好！";
}

/* 复习完成问候：left 为剩余特训词数 */
export function reviewClearGreet(left: number): string {
  return left ? "复习完成，本子里还剩 " + left + " 个词。" : "错词本清空了，全部掌握！";
}

/* 听写完成问候：cleanKills 为一次拼对词数 */
export function dictationClearGreet(cleanKills: number, killsNeeded: number): string {
  return "听写完成，" + cleanKills + "/" + killsNeeded + " 词一次拼对。";
}
