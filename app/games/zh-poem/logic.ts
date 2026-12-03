/*
 * 点字成诗 纯逻辑层：出题（词语空首/末字、诗句空唯一字、干扰项构建）、
 * 连击得分 / 准确率 / 结算问候语、存档结构与合并、字牌掉落参数与补投节奏、
 * 飞字插值与摇摆偏移。行为对齐静态线 src/zh-poem/script.js，
 * 与 DOM/React 完全解耦、零 import，随机源可注入便于断言测试。
 */

/* poems.js 扩充诗库条目结构（poemsData.ts 机械转换的目标类型） */
export interface PoemBankEntry {
  title: string;
  author: string;
  lines: string[];
}

/* 词语题库（与静态线 ZH_WORDS 逐字一致） */
export const ZH_WORDS: string[] = [
  "太阳", "月亮", "星星", "白云", "花朵", "雨水", "雪花", "彩虹", "草地", "大树",
  "小草", "大山", "大海", "石头", "泥土", "小鸟", "小鱼", "老虎", "狮子", "熊猫",
  "青蛙", "蜜蜂", "蝴蝶", "蚂蚁", "苹果", "香蕉", "西瓜", "草莓", "樱桃", "菠萝",
  "雨伞", "雪人", "天空", "森林", "河流", "树叶", "松树", "竹子", "玉米", "葡萄",
  "桃子", "橙子", "小狗", "小猫", "白马", "奶牛", "绵羊", "鸭子", "公鸡", "乌龟",
  "蜗牛", "刺猬", "金鱼", "海豚", "贝壳", "沙滩", "帆船", "火车", "飞机", "汽车",
  "桌子", "椅子", "台灯", "电视", "书包", "铅笔", "橡皮", "篮球", "足球", "气球",
  "风筝", "灯笼", "饺子", "面条", "米饭", "学校", "老师", "朋友", "快乐", "早晨",
];

/* 内置古诗题库（与静态线 ZH_POEMS 前 14 首逐字一致；扩充部分来自 poems.js） */
export const ZH_BASE_POEMS: string[][] = [
  ["床前明月光", "疑是地上霜", "举头望明月", "低头思故乡"], // 静夜思
  ["春眠不觉晓", "处处闻啼鸟", "夜来风雨声", "花落知多少"], // 春晓
  ["锄禾日当午", "汗滴禾下土", "谁知盘中餐", "粒粒皆辛苦"], // 悯农
  ["曲项向天歌", "白毛浮绿水", "红掌拨清波"], // 咏鹅
  ["远看山有色", "近听水无声", "春去花还在", "人来鸟不惊"], // 画
  ["小时不识月", "呼作白玉盘"], // 古朗月行
  ["解落三秋叶", "能开二月花", "过江千尺浪", "入竹万竿斜"], // 风
  ["白日依山尽", "黄河入海流", "欲穷千里目", "更上一层楼"], // 登鹳雀楼
  ["碧玉妆成一树高", "万条垂下绿丝绦", "不知细叶谁裁出", "二月春风似剪刀"], // 咏柳
  ["日照香炉生紫烟", "遥看瀑布挂前川", "飞流直下三千尺", "疑是银河落九天"], // 望庐山瀑布
  ["墙角数枝梅", "凌寒独自开", "遥知不是雪", "为有暗香来"], // 梅花
  ["一去二三里", "烟村四五家", "亭台六七座", "八九十枝花"], // 山村咏怀
  ["江南可采莲", "莲叶何田田", "鱼戏莲叶间"], // 江南
  ["横看成岭侧成峰", "远近高低各不同", "不识庐山真面目", "只缘身在此山中"], // 题西林壁
];

/* 诗名出处（与 ZH_BASE_POEMS 同序，答对后展示；与静态线 ZH_POEM_META 逐字一致） */
export const ZH_BASE_POEM_META: string[] = [
  "静夜思 · 李白", "春晓 · 孟浩然", "悯农 · 李绅", "咏鹅 · 骆宾王",
  "画 · 王维", "古朗月行 · 李白", "风 · 李峤", "登鹳雀楼 · 王之涣",
  "咏柳 · 贺知章", "望庐山瀑布 · 李白", "梅花 · 王安石", "山村咏怀 · 邵雍",
  "江南 · 汉乐府", "题西林壁 · 苏轼",
];

/* 一道题：缺字短语 + 空位下标 + 答案 + 4 个候选字（含答案） + 诗名出处（词语题为空串） */
export interface ZhQuestion {
  phrase: string;
  blank: number;
  answer: string;
  chars: string[];
  meta: string;
}

/* 存档结构：键与静态线完全一致（裸键 yuwenSaveV1，双线互通）；
 * 静态线加载时用 Object.assign 全量并入未知字段并原样回写，这里同样保留扩展字段 */
export interface ZhSave {
  bestScore: number;
  bestGroups: number;
  bestRounds: number;
  [key: string]: unknown;
}
export const ZH_SAVE_KEY = "yuwenSaveV1";

/* 整数随机（与静态线 zrnd 一致）：闭区间 [min, max] */
export function randomInt(min: number, max: number, random: () => number = Math.random): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

/* 数组取一（与静态线 zpick 一致） */
export function pickOne<T>(arr: T[], random: () => number = Math.random): T {
  return arr[randomInt(0, arr.length - 1, random)];
}

/* 原地洗牌并返回原数组（与静态线 zshuffle 同算法） */
export function shuffle<T>(arr: T[], random: () => number = Math.random): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(0, i, random);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* smoothstep 缓动（与静态线 zTween 一致），用于飞字插值 */
export function tween(v: number): number {
  return v * v * (3 - 2 * v);
}

/* 全字符集：词语 + 全部诗句的去重字符（顺序与静态线 ZH_ALL 一致：首次出现序） */
export function buildAllChars(words: string[], poems: string[][]): string[] {
  return [...new Set((words.join("") + poems.flat().join("")).split(""))];
}

/* 合并 poems.js 扩充诗库：lines 与「诗名 · 作者」出处按静态线同序拼接到内置题库之后 */
export function mergePoemBank(bank: PoemBankEntry[]): { poems: string[][]; metas: string[] } {
  const poems = ZH_BASE_POEMS.slice();
  const metas = ZH_BASE_POEM_META.slice();
  for (const entry of bank) {
    poems.push(entry.lines);
    metas.push(entry.title + " · " + entry.author);
  }
  return { poems, metas };
}

/* 出题上下文：词库 / 诗库 / 出处 / 全字符集 / 上一题短语（避免连续重复），随机源可注入 */
export interface QuestionContext {
  words: string[];
  poems: string[][];
  metas: string[];
  allChars: string[];
  lastPhrase: string;
  random?: () => number;
}

/*
 * 出新题（与静态线 zhNewQuestion 一致）：
 * - 一半概率出词语（随机空首字或末字，避免「永远猜末字」的固定套路），一半出诗句；
 * - 诗句随机空「本句只出现一次」的字（无唯一字时退化为任意位置）；
 * - 与上一题短语相同则重抽，至多重试 8 次；
 * - 干扰项：诗句优先取同诗他句 / 本句他字，词语则避开本句已出现的字，再从全字符集补齐到 3 个。
 */
export function newQuestion(ctx: QuestionContext): { question: ZhQuestion; lastPhrase: string } {
  const random = ctx.random ?? Math.random;
  const isWord = random() < 0.5;
  let phrase = "";
  let blank = 0;
  let group: string[] | null = null;
  let groupMeta = "";
  for (let t = 0; t < 8; t += 1) {
    if (isWord) {
      phrase = pickOne(ctx.words, random);
      blank = random() < 0.5 ? 0 : phrase.length - 1;
      groupMeta = "";
    } else {
      const gi = randomInt(0, ctx.poems.length - 1, random);
      group = ctx.poems[gi];
      groupMeta = ctx.metas[gi] || "";
      phrase = pickOne(group, random);
      const seen = new Set<string>();
      const singles: number[] = [];
      for (let i = 0; i < phrase.length; i += 1) {
        const c = phrase[i];
        if (!seen.has(c) && phrase.indexOf(c) === phrase.lastIndexOf(c)) singles.push(i);
        seen.add(c);
      }
      const idxs = singles.length > 0 ? singles : [...Array(phrase.length).keys()];
      blank = pickOne(idxs, random);
    }
    if (phrase !== ctx.lastPhrase) break;
  }
  const answer = phrase[blank];
  const cands: string[] = [];
  const pushUnique = (s: string) => {
    for (const c of s) {
      if (c !== answer && !cands.includes(c) && cands.length < 3) cands.push(c);
    }
  };
  // 诗句：同诗他句 / 本句他字都是好干扰项；词语：不混入已显示的字，避免误导
  if (group) {
    pushUnique(group.join(""));
    pushUnique(phrase);
  }
  let guard = 0;
  while (cands.length < 3 && guard < 120) {
    guard += 1;
    const c = pickOne(ctx.allChars, random);
    if (c !== answer && !cands.includes(c) && (group || !phrase.includes(c))) cands.push(c);
  }
  return {
    question: { phrase, blank, answer, chars: shuffle([answer, ...cands], random), meta: groupMeta },
    lastPhrase: phrase,
  };
}

/* 连击得分：每组基础 20 分，连击每 +1 加 3 分，封顶 10 档（与静态线 zhHitRight 一致） */
export function comboGain(combo: number): number {
  return 20 + 3 * Math.min(combo - 1, 10);
}

/* 准确率：完成组数 /（完成 + 点错），四舍五入；分母为 0 时记 0（与静态线 zhEnd 一致） */
export function accuracy(groups: number, wrong: number): number {
  return groups + wrong > 0 ? Math.round((groups * 100) / (groups + wrong)) : 0;
}

/* 结算问候语（与静态线 zhEnd 逐字一致） */
export function endGreeting(isNewBest: boolean, groups: number): string {
  if (isNewBest) return "🏆 太厉害了，打破了最高分纪录！";
  if (groups >= 15) return "🎉 完成 " + groups + " 组，真是识字小达人！";
  if (groups >= 8) return "👍 认对了 " + groups + " 个字，越来越棒啦！";
  if (groups > 0) return "💪 认对了 " + groups + " 个字，再练练能认更多！";
  return "别灰心，先读一读再点，一定可以的！";
}

/* 存档读取兜底：缺省三字段为 0；对象则全量并入（保留未知扩展字段，与静态线加载一致） */
export function normalizeSave(raw: unknown): ZhSave {
  const base: ZhSave = { bestScore: 0, bestGroups: 0, bestRounds: 0 };
  if (raw !== null && typeof raw === "object") {
    return Object.assign(base, raw) as ZhSave;
  }
  return base;
}

/*
 * 结算并入：先按旧纪录判定「新纪录」（静态线 zhEnd 的 isNew 口径：分数更高且 > 0），
 * 再三路只增不减回写。返回新存档（不原地改入参，供 React 状态更新）。
 */
export function applyRunToSave(
  save: ZhSave,
  run: { score: number; groups: number; rounds: number },
): { save: ZhSave; newBestScore: boolean } {
  const newBestScore = run.score > save.bestScore && run.score > 0;
  const next: ZhSave = { ...save };
  if (run.score > next.bestScore) next.bestScore = run.score;
  if (run.groups > next.bestGroups) next.bestGroups = run.groups;
  if (run.rounds > next.bestRounds) next.bestRounds = run.rounds;
  return { save: next, newBestScore };
}

/* 掉落字牌参数（不含渲染层 id）：位置 / 速度 / 摇摆相位与静态线 zhDrop 同式 */
export interface TileSpec {
  ch: string;
  right: boolean;
  x: number;
  y: number;
  vy: number;
  seed: number;
}

/* 生成一张掉落字牌：速度随游玩时长缓慢加快（与静态线一致） */
export function makeTile(ch: string, right: boolean, playT: number, width: number, random: () => number = Math.random): TileSpec {
  return {
    ch,
    right,
    x: 70 + random() * (width - 140),
    y: -46,
    vy: (62 + Math.min(38, playT * 0.5)) * (0.88 + random() * 0.24),
    seed: random() * Math.PI * 2,
  };
}

/*
 * 掉字节奏决策（与静态线 zhSpawnTick 一致）：
 * 对字掉完立即补投保证场上始终有对字；错字场上至多 3 个，掉完补新的错字。
 * 仅当计时器归零后给出决策，返回下次计时。
 */
export interface SpawnPlan {
  rightChar: string | null;
  wrongChar: string | null;
  spawnT: number;
}

export function planSpawn(
  tiles: Array<Pick<TileSpec, "ch" | "right">>,
  q: Pick<ZhQuestion, "answer" | "chars">,
  spawnT: number,
  dt: number,
  random: () => number = Math.random,
): SpawnPlan {
  const nextT = spawnT - dt;
  if (nextT > 0) return { rightChar: null, wrongChar: null, spawnT: nextT };
  const aliveRight = tiles.some((o) => o.right);
  if (!aliveRight) return { rightChar: q.answer, wrongChar: null, spawnT: 0.5 };
  const wrongAlive = tiles.filter((o) => !o.right).length;
  if (wrongAlive < 3) {
    // 优先补「还没在场上」的干扰字，全部掉过再循环复用
    const missing = q.chars.filter((c) => c !== q.answer && !tiles.some((o) => o.ch === c));
    const pool = missing.length > 0 ? missing : q.chars.filter((c) => c !== q.answer);
    return { rightChar: null, wrongChar: pickOne(pool, random), spawnT: 0.55 + random() * 0.45 };
  }
  if (tiles.length < 4) return { rightChar: null, wrongChar: null, spawnT: 0.5 };
  return { rightChar: null, wrongChar: null, spawnT: 1.2 }; // 满屏等一等
}

/* 对字保活补投决策（与静态线 zhUpdate 内 respawnT 逻辑一致） */
export interface RespawnPlan {
  dropRight: boolean;
  respawnT: number;
}

export function planRespawn(tiles: Array<Pick<TileSpec, "right">>, respawnT: number, dt: number): RespawnPlan {
  if (!tiles.some((o) => o.right)) {
    const nextT = respawnT - dt;
    if (nextT <= 0) return { dropRight: true, respawnT: 0.45 };
    return { dropRight: false, respawnT: nextT };
  }
  return { dropRight: false, respawnT: 0.45 };
}

/* 0.9 秒内的连续错点视为手滑误触：只清连击与提示，不重复扣心（与静态线 zhHitWrong 一致） */
export function isRapidMiss(playT: number, lastWrongAt: number): boolean {
  return playT - lastWrongAt < 0.9;
}

/* 诗句字符格布局常量：格宽 52、间距 6（页面渲染与空格定位共用） */
export const CHAR_CELL = { width: 52, gap: 6 } as const;

/* 空格中心（视口坐标）：飞字目标点（与静态线 zhBlankCell 一致，诗句条中心在 H-74） */
export function blankCellCenter(phraseLength: number, blank: number, width: number, height: number): { x: number; y: number } {
  const total = phraseLength * CHAR_CELL.width + (phraseLength - 1) * CHAR_CELL.gap;
  return {
    x: width / 2 - total / 2 + blank * (CHAR_CELL.width + CHAR_CELL.gap) + CHAR_CELL.width / 2,
    y: height - 74,
  };
}

/* 飞字插值：smoothstep 位移 + 正弦弧顶（与静态线绘制 stage 1 一致） */
export function flyPosition(
  fly: { x: number; y: number; tx: number; ty: number },
  stageT: number,
): { x: number; y: number } {
  const k = tween(Math.min(1, stageT));
  return {
    x: fly.x + (fly.tx - fly.x) * k,
    y: fly.y + (fly.ty - fly.y) * k - Math.sin(k * Math.PI) * 60,
  };
}

/* 字牌左右摇摆偏移（与静态线绘制 dx 同式） */
export function swayOffset(y: number, seed: number): number {
  return Math.sin(y * 0.02 + seed) * 7;
}

/* 字牌出界：落到诗句条上方算没接到（阈值 H-158，与静态线一致） */
export function tileGone(y: number, height: number): boolean {
  return y > height - 158;
}
