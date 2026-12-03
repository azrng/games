/*
 * 迷宫冒险纯逻辑层：难度配置、迭代回溯挖洞生成、BFS 距离场与终点选取、
 * 玩家移动碰撞判定、路线评级、纪录结构与读写纯函数。
 * 行为逐值对齐静态线 src/maze/index.html 内联脚本（算法与坏数据兜底语义照抄），
 * 不依赖 React / DOM / canvas，可在 Node 环境直接断言。
 */

export type DifficultyId = "easy" | "medium" | "hard";

export interface Cell {
  x: number;
  y: number;
}

/* 难度参数：与静态线 config 逐值一致 */
export interface DifficultyConfig {
  label: string;
  baseSize: number;
  sizeStep: number;
  baseCellSize: number;
  cellShrinkEvery: number;
  cellShrinkStep: number;
  minCellSize: number;
}

export const MAZE_CONFIG: Record<DifficultyId, DifficultyConfig> = {
  easy: { label: "简单", baseSize: 13, sizeStep: 2, baseCellSize: 40, cellShrinkEvery: 3, cellShrinkStep: 1, minCellSize: 28 },
  medium: { label: "中等", baseSize: 19, sizeStep: 2, baseCellSize: 34, cellShrinkEvery: 2, cellShrinkStep: 1, minCellSize: 22 },
  hard: { label: "困难", baseSize: 27, sizeStep: 2, baseCellSize: 28, cellShrinkEvery: 2, cellShrinkStep: 1, minCellSize: 16 },
};

/* 难度展示顺序（静态线 refreshDifficultyRecords 的遍历顺序） */
export const DIFFICULTY_IDS: DifficultyId[] = ["easy", "medium", "hard"];

/* 起点固定 (1,1)：与静态线 generateMaze 一致 */
export const MAZE_START: Cell = { x: 1, y: 1 };

/* 长按连走步进节奏（毫秒），与静态线 HELD_MOVE_INTERVAL 一致 */
export const HELD_MOVE_INTERVAL = 130;

export type Direction = "up" | "down" | "left" | "right";

export const DIRECTION_VECTORS: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/* 键名 → 方向：方向键 + WASD（WASD 由 normalizeDirectionKey 归一为小写后命中） */
export const DIRECTION_KEYS: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};

/* 单字符键名归一为小写（与静态线 normalizeDirectionKey 一致） */
export function normalizeDirectionKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

/* 访问足迹键（与静态线 keyOf 一致） */
export function keyOf(x: number, y: number): string {
  return `${x},${y}`;
}

/* 当前关卡的棋盘尺寸与单格尺寸（与静态线 getCurrentConfig 一致） */
export interface LevelViewConfig {
  width: number;
  height: number;
  cellSize: number;
  label: string;
}

export function levelConfigOf(difficulty: DifficultyId, level: number): LevelViewConfig {
  const conf = MAZE_CONFIG[difficulty];
  const levelOffset = Math.max(0, level - 1);
  const size = conf.baseSize + levelOffset * conf.sizeStep;
  const shrink = Math.floor(levelOffset / conf.cellShrinkEvery) * conf.cellShrinkStep;
  return {
    width: size,
    height: size,
    cellSize: Math.max(conf.minCellSize, conf.baseCellSize - shrink),
    label: conf.label,
  };
}

/* ===== 迷宫生成 ===== */

/*
 * 迭代回溯挖洞：显式栈版递归回溯，避免高关卡大迷宫递归爆栈。
 * 逐行照抄静态线 generateMaze：全墙填充 → (1,1) 开洞 → 每步在四向候选
 * （步长 2、仍为墙且不出界）中随机挑一个，打通中间墙并前进；无候选则回溯。
 * 保证生成结果从起点全连通（挖到的通道即连通区域）。
 */
export function generateMaze(width: number, height: number, random: () => number = Math.random): number[][] {
  const maze: number[][] = Array.from({ length: height }, () => Array<number>(width).fill(1));
  const startX = MAZE_START.x;
  const startY = MAZE_START.y;
  maze[startY][startX] = 0;

  const stack: Array<Cell> = [{ x: startX, y: startY }];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const candidates = [[0, -2], [2, 0], [0, 2], [-2, 0]].filter(([dx, dy]) => {
      const nx = current.x + dx;
      const ny = current.y + dy;
      return nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && maze[ny][nx] === 1;
    });

    if (candidates.length === 0) {
      stack.pop();
      continue;
    }

    const [dx, dy] = candidates[Math.floor(random() * candidates.length)];
    maze[current.y + dy / 2][current.x + dx / 2] = 0;
    maze[current.y + dy][current.x + dx] = 0;
    stack.push({ x: current.x + dx, y: current.y + dy });
  }

  return maze;
}

/*
 * 从起点对全图 BFS，返回每个可达格子的最短步数距离场（不可达为 -1）。
 * 与静态线 computeDistanceField 一致：终点选取与结算评级共用这一份距离场。
 */
export function computeDistanceField(maze: number[][], startX: number, startY: number): number[][] {
  const height = maze.length;
  const width = maze[0].length;
  const distances: number[][] = Array.from({ length: height }, () => Array<number>(width).fill(-1));
  const queue: Array<Cell> = [{ x: startX, y: startY }];
  distances[startY][startX] = 0;

  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];

    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = cell.x + dx;
      const ny = cell.y + dy;

      if (nx >= 0 && nx < width && ny >= 0 && ny < height && maze[ny][nx] === 0 && distances[ny][nx] === -1) {
        distances[ny][nx] = distances[cell.y][cell.x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }

  return distances;
}

/* 终点选取：行列序扫描，首个距离更大的格子胜出（与静态线扫描规则一致，并列时任取其一） */
export function pickFarthestCell(distances: number[][], width: number, height: number): Cell {
  let end: Cell = { x: MAZE_START.x, y: MAZE_START.y };
  let maxDistance = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (distances[y][x] > maxDistance) {
        maxDistance = distances[y][x];
        end = { x, y };
      }
    }
  }

  return end;
}

export interface MazePuzzle {
  maze: number[][];
  start: Cell;
  end: Cell;
  optimalSteps: number;
}

/* 生成一关完整谜题：挖洞 → 距离场 → 最远格作终点，最短步数复用距离场 */
export function createMazePuzzle(width: number, height: number, random: () => number = Math.random): MazePuzzle {
  const maze = generateMaze(width, height, random);
  const distances = computeDistanceField(maze, MAZE_START.x, MAZE_START.y);
  const end = pickFarthestCell(distances, width, height);
  return {
    maze,
    start: { x: MAZE_START.x, y: MAZE_START.y },
    end,
    optimalSteps: distances[end.y][end.x],
  };
}

/* ===== 玩家移动 ===== */

/* 移动判定：目标越界或为墙返回 null（与静态线 movePlayer 的边界/墙检查一致） */
export function nextPosition(maze: number[][], x: number, y: number, dx: number, dy: number): Cell | null {
  const height = maze.length;
  const width = maze[0].length;
  const nx = x + dx;
  const ny = y + dy;

  if (nx >= 0 && nx < width && ny >= 0 && ny < height && maze[ny][nx] === 0) {
    return { x: nx, y: ny };
  }
  return null;
}

/* ===== 结算评级 ===== */

export interface RouteRating {
  grade: string;
  note: string;
}

/* 路线评级：与静态线 getRouteRating 逐值一致（note 带尾逗号供结算文案拼接） */
export function getRouteRating(steps: number, optimalSteps: number): RouteRating {
  if (optimalSteps <= 0) {
    return { grade: "--", note: "" };
  }

  const extra = steps - optimalSteps;

  if (extra <= 0) {
    return { grade: "S", note: "完美路线！" };
  }

  if (extra <= Math.max(2, Math.round(optimalSteps * 0.15))) {
    return { grade: "A", note: `仅多走 ${extra} 步，` };
  }

  if (extra <= Math.round(optimalSteps * 0.4)) {
    return { grade: "B", note: `多走了 ${extra} 步，` };
  }

  return { grade: "C", note: `多绕了 ${extra} 步，` };
}

/* ===== 纪录结构（app_maze_records）===== */

export interface LevelRecord {
  time: number;
  steps: number;
}

export interface DifficultyRecord {
  maxLevel: number;
  levels: Record<string, LevelRecord>;
}

export type MazeRecords = Record<string, DifficultyRecord>;

/*
 * 解析纪录：坏数据兜底语义照抄静态线 loadRecords ——
 * `parsed && typeof parsed === 'object'` 检查，解析异常返 {}（其余结构不做深校验）。
 */
export function parseMazeRecords(raw: string | null): MazeRecords {
  try {
    /* raw 为 null 时 JSON.parse(null) → null，经下方检查归为 {}（与静态线同一行为） */
    const parsed: unknown = JSON.parse(raw as string);
    return parsed && typeof parsed === "object" ? (parsed as MazeRecords) : {};
  } catch {
    return {};
  }
}

export function serializeMazeRecords(records: MazeRecords): string {
  return JSON.stringify(records);
}

export interface RecordUpdateResult {
  records: MazeRecords;
  previous: LevelRecord | null;
  isNewBestTime: boolean;
}

/*
 * 通关写纪录：time / steps 各自只保留历史更优值（与静态线 updateRecordsOnWin 一致），
 * 返回旧纪录供结算文案对比。纯函数：不改写入参，返回新纪录对象。
 */
export function updateRecordsOnWin(
  records: MazeRecords,
  difficulty: string,
  level: number,
  time: number,
  steps: number,
): RecordUpdateResult {
  const entry = (records[difficulty] as DifficultyRecord | undefined) || { maxLevel: 0, levels: {} };
  const levelKey = String(level);
  const previous = entry.levels[levelKey] || null;
  const isNewBestTime = !previous || time < previous.time;
  const isNewBestSteps = !previous || steps < previous.steps;

  const nextLevels = { ...entry.levels };
  nextLevels[levelKey] = {
    time: isNewBestTime || !previous ? time : previous.time,
    steps: isNewBestSteps || !previous ? steps : previous.steps,
  };
  const nextEntry: DifficultyRecord = {
    maxLevel: Math.max(entry.maxLevel, level),
    levels: nextLevels,
  };

  return {
    records: { ...records, [difficulty]: nextEntry },
    previous,
    isNewBestTime,
  };
}

/* 结算纪录文案：与静态线 messageRecord 的四分支逐字一致 */
export function buildRecordMessage(previous: LevelRecord | null, isNewBestTime: boolean, time: number): string {
  if (!previous) {
    return "🏆 本关首次通关，纪录已保存。";
  }
  if (isNewBestTime) {
    return `🏆 新纪录！比之前最快的 ${formatDuration(previous.time)} 更快。`;
  }
  if (time === previous.time) {
    return "追平了本关最快纪录！";
  }
  return `距本关最快纪录（${formatDuration(previous.time)}）还差 ${formatDuration(time - previous.time)}。`;
}

/* ===== 展示格式化 ===== */

/* 用时可读格式：60 秒内「N秒」，超过则「M分SS秒」（与静态线 formatDuration 一致） */
export function formatDuration(totalSeconds: number): string {
  if (totalSeconds < 60) {
    return `${totalSeconds}秒`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}分${String(seconds).padStart(2, "0")}秒`;
}
