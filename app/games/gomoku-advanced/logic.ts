/*
 * 五子棋纯逻辑层：棋盘构造、落子合法性、胜负判定（五连）、禁手判定（长连 / 双活三 / 双四）、
 * 存档（gomoku_save_v1 单键 JSON）结构与逐字段校验兜底。
 * 行为对齐静态线 src/gomoku-advanced/script.js（禁手三函数逐行承接）与 ai-worker.js 的
 * Board.getWinner（胜负判定同款扫描）；与 DOM / React / Worker 完全解耦、零 import，
 * 可被 node --experimental-strip-types 直跑断言。
 */

/* 棋盘边长（15 路，静态线 BOARD_SIZE 一致） */
export const BOARD_SIZE = 15;

/* 星位点（静态线 STAR_POINTS 逐字一致，[row, col]） */
export const STAR_POINTS: [number, number][] = [
  [3, 3], [3, 7], [3, 11],
  [7, 3], [7, 7], [7, 11],
  [11, 3], [11, 7], [11, 11],
];

/* 棋盘主题（静态线 THEMES 逐字一致） */
export type ThemeKey = "classic" | "wood" | "modern";

export const THEMES: Record<ThemeKey, { bg: string; line: string }> = {
  classic: { bg: "#e9c396", line: "#333" },
  wood: { bg: "#d2a679", line: "#5c3a1e" },
  modern: { bg: "#f0f0f0", line: "#555" },
};

/* 提示次数、提示高亮时长、结算弹窗延时（静态线数值） */
export const HINT_COUNT = 3;
export const HINT_VISIBLE_MS = 3000;
export const RESULT_DELAY_MS = 300;

/* 棋子取值：1 黑 / -1 白 / 0 空 */
export type Cell = number;
export type GomokuBoard = Cell[][];

/* 落子历史条目（与 worker 协议、存档快照共用） */
export interface MoveEntry {
  i: number;
  j: number;
  role: number;
}

/* 全空棋盘（静态线 resetBoard 同款逐行填充） */
export function createBoard(): GomokuBoard {
  const board: GomokuBoard = [];
  for (let i = 0; i < BOARD_SIZE; i++) {
    board.push(new Array<Cell>(BOARD_SIZE).fill(0));
  }
  return board;
}

/*
 * 胜负判定：任意方向连成 5 子及以上即胜（与 ai-worker.js Board.getWinner 同款扫描：
 * 从每个非空格向四个正向数连续同色子，count >= 5 即返回该方，1 黑 / -1 白 / 0 无胜）。
 */
export function getWinner(board: GomokuBoard): number {
  const directions: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let i = 0; i < BOARD_SIZE; i++) {
    for (let j = 0; j < BOARD_SIZE; j++) {
      if (board[i][j] === 0) continue;
      for (const direction of directions) {
        let count = 0;
        while (
          i + direction[0] * count >= 0 &&
          i + direction[0] * count < BOARD_SIZE &&
          j + direction[1] * count >= 0 &&
          j + direction[1] * count < BOARD_SIZE &&
          board[i + direction[0] * count][j + direction[1] * count] === board[i][j]
        ) {
          count++;
        }
        if (count >= 5) {
          return board[i][j];
        }
      }
    }
  }
  return 0;
}

/* 落子合法性：界内且空位（禁手约束另见 isForbiddenMove，由调用方按开关与执色组合） */
export function canPlace(board: GomokuBoard, row: number, col: number): boolean {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return false;
  return board[row][col] === 0;
}

/* ===== 禁手规则（仅约束黑棋）：长连 / 双活三 / 双四，四函数逐行承接静态线 script.js ===== */

/* 沿 (dx, dy) 数从 (x, y) 出发的连续同色子数（含自身，双向延伸） */
export function countConsecutive(board: GomokuBoard, x: number, y: number, dx: number, dy: number): number {
  const player = board[x][y];
  let count = 1;
  let i = 1;
  while (true) {
    const nx = x + i * dx;
    const ny = y + i * dy;
    if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE || board[nx][ny] !== player) break;
    count++;
    i++;
  }
  i = 1;
  while (true) {
    const nx2 = x - i * dx;
    const ny2 = y - i * dy;
    if (nx2 < 0 || nx2 >= BOARD_SIZE || ny2 < 0 || ny2 >= BOARD_SIZE || board[nx2][ny2] !== player) break;
    count++;
    i++;
  }
  return count;
}

/* 沿一条线判「活三」：恰 3 子且两端皆为空点（遇边界或对方子即断） */
export function isOpenThreeCheck(board: GomokuBoard, x: number, y: number, dx: number, dy: number): boolean {
  let count = 1;
  let openEnds = 0;
  let i = 1;
  let open1 = false;
  while (true) {
    const nx = x + i * dx;
    const ny = y + i * dy;
    if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE) break;
    if (board[nx][ny] === 1) {
      count++;
    } else if (board[nx][ny] === 0) {
      open1 = true;
      break;
    } else {
      break;
    }
    i++;
  }
  i = 1;
  let open2 = false;
  while (true) {
    const nx2 = x - i * dx;
    const ny2 = y - i * dy;
    if (nx2 < 0 || nx2 >= BOARD_SIZE || ny2 < 0 || ny2 >= BOARD_SIZE) break;
    if (board[nx2][ny2] === 1) {
      count++;
    } else if (board[nx2][ny2] === 0) {
      open2 = true;
      break;
    } else {
      break;
    }
    i++;
  }
  if (open1) openEnds++;
  if (open2) openEnds++;
  return count === 3 && openEnds === 2;
}

/* 沿一条线判「四」：恰 4 子且至少一端为空点（成五点存在即算） */
export function isFourCheck(board: GomokuBoard, x: number, y: number, dx: number, dy: number): boolean {
  let count = 1;
  let openEnds = 0;
  let i = 1;
  let open1 = false;
  while (true) {
    const nx = x + i * dx;
    const ny = y + i * dy;
    if (nx < 0 || nx >= BOARD_SIZE || ny < 0 || ny >= BOARD_SIZE) break;
    if (board[nx][ny] === 1) {
      count++;
    } else if (board[nx][ny] === 0) {
      open1 = true;
      break;
    } else {
      break;
    }
    i++;
  }
  i = 1;
  let open2 = false;
  while (true) {
    const nx2 = x - i * dx;
    const ny2 = y - i * dy;
    if (nx2 < 0 || nx2 >= BOARD_SIZE || ny2 < 0 || ny2 >= BOARD_SIZE) break;
    if (board[nx2][ny2] === 1) {
      count++;
    } else if (board[nx2][ny2] === 0) {
      open2 = true;
      break;
    } else {
      break;
    }
    i++;
  }
  if (open1) openEnds++;
  if (open2) openEnds++;
  return count === 4 && openEnds >= 1;
}

/*
 * 禁手判定：假设黑棋落在 (x, y)，长连 / 双活三 / 双四任一成立即为禁手。
 * 与静态线一致：函数本身不检查开关，由调用方（hook 落子守卫、canvas 禁手标记）先行判断。
 */
export function isForbiddenMove(board: GomokuBoard, x: number, y: number): boolean {
  // 模拟落子
  board[x][y] = 1;

  const hasLongConnect =
    countConsecutive(board, x, y, 1, 0) > 5 ||
    countConsecutive(board, x, y, 0, 1) > 5 ||
    countConsecutive(board, x, y, 1, 1) > 5 ||
    countConsecutive(board, x, y, 1, -1) > 5;

  let openThreeCount = 0;
  if (isOpenThreeCheck(board, x, y, 1, 0)) openThreeCount++;
  if (isOpenThreeCheck(board, x, y, 0, 1)) openThreeCount++;
  if (isOpenThreeCheck(board, x, y, 1, 1)) openThreeCount++;
  if (isOpenThreeCheck(board, x, y, 1, -1)) openThreeCount++;

  let fourCount = 0;
  if (isFourCheck(board, x, y, 1, 0)) fourCount++;
  if (isFourCheck(board, x, y, 0, 1)) fourCount++;
  if (isFourCheck(board, x, y, 1, 1)) fourCount++;
  if (isFourCheck(board, x, y, 1, -1)) fourCount++;

  // 还原
  board[x][y] = 0;

  return hasLongConnect || openThreeCount >= 2 || fourCount >= 2;
}

/* ===== 存档：gomoku_save_v1 单键 JSON，结构与静态线逐字段一致（双线互通） ===== */

export const SAVE_KEY = "gomoku_save_v1";

/* 对局设置（静态线 persistSettings 的字段） */
export interface GameSettings {
  aiFirst: boolean;
  depth: number;
  theme: ThemeKey;
  forbiddenMoves: boolean;
}

/* 进行中对局快照（静态线 snapshotGame 的字段） */
export interface GameSnapshot {
  board: GomokuBoard;
  currentPlayer: number;
  history: MoveEntry[];
  hints: number;
  winner: number;
  playerRole: number;
}

export interface GomokuStats {
  wins: number;
  losses: number;
}

export interface GomokuSave {
  version: number;
  settings: GameSettings | null;
  stats: GomokuStats;
  game: GameSnapshot | null;
}

/* 默认设置（静态线控件默认值：电脑先手 / 简单 4 层 / 经典主题 / 不开禁手） */
export const DEFAULT_SETTINGS: GameSettings = {
  aiFirst: true,
  depth: 4,
  theme: "classic",
  forbiddenMoves: false,
};

/* 存档骨架默认值（静态线 save 变量初值） */
export function emptySave(): GomokuSave {
  return {
    version: 1,
    settings: null,
    stats: { wins: 0, losses: 0 },
    game: null,
  };
}

/*
 * 设置校验（静态线 isValidSettings 逐条承接）：主题必须在主题表内、
 * 深度可解析且在 [2, 8]、aiFirst 与 forbiddenMoves 必须是布尔。
 */
export function isValidSettings(settings: unknown): settings is GameSettings {
  if (!settings || typeof settings !== "object") return false;
  const s = settings as { theme?: unknown; depth?: unknown; aiFirst?: unknown; forbiddenMoves?: unknown };
  if (!THEMES[s.theme as ThemeKey]) return false;
  const depth = parseInt(String(s.depth), 10);
  if (isNaN(depth) || depth < 2 || depth > 8) return false;
  return typeof s.aiFirst === "boolean" && typeof s.forbiddenMoves === "boolean";
}

/*
 * 对局快照校验（静态线 isValidGameSnapshot 逐条承接）：历史非空数组、无胜负、
 * 逐条坐标有限且界内（四舍五入）、执色 ±1、本地重放无重复落点、hints 为非负数字。
 */
export function isValidGameSnapshot(snapshot: unknown): snapshot is GameSnapshot {
  if (!snapshot || typeof snapshot !== "object") return false;
  const snap = snapshot as { history?: unknown; winner?: unknown; hints?: unknown };
  const history = snap.history;
  if (!Array.isArray(history) || history.length === 0) return false;
  if (snap.winner !== 0) return false;

  // 在本地矩阵上重放校验：坐标合法、格子未占用、落子方与快照一致
  const replay = createBoard();
  for (const entry of history) {
    if (!entry || typeof entry !== "object") return false;
    const raw = entry as { i?: unknown; j?: unknown; role?: unknown };
    let row = raw.i as number;
    let col = raw.j as number;
    const role = raw.role;
    if (!isFinite(row) || !isFinite(col)) return false;
    row = Math.round(row);
    col = Math.round(col);
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return false;
    if (role !== 1 && role !== -1) return false;
    if (replay[row][col] !== 0) return false;
    replay[row][col] = role;
  }
  if (typeof snap.hints !== "number" || snap.hints < 0) return false;
  return true;
}

/*
 * 存档解析（静态线 loadSave 逐条承接）：入参为不可信 JSON 值，
 * version 不为 1 整体作废；stats 逐字段 Number(...) || 0 兜底；
 * settings / game 校验不过分别回落 null，其余字段保持骨架默认值。
 */
export function parseSave(raw: unknown): GomokuSave {
  const save = emptySave();
  if (!raw || typeof raw !== "object") return save;
  const parsed = raw as { version?: unknown; stats?: unknown; settings?: unknown; game?: unknown };
  if (parsed.version !== 1) return save;
  if (parsed.stats && typeof parsed.stats === "object") {
    const stats = parsed.stats as { wins?: unknown; losses?: unknown };
    save.stats.wins = Number(stats.wins) || 0;
    save.stats.losses = Number(stats.losses) || 0;
  }
  save.settings = isValidSettings(parsed.settings) ? parsed.settings : null;
  save.game = isValidGameSnapshot(parsed.game) ? parsed.game : null;
  return save;
}

/*
 * 进行中对局快照（静态线 snapshotGame 逐条承接）：仅「对局中 + 未分胜负 + 已有落子」时可快照，
 * playerRole 记录当前执子方（落盘点始终轮到玩家，存档即玩家回合），否则返回 null（存档清局）。
 */
export function snapshotGame(
  status: string,
  winner: number,
  history: MoveEntry[],
  board: GomokuBoard,
  currentPlayer: number,
  hints: number,
): GameSnapshot | null {
  if (status !== "gaming" || winner !== 0 || history.length === 0) {
    return null;
  }
  return {
    board: board.map((row) => row.slice()),
    currentPlayer,
    history: history.map((entry) => ({ i: entry.i, j: entry.j, role: entry.role })),
    hints,
    winner: 0,
    playerRole: currentPlayer,
  };
}
