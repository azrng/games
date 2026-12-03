/*
 * 一笔画纯逻辑层：LCG 种子随机 / 网格图生成（蛇形哈密顿主链 + 安全加边）/ 欧拉路径（Hierholzer 算法）
 * / 星级评定 / 存档值解析。行为对齐静态线 src/yibihua/script.js，与 DOM/React 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言（不使用 enum / namespace 等不可擦除语法）。
 */

/* 网格节点：id = 行号 × 列数 + 列号，x/y 为 0..1 归一化坐标（渲染层再映射到 viewBox） */
export interface GridNode {
  id: number;
  x: number;
  y: number;
}

/* 图边：key 为两端点归一化键（小 id 在前），与静态线 edgeKey 一致 */
export interface GraphEdge {
  from: number;
  to: number;
  key: string;
}

/* 生成的一关：节点 / 去重边表 / 建议起点 / 欧拉参考路径 / 总边数 */
export interface GeneratedLevel {
  nodes: GridNode[];
  edges: GraphEdge[];
  startNode: number;
  eulerPath: number[];
  totalEdges: number;
}

/* 关卡梯度档位：from 为该档起始关，extra 为额外加边比例（label 为静态线保留字段，UI 未展示） */
export interface LevelConfig {
  from: number;
  cols: number;
  rows: number;
  extra: number;
  label: string;
}

/* 单关历史成绩存档形状（与静态线 saveLevelRecord 落盘 JSON 逐字段一致） */
export interface LevelRecord {
  stars: number;
  steps: number;
  hints: number;
  seconds: number;
}

export const SLUG = "yibihua";
export const TOTAL_LEVELS = 50;
/* 存档键前缀：双线互通，键名与静态线逐字一致，禁改 */
export const STORAGE_PREFIX = "yibihua-";
/* 已解锁进度键：值为十进制数字字符串，缺省按 1 */
export const MAX_UNLOCKED_KEY = `${STORAGE_PREFIX}max-unlocked`;
/* 单关成绩键前缀：yibihua-level-<关卡号>，值为 JSON {stars,steps,hints,seconds} */
export const LEVEL_RECORD_KEY_PREFIX = `${STORAGE_PREFIX}level-`;

/* 玩法提示文案：与静态线 index.html 挂载 game-tip.js 的 data-text 逐字一致 */
export const HOWTO_TIP_TEXT =
  "从起点出发，点击相邻的点一笔画过所有线段，不重复也不漏；画错了就点撤销退一步。";
/* 提示边高亮持续时间（毫秒），与静态线 handleHint 的 setTimeout 一致 */
export const HINT_DURATION_MS = 1500;

/* 关卡梯度表：网格规模与加边比例随关卡递进（1-5 关 2×2 … 41-50 关 4×5） */
export const LEVEL_CONFIG: LevelConfig[] = [
  { from: 1, cols: 2, rows: 2, extra: 0, label: "入门" },
  { from: 6, cols: 2, rows: 3, extra: 0.1, label: "初级" },
  { from: 11, cols: 3, rows: 3, extra: 0.15, label: "进阶" },
  { from: 21, cols: 3, rows: 4, extra: 0.25, label: "挑战" },
  { from: 31, cols: 4, rows: 4, extra: 0.35, label: "困难" },
  { from: 41, cols: 4, rows: 5, extra: 0.45, label: "大师" },
];

/* 关卡档位查找：从高档位向低档位扫描，取 lv 所命中的最高起始关档位 */
export function getConfigForLevel(lv: number): LevelConfig {
  let cfg = LEVEL_CONFIG[0];
  for (let i = LEVEL_CONFIG.length - 1; i >= 0; i -= 1) {
    if (lv >= LEVEL_CONFIG[i].from) {
      cfg = LEVEL_CONFIG[i];
      break;
    }
  }
  return cfg;
}

/* 关卡号兜底：非有限数按第 1 关，越界收敛到 [1, 关卡总数] */
export function clampLevel(level: number): number {
  const parsed = Number.isFinite(level) ? Math.floor(level) : 1;
  return Math.min(Math.max(parsed, 1), TOTAL_LEVELS);
}

/* 两端点归一化边键：小 id 在前，如 "3-7" */
export function edgeKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/* 单关成绩存档键：yibihua-level-<关卡号> */
export function levelRecordKey(level: number): string {
  return `${LEVEL_RECORD_KEY_PREFIX}${level}`;
}

/*
 * LCG 种子随机：与静态线 createRng 逐运算一致。
 * 注意乘法在 float64 上会超出 2^53 精度，静态线的舍入结果就是规格的一部分，
 * 禁止改写为 Math.imul / BigInt（会改变后续洗牌与加边序列，导致同关布局漂移）。
 */
export function createRng(seed: number): () => number {
  let s = seed | 0;
  return function next(): number {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/* 网格上下左右相邻节点 id（不越界） */
export function getGridNeighbors(id: number, cols: number, rows: number): number[] {
  const r = Math.floor(id / cols);
  const c = id % cols;
  const result: number[] = [];
  if (r > 0) result.push((r - 1) * cols + c);
  if (r < rows - 1) result.push((r + 1) * cols + c);
  if (c > 0) result.push(r * cols + (c - 1));
  if (c < cols - 1) result.push(r * cols + (c + 1));
  return result;
}

/* Fisher-Yates 种子洗牌：就地打乱并返回原数组（与静态线 shuffle 一致，从尾向头交换） */
export function shuffle<T>(list: T[], rng: () => number): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/*
 * Hierholzer 欧拉路径（与静态线 findEulerPath 逐步一致）：
 * 邻接表按插入序快照，每次从表尾取边、双侧删除；走投无路时回退入回路，最后整体反转。
 * 静态线签名的 edgeList 参数在函数体内未使用，此处省略（纯死参数，无行为差异）。
 */
export function findEulerPath(neighbors: Map<number, number[]>, startNode: number): number[] {
  const localAdj = new Map<number, number[]>();
  for (const [nid, nbs] of neighbors) localAdj.set(nid, [...nbs]);

  const usedKeys = new Set<string>();
  const stack: number[] = [startNode];
  const circuit: number[] = [];

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    let found = false;
    const nbs = localAdj.get(cur);
    while (nbs && nbs.length > 0) {
      /* 从邻接表尾部取边：取边顺序影响回路形状，属规格的一部分 */
      const nb = nbs[nbs.length - 1];
      nbs.pop();
      const k = edgeKey(cur, nb);
      if (usedKeys.has(k)) continue;
      usedKeys.add(k);
      const nbNbs = localAdj.get(nb);
      if (nbNbs) {
        const idx = nbNbs.indexOf(cur);
        if (idx !== -1) nbNbs.splice(idx, 1);
      }
      stack.push(nb);
      found = true;
      break;
    }
    if (!found) {
      const popped = stack[stack.length - 1];
      stack.pop();
      circuit.push(popped);
    }
  }

  circuit.reverse();
  return circuit;
}

/*
 * 关卡生成（与静态线 generateLevel 逐步一致）：
 * 1) 蛇形哈密顿主链扫过全部网格节点（横向上每行锯齿推进、行间在行末/行首竖向相连）；
 * 2) 主链恰有 2 个奇度端点，按档位比例对剩余网格邻接对做种子洗牌后安全加边——
 *    两端均为偶点的候选会使奇点数 +2，仅在当前奇点数不足 2 时放行，保证欧拉路径判定恒成立；
 * 3) 起点取最小 id 奇点，边表按邻接表插入序去重收集，最后求一条欧拉参考路径供提示使用。
 */
export function generateLevel(lv: number): GeneratedLevel {
  const cfg = getConfigForLevel(lv);
  const rng = createRng(lv * 7919 + 31);
  const cols = cfg.cols;
  const rows = cfg.rows;
  const total = cols * rows;

  /* 网格节点：坐标归一化到 0..1（单行 / 单列时居中），id = 行 × 列数 + 列 */
  const nodes: GridNode[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const x = cols > 1 ? c / (cols - 1) : 0.5;
      const y = rows > 1 ? r / (rows - 1) : 0.5;
      nodes.push({ id: r * cols + c, x, y });
    }
  }

  /* 邻接集合：用数组下标直接索引节点，避免 Map.get 的可空处理 */
  const adj: Set<number>[] = [];
  for (let i = 0; i < total; i += 1) adj.push(new Set<number>());

  const addEdge = (a: number, b: number): void => {
    adj[a].add(b);
    adj[b].add(a);
  };
  const hasEdge = (a: number, b: number): boolean => adj[a].has(b);
  const degree = (n: number): number => adj[n].size;

  /* 蛇形哈密顿主链：网格上恒为合法一笔画骨架 */
  const flipRows = rng() > 0.5;
  for (let r = 0; r < rows; r += 1) {
    const rr = flipRows ? rows - 1 - r : r;
    const leftToRight = (rr % 2 === 0) !== flipRows;
    for (let ci = 0; ci < cols - 1; ci += 1) {
      const c = leftToRight ? ci : cols - 1 - ci;
      const cn = leftToRight ? ci + 1 : cols - 1 - ci - 1;
      addEdge(rr * cols + c, rr * cols + cn);
    }
    if (r < rows - 1) {
      const nextRr = flipRows ? rows - 1 - r - 1 : r + 1;
      const col = leftToRight ? cols - 1 : 0;
      addEdge(rr * cols + col, nextRr * cols + col);
    }
  }

  /* 候选加边：所有尚未连边的网格相邻对（大 id 只出现一次），种子洗牌决定尝试顺序 */
  const allPossible: [number, number][] = [];
  for (let i = 0; i < total; i += 1) {
    for (const nb of getGridNeighbors(i, cols, rows)) {
      if (nb > i && !hasEdge(i, nb)) {
        allPossible.push([i, nb]);
      }
    }
  }
  shuffle(allPossible, rng);

  /* 安全加边：目标数量按比例取整，达到即停 */
  const extraTarget = Math.round((total - 1) * cfg.extra);
  let extraAdded = 0;
  for (const [a, b] of allPossible) {
    if (extraAdded >= extraTarget) break;
    const da = degree(a) % 2;
    const db = degree(b) % 2;
    if (da === 0 && db === 0) {
      /* 两端均为偶点：奇点数会 +2，仅在奇点不足 2 时放行 */
      let curOdd = 0;
      for (let i = 0; i < total; i += 1) {
        if (degree(i) % 2 !== 0) curOdd += 1;
      }
      if (curOdd >= 2) continue;
    }
    addEdge(a, b);
    extraAdded += 1;
  }

  /* 邻接表快照：Set 迭代序即插入序，欧拉取边顺序依赖它 */
  const neighbors = new Map<number, number[]>();
  for (let i = 0; i < total; i += 1) neighbors.set(i, [...adj[i]]);

  /* 起点选奇点：蛇形主链恰有 2 个奇度端点，加边后奇点数为 2 或 0 */
  const oddNodes: number[] = [];
  for (let i = 0; i < total; i += 1) {
    if (adj[i].size % 2 !== 0) oddNodes.push(i);
  }
  let startNode = 0;
  if (oddNodes.length >= 2) startNode = oddNodes[0];

  /* 边表：按邻接表插入序去重收集 */
  const edges: GraphEdge[] = [];
  const seenEdges = new Set<string>();
  for (const [nid, nbs] of neighbors) {
    for (const nb of nbs) {
      const k = edgeKey(nid, nb);
      if (!seenEdges.has(k)) {
        seenEdges.add(k);
        edges.push({ from: nid, to: nb, key: k });
      }
    }
  }

  const eulerPath = findEulerPath(neighbors, startNode);

  return { nodes, edges, startNode, eulerPath, totalEdges: edges.length };
}

/*
 * 星级评定：效率 = 总边数 / 步数（0 边保底 1 星；≥0.95 且零提示 3 星；≥0.8 且提示 ≤1 为 2 星）。
 * 实玩中步数恒等于总边数（每步画一条新边），星级实际由提示数决定；公式逐字保留静态线写法以便断言复算。
 */
export function calculateStars(totalEdges: number, steps: number, hintsUsed: number): number {
  if (totalEdges === 0) return 1;
  const efficiency = totalEdges / steps;
  if (efficiency >= 0.95 && hintsUsed === 0) return 3;
  if (efficiency >= 0.8 && hintsUsed <= 1) return 2;
  return 1;
}

/* 星级展示串：★×n + ☆×(3-n)，n 收敛到 0..3 */
export function starString(stars: number): string {
  const safe = Math.min(Math.max(Math.round(stars), 0), 3);
  return "★".repeat(safe) + "☆".repeat(3 - safe);
}

/* 非负有限数字校验：存档字段视为不可信输入 */
function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/*
 * 单关成绩解析：输入视为不可信字符串；缺失 / 坏 JSON / 非对象 / 字段缺数字一律返回 null，
 * 合法值收敛（stars 封顶 3、其余取整），比静态线的裸 JSON.parse 增加信任边界校验。
 */
export function parseLevelRecord(raw: string | null): LevelRecord | null {
  if (raw === null) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const obj = data as Record<string, unknown>;
  const stars = obj.stars;
  const steps = obj.steps;
  const hints = obj.hints;
  const seconds = obj.seconds;
  if (!isCount(stars) || !isCount(steps) || !isCount(hints) || !isCount(seconds)) return null;
  return {
    stars: Math.min(Math.round(stars), 3),
    steps: Math.round(steps),
    hints: Math.round(hints),
    seconds: Math.round(seconds),
  };
}
