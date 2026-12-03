/*
 * 24 点状态 Hook：选卡/合成/撤销/跳过的状态机 + 计时器 + 连击与最快纪录持久化。
 * 存档键与静态线逐字一致（script.js bestTimeKey/streakKey 拼接，裸键双线互通）：
 * - math24-best-time-<tier>：最快秒数，原始字符串存 String(seconds)、parseFloat 读回
 * - math24-streak-<tier>：JSON { last, best }
 * 计时口径与静态线一致：点第一张卡才起表、100ms 刷新、答对或跳过停表；
 * 计时器与抖动动画句柄在卸载/替换时全部清理，不跨页面泄漏。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeGetJSON, safeSet, safeSetJSON } from "@/lib/storage";
import {
  type Card,
  type Frac,
  type OpName,
  type Solution,
  type Tier,
  TARGET,
  bestTimeKey,
  fEq,
  findOperation,
  generatePuzzle,
  sameCards,
  solve24,
  streakKey,
  toCards,
} from "./logic";

export interface Streak {
  last: number;
  best: number;
}

export type BannerTone = "success" | "wrong";

export interface Banner {
  text: string;
  tone: BannerTone;
}

export interface SolutionsPanel {
  title: string;
  items: Solution[];
}

export interface Math24State {
  tier: Tier;
  initialCards: Frac[];
  cards: Card[];
  selectedIndex: number;
  pendingOp: OpName | null;
  undoStack: Card[][];
  finished: boolean;
  /* 计时秒数；答对后固化为落档的整位秒数（与静态线 timerText 口径一致） */
  elapsed: number;
  streakLast: number;
  streakBest: number;
  bestTime: number | null;
  banner: Banner | null;
  /* 正在播放抖动动画的卡下标（除零提示） */
  shakeIndex: number | null;
  /* 解法弹窗数据（null = 关闭） */
  solutions: SolutionsPanel | null;
  tierModalOpen: boolean;
}

/* ---------- 存档读写：口径与静态线 readBestTime/writeBestTime/readStreak/writeStreak 一致 ---------- */

function readBestTime(tier: Tier): number | null {
  const parsed = Number.parseFloat(safeGet(bestTimeKey(tier)) ?? "");
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** 只在更快时写入，返回是否刷新纪录（与静态线 writeBestTime 一致） */
function writeBestTime(tier: Tier, seconds: number): boolean {
  const current = readBestTime(tier);
  if (current !== null && current <= seconds) return false;
  safeSet(bestTimeKey(tier), String(seconds));
  return true;
}

function readStreak(tier: Tier): Streak {
  const raw = safeGetJSON<Partial<Streak>>(streakKey(tier));
  if (!raw) return { last: 0, best: 0 };
  const valid = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
  return { last: valid(raw.last), best: valid(raw.best) };
}

function writeStreak(tier: Tier, streak: Streak): void {
  safeSetJSON(streakKey(tier), streak);
}

/* ---------- 初始与换题状态 ---------- */

function createScoreboard(tier: Tier): Pick<Math24State, "streakLast" | "streakBest" | "bestTime"> {
  const streak = readStreak(tier);
  return { streakLast: streak.last, streakBest: streak.best, bestTime: readBestTime(tier) };
}

/** 生成下一题状态：相邻两题不重复（撞同牌组时重抽一次，概率极低且不会死循环） */
function freshPuzzleState(tier: Tier, previousInitial: Frac[], tierModalOpen: boolean): Math24State {
  let puzzle = generatePuzzle(tier);
  if (sameCards(puzzle.cards, previousInitial)) {
    puzzle = generatePuzzle(tier);
  }
  return {
    tier,
    initialCards: puzzle.cards,
    cards: toCards(puzzle.cards),
    selectedIndex: -1,
    pendingOp: null,
    undoStack: [],
    finished: false,
    elapsed: 0,
    ...createScoreboard(tier),
    banner: null,
    shakeIndex: null,
    solutions: null,
    tierModalOpen,
  };
}

/* 默认进阶档开局（与静态线 state.tier = 'normal' 一致），记分板从存档读回 */
function createInitialState(): Math24State {
  return freshPuzzleState("normal", [], false);
}

export function useMath24() {
  const [state, setState] = useState<Math24State>(createInitialState);
  /* ref 保存最新状态，供定时器与事件回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setPartial = useCallback((partial: Partial<Math24State>) => {
    const next = { ...stateRef.current, ...partial };
    stateRef.current = next;
    setState(next);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /* 已在计时或已答对时不重复起表；起点回补已累计时长（与静态线 startTimer 一致） */
  const startTimer = useCallback(() => {
    if (timerRef.current !== null || stateRef.current.finished) return;
    const startedAt = Date.now() - stateRef.current.elapsed * 1000;
    timerRef.current = setInterval(() => {
      setPartial({ elapsed: (Date.now() - startedAt) / 1000 });
    }, 100);
  }, [setPartial]);

  const clearShake = useCallback(() => {
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

  /* 除零抖动：320ms 后自动移除（与静态线 is-shake 时长一致） */
  const shakeCard = useCallback(
    (index: number) => {
      clearShake();
      setPartial({ shakeIndex: index });
      shakeTimerRef.current = setTimeout(() => {
        shakeTimerRef.current = null;
        setPartial({ shakeIndex: null });
      }, 320);
    },
    [clearShake, setPartial],
  );

  /* 卸载时清理计时器与抖动动画句柄 */
  useEffect(() => {
    return () => {
      stopTimer();
      clearShake();
    };
  }, [clearShake, stopTimer]);

  /* 答对：连击 +1、停表、最快纪录按档入档（口径与静态线 finishSuccess 一致） */
  const finishSuccess = useCallback(
    (patch: Partial<Math24State>) => {
      const current = stateRef.current;
      stopTimer();
      const streak = readStreak(current.tier);
      const last = streak.last + 1;
      const best = Math.max(streak.best, last);
      writeStreak(current.tier, { last, best });
      const seconds = Math.max(0.1, Math.round(current.elapsed * 10) / 10);
      const isRecord = writeBestTime(current.tier, seconds);
      setPartial({
        ...patch,
        finished: true,
        elapsed: seconds,
        streakLast: last,
        streakBest: best,
        bestTime: readBestTime(current.tier),
        banner: { text: (isRecord ? "新纪录！" : "") + "算出 24！连击 " + last, tone: "success" },
      });
    },
    [setPartial, stopTimer],
  );

  /** 合成：新卡落在先点的位置，后点的卡移除；除零抖动提示 */
  const mergeCards = useCallback(
    (firstIndex: number, secondIndex: number, operationName: OpName) => {
      const current = stateRef.current;
      const operation = findOperation(operationName);
      const first = current.cards[firstIndex];
      const second = current.cards[secondIndex];
      if (!operation || !first || !second) return;
      const value = operation.apply(first.value, second.value);
      if (!value) {
        shakeCard(secondIndex);
        setPartial({ banner: { text: "不能除以 0", tone: "wrong" } });
        return;
      }
      clearShake();
      const undoSnapshot: Card[] = current.cards.map((card) => ({ value: card.value, expr: card.expr }));
      const expr = "(" + first.expr + operation.symbol + second.expr + ")";
      const cards = current.cards
        .map((card, index) => (index === firstIndex ? { value, expr } : card))
        .filter((_, index) => index !== secondIndex);
      const patch: Partial<Math24State> = {
        cards,
        undoStack: [...current.undoStack, undoSnapshot],
        selectedIndex: -1,
        pendingOp: null,
        shakeIndex: null,
        banner: null,
      };
      if (cards.length === 1) {
        if (fEq(cards[0].value, TARGET)) {
          finishSuccess(patch);
          return;
        }
        patch.banner = { text: "结果不等于 24，可撤销重试", tone: "wrong" };
      }
      setPartial(patch);
    },
    [clearShake, finishSuccess, setPartial, shakeCard],
  );

  /**
   * 点卡：未选运算符时为选中/换选；已选运算符时作为第二个数触发合成；
   * 再点自己一律视为取消选中。若放行到合成（A∘A），合并结果写入该下标后
   * 又被同下标 splice 删除，牌面会凭空少一张（与静态线同款防护）。
   */
  const selectCard = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.finished) return;
      startTimer();
      if (current.selectedIndex === -1 || current.pendingOp === null) {
        clearShake(); // 静态线重建卡面时抖动随之消失，这里同步清掉
        setPartial({ selectedIndex: current.selectedIndex === index ? -1 : index, pendingOp: null, shakeIndex: null });
        return;
      }
      if (index === current.selectedIndex) {
        clearShake();
        setPartial({ selectedIndex: -1, pendingOp: null, shakeIndex: null });
        return;
      }
      mergeCards(current.selectedIndex, index, current.pendingOp);
    },
    [clearShake, mergeCards, setPartial, startTimer],
  );

  const chooseOp = useCallback(
    (operationName: OpName) => {
      const current = stateRef.current;
      if (current.finished || current.selectedIndex === -1) return;
      setPartial({ pendingOp: current.pendingOp === operationName ? null : operationName });
    },
    [setPartial],
  );

  const undo = useCallback(() => {
    const current = stateRef.current;
    if (current.finished || current.undoStack.length === 0) return;
    clearShake();
    const undoStack = [...current.undoStack];
    const cards = undoStack.pop();
    if (!cards) return;
    setPartial({ cards, undoStack, selectedIndex: -1, pendingOp: null, banner: null, shakeIndex: null });
  }, [clearShake, setPartial]);

  /** 重置：仅还原本题牌面，计时与连击不受影响（与静态线一致，答对后无效） */
  const reset = useCallback(() => {
    const current = stateRef.current;
    if (current.finished) return;
    clearShake();
    setPartial({
      cards: toCards(current.initialCards),
      selectedIndex: -1,
      pendingOp: null,
      undoStack: [],
      banner: null,
      shakeIndex: null,
    });
  }, [clearShake, setPartial]);

  /** 打开解法弹窗：最多展示 8 条（与静态线 slice(0, 8) 一致） */
  const openSolutions = useCallback(
    (cards: Frac[], title: string) => {
      setPartial({ solutions: { title, items: solve24(cards).slice(0, 8) } });
    },
    [setPartial],
  );

  /** 跳过：连击清零并展示被跳过题的解法；先载入下一题再把解法弹窗盖在上面 */
  const skip = useCallback(() => {
    const current = stateRef.current;
    /* 已算出 24 后误点跳过：不清连击也不换题，仅展示本题解法 */
    if (current.finished) {
      openSolutions(current.initialCards, "本题解法");
      return;
    }
    stopTimer();
    const streak = readStreak(current.tier);
    writeStreak(current.tier, { last: 0, best: streak.best });
    const skippedCards = current.initialCards;
    setPartial({
      ...freshPuzzleState(current.tier, skippedCards, current.tierModalOpen),
      solutions: { title: "上一题解法", items: solve24(skippedCards).slice(0, 8) },
    });
  }, [openSolutions, setPartial, stopTimer]);

  const nextPuzzle = useCallback(() => {
    const current = stateRef.current;
    stopTimer();
    setPartial(freshPuzzleState(current.tier, current.initialCards, current.tierModalOpen));
  }, [setPartial, stopTimer]);

  /** 切换难度：换题并关闭难度弹窗，记分板按新档重读（静态线不校验提示，仅无效值忽略） */
  const switchTier = useCallback(
    (tier: Tier) => {
      const current = stateRef.current;
      stopTimer();
      setPartial(freshPuzzleState(tier, current.initialCards, false));
    },
    [setPartial, stopTimer],
  );

  const openTierModal = useCallback(() => setPartial({ tierModalOpen: true }), [setPartial]);
  const closeTierModal = useCallback(() => setPartial({ tierModalOpen: false }), [setPartial]);

  /* PC 键盘增强：数字序号选卡、加减乘除选运算符、退格撤销；弹窗打开时忽略（与静态线一致） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = stateRef.current;
      if (current.solutions !== null || current.tierModalOpen) return;
      const opByName: Record<string, OpName> = { "+": "add", "-": "sub", "*": "mul", "/": "div" };
      if (event.key >= "1" && event.key <= "4") {
        const index = Number.parseInt(event.key, 10) - 1;
        if (index < current.cards.length) selectCard(index);
      } else if (opByName[event.key]) {
        chooseOp(opByName[event.key]);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chooseOp, selectCard, undo]);

  return {
    state,
    selectCard,
    chooseOp,
    undo,
    reset,
    skip,
    nextPuzzle,
    switchTier,
    openTierModal,
    closeTierModal,
  };
}
