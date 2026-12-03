/*
 * 时钟认知纯逻辑层：种子随机 / 关卡档位 / 时刻-钟面角换算 / 出题与干扰项 / 拨针容差判定 / 星级评定 / 存档值解析。
 * 行为对齐静态线 src/clock-learning/script.js，与 DOM/React 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言（不使用 enum / 构造函数参数属性）。
 */

/* 题型：read 看钟面选时刻；dial 按题面拨指针 */
export type QuestionType = "read" | "dial";

/* 拨针容差（角度）：时针与分针各自允许的最短弧长偏差 */
export interface DialTolerance {
  hour: number;
  minute: number;
}

/* 关卡档位配置：tier 1 整点 / 2 半点 / 3 五分钟刻度；时针值域随档内关卡放宽 */
export interface ClockLevelConfig {
  tier: 1 | 2 | 3;
  hourMin: number;
  hourMax: number;
  minuteValues: number[];
}

/* 单题：type 决定认/拨，options 为 4 个互异的 12 小时制时刻标签 */
export interface ClockQuestion {
  type: QuestionType;
  hour: number;
  minute: number;
  options: string[];
}

/* 钟面角：12 点方向为 0°，顺时针递增，范围 [0, 360) */
export interface HandAngles {
  hourAngle: number;
  minuteAngle: number;
}

/* 12 小时制时刻：hour12 取 1~12 */
export interface Time12 {
  hour12: number;
  minute: number;
}

/* 每关题数 */
export const QUESTIONS_PER_LEVEL = 8;
/* 关卡总数 */
export const LEVEL_COUNT = 12;
/* 全部关卡题目共用的基础种子，保证同种子题目完全可复现 */
export const BASE_SEED = 20261010;
/* 五分钟档的合法分钟值：整点与半点已由前八关覆盖，此处刻意排除 0 和 30 */
export const FIVE_MINUTE_VALUES = [5, 10, 15, 20, 25, 35, 40, 45, 50, 55];
/* 拨针校验容差（角度）：整点档时针±15°；半点档时针±15°/分针±9°；五分钟档时针±20°/分针±9°。
   整点档分针规格未单独约定，取 ±15°（五分钟步进下等价于必须指在 12 点）；
   半点档时针刻意取满 ±15°：半点目标时针角为 h*30+15，而按钮步长恒 30°，
   可达时针角全为 30° 的倍数，与目标最短恒差 15°，容差一旦小于 15°，
   纯按钮路径永远无法达标（拖拽不受影响），故按“指在两个数字正中间附近也算对”的低龄口径放宽 */
export const DIAL_TOLERANCES: Record<1 | 2 | 3, DialTolerance> = {
  1: { hour: 15, minute: 15 },
  2: { hour: 15, minute: 9 },
  3: { hour: 20, minute: 9 },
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

/* 任意角度归一化到 [0, 360) */
export function wrap360(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

/* 两个钟面角的最短弧长差，范围 [0, 180] */
export function angleDiff(angleA: number, angleB: number): number {
  const diff = Math.abs(angleA - angleB) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/* 关卡总数（与静态线 levelCount 一致的入口） */
export function levelCount(): number {
  return LEVEL_COUNT;
}

/* 关卡档位：1-4 关整点、5-8 关半点、9-12 关五分钟刻度；
   每档前两关时针范围 1~6，后两关放宽到 1~12 形成档内递进 */
export function levelConfig(level: number): ClockLevelConfig {
  const tier = level <= 4 ? 1 : level <= 8 ? 2 : 3;
  const hourMax = level % 4 === 3 || level % 4 === 0 ? 12 : 6;
  const minuteValues = tier === 1 ? [0] : tier === 2 ? [30] : FIVE_MINUTE_VALUES;
  return { tier, hourMin: 1, hourMax, minuteValues };
}

/* 题目种子 = 基础种子 + 关卡/题号各自乘奇数：奇偶随题号交替，从而实现认/拨题型交替 */
export function questionSeed(level: number, index: number): number {
  return (BASE_SEED + level * 4099 + index * 101) >>> 0;
}

/* 时刻转钟面角：12 点按 0° 计；时针角度叠加分钟带来的偏移（每分钟 0.5°） */
export function angleFromTime(hour12: number, minute: number): HandAngles {
  const hour = ((hour12 % 12) + 12) % 12;
  return {
    hourAngle: wrap360(hour * 30 + minute * 0.5),
    minuteAngle: wrap360(minute * 6),
  };
}

/* 钟面角还原时刻（就近取整）：分针角先吸附到最近的 5 分钟刻度（游戏时间均为 5 的倍数），
   再从时针角里扣除分钟偏移后取整小时；0 点位按 12 小时制返回 12
   （如 12:00 的时针角 0° 还原为 12、时针 357.5° + 分针 345° 归到 12:00，精确 11:55 仍还原 11:55） */
export function timeFromAngles(hourAngle: number, minuteAngle: number): Time12 {
  const minute = (Math.round(wrap360(minuteAngle) / 30) * 5) % 60;
  const base = wrap360(wrap360(hourAngle) - minute * 0.5);
  const hourIndex = Math.round(base / 30) % 12;
  return { hour12: hourIndex === 0 ? 12 : hourIndex, minute };
}

/* 时刻标签：12 小时制，分钟两位补零（如 3:05） */
export function formatTime(hour: number, minute: number): string {
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

/* 构造 4 个互异选项：含正确答案，干扰项均取同档位合法时间（同分钟值域、时针在关内范围） */
export function buildOptions(hour: number, minute: number, config: ClockLevelConfig, random: () => number): string[] {
  const labels = new Set([formatTime(hour, minute)]);
  while (labels.size < 4) {
    const candidateHour = config.hourMin + Math.floor(random() * (config.hourMax - config.hourMin + 1));
    const candidateMinute = config.minuteValues[Math.floor(random() * config.minuteValues.length)];
    labels.add(formatTime(candidateHour, candidateMinute));
  }
  const options = Array.from(labels);
  /* Fisher-Yates 洗牌，保证正确项出现位置随机 */
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = options[i];
    options[i] = options[j];
    options[j] = tmp;
  }
  return options;
}

/* 生成单题：题型由种子奇偶决定（调用方按题号构种子 → 每关认/拨交替各半） */
export function generateQuestion(level: number, seed: number): ClockQuestion {
  const config = levelConfig(level);
  const random = createSeededRandom(seed);
  const type: QuestionType = seed % 2 === 0 ? "read" : "dial";
  const hour = config.hourMin + Math.floor(random() * (config.hourMax - config.hourMin + 1));
  const minute = config.minuteValues[Math.floor(random() * config.minuteValues.length)];
  const options = buildOptions(hour, minute, config, random);
  return { type, hour, minute, options };
}

/* 拨针校验（角度口径）：确认按钮直接用拖拽的原始角度调用，容差真实生效 */
export function validateDialAngles(
  hourAngle: number,
  minuteAngle: number,
  target: { hour: number; minute: number },
  level: number,
): boolean {
  const tolerance = DIAL_TOLERANCES[levelConfig(level).tier];
  const targetAngles = angleFromTime(target.hour, target.minute);
  return (
    angleDiff(hourAngle, targetAngles.hourAngle) <= tolerance.hour &&
    angleDiff(minuteAngle, targetAngles.minuteAngle) <= tolerance.minute
  );
}

/* 拨针校验（时刻口径）：供纯函数调用与测试，内部委托同一容差实现 */
export function validateDial(hour: number, minute: number, target: { hour: number; minute: number }, level: number): boolean {
  const angles = angleFromTime(hour, minute);
  return validateDialAngles(angles.hourAngle, angles.minuteAngle, target, level);
}

/* 星级：8 题全对 3 星，首答正确 ≥75% 得 2 星，其余 1 星 */
export function starRating(correct: number, total: number): number {
  if (correct >= total) return 3;
  if (correct >= Math.ceil(total * 0.75)) return 2;
  return 1;
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底语义与静态线读写代码逐字一致 —— */

/* 解锁进度：缺失 / 坏值 / 小于 1 按第 1 关，上界收敛到关卡总数 */
export function parseUnlockedLevel(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, LEVEL_COUNT) : 1;
}

/* 星级：缺失 / 坏值 / 负数按 0（与静态线一致不做 3 星上界截断，写入侧恒为 1~3） */
export function parseStars(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
