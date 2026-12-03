/*
 * 色觉挑战纯逻辑层：难度梯度（网格规模 / 色差）、HSL 配色生成、答案位抽取与纪录合并。
 * 行为对齐静态线 src/color-challenge/script.js，与 DOM/React 完全解耦、零依赖；
 * 随机源可注入（默认 Math.random），便于确定性断言。
 */

/* 一轮的两色：base 铺满网格，different 是唯一待找色块 */
export interface RoundColors {
  base: string;
  different: string;
}

/* 一轮完整数据：网格边长、总块数、双色与答案下标 */
export interface Round {
  gridSize: number;
  total: number;
  colors: RoundColors;
  answerIndex: number;
}

/* 历史纪录（localStorage 双键的内存形态） */
export interface GameRecords {
  highScore: number;
  bestRounds: number;
}

/* 一局结算数据：得分与存活轮数 */
export interface RoundResult {
  score: number;
  rounds: number;
}

export const MIN_COLOR_DELTA = 12;
export const MIN_HUE_DELTA = 8;
export const MIN_LIGHT_DELTA = 5;

/* 难度梯度：轮次越高网格越大（2→6，口径同静态线 getGridSize） */
export function getGridSize(round: number): number {
  if (round <= 5) return 2;
  if (round <= 10) return 3;
  if (round <= 20) return 4;
  if (round <= 30) return 5;
  return 6;
}

/* 色差随轮次收窄，12 为下限（口径同静态线 getColorDelta） */
export function getColorDelta(round: number): number {
  return Math.max(MIN_COLOR_DELTA, 30 - Math.floor((round - 1) * 0.72));
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function randomInt(min: number, max: number, random: () => number = Math.random): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

/*
 * 生成一轮双色：随机基色（HSL），按色差梯度派生唯一异色；
 * 色相与亮度偏移方向随机，饱和度/亮度做边界钳制（口径同静态线 createRoundColors）。
 */
export function createRoundColors(round: number, random: () => number = Math.random): RoundColors {
  const hue = randomInt(0, 359, random);
  const saturation = randomInt(46, 76, random);
  const lightness = randomInt(40, 64, random);
  const delta = getColorDelta(round);
  const direction = random() > 0.5 ? 1 : -1;
  const hueDelta = Math.max(MIN_HUE_DELTA, Math.round(delta * 0.7)) * direction;
  const lightDelta = Math.max(MIN_LIGHT_DELTA, Math.round(delta * 0.36)) * direction;

  return {
    base: `hsl(${hue} ${saturation}% ${lightness}%)`,
    different: `hsl(${(hue + hueDelta + 360) % 360} ${clamp(saturation + direction * 2, 34, 84)}% ${clamp(lightness + lightDelta, 28, 76)}%)`,
  };
}

/* 均匀抽取答案下标（口径同静态线 randomInt(0, total - 1)） */
export function pickAnswerIndex(total: number, random: () => number = Math.random): number {
  return randomInt(0, total - 1, random);
}

/* 组装一轮：网格规模 → 双色 → 答案位 */
export function createRound(round: number, random: () => number = Math.random): Round {
  const gridSize = getGridSize(round);
  const total = gridSize * gridSize;
  return {
    gridSize,
    total,
    colors: createRoundColors(round, random),
    answerIndex: pickAnswerIndex(total, random),
  };
}

/* 存档数值解析：空值 / 非数字兜底为 0（口径同静态线 getStorageNumber） */
export function parseRecordValue(value: string | null): number {
  const parsed = Number.parseInt(value || "0", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/* 纪录合并：只增不减（口径同静态线 saveRecords） */
export function mergeRecords(records: GameRecords, result: RoundResult): GameRecords {
  return {
    highScore: Math.max(records.highScore, result.score),
    bestRounds: Math.max(records.bestRounds, result.rounds),
  };
}

/* 存活轮数：当前轮次减 1（答错时所在轮不计，口径同静态线 endGame） */
export function roundsSurvived(round: number): number {
  return round - 1;
}
