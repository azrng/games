/*
 * 推箱子纯逻辑层：标准 Sokoban 文本解析、格子键值、走法状态转移（推箱 / 撤销 / 完成判定）、
 * 静态死角检测、档位分组与存档数值解析策略。
 * 行为逐值对齐静态线 src/sokoban/script.js（React 线与静态线共用同一套规则语义，存档双线互通）。
 * 与 DOM/React/存档实现完全解耦、零 import，可被 node --experimental-strip-types 直跑断言。
 */

/** 棋盘坐标（列 x / 行 y，均从 0 起） */
export interface Position {
  x: number;
  y: number;
}

/** 解析后的关卡结构：walls / goals / boxes 均为格子键值集合 */
export interface LevelData {
  width: number;
  height: number;
  walls: Set<number>;
  goals: Set<number>;
  boxes: Set<number>;
  player: Position;
}

/** 撤销栈差量条目：玩家旧位与被推箱起止键（boxFrom 为 null 表示纯行走） */
export interface HistoryEntry {
  player: Position;
  boxFrom: number | null;
  boxTo: number | null;
}

/** 对局可变状态：不含关卡静态结构，走法走不可变式更新，便于撤销与测试 */
export interface GameState {
  player: Position;
  boxes: Set<number>;
  moves: number;
  pushes: number;
  history: HistoryEntry[];
}

export type DirName = "up" | "down" | "left" | "right";

export interface MoveResult {
  moved: boolean;
  pushed: boolean;
  game: GameState;
}

export interface TierGroup {
  name: string;
  from: number;
  to: number;
}

/** 关卡档位分组（选关弹窗的三段分组） */
export const TIER_GROUPS: TierGroup[] = [
  { name: "入门", from: 1, to: 20 },
  { name: "进阶", from: 21, to: 40 },
  { name: "挑战", from: 41, to: 60 },
];

const DIRS: Record<DirName, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

/** 格子键值：y * 100 + x（静态线同款约定，关卡宽度远小于 100 安全） */
export function keyOf(x: number, y: number): number {
  return y * 100 + x;
}

/** 解析标准 Sokoban 文本：# 墙、@ 人、+ 人在目标点、$ 箱、* 箱在目标点、. 目标点、空格 地板。
    行末缺省部分视为地板；解析失败抛错（非法关卡不允许进入游戏） */
export function parseLevel(text: string): LevelData {
  const lines = text.replace(/\r/g, "").split("\n");
  const height = lines.length;
  let width = 0;
  lines.forEach((line) => {
    width = Math.max(width, line.length);
  });
  const walls = new Set<number>();
  const goals = new Set<number>();
  const boxes = new Set<number>();
  let player: Position | null = null;
  lines.forEach((line, y) => {
    for (let x = 0; x < line.length; x += 1) {
      const key = keyOf(x, y);
      const ch = line[x];
      if (ch === "#") {
        walls.add(key);
      } else if (ch === "@") {
        player = { x, y };
      } else if (ch === "+") {
        player = { x, y };
        goals.add(key);
      } else if (ch === "$") {
        boxes.add(key);
      } else if (ch === "*") {
        boxes.add(key);
        goals.add(key);
      } else if (ch === ".") {
        goals.add(key);
      }
    }
  });
  if (!player) throw new Error("关卡缺少玩家起点");
  if (boxes.size === 0) throw new Error("关卡缺少箱子");
  if (boxes.size !== goals.size) throw new Error("箱子数与目标点数不一致");
  return { width, height, walls, goals, boxes, player };
}

/** 由关卡结构开新局：玩家与箱子回起点，步数 / 推数 / 撤销栈清零 */
export function createGameState(level: LevelData): GameState {
  return {
    player: { x: level.player.x, y: level.player.y },
    boxes: new Set(level.boxes),
    moves: 0,
    pushes: 0,
    history: [],
  };
}

/** 应用一步移动：撞墙、推两连箱、推箱入墙均 moved: false 且原样返回同一状态（不计步）。
    历史栈只存差量（玩家旧位与被推箱起止键），undo 精确还原 */
export function applyMove(game: GameState, level: LevelData, dirName: DirName): MoveResult {
  const dir = DIRS[dirName];
  if (!dir) return { moved: false, pushed: false, game };
  const nx = game.player.x + dir.dx;
  const ny = game.player.y + dir.dy;
  const nextKey = keyOf(nx, ny);
  if (level.walls.has(nextKey)) return { moved: false, pushed: false, game };
  let boxes = game.boxes;
  let pushed = false;
  let boxFrom: number | null = null;
  let boxTo: number | null = null;
  if (game.boxes.has(nextKey)) {
    boxTo = keyOf(nx + dir.dx, ny + dir.dy);
    if (level.walls.has(boxTo) || game.boxes.has(boxTo)) {
      return { moved: false, pushed: false, game };
    }
    pushed = true;
    boxFrom = nextKey;
    boxes = new Set(game.boxes);
    boxes.delete(nextKey);
    boxes.add(boxTo);
  }
  return {
    moved: true,
    pushed,
    game: {
      player: { x: nx, y: ny },
      boxes,
      moves: game.moves + 1,
      pushes: game.pushes + (pushed ? 1 : 0),
      history: game.history.concat([{ player: game.player, boxFrom, boxTo }]),
    },
  };
}

/** 撤销一步：栈空返回 moved: false，原样返回同一状态 */
export function undoMove(game: GameState): MoveResult {
  if (game.history.length === 0) return { moved: false, pushed: false, game };
  const last = game.history[game.history.length - 1];
  const boxes = new Set(game.boxes);
  if (last.boxFrom !== null && last.boxTo !== null) {
    boxes.delete(last.boxTo);
    boxes.add(last.boxFrom);
  }
  return {
    moved: true,
    pushed: false,
    game: {
      player: { x: last.player.x, y: last.player.y },
      boxes,
      moves: game.moves - 1,
      pushes: game.pushes - (last.boxFrom !== null && last.boxTo !== null ? 1 : 0),
      history: game.history.slice(0, -1),
    },
  };
}

/** 完成判定：所有目标点都被箱子占住 */
export function isSolved(game: GameState, level: LevelData): boolean {
  for (const goal of level.goals) {
    if (!game.boxes.has(goal)) return false;
  }
  return true;
}

/**
 * 静态死角检测：不在目标点上的箱子，若上下有一侧是墙、左右也有一侧是墙
 * （两个正交方向都被堵），就永远推不动了。返回死箱 key 数组，空数组表示局面还活着。
 * 只做墙角判定，不覆盖多箱互相冻结的复杂死锁（易误报且少见）。
 */
export function findDeadBoxes(game: GameState, level: LevelData): number[] {
  const dead: number[] = [];
  for (const key of game.boxes) {
    if (level.goals.has(key)) continue;
    const x = key % 100;
    const y = Math.floor(key / 100);
    const blockedV = level.walls.has(keyOf(x, y - 1)) || level.walls.has(keyOf(x, y + 1));
    const blockedH = level.walls.has(keyOf(x - 1, y)) || level.walls.has(keyOf(x + 1, y));
    if (blockedV && blockedH) dead.push(key);
  }
  return dead;
}

/** 关卡档位名：1-20 入门、21-40 进阶、41-60 挑战，越界兜底挑战 */
export function tierOfLevel(level: number): string {
  const group = TIER_GROUPS.find((item) => level >= item.from && level <= item.to);
  return group ? group.name : "挑战";
}

/* —— 存档数值解析：输入一律视为不可信字符串，坏值兜底（语义与静态线读写代码一致）—— */

/** 正整数解析（解锁进度 / 当前关 / 最少步）：缺失、非数字或非正数回退 fallback */
export function parsePositiveInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** 已解锁关数：坏值兜底 1，并按关卡总数封顶（通关末关后的 total+1 存档读取时也不越界） */
export function clampUnlocked(raw: string | null, levelTotal: number): number {
  return Math.min(parsePositiveInt(raw, 1), Math.max(levelTotal, 1));
}

/** 最佳步数写入策略：无记录或新值更小才写入；返回 null 表示保留现有记录（不写盘） */
export function nextBestMoves(previous: number, moves: number): number | null {
  if (previous > 0 && previous <= moves) return null;
  return moves;
}
