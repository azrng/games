/*
 * 2048 状态 Hook：游戏状态机 + 滑动动画两阶段调度 + 存档持久化。
 * 存档键与静态线完全一致（CON-GH002）：app_game_2048_best_score（旧键 app_bestScore 兼容迁移）、
 * app_game_2048_game_state；解析失败按无存档开新局。
 * 动画沿用静态线口径：先滑动现有方块 150ms，再以合并弹出 + 新方块出现重建终态；
 * 快速连按时立即落定上一手再处理下一手。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getGameJSON, getGameValueWithLegacy, removeGameValue, setGameJSON, setGameValue } from "@/lib/storage";
import {
  type Grid,
  type MoveTrace,
  type Vec,
  cloneGrid,
  createStartGrid,
  move as applyMove,
  movesAvailable,
  spawnRandomTile,
} from "./logic";

/* 渲染用方块：key 供 React 复用（滑动过渡），effect 驱动出现/弹出动画 */
export interface DisplayTile {
  key: number;
  x: number;
  y: number;
  value: number;
  effect: "new" | "merged" | null;
}

interface GameState {
  grid: Grid;
  score: number;
  best: number;
  over: boolean;
  won: boolean;
  keepPlayingAfterWin: boolean;
  history: Snapshot[];
}

interface Snapshot {
  grid: Grid;
  score: number;
  over: boolean;
  won: boolean;
  keepPlayingAfterWin: boolean;
}

export type MoveDir = "left" | "right" | "up" | "down";

const DIRS: Record<MoveDir, { dx: number; dy: number }> = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
};

const HISTORY_LIMIT = 10;
const SLIDE_MS = 150;

const BEST_KEY_FIELD = "best_score";
const BEST_LEGACY_KEYS = ["bestScore"];
const STATE_FIELD = "game_state";

function loadBest(): number {
  return Number(getGameValueWithLegacy("2048", BEST_KEY_FIELD, BEST_LEGACY_KEYS, "0")) || 0;
}

/* 有效存档：未结束且未停在胜利确认时恢复，否则开新局（与静态线 restoreOrStart 一致） */
function loadInitialState(): GameState {
  const best = loadBest();
  const saved = getGameJSON<Snapshot & { grid?: unknown }>("2048", STATE_FIELD);
  if (saved && Array.isArray(saved.grid) && !saved.over && !(saved.won && !saved.keepPlayingAfterWin)) {
    return {
      grid: saved.grid as Grid,
      score: saved.score || 0,
      best,
      over: false,
      won: saved.won || false,
      keepPlayingAfterWin: saved.keepPlayingAfterWin || false,
      history: [],
    };
  }
  return {
    grid: createStartGrid(),
    score: 0,
    best,
    over: false,
    won: false,
    keepPlayingAfterWin: false,
    history: [],
  };
}

function snapshotOf(state: GameState): Snapshot {
  return {
    grid: cloneGrid(state.grid),
    score: state.score,
    over: state.over,
    won: state.won,
    keepPlayingAfterWin: state.keepPlayingAfterWin,
  };
}

/* 由逻辑棋盘生成渲染方块（可附动画标记）；批次号保证重建出的方块不被复用、动画必重放 */
let tileBatch = 0;
function tilesFromGrid(grid: Grid, mergedCells: Vec[] = [], newCell: Vec | null = null): DisplayTile[] {
  const mergedSet = new Set(mergedCells.map((cell) => `${cell.x},${cell.y}`));
  const tiles: DisplayTile[] = [];
  tileBatch += 1;
  const batch = tileBatch;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const value = grid[y][x];
      if (value === null) continue;
      const effect = newCell && newCell.x === x && newCell.y === y ? "new" : mergedSet.has(`${x},${y}`) ? "merged" : null;
      tiles.push({ key: batch * 100 + y * 4 + x, x, y, value, effect });
    }
  }
  return tiles;
}

export function useGame2048() {
  const [state, setState] = useState<GameState>(loadInitialState);
  /* 与 state 同源初始化（同一棋盘生成方块序列），避免两次随机开局不一致 */
  const [tiles, setTiles] = useState<DisplayTile[]>(() => tilesFromGrid(state.grid));
  const [scorePops, setScorePops] = useState<{ key: number; value: number }[]>([]);

  /* ref 保存最新状态与渲染方块，供事件回调与定时器读取最新值（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const tilesRef = useRef<DisplayTile[]>(tiles);
  tilesRef.current = tiles;
  const pendingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popKeyRef = useRef(0);

  const rebuildTiles = useCallback(() => {
    setTiles(tilesFromGrid(stateRef.current.grid));
  }, [setTiles]);

  /* 立即落定进行中的滑动动画（快速连按防错位，与静态线 cancelPendingRender 一致） */
  const settlePending = useCallback(() => {
    if (pendingRef.current === null) return;
    clearTimeout(pendingRef.current);
    pendingRef.current = null;
    rebuildTiles();
  }, [rebuildTiles]);

  useEffect(() => {
    return () => {
      if (pendingRef.current !== null) clearTimeout(pendingRef.current);
    };
  }, []);

  const persist = useCallback((game: GameState) => {
    const terminated = game.over || (game.won && !game.keepPlayingAfterWin);
    if (terminated) removeGameValue("2048", STATE_FIELD);
    else setGameJSON("2048", STATE_FIELD, snapshotOf(game));
  }, []);

  const flashScoreGain = useCallback((gained: number) => {
    if (gained <= 0) return;
    const key = (popKeyRef.current += 1);
    setScorePops((pops) => [...pops, { key, value: gained }]);
    setTimeout(() => setScorePops((pops) => pops.filter((pop) => pop.key !== key)), 800);
  }, []);

  const updateBest = useCallback((game: GameState): GameState => {
    if (game.score > game.best) {
      setGameValue("2048", BEST_KEY_FIELD, String(game.score));
      return { ...game, best: game.score };
    }
    return game;
  }, []);

  /* 二阶段动画：先按轨迹滑动现有方块，150ms 后以终态重建（合并弹出 + 新方块出现） */
  const animateMove = useCallback(
    (traces: MoveTrace[], finalGrid: Grid, mergedCells: Vec[], newCell: Vec | null) => {
      const byOrigin = new Map(traces.map((trace) => [`${trace.fromX},${trace.fromY}`, trace]));
      const sliding = tilesRef.current.map((tile) => {
        const trace = byOrigin.get(`${tile.x},${tile.y}`);
        return trace ? { ...tile, x: trace.toX, y: trace.toY, effect: null } : tile;
      });
      setTiles(sliding);

      if (pendingRef.current !== null) clearTimeout(pendingRef.current);
      pendingRef.current = setTimeout(() => {
        pendingRef.current = null;
        setTiles(tilesFromGrid(finalGrid, mergedCells, newCell));
      }, SLIDE_MS);
    },
    [setTiles],
  );

  const move = useCallback(
    (dir: MoveDir) => {
      const current = stateRef.current;
      if (current.over || (current.won && !current.keepPlayingAfterWin)) return;

      settlePending();

      const { dx, dy } = DIRS[dir];
      const history = [...current.history, snapshotOf(current)].slice(-HISTORY_LIMIT);
      const result = applyMove(current.grid, dx, dy, current.keepPlayingAfterWin);
      if (!result.moved) return;

      const spawned = spawnRandomTile(result.grid);
      const grid = spawned ? spawned.grid : result.grid;
      const over = !movesAvailable(grid);

      flashScoreGain(result.gained);
      animateMove(result.traces, grid, result.mergedCells, spawned ? spawned.cell : null);

      const next = updateBest({
        ...current,
        grid,
        score: current.score + result.gained,
        won: current.won || result.won,
        over,
        history,
      });
      stateRef.current = next;
      setState(next);
      persist(next);
    },
    [settlePending, animateMove, flashScoreGain, updateBest, persist, setState],
  );

  const newGame = useCallback(() => {
    settlePending();
    const grid = createStartGrid();
    const next: GameState = {
      grid,
      score: 0,
      best: stateRef.current.best,
      over: false,
      won: false,
      keepPlayingAfterWin: false,
      history: [],
    };
    stateRef.current = next;
    setState(next);
    removeGameValue("2048", STATE_FIELD);
    setTiles(tilesFromGrid(grid));
  }, [settlePending, setState, setTiles]);

  const undo = useCallback(() => {
    const current = stateRef.current;
    const previous = current.history[current.history.length - 1];
    if (!previous) return;
    settlePending();
    const next: GameState = {
      grid: previous.grid,
      score: previous.score,
      best: current.best,
      over: previous.over,
      won: previous.won,
      keepPlayingAfterWin: previous.keepPlayingAfterWin,
      history: current.history.slice(0, -1),
    };
    stateRef.current = next;
    setState(next);
    setTiles(tilesFromGrid(previous.grid));
    persist(next);
  }, [settlePending, persist, setState, setTiles]);

  const keepPlaying = useCallback(() => {
    settlePending();
    const next = { ...stateRef.current, keepPlayingAfterWin: true };
    stateRef.current = next;
    setState(next);
    persist(next);
  }, [settlePending, persist, setState]);

  return { state, tiles, scorePops, move, newGame, undo, keepPlaying };
}
