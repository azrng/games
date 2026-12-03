/*
 * 动物翻翻棋状态 Hook：翻棋 / 走子 / 吃子 / 同归于尽状态机、AI 回合调度
 * （回合令牌防过期回调）、双段确认重开、动画时序、战绩与进行中对局存档。
 * 存档键与静态线 src/animal-flip-chess/script.js 完全一致（双线互通，裸键直存）：
 *   flip_chess_save_v1  JSON 对象 { version:1, stats:{wins,losses,draws}, game:快照|null }
 * 时序对齐静态线：AI 思考 1300ms、翻牌动画 880ms 后稳定、走子动画 450ms、
 * 顶部动作提示 1250ms、底部提示文案 1500ms、重开二次确认窗 2500ms、发牌动画 1100ms。
 * 交互规则对齐静态线：点暗牌翻开、点己方棋子选中、点相邻高亮格走子吃子、
 * 同级敌子标记同归于尽、无效目标保留选中、AI 决策不偷看暗牌内容。
 */
import { useEffect, useRef, useState } from "react";
import { safeGet, safeSetJSON } from "@/lib/storage";
import {
  AI_DELAY,
  ANIMALS,
  BOARD_SIZE,
  DEAL_ANIM_MS,
  FLIP_ANIM_MS,
  HEADER_TIP_MS,
  HINT_MESSAGE_MS,
  MOVE_ANIM_MS,
  RESTART_ARM_MS,
  SAVE_KEY,
  type BoardCard,
  type CellPos,
  type FlipChessSave,
  type Player,
  type Rng,
  applyFlip,
  applyMove,
  boardToAiState,
  checkWinCondition,
  chooseAiAction,
  countPieces,
  createInitialGame,
  isValidSavedGame,
  makeEmptyCellId,
  parseSave,
  snapshotGame,
} from "./logic";

/* —— 动画 / 交互时序常量（与静态线逐值一致，logic 内未用的放这里） —— */
/* 注：AI_DELAY / FLIP_ANIM_MS / MOVE_ANIM_MS / RESTART_ARM_MS / DEAL_ANIM_MS /
   HEADER_TIP_MS / HINT_MESSAGE_MS 均在 logic.ts 定义，此处仅引用 */

/* 走子 / 同归于尽动画视图状态：450ms 后清除（UI 层据此挂动画类与 FLIP 位移） */
interface MoveAnimView {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  capture: boolean;
  cancelOut: boolean;
  /* 每次动作自增，UI 层用作 effect 依赖 */
  token: number;
}

/* 顶部动作提示：token 用于重挂元素重放入场动画 */
interface HeaderTipView {
  message: string;
  token: number;
}

/* 结算数据：phase 为 end 时必有 */
interface ResultView {
  winner: Player | null;
  reason: string;
}

/* 胜利彩纸片：随机落点 / 延迟 / 时长 / 旋转（静态线 launchConfetti 同款参数） */
export interface ConfettiPiece {
  x: number;
  delay: number;
  dur: number;
  rot: number;
  clr: string;
}

/* Hook 主状态（React 渲染层消费的全部字段） */
export interface AnimalFlipChessUiState {
  board: BoardCard[][];
  currentPlayer: Player;
  phase: "play" | "end";
  selected: CellPos | null;
  /* 开局首翻阶段（影响回合文案），任一动作后置 false */
  openingTurn: boolean;
  aiThinking: boolean;
  stats: { wins: number; losses: number; draws: number };
  result: ResultView | null;
  headerTip: HeaderTipView | null;
  /* 底部提示的临时锁定文案（accent 色），1500ms 后回落常规提示 */
  hintOverride: string | null;
  /* 正在播翻牌动画的卡 id 集合（880ms 后移除） */
  flipAnimatingIds: string[];
  /* 开局发牌动画进行中（棋盘容器挂 dealing 类） */
  dealing: boolean;
  moveAnim: MoveAnimView | null;
  /* 棋子数变化跳动提醒：bump 为播放标记，token 变化强制重放动画 */
  bumpA: boolean;
  bumpAToken: number;
  bumpB: boolean;
  bumpBToken: number;
  /* 重开按钮二次确认已布防 */
  restartArmed: boolean;
  confettiPieces: ConfettiPiece[];
}

/* 启动产物：初始 UI 状态 + 初始存档对象 + 空格 id 计数起点 */
interface BootData {
  ui: AnimalFlipChessUiState;
  save: FlipChessSave;
  emptyIdCounter: number;
}

/* 胜利彩纸配色（静态线 :root 调色板） */
const CONFETTI_COLORS = ["#e67e22", "#f39c12", "#e74c3c", "#3498db", "#4a6741"];
const CONFETTI_COUNT = 32;

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* 胜利彩带：32 片彩纸随机参数（与静态线 launchConfetti 一致；reduced-motion 下不生成） */
function makeConfettiPieces(): ConfettiPiece[] {
  if (prefersReducedMotion()) return [];
  const pieces: ConfettiPiece[] = [];
  for (let i = 0; i < CONFETTI_COUNT; i++) {
    pieces.push({
      x: Number((Math.random() * 100).toFixed(1)),
      delay: Number((Math.random() * 0.6).toFixed(2)),
      dur: Number((1.6 + Math.random() * 1.4).toFixed(2)),
      rot: Math.round(360 + Math.random() * 540),
      clr: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    });
  }
  return pieces;
}

function buildEmptyUi(board: BoardCard[][], currentPlayer: Player, stats: FlipChessSave["stats"]): AnimalFlipChessUiState {
  return {
    board,
    currentPlayer,
    phase: "play",
    selected: null,
    openingTurn: true,
    aiThinking: false,
    stats,
    result: null,
    headerTip: null,
    hintOverride: null,
    flipAnimatingIds: [],
    dealing: false,
    moveAnim: null,
    bumpA: false,
    bumpAToken: 0,
    bumpB: false,
    bumpBToken: 0,
    restartArmed: false,
    confettiPieces: [],
  };
}

/* 启动：优先恢复上次未完成的对局（静态线 tryRestoreSavedGame 语义），
   没有存档或校验失败时新开一局（发牌动画 + 先手掷硬币） */
function buildBoot(rng: Rng): BootData {
  const save = parseSave(safeGet(SAVE_KEY));
  if (save.game && isValidSavedGame(save.game)) {
    /* 恢复的对局不属于开局首翻；空格 id 计数起点抬高到 1000，避免与新空格撞车 */
    return {
      ui: { ...buildEmptyUi(save.game.board, save.game.currentPlayer, save.stats), openingTurn: false, dealing: false },
      save,
      emptyIdCounter: 1000,
    };
  }
  const game = createInitialGame(rng);
  return {
    ui: { ...buildEmptyUi(game.board, game.currentPlayer, save.stats), dealing: true },
    save: { ...save, game: null },
    emptyIdCounter: 0,
  };
}

export function useAnimalFlipChess(rng: Rng = Math.random) {
  /* 启动数据只构造一次 */
  const [boot] = useState<BootData>(() => buildBoot(rng));
  const [state, setState] = useState<AnimalFlipChessUiState>(boot.ui);

  /* ref 保存最新状态与可变量，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const saveRef = useRef<FlipChessSave>(boot.save);
  const emptyIdCounterRef = useRef(boot.emptyIdCounter);
  const isAnimatingMoveRef = useRef(false);
  const aiTurnTokenRef = useRef(0);
  const tipTokenRef = useRef(0);
  /* 棋子数跳动基准：null 表示新开局首读不跳（静态线 lastCounts 语义） */
  const lastCountsRef = useRef<{ a: number | null; b: number | null }>({ a: null, b: null });

  /* 全部定时器：卸载 / 重开时清理 */
  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moveAnimTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headerTipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartArmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bumpTimerRef = useRef<{ a: ReturnType<typeof setTimeout> | null; b: ReturnType<typeof setTimeout> | null }>({ a: null, b: null });
  const flipStabilizeTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const commit = (next: AnimalFlipChessUiState) => {
    stateRef.current = next;
    setState(next);
  };

  const clearTimer = (timer: ReturnType<typeof setTimeout> | null): null => {
    if (timer !== null) clearTimeout(timer);
    return null;
  };

  /* 清除本次动作相关的全部待决定时器（重开 / 卸载用；AI 令牌由调用方自增废弃） */
  const clearActionTimers = () => {
    aiTimerRef.current = clearTimer(aiTimerRef.current);
    moveAnimTimerRef.current = clearTimer(moveAnimTimerRef.current);
    hintTimerRef.current = clearTimer(hintTimerRef.current);
    headerTipTimerRef.current = clearTimer(headerTipTimerRef.current);
    restartArmTimerRef.current = clearTimer(restartArmTimerRef.current);
    bumpTimerRef.current.a = clearTimer(bumpTimerRef.current.a);
    bumpTimerRef.current.b = clearTimer(bumpTimerRef.current.b);
    for (const timer of flipStabilizeTimersRef.current.values()) clearTimeout(timer);
    flipStabilizeTimersRef.current = new Map();
  };

  /* 卸载：清理全部定时器，避免越权 setState */
  useEffect(
    () => () => {
      clearActionTimers();
    },
    [],
  );

  /* —— 存档 —— */

  /* 回合切换 / 新局后落盘进行中对局快照（静态线 persistGameState） */
  const persistGameState = (board: BoardCard[][], currentPlayer: Player) => {
    const snapshot = snapshotGame({ board, currentPlayer, phase: "play" });
    saveRef.current = { ...saveRef.current, game: snapshot };
    safeSetJSON(SAVE_KEY, saveRef.current);
  };

  /* 终局记入战绩并清掉进行中对局（静态线 recordResult） */
  const recordResult = (winner: Player | null) => {
    const stats = { ...saveRef.current.stats };
    if (winner === "a") stats.wins++;
    else if (winner === "b") stats.losses++;
    else stats.draws++;
    saveRef.current = { ...saveRef.current, stats, game: null };
    safeSetJSON(SAVE_KEY, saveRef.current);
    return stats;
  };

  /* —— 提示层 —— */

  /* 底部提示临时锁定文案（accent 色，1500ms 后回落） */
  const showHintMessage = (message: string) => {
    hintTimerRef.current = clearTimer(hintTimerRef.current);
    commit({ ...stateRef.current, hintOverride: message });
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      commit({ ...stateRef.current, hintOverride: null });
    }, HINT_MESSAGE_MS);
  };

  const clearHintMessage = () => {
    hintTimerRef.current = clearTimer(hintTimerRef.current);
    if (stateRef.current.hintOverride !== null) {
      commit({ ...stateRef.current, hintOverride: null });
    }
  };

  /* 顶部动作提示气泡（1250ms 自动收起；token 变化驱动 UI 重放入场动画） */
  const showActionTip = (message: string) => {
    headerTipTimerRef.current = clearTimer(headerTipTimerRef.current);
    tipTokenRef.current++;
    commit({ ...stateRef.current, headerTip: { message, token: tipTokenRef.current } });
    headerTipTimerRef.current = setTimeout(() => {
      headerTipTimerRef.current = null;
      commit({ ...stateRef.current, headerTip: null });
    }, HEADER_TIP_MS);
  };

  const clearHeaderTip = () => {
    headerTipTimerRef.current = clearTimer(headerTipTimerRef.current);
    if (stateRef.current.headerTip !== null) {
      commit({ ...stateRef.current, headerTip: null });
    }
  };

  /* —— 翻牌动画稳定（880ms 后摘下 flip-animating，露出终态正面） —— */

  const scheduleFlipStabilize = (cardId: string) => {
    const existing = flipStabilizeTimersRef.current.get(cardId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      flipStabilizeTimersRef.current.delete(cardId);
      const current = stateRef.current;
      if (current.flipAnimatingIds.includes(cardId)) {
        commit({ ...current, flipAnimatingIds: current.flipAnimatingIds.filter((id) => id !== cardId) });
      }
    }, FLIP_ANIM_MS);
    flipStabilizeTimersRef.current.set(cardId, timer);
  };

  const clearFlipStabilizeTimers = () => {
    for (const timer of flipStabilizeTimersRef.current.values()) clearTimeout(timer);
    flipStabilizeTimersRef.current = new Map();
  };

  /* —— 终局 —— */

  const endGame = (winner: Player | null, reason: string) => {
    const current = stateRef.current;
    isAnimatingMoveRef.current = false;
    moveAnimTimerRef.current = clearTimer(moveAnimTimerRef.current);
    /* 静态线 endGame 会清瞬态动画类：状态驱动的动画标记一并清空 */
    const stats = recordResult(winner);
    commit({
      ...current,
      phase: "end",
      aiThinking: false,
      isAnimatingMove_placeholder: undefined,
      selected: null,
      moveAnim: null,
      flipAnimatingIds: [],
      headerTip: null,
      hintOverride: null,
      restartArmed: false,
      stats,
      result: { winner, reason },
      confettiPieces: winner === "a" ? makeConfettiPieces() : [],
    } as AnimalFlipChessUiState);
  };

  /* 静态线 checkWinCondition：动作后、换手前调用；返回 true 表示已终局 */
  const checkWinAndMaybeEnd = (board: BoardCard[][], actorPlayer: Player): boolean => {
    const outcome = checkWinCondition(board, actorPlayer);
    if (!outcome) return false;
    endGame(outcome.winner, outcome.reason);
    return true;
  };

  /* —— 回合流转 —— */

  const scheduleAiTurn = () => {
    commit({ ...stateRef.current, aiThinking: true });
    const token = aiTurnTokenRef.current;
    aiTimerRef.current = setTimeout(() => {
      aiTimerRef.current = null;
      if (aiTurnTokenRef.current !== token) return;
      runAiTurn();
    }, AI_DELAY);
  };

  /* 换手：清选中、清首翻标记；轮到 AI 时排程思考；回合数据已定即落盘 */
  const switchPlayer = () => {
    const current = stateRef.current;
    const nextPlayer: Player = current.currentPlayer === "a" ? "b" : "a";
    commit({ ...current, currentPlayer: nextPlayer, selected: null, openingTurn: false });
    persistGameState(current.board, nextPlayer);
    if (nextPlayer === "b" && stateRef.current.phase === "play") {
      scheduleAiTurn();
    }
  };

  /* —— 翻牌（人类与 AI 共用动作路径） —— */

  const performFlip = (row: number, col: number) => {
    const current = stateRef.current;
    const card = current.board[row][col];
    if (card.flipped) return;
    const board = applyFlip(current.board, row, col);
    commit({
      ...current,
      board,
      selected: null,
      flipAnimatingIds: [...current.flipAnimatingIds, card.id],
    });
    scheduleFlipStabilize(card.id);
    if (checkWinAndMaybeEnd(board, current.currentPlayer)) return;
    showActionTip(`${current.currentPlayer === "a" ? "你" : "电脑"}翻开了${ANIMALS[card.animal].name}`);
    switchPlayer();
  };

  /* —— 走子 / 吃子 / 同归于尽 —— */

  const executeMove = (fromRow: number, fromCol: number, toRow: number, toCol: number) => {
    const current = stateRef.current;
    const actorPlayer = current.currentPlayer;
    const source = current.board[fromRow][fromCol];
    const target = current.board[toRow][toCol];
    const nextEmptyId = (row: number, col: number) => makeEmptyCellId(row, col, ++emptyIdCounterRef.current);
    const outcome = applyMove(current.board, actorPlayer, fromRow, fromCol, toRow, toCol, nextEmptyId);

    /* 动画期间锁输入（静态线 isAnimatingMove） */
    isAnimatingMoveRef.current = true;
    const token = (current.moveAnim?.token ?? 0) + 1;
    commit({
      ...current,
      board: outcome.board,
      selected: null,
      moveAnim: {
        fromRow,
        fromCol,
        toRow,
        toCol,
        capture: outcome.isCapture,
        cancelOut: outcome.isCancelOut,
        token,
      },
    });

    moveAnimTimerRef.current = clearTimer(moveAnimTimerRef.current);
    moveAnimTimerRef.current = setTimeout(() => {
      moveAnimTimerRef.current = null;
      isAnimatingMoveRef.current = false;
      const latest = stateRef.current;
      if (latest.moveAnim !== null && latest.moveAnim.token === token) {
        commit({ ...latest, moveAnim: null });
      }
    }, MOVE_ANIM_MS);

    if (checkWinAndMaybeEnd(outcome.board, actorPlayer)) return;

    const actorName = actorPlayer === "a" ? "你" : "电脑";
    const sourceName = ANIMALS[source.animal].name;
    const actionTip =
      outcome.isCancelOut && target.owner !== null
        ? `${actorName}和${target.owner === "a" ? "你" : "电脑"}的${sourceName}抵消了`
        : outcome.isCapture
          ? `${actorName}用${sourceName}吃子`
          : `${actorName}移动${sourceName}`;
    showActionTip(actionTip);
    switchPlayer();
  };

  /* —— 卡片点击（静态线 onCardClick / handleMove 分支逐条对齐） —— */

  const onCardClick = (row: number, col: number) => {
    const current = stateRef.current;
    if (current.phase === "end") return;
    if (current.currentPlayer === "b" || current.aiThinking || isAnimatingMoveRef.current) return;

    const card = current.board[row][col];
    if (!card.flipped && !card.captured) {
      /* 暗牌：翻开 */
      performFlip(row, col);
      return;
    }

    const selected = current.selected;

    /* 再点已选中棋子：取消选择 */
    if (selected && selected.row === row && selected.col === col) {
      commit({ ...current, selected: null });
      showHintMessage("已取消选择");
      return;
    }

    /* 点自己已翻开的棋子：选中或切换选择 */
    if (card.owner === current.currentPlayer && card.flipped && !card.captured) {
      const isSwitching = selected !== null && (selected.row !== row || selected.col !== col);
      commit({ ...current, selected: { row, col } });
      showHintMessage(isSwitching ? "已切换选择，点相邻高亮格移动或吃子" : "请选择相邻可吃的牌或空格");
      return;
    }

    /* 未选中时点敌子或空格：提示先选棋子 */
    if (!selected) {
      showHintMessage("请先选择你的棋子");
      return;
    }

    /* 已选中：合法目标执行走子，非法目标保留选中并提示 */
    const { isValidMoveTarget, isCancelOutTarget } = logicHelpers;
    if (isValidMoveTarget(current.board, current.currentPlayer, selected, row, col)) {
      executeMove(selected.row, selected.col, row, col);
    } else {
      void isCancelOutTarget;
      showHintMessage("无法移动到该位置，可点其他高亮格或再点当前棋子取消");
    }
  };

  /* —— AI 回合（静态线 aiTurn：决策纯函数化到 logic.chooseAiAction） —— */

  const runAiTurn = () => {
    const current = stateRef.current;
    if (current.phase !== "play" || current.currentPlayer !== "b") return;
    const decision = chooseAiAction(boardToAiState(current.board, "b"));
    if (decision === null) {
      /* 防御分支：轮到 AI 无任何可用操作即判负（正常流程 checkWinCondition 已拦截） */
      endGame("a", "电脑无可用操作");
      return;
    }
    commit({ ...stateRef.current, aiThinking: false });
    if (decision.type === "move") {
      executeMove(decision.fromRow, decision.fromCol, decision.toRow, decision.toCol);
    } else {
      performFlip(decision.row, decision.col);
    }
  };

  /* —— 重开（两段确认；终局弹窗内直接重开） —— */

  const clearRestartArm = () => {
    restartArmTimerRef.current = clearTimer(restartArmTimerRef.current);
    if (stateRef.current.restartArmed) {
      commit({ ...stateRef.current, restartArmed: false });
    }
  };

  const initGame = () => {
    /* 废弃过期 AI 回调并清空全部待决时序 */
    aiTurnTokenRef.current++;
    clearActionTimers();
    isAnimatingMoveRef.current = false;
    emptyIdCounterRef.current = 0;
    lastCountsRef.current = { a: null, b: null };
    const game = createInitialGame(rng);
    commit({
      ...buildEmptyUi(game.board, game.currentPlayer, saveRef.current.stats),
      dealing: true,
    });
    persistGameState(game.board, game.currentPlayer);
    if (game.currentPlayer === "b") {
      scheduleAiTurn();
    }
  };

  const handleRestartClick = () => {
    const current = stateRef.current;
    /* 终局状态无需确认，直接开新局 */
    if (current.phase === "end") {
      initGame();
      return;
    }
    if (current.restartArmed) {
      clearRestartArm();
      initGame();
      return;
    }
    /* 第一次点击：布防 2500ms 确认窗 */
    restartArmTimerRef.current = clearTimer(restartArmTimerRef.current);
    commit({ ...current, restartArmed: true });
    showHintMessage("再点一次↻以重新开始");
    restartArmTimerRef.current = setTimeout(() => {
      restartArmTimerRef.current = null;
      commit({ ...stateRef.current, restartArmed: false });
    }, RESTART_ARM_MS);
  };

  /* 结算弹窗「再来一局」：关弹窗（phase 复位即消失）并开新局 */
  const playAgain = () => {
    initGame();
  };

  /* —— 挂载时序 —— */

  /* 开局发牌动画计时：dealing 置 true 后 1100ms 自动摘除 */
  useEffect(() => {
    if (!state.dealing) return;
    const timer = setTimeout(() => {
      commit({ ...stateRef.current, dealing: false });
    }, DEAL_ANIM_MS);
    return () => clearTimeout(timer);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [state.dealing]);

  /* 挂载时轮到 AI（新局掷得先手或恢复的对局）则排程思考 */
  useEffect(() => {
    if (state.phase === "play" && state.currentPlayer === "b") {
      scheduleAiTurn();
    }
    /* 仅挂载时执行一次 */
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  /* 卸载清理：提示/页头气泡/翻牌稳定三类定时器统一回收（防泄漏） */
  useEffect(() => {
    return () => {
      clearHintMessage();
      clearHeaderTip();
      clearFlipStabilizeTimers();
    };
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  /* 棋子数变化时重放跳动提醒（新局首读不跳，静态线 updatePieceCount 语义） */
  useEffect(() => {
    const a = countPieces(state.board, "a");
    const b = countPieces(state.board, "b");
    const last = lastCountsRef.current;
    if (last.a !== null && last.a !== a) {
      bumpTimerRef.current.a = clearTimer(bumpTimerRef.current.a);
      commit({ ...stateRef.current, bumpA: true, bumpAToken: stateRef.current.bumpAToken + 1 });
      bumpTimerRef.current.a = setTimeout(() => {
        bumpTimerRef.current.a = null;
        commit({ ...stateRef.current, bumpA: false });
      }, MOVE_ANIM_MS);
    }
    if (last.b !== null && last.b !== b) {
      bumpTimerRef.current.b = clearTimer(bumpTimerRef.current.b);
      commit({ ...stateRef.current, bumpB: true, bumpBToken: stateRef.current.bumpBToken + 1 });
      bumpTimerRef.current.b = setTimeout(() => {
        bumpTimerRef.current.b = null;
        commit({ ...stateRef.current, bumpB: false });
      }, MOVE_ANIM_MS);
    }
    lastCountsRef.current = { a, b };
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [state.board]);

  /* —— 结算弹窗剩余数据（UI 需要：双方剩子数由 UI 直接 countPieces 求得） —— */

  return {
    state,
    boardSize: BOARD_SIZE,
    onCardClick,
    handleRestartClick,
    playAgain,
  };
}

/* 局部辅助：从 logic 惰性取校验函数（仅为让 onCardClick 分支与静态线一一对应） */
import { isCancelOutTarget, isValidMoveTarget } from "./logic";
const logicHelpers = { isValidMoveTarget, isCancelOutTarget };
