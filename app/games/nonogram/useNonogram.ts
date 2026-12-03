/*
 * 数织状态 Hook：关卡状态机（三态切换 / 右键与触屏长按标叉 / 撤销 / 提示揭示）+
 * 250ms 计时（懒启动：首次操作才起表）+ 存档持久化。
 * 存档键与静态线 src/nonogram/script.js 完全一致（双线互通，裸键直存，值为十进制字符串）：
 * - nonogram-unlocked-level：已解锁到第几关，缺省 1，只增不减，无上限（关卡无限）
 * - nonogram-current-level：上次进行到的关卡，开局读取并收敛到 ≤ 已解锁进度
 * - nonogram-stars-<关卡号>：该关历史最高星级（0-3，只增不减）
 * - nonogram-best-<关卡号>：该关历史最快用时（毫秒，只减不增，缺失 = 无记录）
 * 行为对齐静态线：点按三态循环（空→填→叉），右键 / 长按 350ms 直接标叉，
 * 提示锁定格（值 3）不可改写；撤销栈上限 200；提示随机揭示一个正确格并扣减次数；
 * 胜判为宽松判定（连续段序列一致即胜）；过关解锁下一关、写最快 / 星级并弹结算；
 * 关卡无限推进（5×5 → 10×10 → 15×15），布局由种子确定性生成（与静态线同关同布局）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  HINTS_PER_LEVEL,
  type ClueData,
  checkWin,
  generateLevel,
  parsePositiveInt,
  starFor,
} from "./logic";

const UNLOCK_KEY = "nonogram-unlocked-level";
const CURRENT_KEY = "nonogram-current-level";
const BEST_KEY_PREFIX = "nonogram-best-";
const STARS_KEY_PREFIX = "nonogram-stars-";

/* 撤销栈深度上限（与静态线 snapshotCells 一致） */
const UNDO_LIMIT = 200;
/* 触屏长按判定时长（毫秒，与静态线 touchstart 定时器一致） */
const LONG_PRESS_MS = 350;

/* 一局完整状态：与静态线 state 对象同构，结算快照数据一并入列 */
interface NonogramState {
  /* 递增开局序号：驱动计时器在每次开局 / 重开时重启 */
  runId: number;
  level: number;
  size: number;
  solution: number[][];
  clues: ClueData;
  /* 棋盘格取值：0 空 / 1 填 / 2 叉（标记为空）/ 3 提示锁定填格 */
  cells: number[][];
  hintsLeft: number;
  /* 撤销栈：每次有效操作前压入整盘快照 */
  history: number[][][];
  /* 本局累计用时（毫秒） */
  elapsed: number;
  /* 计时是否已启动（首次操作起表，过关 / 换关停表） */
  timerRunning: boolean;
  finished: boolean;
  /* 过关结算弹窗展示中 */
  winOpen: boolean;
  /* 结算数据（winOpen 时有效） */
  isRecord: boolean;
  resultStars: number;
  resultTimeMs: number;
  resultBestMs: number;
  resultHints: number;
  /* 当前关历史最快用时（0 = 无记录，头部显示 --） */
  bestMs: number;
  /* 关卡选择弹窗展示中 */
  levelsOpen: boolean;
}

/* 触摸长按协调标志（跨事件共享，与静态线 pressTimer / longPressDone / cellTouchActive 同构） */
interface PressControl {
  timer: ReturnType<typeof setTimeout> | null;
  /* 长按定时器已标叉：吞掉其后的合成 click，避免二次翻转 */
  longPressDone: boolean;
  /* 当前手势来自触屏（区分桌面右键） */
  touchActive: boolean;
}

function bestKey(level: number): string {
  return BEST_KEY_PREFIX + level;
}

function starsKey(level: number): string {
  return STARS_KEY_PREFIX + level;
}

/* —— 存档读写：键名与取值结构逐字对齐静态线 —— */

function readUnlocked(): number {
  return parsePositiveInt(safeGet(UNLOCK_KEY), 1);
}

/* 上次进行到的关卡：坏值兜底 1，且不超过已解锁进度（与静态线 readCurrentLevel 一致） */
function readCurrentLevel(): number {
  return Math.min(parsePositiveInt(safeGet(CURRENT_KEY), 1), Math.max(readUnlocked(), 1));
}

function writeCurrentLevel(level: number): void {
  safeSet(CURRENT_KEY, String(level));
}

/* 历史最快用时（毫秒）：无记录 / 坏值返回 null */
function readBestMs(level: number): number | null {
  const parsed = Number.parseInt(safeGet(bestKey(level)) ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/* 写最快纪录：仅在打破纪录时落盘，返回是否为新纪录（与静态线 writeBestMs 一致） */
function writeBestMs(level: number, ms: number): boolean {
  const current = readBestMs(level);
  if (current !== null && current <= ms) return false;
  safeSet(bestKey(level), String(ms));
  return true;
}

function readStars(level: number): number {
  return parsePositiveInt(safeGet(starsKey(level)), 0);
}

/* 星级只保留历史最好成绩：新值不高于旧值时不落盘（与静态线 writeStars 一致） */
function writeStars(level: number, stars: number): void {
  if (stars <= readStars(level)) return;
  safeSet(starsKey(level), String(stars));
}

/* 压入撤销快照：深拷贝整盘，超上限移除最旧一条（与静态线 snapshotCells 一致） */
function pushCellSnapshot(history: number[][][], cells: number[][]): number[][][] {
  const next = [...history, cells.map((row) => row.slice())];
  if (next.length > UNDO_LIMIT) next.shift();
  return next;
}

/* 由关卡号构造全新一局（与静态线 loadLevel 语义一致：空盘开局、进度清零） */
function buildLevelState(level: number, runId: number): NonogramState {
  const data = generateLevel(level);
  return {
    runId,
    level,
    size: data.size,
    solution: data.solution,
    clues: data.clues,
    cells: Array.from({ length: data.size }, () => new Array<number>(data.size).fill(0)),
    hintsLeft: HINTS_PER_LEVEL,
    history: [],
    elapsed: 0,
    timerRunning: false,
    finished: false,
    winOpen: false,
    isRecord: false,
    resultStars: 0,
    resultTimeMs: 0,
    resultBestMs: 0,
    resultHints: 0,
    bestMs: readBestMs(level) ?? 0,
    levelsOpen: false,
  };
}

/* 进入游戏：开局落到上次进行到的关卡（与静态线 loadLevel(readCurrentLevel()) 一致） */
function createInitialState(): NonogramState {
  const level = readCurrentLevel();
  /* 与静态线一致：开局即回写当前关（同值幂等） */
  writeCurrentLevel(level);
  return buildLevelState(level, 0);
}

export function useNonogram() {
  const [state, setState] = useState<NonogramState>(createInitialState);
  /* 关卡选择弹窗可展示的最大关卡号（打开瞬间按解锁进度与当前关快照） */
  const [pickerMax, setPickerMax] = useState(1);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const pressRef = useRef<PressControl>({ timer: null, longPressDone: false, touchActive: false });

  const commit = useCallback((next: NonogramState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 取消尚未触发的长按定时器（touchend / touchmove / touchcancel / 换关共用） */
  const clearPressTimer = useCallback(() => {
    if (pressRef.current.timer !== null) {
      clearTimeout(pressRef.current.timer);
      pressRef.current.timer = null;
    }
  }, []);

  /* 卸载时清理未触发的长按定时器，避免定时器泄漏后越权落叉 */
  useEffect(() => {
    return () => {
      if (pressRef.current.timer !== null) clearTimeout(pressRef.current.timer);
    };
  }, []);

  /* 250ms 计时：首次操作（timerRunning 翻真）启动，过关 / 换关（runId 变化）即停 */
  useEffect(() => {
    if (!state.timerRunning || state.finished) return;
    const base = stateRef.current.elapsed;
    const startWall = Date.now();
    const timerId = setInterval(() => {
      commit({ ...stateRef.current, elapsed: base + (Date.now() - startWall) });
    }, 250);
    return () => clearInterval(timerId);
  }, [commit, state.runId, state.timerRunning, state.finished]);

  /*
   * 过关结算：解锁下一关 → 写最快纪录（判新纪录）→ 评星写星 → 弹窗。
   * 用时取停表后的累计值（与静态线 finishLevel 读取 state.elapsed 一致）。
   */
  const finishLevel = useCallback(
    (finished: NonogramState) => {
      const unlocked = readUnlocked();
      if (finished.level >= unlocked) {
        safeSet(UNLOCK_KEY, String(finished.level + 1));
      }
      const isRecord = writeBestMs(finished.level, finished.elapsed);
      const stars = starFor(finished.level, finished.elapsed, HINTS_PER_LEVEL - finished.hintsLeft);
      writeStars(finished.level, stars);
      commit({
        ...finished,
        finished: true,
        timerRunning: false,
        winOpen: true,
        isRecord,
        resultStars: stars,
        resultTimeMs: finished.elapsed,
        resultBestMs: readBestMs(finished.level) ?? finished.elapsed,
        resultHints: HINTS_PER_LEVEL - finished.hintsLeft,
      });
    },
    [commit],
  );

  /*
   * 三态切换主流程：空→填→叉→空；markOnly（右键 / 长按）在空与叉之间翻转；
   * 提示锁定格（3）不可改写；改后即时判胜（与静态线 onCellActivate 一致）。
   */
  const activateCell = useCallback(
    (r: number, c: number, markOnly: boolean) => {
      const current = stateRef.current;
      if (current.finished) return;
      const value = current.cells[r][c];
      if (value === 3) return;
      const next = markOnly ? (value === 2 ? 0 : 2) : (value + 1) % 3;
      if (next === value) return;
      const cells = current.cells.map((row, ri) => (ri === r ? row.slice() : row));
      cells[r][c] = next;
      const base: NonogramState = {
        ...current,
        cells,
        history: pushCellSnapshot(current.history, current.cells),
        timerRunning: true,
      };
      if (checkWin(cells, current.clues)) finishLevel(base);
      else commit(base);
    },
    [finishLevel, commit],
  );

  /* 左键点按：长按已标叉时吞掉合成 click（消费并复位标志），避免二次翻转 */
  const handleCellClick = useCallback(
    (r: number, c: number) => {
      if (pressRef.current.longPressDone) {
        pressRef.current.longPressDone = false;
        return;
      }
      activateCell(r, c, false);
    },
    [activateCell],
  );

  /* 桌面右键 / 触屏长按补发的 contextmenu：直接标叉（翻转语义见 activateCell） */
  const handleCellContextMenu = useCallback(
    (r: number, c: number) => {
      /* 触摸长按路径：定时器已标叉，这里不再翻转；也不复位标志，留给其后的合成 click 消费
         （否则两种事件都发的浏览器会再翻转一次） */
      if (pressRef.current.touchActive && pressRef.current.longPressDone) return;
      pressRef.current.longPressDone = false;
      activateCell(r, c, true);
    },
    [activateCell],
  );

  /* 触屏按下：起 350ms 长按定时器，到点直接标叉 */
  const handleCellTouchStart = useCallback(
    (r: number, c: number) => {
      pressRef.current.longPressDone = false;
      pressRef.current.touchActive = true;
      pressRef.current.timer = setTimeout(() => {
        pressRef.current.longPressDone = true;
        activateCell(r, c, true);
      }, LONG_PRESS_MS);
    },
    [activateCell],
  );

  /* 触屏抬起 / 手势被打断（来电等）：取消长按并复位触摸标志 */
  const handleCellTouchEnd = useCallback(() => {
    clearPressTimer();
    pressRef.current.touchActive = false;
  }, [clearPressTimer]);

  /* 手指移走（滚动）：只取消长按，触摸标志保留给其后的 contextmenu / click 判定 */
  const handleCellTouchMove = clearPressTimer;

  const handleCellTouchCancel = handleCellTouchEnd;

  /* 撤销：弹回上一份整盘快照（过关后不可撤销，与静态线一致） */
  const undo = useCallback(() => {
    const current = stateRef.current;
    if (current.finished || current.history.length === 0) return;
    const history = current.history.slice();
    const cells = history.pop();
    if (!cells) return;
    commit({ ...current, cells, history });
  }, [commit]);

  /* 提示：随机揭示一个正确格为锁定填态并扣减次数；无可揭示格时不消耗次数 */
  const revealHint = useCallback(() => {
    const current = stateRef.current;
    if (current.finished || current.hintsLeft <= 0) return;
    const candidates: [number, number][] = [];
    for (let r = 0; r < current.size; r += 1) {
      for (let c = 0; c < current.size; c += 1) {
        const value = current.cells[r][c];
        if (current.solution[r][c] === 1 && value !== 1 && value !== 3) {
          candidates.push([r, c]);
        }
      }
    }
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const cells = current.cells.map((row) => row.slice());
    cells[pick[0]][pick[1]] = 3;
    const base: NonogramState = {
      ...current,
      cells,
      history: pushCellSnapshot(current.history, current.cells),
      hintsLeft: current.hintsLeft - 1,
      timerRunning: true,
    };
    if (checkWin(cells, current.clues)) finishLevel(base);
    else commit(base);
  }, [finishLevel, commit]);

  /* 进入某一关：回写当前关、重建棋盘并收起弹窗；同时清掉挂起的长按定时器与触摸标志，
     防止回调在新盘面凭空落叉或吞点击（与静态线 loadLevel 的清理一致） */
  const startLevel = useCallback(
    (level: number) => {
      clearPressTimer();
      pressRef.current.longPressDone = false;
      pressRef.current.touchActive = false;
      writeCurrentLevel(level);
      commit(buildLevelState(level, stateRef.current.runId + 1));
    },
    [clearPressTimer, commit],
  );

  /* 重开 / 再玩一次：同关重新开局 */
  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  /* 下一关：关卡无上限，直接推进 */
  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  /* 打开关卡选择弹窗：可展示范围以存储解锁进度为准即时读取（与静态线 openLevelModal 一致） */
  const openLevels = useCallback(() => {
    setPickerMax(Math.max(readUnlocked(), stateRef.current.level));
    commit({ ...stateRef.current, levelsOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  /* 选关：越界 / 超解锁进度一律忽略（静态线靠按钮列表天然保证，此处显式校验） */
  const selectLevel = useCallback(
    (level: number) => {
      if (level < 1 || level > Math.max(readUnlocked(), stateRef.current.level)) return;
      startLevel(level);
    },
    [startLevel],
  );

  return {
    state,
    pickerMax,
    handleCellClick,
    handleCellContextMenu,
    handleCellTouchStart,
    handleCellTouchEnd,
    handleCellTouchMove,
    handleCellTouchCancel,
    undo,
    revealHint,
    restart,
    nextLevel,
    openLevels,
    closeLevels,
    selectLevel,
  };
}
