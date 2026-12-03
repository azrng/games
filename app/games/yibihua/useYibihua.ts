/*
 * 一笔画状态 Hook：关卡状态机（点击画线 / 撤销 / 提示 / 重开 / 选关 / 结算）+ 每秒计时 + 存档持久化。
 * 存档键与静态线 src/yibihua/script.js 完全一致（双线互通，一律走 @/lib/storage 裸键读写）：
 * - yibihua-max-unlocked：已解锁到第几关，十进制数字字符串，缺省按 1
 * - yibihua-level-<关卡号>：单关成绩 JSON {stars,steps,hints,seconds}，「更优才覆盖」
 * - app_game_yibihua_howto_seen：玩法提示关闭标记（'1' = 已关闭），与静态线 game-tip.js 同键
 * 行为对齐静态线：无效点击静默忽略；画线 / 撤销 / 过关即清提示高亮；提示高亮 1500ms 自动消失；
 * 过关立即停表，按「星级更高或同星更少步」写成绩并解锁下一关；开局落到最新解锁关。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getGameValue, safeGet, safeSet, safeSetJSON, setGameValue } from "@/lib/storage";
import {
  HINT_DURATION_MS,
  MAX_UNLOCKED_KEY,
  SLUG,
  TOTAL_LEVELS,
  calculateStars,
  clampLevel,
  edgeKey,
  generateLevel,
  levelRecordKey,
  parseLevelRecord,
  type GeneratedLevel,
  type LevelRecord,
} from "./logic";

/* 玩法提示关闭标记的存储字段（buildGameKey 命名约定，与 game-tip.js 的 app_game_<slug>_howto_seen 一致） */
const HOWTO_SEEN_FIELD = "howto_seen";

/* 一局完整状态：与静态线 state 对象同构，弹窗快照数据一并入列 */
interface YibihuaState {
  /* 递增开局序号：驱动计时器在每次开局 / 重开时重启 */
  runId: number;
  level: number;
  levelData: GeneratedLevel;
  /* 当前笔尖所在节点（开局即指向起点） */
  currentNodeId: number;
  /* 已画边键序列（按作画顺序），撤销即弹尾 */
  drawnEdges: string[];
  /* 已走节点序列（含起点），撤销即弹尾 */
  path: number[];
  hintsUsed: number;
  steps: number;
  seconds: number;
  solved: boolean;
  /* 当前提示高亮的边键（"" = 无） */
  hintKey: string;
  showResult: boolean;
  resultStars: number;
  /* 当前关历史星级（-1 = 无记录，头部显示 -） */
  recordStars: number;
  showLevels: boolean;
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照（levelsStars 下标 = 关卡号 - 1） */
  levelsUnlocked: number;
  levelsStars: number[];
}

/* 已解锁进度：缺失 / 坏值按 1，只增不减地读取最大值 */
function loadMaxUnlocked(): number {
  const parsed = Number.parseInt(safeGet(MAX_UNLOCKED_KEY) ?? "", 10);
  return Math.max(1, Number.isFinite(parsed) ? parsed : 0);
}

/* 解锁下一关：超过当前进度才写盘（与静态线 setMaxUnlocked 一致） */
function saveMaxUnlocked(level: number): void {
  if (level > loadMaxUnlocked()) {
    safeSet(MAX_UNLOCKED_KEY, String(level));
  }
}

function loadLevelRecord(level: number): LevelRecord | null {
  return parseLevelRecord(safeGet(levelRecordKey(level)));
}

function saveLevelRecord(level: number, record: LevelRecord): void {
  safeSetJSON(levelRecordKey(level), record);
}

/* 由关卡号构造一个全新局面（布局由种子决定，进度清零；与静态线 renderLevel 的重置语义一致） */
function createLevelState(level: number, runId: number): YibihuaState {
  const safeLevel = clampLevel(level);
  const levelData = generateLevel(safeLevel);
  const record = loadLevelRecord(safeLevel);
  return {
    runId,
    level: safeLevel,
    levelData,
    currentNodeId: levelData.startNode,
    drawnEdges: [],
    path: [levelData.startNode],
    hintsUsed: 0,
    steps: 0,
    seconds: 0,
    solved: false,
    hintKey: "",
    showResult: false,
    resultStars: 0,
    recordStars: record ? record.stars : -1,
    showLevels: false,
    levelsUnlocked: 1,
    levelsStars: [],
  };
}

/* 进入游戏：开局落到最新解锁关（与静态线 init 一致，上限 50 关） */
function createInitialState(): YibihuaState {
  return createLevelState(Math.min(loadMaxUnlocked(), TOTAL_LEVELS), 0);
}

export function useYibihua() {
  const [state, setState] = useState<YibihuaState>(createInitialState);
  /* 玩法提示条：首次进入（无关闭记录）展示，关闭一次后不再自动出现，可由「?」按钮随时找回 */
  const [tipVisible, setTipVisible] = useState(() => getGameValue(SLUG, HOWTO_SEEN_FIELD, "") !== "1");

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((next: YibihuaState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  /* 每秒计时：开局 / 重开（runId 变化）时重启，过关即停（与静态线 startTimer / stopTimer 一致） */
  useEffect(() => {
    if (state.solved) return;
    const startedAt = Date.now();
    const timerId = setInterval(() => {
      commit({ ...stateRef.current, seconds: Math.floor((Date.now() - startedAt) / 1000) });
    }, 1000);
    return () => clearInterval(timerId);
  }, [commit, state.runId, state.solved]);

  /* 卸载时清理未触发的提示定时器，避免定时器泄漏后越权 setState */
  useEffect(() => clearHintTimer, [clearHintTimer]);

  /* 过关结算：算星 → 更优才写成绩 → 解锁下一关 → 弹结算（顺序与静态线 handleSolved 一致） */
  const finishSolve = useCallback(
    (finalState: YibihuaState) => {
      const stars = calculateStars(finalState.levelData.totalEdges, finalState.steps, finalState.hintsUsed);
      const prev = loadLevelRecord(finalState.level);
      const shouldSave = !prev || stars > prev.stars || (stars === prev.stars && finalState.steps < prev.steps);
      let recordStars = finalState.recordStars;
      if (shouldSave) {
        saveLevelRecord(finalState.level, {
          stars,
          steps: finalState.steps,
          hints: finalState.hintsUsed,
          seconds: finalState.seconds,
        });
        recordStars = stars;
      }
      if (finalState.level < TOTAL_LEVELS) {
        saveMaxUnlocked(finalState.level + 1);
      }
      commit({ ...finalState, recordStars, showResult: true, resultStars: stars });
    },
    [commit],
  );

  /* 点击节点画线：只接受与笔尖相邻且未画过的边，无效点击静默忽略（与静态线 handleNodeClick 一致） */
  const drawTo = useCallback(
    (nodeId: number) => {
      const current = stateRef.current;
      if (current.solved) return;
      if (nodeId === current.currentNodeId) return;
      const drawn = new Set(current.drawnEdges);
      const key = edgeKey(current.currentNodeId, nodeId);
      const valid = current.levelData.edges.some((edge) => edge.key === key && !drawn.has(key));
      if (!valid) return;

      const next: YibihuaState = {
        ...current,
        drawnEdges: [...current.drawnEdges, key],
        path: [...current.path, nodeId],
        currentNodeId: nodeId,
        steps: current.steps + 1,
        /* 画线即清提示高亮（静态线每次重算棋盘样式都会摘掉 is-hint） */
        hintKey: "",
        solved: current.drawnEdges.length + 1 === current.levelData.totalEdges,
      };
      commit(next);
      if (next.solved) finishSolve(next);
    },
    [commit, finishSolve],
  );

  /* 撤销一步：弹出最后一条边与节点回退笔尖（与静态线 handleUndo 一致，起点不可撤） */
  const undo = useCallback(() => {
    const current = stateRef.current;
    if (current.solved) return;
    if (current.path.length <= 1) return;
    commit({
      ...current,
      drawnEdges: current.drawnEdges.slice(0, -1),
      path: current.path.slice(0, -1),
      currentNodeId: current.path[current.path.length - 2],
      /* 撤销同样清提示高亮（静态线 updateBoardVisuals 行为） */
      hintKey: "",
    });
  }, [commit]);

  /* 提示：优先沿参考欧拉路径找「从笔尖出发的下一条未画边」，找不到再退而取笔尖相邻的任一未画边；
     找到才计一次提示并高亮 1500ms（与静态线 handleHint 一致，找不到不计数） */
  const hint = useCallback(() => {
    const current = stateRef.current;
    if (current.solved) return;
    const drawn = new Set(current.drawnEdges);
    let nextKey = "";
    const eulerPath = current.levelData.eulerPath;
    for (let i = 0; i < eulerPath.length - 1; i += 1) {
      const k = edgeKey(eulerPath[i], eulerPath[i + 1]);
      if (eulerPath[i] === current.currentNodeId && !drawn.has(k)) {
        nextKey = k;
        break;
      }
    }
    if (!nextKey) {
      const fallback = current.levelData.edges.find(
        (edge) => !drawn.has(edge.key) && (edge.from === current.currentNodeId || edge.to === current.currentNodeId),
      );
      if (!fallback) return;
      nextKey = fallback.key;
    }

    clearHintTimer();
    hintTimerRef.current = setTimeout(() => {
      hintTimerRef.current = null;
      commit({ ...stateRef.current, hintKey: "" });
    }, HINT_DURATION_MS);
    commit({ ...current, hintKey: nextKey, hintsUsed: current.hintsUsed + 1 });
  }, [clearHintTimer, commit]);

  /* 进入某一关：重建局面并重启计时；同时取消未决的提示定时器 */
  const startLevel = useCallback(
    (level: number) => {
      clearHintTimer();
      commit(createLevelState(level, stateRef.current.runId + 1));
    },
    [clearHintTimer, commit],
  );

  /* 重置本关：同关重新开局（与静态线 handleReset 一致，计时归零重启） */
  const resetLevel = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  /* 下一关：50 关封顶，越界忽略（静态线的下一关按钮在此场景本身禁用） */
  const nextLevel = useCallback(() => {
    const current = stateRef.current;
    if (current.level >= TOTAL_LEVELS) return;
    startLevel(current.level + 1);
  }, [startLevel]);

  /* 再玩一次：同关重开并收起结算弹窗 */
  const replayLevel = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  /* 打开关卡选择弹窗：打开瞬间快照解锁进度与各关星级（与静态线 showLevelsModal 的即时读取一致） */
  const openLevels = useCallback(() => {
    const unlocked = loadMaxUnlocked();
    const stars: number[] = [];
    for (let lv = 1; lv <= TOTAL_LEVELS; lv += 1) {
      const record = loadLevelRecord(lv);
      stars.push(record ? record.stars : 0);
    }
    commit({ ...stateRef.current, levelsUnlocked: unlocked, levelsStars: stars, showLevels: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, showLevels: false });
  }, [commit]);

  /* 选关：锁定关一律忽略（静态线靠按钮禁用 + is-locked 双保险，此处显式校验） */
  const selectLevel = useCallback(
    (level: number) => {
      if (level < 1 || level > TOTAL_LEVELS) return;
      if (level > loadMaxUnlocked()) return;
      startLevel(level);
    },
    [startLevel],
  );

  /* 玩法提示条：关闭一次记入存档（与 game-tip.js 同键），之后不再自动出现 */
  const dismissTip = useCallback(() => {
    setGameValue(SLUG, HOWTO_SEEN_FIELD, "1");
    setTipVisible(false);
  }, []);

  /* 「?」按钮：随时重新展开玩法提示条（与静态线 game-tip.js 的帮助按钮一致） */
  const showTip = useCallback(() => {
    setTipVisible(true);
  }, []);

  return {
    state,
    tipVisible,
    drawTo,
    undo,
    hint,
    resetLevel,
    nextLevel,
    replayLevel,
    openLevels,
    closeLevels,
    selectLevel,
    showTip,
    dismissTip,
  };
}
