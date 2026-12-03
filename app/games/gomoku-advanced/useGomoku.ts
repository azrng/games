/*
 * 五子棋状态 Hook：对局状态机（idle / gaming）+ Web Worker 通信（start / move / undo / restore / hint）
 * + 存档持久化（gomoku_save_v1 单键 JSON，与静态线双线互通）+ 提示与结算弹窗时序。
 * 行为对齐静态线 src/gomoku-advanced/script.js：每步棋由 worker 计算并回传整盘数据，
 * 悔棋一次退两手（AI 一手 + 玩家一手）、提示限 3 次且 3 秒后自动清除、结束 300ms 后弹结算。
 * 存档读写走 parseSave / snapshotGame（logic.ts，逐字段对齐静态线含坏值兜底）；
 * 棋盘绘制由 GomokuPage 的 canvas 直读状态完成，Hook 不碰 DOM。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGetJSON, safeSetJSON } from "@/lib/storage";
import {
  BOARD_SIZE,
  DEFAULT_SETTINGS,
  HINT_COUNT,
  HINT_VISIBLE_MS,
  RESULT_DELAY_MS,
  SAVE_KEY,
  createBoard,
  isForbiddenMove,
  parseSave,
  snapshotGame,
  type GameSettings,
  type GomokuSave,
  type GomokuStats,
  type MoveEntry,
  type ThemeKey,
} from "./logic";
import type { WorkerBoardData, WorkerHintData } from "./aiWorker";

/* 开局状态栏文案（与静态线 index.html 初始内容逐字一致） */
const STATUS_START = "点击“开始”进入游戏";

/* 对局状态：idle 未开局 / 已结束，gaming 进行中（静态线 game.status 同名同义） */
export type GomokuStatus = "idle" | "gaming";

interface GomokuState {
  board: number[][];
  currentPlayer: number;
  history: MoveEntry[];
  winner: number;
  status: GomokuStatus;
  loading: boolean;
  hints: number;
  /* 提示落点 [row, col]，3 秒后自动清除 */
  hintMove: number[] | null;
  /* 状态栏文案（含禁手提示的瞬时文案） */
  statusText: string;
  /* 结算弹窗展示中 */
  resultOpen: boolean;
  resultMessage: string;
  resultSteps: string;
}

/* 启动期一次性读取的存档数据（设置 / 战绩 / 进行中对局） */
interface BootData {
  save: GomokuSave;
  settings: GameSettings;
  stats: GomokuStats;
}

/* 首次渲染前读取 localStorage（parseSave 内含全部坏值兜底） */
function loadBoot(): BootData {
  const save = parseSave(safeGetJSON<unknown>(SAVE_KEY));
  const settings: GameSettings = save.settings ? { ...save.settings } : { ...DEFAULT_SETTINGS };
  return { save, settings, stats: { ...save.stats } };
}

function makeInitialState(): GomokuState {
  return {
    board: createBoard(),
    currentPlayer: 0,
    history: [],
    winner: 0,
    status: "idle",
    loading: false,
    hints: HINT_COUNT,
    hintMove: null,
    statusText: STATUS_START,
    resultOpen: false,
    resultMessage: "",
    resultSteps: "",
  };
}

export function useGomoku() {
  /* 启动数据：useRef 惰性求值，避免每次渲染重复解析 localStorage */
  const bootRef = useRef<BootData | null>(null);
  if (bootRef.current === null) bootRef.current = loadBoot();

  const [state, setState] = useState<GomokuState>(makeInitialState);
  const [settings, setSettings] = useState<GameSettings>(() => ({ ...bootRef.current!.settings }));
  const [stats, setStats] = useState<GomokuStats>(() => ({ ...bootRef.current!.stats }));

  /* ref 保存最新值，供 worker 回调与定时器读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const saveRef = useRef<GomokuSave>(bootRef.current.save);

  const workerRef = useRef<Worker | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* 存档落盘（存储不可用时静默降级，与静态线一致） */
  const persistSave = useCallback(() => {
    safeSetJSON(SAVE_KEY, saveRef.current);
  }, []);

  /*
   * 统一状态提交：对齐静态线 updateUI 的状态栏改写规则——
   * 仅「未开局无落子」与「进行中」两类局面改写；禁手提示由调用方显式给 statusText。
   */
  const commit = useCallback((partial: Partial<GomokuState>) => {
    const merged = { ...stateRef.current, ...partial };
    if (partial.statusText === undefined) {
      if (merged.status === "idle" && merged.history.length === 0) {
        merged.statusText = STATUS_START;
      } else if (merged.status === "gaming") {
        merged.statusText = "当前回合：" + (merged.currentPlayer === 1 ? "黑棋" : "白棋");
      }
    }
    stateRef.current = merged;
    setState(merged);
  }, []);

  /* worker 应答回填整盘数据（静态线 applyWorkerData 同款字段映射） */
  const applyWorkerData = useCallback(
    (data: WorkerBoardData) => {
      commit({
        board: data.board,
        winner: data.winner,
        currentPlayer: data.current_player,
        history: data.history,
      });
    },
    [commit],
  );

  /* 发消息给 worker：同 action 的下一条应答即视为本次请求结果（静态线 sendToWorker 同款） */
  const sendToWorker = useCallback(<T>(action: string, payload?: unknown): Promise<T> => {
    return new Promise<T>((resolve) => {
      const worker = workerRef.current;
      if (!worker) return;
      worker.onmessage = (event: MessageEvent) => {
        const data = event.data as { action: string; payload: T };
        if (data.action === action) {
          resolve(data.payload);
        }
      };
      worker.postMessage({ action, payload });
    });
  }, []);

  /* 战绩结算（静态线 recordResult 逐条承接）：按存档 playerRole 判定胜负方后清局落盘 */
  const recordResult = useCallback(
    (winner: number) => {
      // 玩家执子颜色：电脑先手时 AI 执黑(1)，玩家为白(-1)
      const playerRole = saveRef.current.game?.playerRole || (settingsRef.current.aiFirst ? -1 : 1);
      const nextStats = { ...saveRef.current.stats };
      if (winner === playerRole) {
        nextStats.wins++;
      } else if (winner === -playerRole) {
        nextStats.losses++;
      }
      saveRef.current.stats = nextStats;
      saveRef.current.game = null;
      persistSave();
      setStats({ ...nextStats });
    },
    [persistSave],
  );

  /* 进行中对局落盘（静态线 persistGameState：终局时 snapshotGame 返回 null 即清局） */
  const persistGameState = useCallback(() => {
    const current = stateRef.current;
    saveRef.current.game = snapshotGame(current.status, current.winner, current.history, current.board, current.currentPlayer, current.hints);
    persistSave();
  }, [persistSave]);

  /* 结算弹窗（静态线 showResult：文案在弹出时定格） */
  const showResult = useCallback(() => {
    const current = stateRef.current;
    const message = current.winner === 1 ? "黑棋获胜" : current.winner === -1 ? "白棋获胜" : "平局";
    commit({ resultOpen: true, resultMessage: message, resultSteps: `总步数：${current.history.length}` });
  }, [commit]);

  /* 终局检查（静态线 checkGameOver）：有胜者记账 + 延时弹窗，否则落盘进行中对局 */
  const checkGameOver = useCallback(() => {
    const current = stateRef.current;
    if (current.winner !== 0) {
      commit({ status: "idle" });
      recordResult(current.winner);
      // 小延迟让用户看到最后一手
      if (resultTimerRef.current !== null) clearTimeout(resultTimerRef.current);
      resultTimerRef.current = setTimeout(() => {
        resultTimerRef.current = null;
        showResult();
      }, RESULT_DELAY_MS);
    } else {
      persistGameState();
    }
  }, [commit, recordResult, persistGameState, showResult]);

  /* 创建 worker 并按存档恢复对局；卸载时终止 worker、清理定时器 */
  useEffect(() => {
    // 静态版相对路径在 React 路由下会断，改用 Vite 内置打包语法（dev 与 build 均支持）
    const worker = new Worker(new URL("./aiWorker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;

    const snapshot = saveRef.current.game;
    if (snapshot) {
      sendToWorker<WorkerBoardData>("restore", { size: BOARD_SIZE, history: snapshot.history }).then((data) => {
        applyWorkerData(data);
        // 回填快照内的剩余提示次数（与静态线 restoreSavedGame 一致）
        commit({ status: "gaming", loading: false, hints: snapshot.hints });
        // 恢复后规范化存档（以 worker 回读数据为准）
        persistGameState();
      });
    }

    return () => {
      worker.terminate();
      workerRef.current = null;
      if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
      if (resultTimerRef.current !== null) clearTimeout(resultTimerRef.current);
    };
  }, [sendToWorker, applyWorkerData, commit, persistGameState]);

  /* 开始对局（静态线 startGame）：重置提示次数，按当前设置请求 worker 开局 */
  const startGame = useCallback(() => {
    const currentSettings = settingsRef.current;
    commit({ hints: HINT_COUNT, loading: true, resultOpen: false });

    sendToWorker<WorkerBoardData>("start", {
      board_size: BOARD_SIZE,
      aiFirst: currentSettings.aiFirst,
      depth: currentSettings.depth,
    }).then((data) => {
      applyWorkerData(data);
      commit({ status: "gaming", loading: false });
      checkGameOver();
    });
  }, [commit, applyWorkerData, sendToWorker, checkGameOver]);

  /* 玩家落子（静态线 handleCanvasClick 的坐标换算后的纯坐标入口） */
  const place = useCallback(
    (row: number, col: number) => {
      const current = stateRef.current;
      if (current.loading || current.status !== "gaming") return;
      if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return;
      if (current.board[row][col] !== 0) return;

      // 禁手只约束黑棋
      if (settingsRef.current.forbiddenMoves && current.currentPlayer === 1 && isForbiddenMove(current.board, row, col)) {
        commit({ statusText: "禁手位置，当前不能落子" });
        return;
      }

      commit({ hintMove: null, loading: true });

      sendToWorker<WorkerBoardData>("move", {
        position: [row, col],
        depth: settingsRef.current.depth,
      }).then((data) => {
        applyWorkerData(data);
        commit({ loading: false });
        checkGameOver();
      });
    },
    [commit, applyWorkerData, sendToWorker, checkGameOver],
  );

  /* 悔棋（静态线 undoMove）：一次退两手，退完清除提示并落盘 */
  const undoMove = useCallback(() => {
    const current = stateRef.current;
    if (current.loading || current.history.length < 2) return;

    commit({ loading: true });

    sendToWorker<WorkerBoardData>("undo").then((data) => {
      applyWorkerData(data);
      commit({ loading: false, hintMove: null });
      persistGameState();
    });
  }, [commit, applyWorkerData, sendToWorker, persistGameState]);

  /* 认输（静态线 resign）：当前执子方认输，对方胜 */
  const resign = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== "gaming") return;
    const winner = -current.currentPlayer;
    commit({ winner, status: "idle" });
    recordResult(winner);
    showResult();
  }, [commit, recordResult, showResult]);

  /* 提示（静态线 showHint）：扣次数 → worker 求最佳点 → 3 秒后自动清除 */
  const showHint = useCallback(() => {
    const current = stateRef.current;
    if (current.loading || current.status !== "gaming" || current.hints <= 0) return;

    commit({ hints: current.hints - 1, loading: true });

    sendToWorker<WorkerHintData>("hint", { depth: Math.min(settingsRef.current.depth, 4) }).then((data) => {
      commit({ loading: false });
      if (data.move) {
        commit({ hintMove: data.move });
        if (hintTimerRef.current !== null) clearTimeout(hintTimerRef.current);
        hintTimerRef.current = setTimeout(() => {
          hintTimerRef.current = null;
          commit({ hintMove: null });
        }, HINT_VISIBLE_MS);
      }
    });
  }, [commit, sendToWorker]);

  /* 结算弹窗「再来一局」：关弹窗并直接开局（静态线 play-again-btn 行为） */
  const playAgain = useCallback(() => {
    commit({ resultOpen: false });
    startGame();
  }, [commit, startGame]);

  /* 结算弹窗「关闭」：仅关弹窗，对局保持已结束状态 */
  const closeModal = useCallback(() => {
    commit({ resultOpen: false });
  }, [commit]);

  /* 设置变更（静态线各控件 change 事件）：更新状态并立刻持久化设置 */
  const updateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      const next = { ...settingsRef.current, ...patch };
      settingsRef.current = next;
      setSettings(next);
      saveRef.current.settings = { ...next };
      persistSave();
    },
    [persistSave],
  );

  return {
    state,
    settings,
    stats,
    startGame,
    place,
    undoMove,
    resign,
    showHint,
    playAgain,
    closeModal,
    updateSettings,
  };
}

/* re-export 供页面按需使用的类型别名 */
export type { GameSettings, GomokuStats, MoveEntry, ThemeKey };
