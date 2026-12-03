/*
 * 编程小机器人纯逻辑层：12 个手工关卡表（静态线同源原样搬迁）、指令序列解释器
 * （前进 / 左转 / 右转的纯函数单步执行）、整段程序模拟、宝石收集与胜负判定、
 * 星级评定与存档值解析、状态栏文案。
 * 行为对齐静态线 src/code-robot/script.js：集齐宝石并走到终点才过关，撞墙 / 出界中断。
 * 与 DOM/React 完全解耦、零 import，可被 npx tsx 直跑断言。
 */

/* 朝向按顺时针排列：U 上 / R 右 / D 下 / L 左，左右转取相邻项即可 */
export type Facing = "U" | "R" | "D" | "L";

/* 指令集：F 前进 / L 左转 / R 右转 */
export type Command = "F" | "L" | "R";

/* 撞墙原因：bounds 冲出棋盘 / wall 撞到墙 */
export type CrashReason = "bounds" | "wall";

/* 格子坐标（行列均从 0 起） */
export interface Cell {
  row: number;
  col: number;
}

/* 关卡原始定义：grid 字符画 # 墙 / . 空地 / S 起点 / G 终点 / * 宝石；
   referenceProgram 是与 par 步数完全一致的最优参考解法（三星门槛 = 最优步数），
   供「演示」按钮使用 */
export interface LevelDefinition {
  facing: Facing;
  par: number;
  grid: string[];
  referenceProgram: Command[];
}

/* 解析后的关卡数据：模拟器与渲染共用的纯数据结构 */
export interface ParsedLevel {
  level: number;
  size: number;
  facing: Facing;
  par: number;
  start: Cell;
  goal: Cell;
  walls: number[];
  gems: number[];
}

/* 一次运行的运行时状态：位置、朝向、已收集宝石格、已执行步数 */
export interface RunState {
  row: number;
  col: number;
  facing: Facing;
  collected: number[];
  steps: number;
}

/* 单步执行结果：crashed 时 state 保持原状；gemIndex 为本次新收集的宝石格（无则 null） */
export interface StepOutcome {
  crashed: boolean;
  crashReason?: CrashReason;
  win: boolean;
  gemIndex: number | null;
  state: RunState;
}

/* 整段模拟结果：crashAt 为撞墙 / 出界指令的序号（1 起），0 表示未撞击 */
export interface SimulateResult {
  ok: boolean;
  steps: number;
  gemsCollected: number;
  crashAt: number;
  crashReason?: CrashReason;
}

export const SLUG = "code-robot";
/* 每步移动与撞墙冒烟动画时长（毫秒），对齐静态线节奏 */
export const STEP_MS = 400;
export const CRASH_MS = 700;
/* 程序长度上限 = par + 4，给孩子们留一点试错空间 */
export const EXTRA_PROGRAM_SLOTS = 4;

/* 存档键（裸键，与静态线逐字一致，双线互通） */
export const UNLOCK_KEY = "code-robot-unlocked-level";
export const STARS_KEY_PREFIX = "code-robot-stars-";

/* 玩法提示文案（与静态线 game-tip.js data-text 逐字一致） */
export const HOWTO_TIP_TEXT =
  "点前进、左转、右转指令块排好顺序，点运行让小机器人照着走；集齐宝石走到终点就过关，撞墙了删改程序再来。";

export const FACING_ORDER: Facing[] = ["U", "R", "D", "L"];
export const FACING_DELTA: Record<Facing, Cell> = {
  U: { row: -1, col: 0 },
  R: { row: 0, col: 1 },
  D: { row: 1, col: 0 },
  L: { row: 0, col: -1 },
};
export const COMMAND_LABEL: Record<Command, string> = { F: "⬆️", L: "↰", R: "↱" };
export const COMMAND_NAME: Record<Command, string> = { F: "前进", L: "左转", R: "右转" };
/* 顶部小箭头的旋转角度，用来直观展示机器人朝向 */
export const ARROW_ANGLE: Record<Facing, number> = { U: 0, R: 90, D: 180, L: 270 };

/* 12 个手工关卡（已全部用参考解法验证），数据自静态线 script.js 原样搬迁：
   难度递进：1-3 直线与转弯（无墙无宝石）、4-6 加墙绕行、7-9 加宝石收集、10-12 大棋盘复杂路径 */
export const LEVELS: LevelDefinition[] = [
  {
    facing: "R",
    par: 4,
    grid: [
      ".....",
      ".....",
      "S...G",
      ".....",
      ".....",
    ],
    referenceProgram: ["F", "F", "F", "F"],
  },
  {
    facing: "U",
    par: 9,
    grid: [
      "....G",
      ".....",
      ".....",
      ".....",
      "S....",
    ],
    referenceProgram: ["F", "F", "F", "F", "R", "F", "F", "F", "F"],
  },
  {
    facing: "R",
    par: 5,
    grid: [
      "S....",
      ".....",
      ".....",
      ".....",
      "G....",
    ],
    referenceProgram: ["R", "F", "F", "F", "F"],
  },
  {
    facing: "D",
    par: 6,
    grid: [
      ".....",
      "S.#..",
      "....G",
      "..#..",
      "..#..",
    ],
    referenceProgram: ["F", "L", "F", "F", "F", "F"],
  },
  {
    facing: "D",
    par: 11,
    grid: [
      "......",
      "..##..",
      "S.##.G",
      "..##..",
      "......",
      "......",
    ],
    referenceProgram: ["F", "F", "L", "F", "F", "F", "F", "F", "L", "F", "F"],
  },
  {
    facing: "R",
    par: 13,
    grid: [
      "S..#..",
      "...#..",
      "...#..",
      "...#.G",
      "......",
      "......",
    ],
    referenceProgram: ["F", "F", "R", "F", "F", "F", "F", "L", "F", "F", "F", "L", "F"],
  },
  {
    facing: "D",
    par: 12,
    grid: [
      "S.....",
      "..#...",
      "....G.",
      "....*.",
      "*.....",
      ".##...",
    ],
    referenceProgram: ["F", "F", "F", "F", "L", "F", "F", "F", "F", "L", "F", "F"],
  },
  {
    facing: "R",
    par: 12,
    grid: [
      "S...*.",
      ".##...",
      ".#....",
      "....*.",
      "..#...",
      ".....G",
    ],
    referenceProgram: ["F", "F", "F", "F", "R", "F", "F", "F", "F", "F", "L", "F"],
  },
  {
    facing: "D",
    par: 14,
    grid: [
      "S......",
      "..###..",
      ".......",
      "......*",
      "...#...",
      ".#...#.",
      "......G",
    ],
    referenceProgram: ["F", "F", "F", "L", "F", "F", "F", "F", "F", "F", "R", "F", "F", "F"],
  },
  {
    facing: "U",
    par: 15,
    grid: [
      ".......",
      "..###..",
      "#..###.",
      "*..*...",
      ".###..#",
      ".#....#",
      "S..#*.G",
    ],
    referenceProgram: ["F", "F", "F", "R", "F", "F", "F", "F", "R", "F", "F", "F", "L", "F", "F"],
  },
  {
    facing: "D",
    par: 20,
    grid: [
      "S#####G",
      ".#####.",
      ".#...#.",
      ".#...#*",
      ".#...#.",
      ".#####.",
      "*..*...",
    ],
    referenceProgram: [
      "F", "F", "F", "F", "F", "F",
      "L",
      "F", "F", "F", "F", "F", "F",
      "L",
      "F", "F", "F", "F", "F", "F",
    ],
  },
  {
    facing: "U",
    par: 19,
    grid: [
      "...*..G",
      "....#..",
      "...#...",
      "..#..#.",
      "..*..*.",
      "#.#....",
      "......S",
    ],
    referenceProgram: [
      "F", "F", "L",
      "F", "F", "F", "F", "F",
      "R",
      "F", "F", "F", "F",
      "R",
      "F", "F", "F", "F", "F",
    ],
  },
];

/* —— 状态栏文案（与静态线 setStatus 各分支逐字一致）—— */

export const OPENING_STATUS = "点击下方指令块编排程序，然后点「运行」看机器人执行。";
export const CLEAR_STATUS = "程序已清空，重新编排一条路线吧。";
export const RUN_START_STATUS = "机器人开始执行程序……";
export const GEM_STATUS = "捡到一颗宝石，继续前进！";
export const STOP_STATUS = "已停止。程序还可以修改，想好了再点「运行」。";
export const MISS_GEM_ON_GOAL_STATUS = "宝石还没集齐！先去捡完所有宝石，再回到终点。";
export const PROGRAM_END_STATUS = "程序执行完了，机器人还没到终点，补几条指令再试试。";
export const WIN_STATUS = "过关啦！宝石全部收集，机器人顺利到站。";

export function describeAdd(cmd: Command): string {
  return `已添加「${COMMAND_NAME[cmd]}」，继续编排或点「运行」。`;
}

export function describeLimit(limit: number): string {
  return `程序最长 ${limit} 条指令，先点小卡删掉一条吧。`;
}

export function describeCrash(reason: CrashReason, steps: number): string {
  const where = reason === "bounds" ? "冲出了棋盘" : "撞到了墙";
  return `💥 机器人${where}！第 ${steps + 1} 条指令出了问题，改一改再来。`;
}

/* —— 关卡数据 —— */

export function levelCount(): number {
  return LEVELS.length;
}

/* 关卡号兜底：越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  return Math.min(Math.max(1, level), LEVELS.length);
}

/* 取关卡原始定义（含字符画网格与参考解法），越界直接抛错，避免静默错误 */
export function getLevel(level: number): LevelDefinition {
  const definition = LEVELS[level - 1];
  if (!definition) {
    throw new Error(`关卡不存在：${level}`);
  }
  return definition;
}

export function cellIndex(size: number, row: number, col: number): number {
  return row * size + col;
}

/* 解析内置关卡数据为纯数据结构，供模拟器与渲染共同使用 */
export function parseLevel(level: number): ParsedLevel {
  const definition = getLevel(level);
  const size = definition.grid.length;
  let start: Cell | null = null;
  let goal: Cell | null = null;
  const walls: number[] = [];
  const gems: number[] = [];

  definition.grid.forEach((rowText, row) => {
    if (rowText.length !== size) {
      throw new Error(`关卡 ${level} 第 ${row + 1} 行长度与棋盘尺寸不一致`);
    }
    Array.from(rowText).forEach((ch, col) => {
      if (ch === "#") {
        walls.push(cellIndex(size, row, col));
      } else if (ch === "S") {
        start = { row, col };
      } else if (ch === "G") {
        goal = { row, col };
      } else if (ch === "*") {
        gems.push(cellIndex(size, row, col));
      }
    });
  });

  if (!start || !goal) {
    throw new Error(`关卡 ${level} 缺少起点或终点`);
  }
  return {
    level,
    size,
    facing: definition.facing,
    par: definition.par,
    start,
    goal,
    walls,
    gems,
  };
}

export function maxProgramLength(level: number): number {
  return getLevel(level).par + EXTRA_PROGRAM_SLOTS;
}

/* —— 指令解释器 —— */

export function turnLeft(facing: Facing): Facing {
  return FACING_ORDER[(FACING_ORDER.indexOf(facing) + 3) % 4];
}

export function turnRight(facing: Facing): Facing {
  return FACING_ORDER[(FACING_ORDER.indexOf(facing) + 1) % 4];
}

/* 建立一次运行的初始状态：位置在起点、朝向为关卡默认、宝石未收集 */
export function createRunState(parsed: ParsedLevel): RunState {
  return {
    row: parsed.start.row,
    col: parsed.start.col,
    facing: parsed.facing,
    collected: [],
    steps: 0,
  };
}

/* 指令归一化：大小写不敏感，未知指令抛错（与静态线语义一致） */
export function normalizeCommand(raw: string): Command {
  const cmd = raw.toUpperCase();
  if (cmd !== "F" && cmd !== "L" && cmd !== "R") {
    throw new Error(`未知指令：${raw}`);
  }
  return cmd;
}

/* 纯函数单步执行：不碰 DOM，返回新状态与结果标记（crashed / win / gemIndex）。
   胜利判定 = 走到终点且宝石全部收集；撞墙 / 出界时 state 原样返回不计步 */
export function stepRobot(parsed: ParsedLevel, runState: RunState, command: Command): StepOutcome {
  if (command === "L" || command === "R") {
    const facing = command === "L" ? turnLeft(runState.facing) : turnRight(runState.facing);
    return {
      crashed: false,
      win: false,
      gemIndex: null,
      state: { ...runState, facing, steps: runState.steps + 1 },
    };
  }

  const delta = FACING_DELTA[runState.facing];
  const row = runState.row + delta.row;
  const col = runState.col + delta.col;
  const size = parsed.size;
  if (row < 0 || col < 0 || row >= size || col >= size) {
    return { crashed: true, crashReason: "bounds", win: false, gemIndex: null, state: runState };
  }
  if (parsed.walls.includes(cellIndex(size, row, col))) {
    return { crashed: true, crashReason: "wall", win: false, gemIndex: null, state: runState };
  }

  const index = cellIndex(size, row, col);
  /* 只有宝石格才记录收集；重复经过已收集的宝石不重复计数 */
  const collected =
    parsed.gems.includes(index) && !runState.collected.includes(index)
      ? runState.collected.concat(index)
      : runState.collected;
  const gemIndex = collected.length === runState.collected.length ? null : index;
  const win = row === parsed.goal.row && col === parsed.goal.col && collected.length === parsed.gems.length;
  return {
    crashed: false,
    win,
    gemIndex,
    state: { ...runState, row, col, collected, steps: runState.steps + 1 },
  };
}

/* 纯函数整段模拟：程序超长按 maxProgramLength 截断；crashAt 为撞墙 / 出界指令的序号（1 起），0 表示未撞击 */
export function simulateProgram(level: number | ParsedLevel, program: string[]): SimulateResult {
  const parsed = typeof level === "number" ? parseLevel(level) : level;
  const limit = maxProgramLength(parsed.level);
  const commands = program.map(normalizeCommand).slice(0, limit);
  let run = createRunState(parsed);

  for (let i = 0; i < commands.length; i += 1) {
    const outcome = stepRobot(parsed, run, commands[i]);
    if (outcome.crashed) {
      return {
        ok: false,
        steps: run.steps,
        gemsCollected: run.collected.length,
        crashAt: run.steps + 1,
        crashReason: outcome.crashReason,
      };
    }
    run = outcome.state;
    if (outcome.win) {
      return {
        ok: true,
        steps: run.steps,
        gemsCollected: run.collected.length,
        crashAt: 0,
      };
    }
  }
  return {
    ok: false,
    steps: run.steps,
    gemsCollected: run.collected.length,
    crashAt: 0,
  };
}

/* —— 评定与存档值解析 —— */

/* 星级：不超过 par 三星，不超过 par+2 两星，其余过关一星 */
export function starRating(steps: number, par: number): number {
  if (steps <= par) return 3;
  if (steps <= par + 2) return 2;
  return 1;
}

/* 正整数解析（解锁进度）：缺失、非数字或非正数回退 fallback（与静态线 getStorageNumber 一致） */
export function parsePositiveInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/* 星级解析：缺失 / 坏值按 0，超出 [0, 3] 一律无效（与静态线 loadStars 一致） */
export function parseStarsValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 3 ? parsed : 0;
}
