/*
 * 倒水谜题纯逻辑层：15 个手工关卡表（静态线同源）、倒水/装满/倒光动作运算、
 * BFS 最优步求解（用于「最少步」展示与「提示」下一步推导）、星级评定与存档值解析。
 * 行为对齐静态线 src/water-pour/script.js：全部经 BFS 预校验有解，超过目标不算过关。
 * 与 DOM/React 完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/* 单个动作：pour 需要给出目标杯 to；fill / empty 的 to 恒为 -1（与静态线动作形状一致） */
export interface WaterAction {
  type: "pour" | "fill" | "empty";
  from: number;
  to: number;
}

/* 关卡配置：caps 为各杯容量（L），target 为要量出的目标（L） */
export interface LevelDefinition {
  caps: number[];
  target: number;
}

/* BFS 求解结果：minMoves 为最少步数，nextAction 是最优路径的第一个动作 */
export interface SolveResult {
  minMoves: number;
  nextAction: WaterAction | null;
}

/* BFS 搜索队列节点：first 记录到达该状态的路径上第一个动作 */
interface BfsNode {
  state: number[];
  first: WaterAction | null;
}

export const SLUG = "water-pour";
/* 每关可用提示次数 */
export const HINTS_PER_LEVEL = 3;
/* 水位过渡动画时长（毫秒），过关弹窗等它播完再出现 */
export const WATER_ANIM_MS = 460;
/* 提示高亮展示时长（毫秒） */
export const HINT_VISIBLE_MS = 2200;

/* 15 个手工关卡：全部经 BFS 预校验有解（smoke 测试兜底再验一遍） */
export const LEVELS: LevelDefinition[] = [
  { caps: [5, 3], target: 4 },
  { caps: [7, 4], target: 5 },
  { caps: [8, 5, 3], target: 4 },
  { caps: [10, 7, 4], target: 5 },
  { caps: [9, 4], target: 6 },
  { caps: [11, 6], target: 8 },
  { caps: [12, 8, 5], target: 6 },
  { caps: [5, 3], target: 1 },
  { caps: [9, 5, 4], target: 6 },
  { caps: [10, 6, 5], target: 8 },
  { caps: [14, 9, 5], target: 7 },
  { caps: [16, 11, 7], target: 8 },
  { caps: [13, 7, 4], target: 6 },
  { caps: [15, 10, 6], target: 9 },
  { caps: [18, 10, 7], target: 9 },
];

export function levelCount(): number {
  return LEVELS.length;
}

/* 关卡号兜底：越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  return Math.min(Math.max(1, level), LEVELS.length);
}

/* 取关卡配置，容量数组返回副本，避免调用方意外改到关卡表 */
export function levelConfig(level: number): LevelDefinition {
  const definition = LEVELS[clampLevel(level) - 1];
  return { caps: definition.caps.slice(), target: definition.target };
}

/* 每关从全 0 状态开局 */
export function createInitialState(caps: number[]): number[] {
  return caps.map(() => 0);
}

/* 任一杯水量恰好等于目标即过关（超过不算） */
export function isSolved(state: number[], target: number): boolean {
  return state.some((amount) => amount === target);
}

/* 把 from 杯倒进 to 杯：一直倒到目标满或源空为止。
   同杯、下标越界、源空、目标已满时原样返回原状态（同一引用即无效动作，不计步数） */
export function pour(state: number[], caps: number[], from: number, to: number): number[] {
  if (from === to) return state;
  if (from < 0 || to < 0 || from >= caps.length || to >= caps.length) return state;
  if (state[from] <= 0) return state;
  const room = caps[to] - state[to];
  if (room <= 0) return state;
  const moved = Math.min(state[from], room);
  const next = state.slice();
  next[from] -= moved;
  next[to] += moved;
  return next;
}

/* 装满第 i 杯；越界或已满时原样返回（已满属无效动作，不计步数） */
export function fill(state: number[], caps: number[], i: number): number[] {
  if (i < 0 || i >= caps.length) return state;
  if (state[i] >= caps[i]) return state;
  const next = state.slice();
  next[i] = caps[i];
  return next;
}

/* 倒光第 i 杯；越界或已空时原样返回（已空属无效动作，不计步数） */
export function empty(state: number[], caps: number[], i: number): number[] {
  if (i < 0 || i >= caps.length) return state;
  if (state[i] <= 0) return state;
  const next = state.slice();
  next[i] = 0;
  return next;
}

/* 按动作对象（fill/empty/pour）作用到状态上；action 为 null 时原样返回 */
export function applyAction(state: number[], caps: number[], action: WaterAction | null): number[] {
  if (!action) return state;
  if (action.type === "fill") return fill(state, caps, action.from);
  if (action.type === "empty") return empty(state, caps, action.from);
  return pour(state, caps, action.from, action.to);
}

/* 当前状态的全部可行动作：装满未满杯 / 倒光非空杯 / 有水杯倒向未满杯 */
export function actionsOf(state: number[], caps: number[]): WaterAction[] {
  const actions: WaterAction[] = [];
  for (let i = 0; i < caps.length; i += 1) {
    if (state[i] < caps[i]) actions.push({ type: "fill", from: i, to: -1 });
    if (state[i] > 0) actions.push({ type: "empty", from: i, to: -1 });
    for (let j = 0; j < caps.length; j += 1) {
      if (i !== j && state[i] > 0 && state[j] < caps[j]) {
        actions.push({ type: "pour", from: i, to: j });
      }
    }
  }
  return actions;
}

/* BFS：从 startState 出发找任一杯恰好等于 target 的最少步数。
   返回 { minMoves, nextAction }，nextAction 是最优路径的第一个动作，无解返回 null */
export function bfsSolveFrom(startState: number[], caps: number[], target: number): SolveResult | null {
  if (isSolved(startState, target)) {
    return { minMoves: 0, nextAction: null };
  }
  let frontier: BfsNode[] = [{ state: startState, first: null }];
  const visited = new Set([startState.join(",")]);
  let depth = 0;
  while (frontier.length > 0) {
    depth += 1;
    const nextFrontier: BfsNode[] = [];
    for (const node of frontier) {
      for (const action of actionsOf(node.state, caps)) {
        const next = applyAction(node.state, caps, action);
        const key = next.join(",");
        if (visited.has(key)) continue;
        visited.add(key);
        const first = node.first || action;
        if (isSolved(next, target)) {
          return { minMoves: depth, nextAction: first };
        }
        nextFrontier.push({ state: next, first });
      }
    }
    frontier = nextFrontier;
  }
  return null;
}

/* 从全 0 初始状态求解，即每关开局的最优步数 */
export function bfsSolve(caps: number[], target: number): SolveResult | null {
  return bfsSolveFrom(createInitialState(caps), caps, target);
}

/* 星级：不超过最优步数 3 星，不超过最优 + 3 为 2 星，通关 1 星 */
export function starRating(moves: number, optimal: number): number {
  if (moves <= optimal) return 3;
  if (moves <= optimal + 3) return 2;
  return 1;
}

/* 动作成功后的状态栏文案 */
export function describeAction(action: WaterAction): string {
  if (action.type === "pour") return `杯子 ${action.from + 1} 倒进了杯子 ${action.to + 1}。`;
  if (action.type === "fill") return `杯子 ${action.from + 1} 装满了。`;
  return `杯子 ${action.from + 1} 倒光了。`;
}

/* 无效动作（未消耗步数）的状态栏文案：按倒不出 / 装不下 / 已满 / 已空分别说明 */
export function describeInvalid(cups: number[], action: WaterAction): string {
  if (action.type === "pour") {
    if (cups[action.from] <= 0) return `杯子 ${action.from + 1} 是空的，倒不出水。`;
    return `杯子 ${action.to + 1} 已经满了，装不下了。`;
  }
  if (action.type === "fill") return `杯子 ${action.from + 1} 已经是满的啦。`;
  return `杯子 ${action.from + 1} 本来就是空的。`;
}

/* —— 存档值解析：输入一律视为不可信字符串，坏值兜底为零值（与静态线读写代码语义一致）—— */

/* 正整数解析（解锁进度 / 最少步数）：缺失、非数字或非正数回退 fallback */
export function parsePositiveInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/* 星级解析：缺失 / 坏值按 0，超出 [0, 3] 一律无效 */
export function parseStarsValue(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 3 ? parsed : 0;
}
