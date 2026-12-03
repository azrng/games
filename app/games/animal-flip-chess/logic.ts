/*
 * 动物翻翻棋纯逻辑层：动物等级与吃子规则、翻棋/走子运算、胜负判定、
 * 存档结构解析与校验、AI 决策（minimax + alpha-beta + 内容盲翻棋启发式）。
 * 行为逐值对齐静态线 src/animal-flip-chess/script.js（React 线重写）。
 * 与 DOM/React 完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/* 动物信息：rank 越大等级越高，大吃小、鼠吃象 */
export interface AnimalInfo {
  name: string;
  rank: number;
  icon: string;
}

export const ANIMALS = {
  elephant: { name: "象", rank: 8, icon: "🐘" },
  lion: { name: "狮", rank: 7, icon: "🦁" },
  tiger: { name: "虎", rank: 6, icon: "🐯" },
  leopard: { name: "豹", rank: 5, icon: "🐆" },
  wolf: { name: "狼", rank: 4, icon: "🐺" },
  dog: { name: "狗", rank: 3, icon: "🐶" },
  cat: { name: "猫", rank: 2, icon: "🐱" },
  rat: { name: "鼠", rank: 1, icon: "🐭" },
} as const satisfies Record<string, AnimalInfo>;

export type AnimalKey = keyof typeof ANIMALS;
export const ANIMAL_KEYS = Object.keys(ANIMALS) as AnimalKey[];

/* 阵营：a 为人类玩家，b 为电脑 AI */
export type Player = "a" | "b";

export const BOARD_SIZE = 4;
export const TOTAL_CARDS = BOARD_SIZE * BOARD_SIZE;

/* 交互时序常量（毫秒，取值逐一对齐静态线 script.js 顶部定义）：
   AI_DELAY=思考间隔；FLIP_ANIM_MS=翻转动画（覆盖 keyframe 0.62s 与其后特效至 ~0.84s，提前移除会截断特效）；
   MOVE_ANIM_MS=滑入+冲击特效（覆盖 0.26s 滑入与粒子迸发至 ~0.45s）；RESTART_ARM_MS=重开二次确认武装窗口；
   DEAL_ANIM_MS=发牌动画（最后一格延迟 15*40ms + 动画 0.4s 留余量）；
   HEADER_TIP_MS=页头提示条展示时长；HINT_MESSAGE_MS=提示条锁定消息展示时长 */
export const AI_DELAY = 1300;
export const FLIP_ANIM_MS = 880;
export const MOVE_ANIM_MS = 450;
export const RESTART_ARM_MS = 2500;
export const DEAL_ANIM_MS = 1100;
export const HEADER_TIP_MS = 1250;
export const HINT_MESSAGE_MS = 1500;

/* 上下左右四方向（走子 / 相邻判定共用） */
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/* 棋盘单格：开局为暗牌（flipped false）；被吃 / 移走后变空格
   （owner null + flipped true + captured true，空格保留该处最后一只动物名供存档校验形状） */
export interface BoardCard {
  id: string;
  animal: AnimalKey;
  owner: Player | null;
  flipped: boolean;
  captured: boolean;
}

/* 对局状态：phase 限定 play / end；存档只保存 play 相位 */
export interface GameState {
  board: BoardCard[][];
  currentPlayer: Player;
  phase: "play" | "end";
}

/* 选中格坐标 */
export interface CellPos {
  row: number;
  col: number;
}

/* 随机源接口：返回 [0,1) 浮点，注入便于测试 */
export type Rng = () => number;

/* —— 基础规则 —— */

/* 吃子判定：能否吃掉目标。
   同种动物互吃（同归于尽）；鼠吃象；象不吃鼠；其余按 rank 大于等于即可吃 */
export function canBattle(attacker: AnimalKey, defender: AnimalKey): boolean {
  if (attacker === defender) return true;
  if (attacker === "rat" && defender === "elephant") return true;
  if (attacker === "elephant" && defender === "rat") return false;
  return ANIMALS[attacker].rank >= ANIMALS[defender].rank;
}

/* 统计某阵营在场（未被吃）棋子数 */
export function countPieces(board: BoardCard[][], player: Player): number {
  let count = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c].owner === player && !board[r][c].captured) count++;
    }
  }
  return count;
}

/* 某阵营是否有可用操作：有暗牌可翻，或己方棋子可走 / 可吃 */
export function hasValidMoves(board: BoardCard[][], player: Player, options: { includeFlips?: boolean } = {}): boolean {
  const includeFlips = options.includeFlips !== false;

  if (includeFlips) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!board[r][c].flipped && !board[r][c].captured) return true;
      }
    }
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const card = board[r][c];
      if (card.owner !== player || card.captured || !card.flipped) continue;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
        const target = board[nr][nc];
        if (target.captured) return true; /* 可走入空格 */
        if (!target.flipped) continue; /* 暗牌不可作为目标 */
        if (target.owner === player) continue;
        if (canBattle(card.animal, target.animal)) return true;
      }
    }
  }
  return false;
}

/* 选中棋子后，目标格是否为合法走子 / 吃子目标（正交相邻一步） */
export function isValidMoveTarget(
  board: BoardCard[][],
  currentPlayer: Player,
  selected: CellPos,
  targetRow: number,
  targetCol: number,
): boolean {
  const dr = Math.abs(targetRow - selected.row);
  const dc = Math.abs(targetCol - selected.col);

  /* 必须正交相邻（上下左右），斜角与远距离均不行 */
  if (!((dr === 1 && dc === 0) || (dr === 0 && dc === 1))) return false;

  const source = board[selected.row][selected.col];
  const target = board[targetRow][targetCol];

  /* 不能走到自己已翻开的棋子上 */
  if (target.owner === currentPlayer && target.flipped && !target.captured) return false;

  /* 空格可走 */
  if (target.captured) return true;

  /* 暗牌不可作为移动目标 */
  if (!target.flipped) return false;

  /* 已翻开的敌方棋子按吃子规则判定 */
  return canBattle(source.animal, target.animal);
}

/* 目标是否为同种动物敌子：走过去双方同归于尽 */
export function isCancelOutTarget(
  board: BoardCard[][],
  currentPlayer: Player,
  selected: CellPos,
  targetRow: number,
  targetCol: number,
): boolean {
  const source = board[selected.row][selected.col];
  const target = board[targetRow][targetCol];
  return (
    target.flipped &&
    !target.captured &&
    target.owner !== null &&
    target.owner !== currentPlayer &&
    source.animal === target.animal
  );
}

/* 空格 id：计数器由 hook 维护（新局从 1 起，恢复存档局从 1001 起），此处只负责拼名 */
export function makeEmptyCellId(row: number, col: number, counter: number): string {
  return `empty-${row}-${col}-${counter}`;
}

/* —— 洗牌与开局 —— */

/* Fisher-Yates 洗牌（与静态线同款算法，随机源可注入；返回新数组不改原数组） */
export function shuffle<T>(items: T[], rng: Rng): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

/* 开局：每方一套 8 种动物暗牌洗散摆满 4x4，先手掷硬币也用同一随机源 */
export function createInitialGame(rng: Rng): { board: BoardCard[][]; currentPlayer: Player } {
  const cards: BoardCard[] = [];
  for (const key of ANIMAL_KEYS) {
    cards.push({ id: `a-${key}`, animal: key, owner: "a", flipped: false, captured: false });
    cards.push({ id: `b-${key}`, animal: key, owner: "b", flipped: false, captured: false });
  }
  const shuffled = shuffle(cards, rng);
  const board: BoardCard[][] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    board.push(shuffled.slice(r * BOARD_SIZE, r * BOARD_SIZE + BOARD_SIZE));
  }
  const currentPlayer: Player = rng() < 0.5 ? "a" : "b";
  return { board, currentPlayer };
}

/* —— 动作运算（不可变，返回新棋盘） —— */

/* 翻开一张暗牌 */
export function applyFlip(board: BoardCard[][], row: number, col: number): BoardCard[][] {
  const next = board.map((rowCards) => rowCards.slice());
  next[row][col] = { ...next[row][col], flipped: true };
  return next;
}

export interface MoveResult {
  board: BoardCard[][];
  /* 是否吃掉（含同归于尽）一枚已翻开的敌方棋子 */
  isCapture: boolean;
  /* 是否同种动物互抵（两格同时变空） */
  isCancelOut: boolean;
}

/* 走子 / 吃子 / 同归于尽：source 移到 target 位，原位变空格；
   同归于尽时两格同时变空。nextEmptyId 由调用方注入（计数器生成唯一 id） */
export function applyMove(
  board: BoardCard[][],
  currentPlayer: Player,
  fromRow: number,
  fromCol: number,
  toRow: number,
  toCol: number,
  nextEmptyId: (row: number, col: number) => string,
): MoveResult {
  const source = board[fromRow][fromCol];
  const target = board[toRow][toCol];
  const isCapture = target.owner !== null && target.owner !== currentPlayer && target.flipped;
  const isCancelOut = isCapture && source.animal === target.animal;

  const next = board.map((rowCards) => rowCards.slice());
  if (isCancelOut) {
    next[fromRow][fromCol] = {
      id: nextEmptyId(fromRow, fromCol),
      animal: source.animal,
      owner: null,
      flipped: true,
      captured: true,
    };
    next[toRow][toCol] = {
      id: nextEmptyId(toRow, toCol),
      animal: target.animal,
      owner: null,
      flipped: true,
      captured: true,
    };
  } else {
    next[toRow][toCol] = { ...source };
    next[fromRow][fromCol] = {
      id: nextEmptyId(fromRow, fromCol),
      animal: source.animal,
      owner: null,
      flipped: true,
      captured: true,
    };
  }
  return { board: next, isCapture, isCancelOut };
}

/* —— 胜负判定（动作后、换手前调用） —— */

export interface WinOutcome {
  /* null 表示平局 */
  winner: Player | null;
  reason: string;
}

/* 静态线 checkWinCondition 的纯函数版：先判歼灭（双方同时归零先判平局），
   再判下一位玩家是否无可用操作（无操作即当前行动方获胜） */
export function checkWinCondition(board: BoardCard[][], currentPlayer: Player): WinOutcome | null {
  const aCount = countPieces(board, "a");
  const bCount = countPieces(board, "b");

  if (aCount === 0 && bCount === 0) {
    return { winner: null, reason: "双方最后的棋子同归于尽" };
  }
  if (aCount === 0) {
    return { winner: "b", reason: "你的棋子全部被吃掉" };
  }
  if (bCount === 0) {
    return { winner: "a", reason: "电脑的棋子全部被吃掉" };
  }

  const nextPlayer: Player = currentPlayer === "a" ? "b" : "a";
  if (!hasValidMoves(board, nextPlayer)) {
    return { winner: currentPlayer, reason: `${nextPlayer === "a" ? "你" : "电脑"}无可用操作` };
  }
  return null;
}

/* —— 存档（localStorage 单键 flip_chess_save_v1，双线互通） —— */

export const SAVE_KEY = "flip_chess_save_v1";
export const SAVE_VERSION = 1;

export interface SaveStats {
  wins: number;
  losses: number;
  draws: number;
}

/* 进行中对局快照：只有 play 相位会入库 */
export interface SavedGame {
  board: BoardCard[][];
  currentPlayer: Player;
  phase: "play";
}

export interface FlipChessSave {
  version: 1;
  stats: SaveStats;
  /* null 表示当前没有进行中的对局 */
  game: SavedGame | null;
}

/* 缺省存档：战绩全 0、无进行中对局 */
export function emptySave(): FlipChessSave {
  return { version: SAVE_VERSION, stats: { wins: 0, losses: 0, draws: 0 }, game: null };
}

/* 进行中对局快照（深拷贝每格，避免外部改动污染存档）；非 play 相位返回 null */
export function snapshotGame(state: GameState): SavedGame | null {
  if (state.phase !== "play") return null;
  return {
    board: state.board.map((rowCards) => rowCards.map((card) => ({ ...card }))),
    currentPlayer: state.currentPlayer,
    phase: "play",
  };
}

/* 恢复快照逐格校验（静态线 isValidSavedGame 逐条照抄）：
   相位必须 play、行动方合法、棋盘 4x4、每格字段齐全取值合法、
   被吃格必须 owner null 且已翻开、双方至少各剩一子 */
export function isValidSavedGame(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== "object") return false;
  const game = snapshot as Partial<SavedGame>;
  if (game.phase !== "play") return false;
  if (game.currentPlayer !== "a" && game.currentPlayer !== "b") return false;
  const cells = game.board;
  if (!Array.isArray(cells) || cells.length !== BOARD_SIZE) return false;

  let liveCards = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    if (!Array.isArray(cells[r]) || cells[r].length !== BOARD_SIZE) return false;
    for (let c = 0; c < BOARD_SIZE; c++) {
      const card = cells[r][c] as Partial<BoardCard> | null | undefined;
      if (!card || typeof card !== "object") return false;
      if (typeof card.animal !== "string" || !ANIMAL_KEYS.includes(card.animal as AnimalKey)) return false;
      if (typeof card.id !== "string" || card.id === "") return false;
      if (typeof card.flipped !== "boolean") return false;
      if (typeof card.captured !== "boolean") return false;
      if (card.captured) {
        if (card.owner !== null || !card.flipped) return false;
      } else {
        if (card.owner !== "a" && card.owner !== "b") return false;
        liveCards++;
      }
    }
  }
  return liveCards >= 2;
}

/* 存档解析（静态线 loadSave 纯函数版）：任何坏值静默降级为缺省，不抛错。
   version 不为 1 时整份存档忽略；stats 逐字段 Number() || 0 兜底；
   game 校验失败置 null */
export function parseSave(raw: string | null): FlipChessSave {
  const save = emptySave();
  if (!raw) return save;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return save;
  }
  if (!parsed || typeof parsed !== "object") return save;
  const version = (parsed as { version?: unknown }).version;
  if (version !== SAVE_VERSION) return save;
  const obj = parsed as { stats?: unknown; game?: unknown };
  if (obj.stats && typeof obj.stats === "object") {
    const stats = obj.stats as Record<string, unknown>;
    save.stats.wins = Number(stats.wins) || 0;
    save.stats.losses = Number(stats.losses) || 0;
    save.stats.draws = Number(stats.draws) || 0;
  }
  save.game = isValidSavedGame(obj.game) ? (obj.game as SavedGame) : null;
  return save;
}

/* —— AI 决策（电脑阵营 b） —— */

export const AI_DEPTH = 4;

/* AI 搜索用棋盘格：与 BoardCard 相比省去 id（搜索只关心规则信息） */
export interface AiCell {
  animal: AnimalKey;
  owner: Player | null;
  flipped: boolean;
  captured: boolean;
}

export interface AiState {
  board: AiCell[][];
  currentPlayer: Player;
}

/* 真实棋盘转 AI 搜索状态（剥掉 id） */
export function boardToAiState(board: BoardCard[][], currentPlayer: Player): AiState {
  return {
    board: board.map((rowCards) =>
      rowCards.map((card) => ({
        animal: card.animal,
        owner: card.owner,
        flipped: card.flipped,
        captured: card.captured,
      })),
    ),
    currentPlayer,
  };
}

export interface AiFlipAction {
  type: "flip";
  row: number;
  col: number;
}

export interface AiMoveAction {
  type: "move";
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
}

export type AiAction = AiFlipAction | AiMoveAction;

function aiCountPieces(state: AiState, player: Player): number {
  let count = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (state.board[r][c].owner === player && !state.board[r][c].captured) count++;
    }
  }
  return count;
}

function aiHasValidMoves(state: AiState, player: Player): boolean {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (!state.board[r][c].flipped && !state.board[r][c].captured) return true;
    }
  }
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (cell.owner !== player || cell.captured || !cell.flipped) continue;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
        const target = state.board[nr][nc];
        if (target.captured) return true;
        if (target.flipped && target.owner !== null && target.owner !== player && canBattle(cell.animal, target.animal)) {
          return true;
        }
      }
    }
  }
  return false;
}

/* AI 搜索的终局判定：轮到的一方棋子归零或无任何可用操作 */
function aiIsTerminal(state: AiState): boolean {
  return aiCountPieces(state, state.currentPlayer) === 0 || !aiHasValidMoves(state, state.currentPlayer);
}

/* 当前行动方全部可行动作（翻暗牌 + 走子 / 吃子） */
export function generateActions(state: AiState): AiAction[] {
  const actions: AiAction[] = [];
  const player = state.currentPlayer;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (!cell.flipped && !cell.captured) {
        actions.push({ type: "flip", row: r, col: c });
      }
      if (cell.owner === player && !cell.captured && cell.flipped) {
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
          const target = state.board[nr][nc];
          if (target.captured || (target.flipped && target.owner !== null && target.owner !== player && canBattle(cell.animal, target.animal))) {
            actions.push({ type: "move", fromRow: r, fromCol: c, toRow: nr, toCol: nc });
          }
        }
      }
    }
  }
  return actions;
}

/* 仅走子动作：minimax 搜索只展开走子（翻牌会翻开暗牌内容造成“偷看”），
   翻牌决策由内容盲启发式 scoreFlipHeuristic 单独给出 */
export function generateMoveActions(state: AiState): AiMoveAction[] {
  const actions: AiMoveAction[] = [];
  const player = state.currentPlayer;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (cell.owner === player && !cell.captured && cell.flipped) {
        for (const [dr, dc] of DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
          const target = state.board[nr][nc];
          if (target.captured || (target.flipped && target.owner !== null && target.owner !== player && canBattle(cell.animal, target.animal))) {
            actions.push({ type: "move", fromRow: r, fromCol: c, toRow: nr, toCol: nc });
          }
        }
      }
    }
  }
  return actions;
}

/* 动作作用到搜索状态（深拷贝棋盘，原状态不改）并换手 */
export function applyAiAction(state: AiState, action: AiAction): AiState {
  const next: AiState = {
    board: state.board.map((rowCards) => rowCards.map((cell) => ({ ...cell }))),
    currentPlayer: state.currentPlayer,
  };
  if (action.type === "flip") {
    next.board[action.row][action.col].flipped = true;
    next.currentPlayer = state.currentPlayer === "a" ? "b" : "a";
    return next;
  }
  const src = next.board[action.fromRow][action.fromCol];
  const tgt = next.board[action.toRow][action.toCol];
  const isCapture = tgt.owner !== null && tgt.owner !== state.currentPlayer && tgt.flipped;
  const isCancelOut = isCapture && src.animal === tgt.animal;
  if (isCancelOut) {
    next.board[action.fromRow][action.fromCol] = { animal: src.animal, owner: null, flipped: true, captured: true };
    next.board[action.toRow][action.toCol] = { animal: tgt.animal, owner: null, flipped: true, captured: true };
  } else {
    next.board[action.toRow][action.toCol] = { animal: src.animal, owner: src.owner, flipped: true, captured: false };
    next.board[action.fromRow][action.fromCol] = { animal: src.animal, owner: null, flipped: true, captured: true };
  }
  next.currentPlayer = state.currentPlayer === "a" ? "b" : "a";
  return next;
}

/* 走子排序：吃子动作排前，提高 alpha-beta 剪枝效率（返回新数组不改原数组；泛型保持调用方类型收窄） */
export function orderAiActions<T extends AiAction>(state: AiState, actions: T[]): T[] {
  const isCaptureAction = (action: AiAction): number => {
    if (action.type !== "move") return 0;
    const target = state.board[action.toRow][action.toCol];
    return target.owner !== null && target.owner !== state.currentPlayer ? 1 : 0;
  };
  return actions.slice().sort((a, b) => isCaptureAction(b) - isCaptureAction(a));
}

/* 局面评估（正值偏向 AI）：棋子等级差 + 数量差 + 机动性 + 受威胁度 + 终局分 */
function evaluate(state: AiState): number {
  let aiRank = 0;
  let humanRank = 0;
  let aiCount = 0;
  let humanCount = 0;
  const aiPieces: { r: number; c: number; animal: AnimalKey }[] = [];
  const humanPieces: { r: number; c: number; animal: AnimalKey }[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = state.board[r][c];
      if (cell.captured || !cell.owner) continue;
      const rank = ANIMALS[cell.animal].rank;
      if (cell.owner === "b") {
        aiRank += rank;
        aiCount++;
        if (cell.flipped) aiPieces.push({ r, c, animal: cell.animal });
      } else {
        humanRank += rank;
        humanCount++;
        if (cell.flipped) humanPieces.push({ r, c, animal: cell.animal });
      }
    }
  }

  let score = (aiRank - humanRank) * 10 + (aiCount - humanCount) * 50;

  /* 机动性：可走入的空格数 + 可吃的敌子数 */
  let aiMob = 0;
  let humanMob = 0;
  for (const piece of aiPieces) {
    for (const [dr, dc] of DIRS) {
      const nr = piece.r + dr;
      const nc = piece.c + dc;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      const target = state.board[nr][nc];
      if (target.captured) aiMob++;
      else if (target.owner === "a" && target.flipped && !target.captured && canBattle(piece.animal, target.animal)) aiMob++;
    }
  }
  for (const piece of humanPieces) {
    for (const [dr, dc] of DIRS) {
      const nr = piece.r + dr;
      const nc = piece.c + dc;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      const target = state.board[nr][nc];
      if (target.captured) humanMob++;
      else if (target.owner === "b" && target.flipped && !target.captured && canBattle(piece.animal, target.animal)) humanMob++;
    }
  }
  score += (aiMob - humanMob) * 3;

  /* 危险度：己子被敌子威胁的等级总和（被威胁越多越差） */
  let aiDanger = 0;
  let humanDanger = 0;
  for (const piece of aiPieces) {
    for (const [dr, dc] of DIRS) {
      const nr = piece.r + dr;
      const nc = piece.c + dc;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      const neighbor = state.board[nr][nc];
      if (neighbor.owner === "a" && neighbor.flipped && !neighbor.captured && canBattle(neighbor.animal, piece.animal)) {
        aiDanger += ANIMALS[neighbor.animal].rank;
      }
    }
  }
  for (const piece of humanPieces) {
    for (const [dr, dc] of DIRS) {
      const nr = piece.r + dr;
      const nc = piece.c + dc;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
      const neighbor = state.board[nr][nc];
      if (neighbor.owner === "b" && neighbor.flipped && !neighbor.captured && canBattle(neighbor.animal, piece.animal)) {
        humanDanger += ANIMALS[neighbor.animal].rank;
      }
    }
  }
  score += (humanDanger - aiDanger) * 8;

  /* 终局：轮到的一方无操作即输；双方同时归零是平局，不计必胜 / 必败 */
  if (aiIsTerminal(state)) {
    if (aiCount === 0 && humanCount === 0) return 0;
    score += state.currentPlayer === "a" ? 10000 : -10000;
  }

  return score;
}

/* minimax + alpha-beta 剪枝（只搜走子动作，保证不偷看暗牌） */
function minimax(state: AiState, depth: number, alpha: number, beta: number, maximizing: boolean): number {
  if (depth === 0 || aiIsTerminal(state)) return evaluate(state);
  const actions = orderAiActions(state, generateMoveActions(state));
  if (actions.length === 0) return evaluate(state);

  if (maximizing) {
    let maxEval = -Infinity;
    for (const action of actions) {
      const value = minimax(applyAiAction(state, action), depth - 1, alpha, beta, false);
      maxEval = Math.max(maxEval, value);
      alpha = Math.max(alpha, value);
      if (beta <= alpha) break;
    }
    return maxEval;
  }
  let minEval = Infinity;
  for (const action of actions) {
    const value = minimax(applyAiAction(state, action), depth - 1, alpha, beta, true);
    minEval = Math.min(minEval, value);
    beta = Math.min(beta, value);
    if (beta <= alpha) break;
  }
  return minEval;
}

/* 内容盲翻棋启发式：不读任何暗牌的动物 / 阵营字段。
   偏好：靠棋盘中心、远离已翻开的敌方强子（避免给对方送吃）、
   位置序号做确定性微调（同几何局面得分恒定，便于测试） */
export function scoreFlipHeuristic(state: AiState, row: number, col: number): number {
  let score = 0;

  const center = (BOARD_SIZE - 1) / 2;
  const distFromCenter = Math.abs(row - center) + Math.abs(col - center);
  score += (BOARD_SIZE - distFromCenter) * 2;

  let enemyPressure = 0;
  for (const [dr, dc] of DIRS) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) continue;
    const neighbor = state.board[nr][nc];
    if (neighbor.flipped && !neighbor.captured && neighbor.owner === "a") {
      enemyPressure += ANIMALS[neighbor.animal].rank;
    }
  }
  score -= enemyPressure * 3;

  score += (row * BOARD_SIZE + col) * 0.01;
  return score;
}

/* AI 一次行动的完整决策（静态线 aiTurn 决策部分纯函数化）：
   返回要执行的动作；无任何可用操作返回 null（此时判 AI 负）。
   决策完全确定：走子用 minimax 评分，翻牌用内容盲启发式评分，
   走子分 >= 翻牌分（或无牌可翻）时优先走子 */
export function chooseAiAction(state: AiState): AiAction | null {
  const actions = generateActions(state);
  if (actions.length === 0) return null;

  const moveActions = actions.filter((action): action is AiMoveAction => action.type === "move");
  const flipActions = actions.filter((action): action is AiFlipAction => action.type === "flip");

  let bestMoveAction: AiMoveAction | null = null;
  let bestMoveScore = -Infinity;
  let alpha = -Infinity;
  for (const action of orderAiActions(state, moveActions)) {
    const score = minimax(applyAiAction(state, action), AI_DEPTH - 1, alpha, Infinity, false);
    if (score > bestMoveScore) {
      bestMoveScore = score;
      bestMoveAction = action;
    }
    alpha = Math.max(alpha, score);
  }

  let bestFlipAction: AiFlipAction | null = null;
  let bestFlipScore = -Infinity;
  for (const action of flipActions) {
    const score = scoreFlipHeuristic(state, action.row, action.col);
    if (score > bestFlipScore) {
      bestFlipScore = score;
      bestFlipAction = action;
    }
  }

  const chooseMove = bestMoveAction !== null && (bestMoveScore >= bestFlipScore || bestFlipAction === null);
  if (chooseMove && bestMoveAction !== null) return bestMoveAction;
  return bestFlipAction;
}
