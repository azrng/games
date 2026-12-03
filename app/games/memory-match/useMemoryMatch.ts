/*
 * 记忆翻牌状态 Hook：关卡状态机 + 翻牌时序（配对失败延时翻回 / 过关延时结算，定时器统一可清理）+ 存档持久化。
 * 存档键与静态线 src/memory-match/script.js 完全一致（双线互通，一律走 @/lib/storage 裸键读写）：
 * - memory-match-unlocked-level：已解锁到第几关，纯数字字符串
 * - memory-match-tip-dismissed：玩法提示是否已关闭，'1' = 已关闭
 * - memory-match-stars-<level>：各关历史最高星级，纯数字字符串
 * - memory-match-best-<level>：各关历史最佳（最少翻牌次数），纯数字字符串，0 / 缺失 = 尚无记录
 * 值格式逐字对齐静态线：均为十进制数字字符串或 '1'，坏值解析兜底在 logic.ts。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  FLIP_BACK_DELAY,
  WIN_DELAY,
  type MemoryCard,
  buildDeck,
  clampLevel,
  evaluatePair,
  levelConfig,
  levelCount,
  levelSeed,
  mergeBest,
  mergeStars,
  mergeUnlocked,
  parseBest,
  parseStars,
  parseUnlockedLevel,
  starRating,
  themeForLevel,
} from "./logic";

const UNLOCK_KEY = "memory-match-unlocked-level";
const TIP_KEY = "memory-match-tip-dismissed";
const STAR_KEY_PREFIX = "memory-match-stars-";
const BEST_KEY_PREFIX = "memory-match-best-";

/* 游戏阶段：playing 正常翻牌中；won 已全部配对、结算弹窗展示中 */
export type MemoryPhase = "playing" | "won";

interface MemoryState {
  level: number;
  deck: MemoryCard[];
  /* revealed：正面是否朝上（配对成功的保持朝上）；matched：是否已配对锁定 */
  revealed: boolean[];
  matched: boolean[];
  /* 当前翻开等待第二张的卡下标，-1 = 无 */
  firstIndex: number;
  matchedCount: number;
  flips: number;
  /* 时序锁定：失败翻回 / 过关结算等待期间禁止点击 */
  locked: boolean;
  phase: MemoryPhase;
  /* 结算数据（phase=won 时有效） */
  resultStars: number;
  resultBest: number;
  /* 当前关卡历史最佳（0 = 尚无记录） */
  best: number;
}

function starKey(level: number): string {
  return STAR_KEY_PREFIX + clampLevel(level);
}

function bestKey(level: number): string {
  return BEST_KEY_PREFIX + clampLevel(level);
}

function loadUnlockedLevel(): number {
  return parseUnlockedLevel(safeGet(UNLOCK_KEY));
}

/* 解锁进度只增不减 */
function saveUnlockedLevel(level: number): void {
  const current = loadUnlockedLevel();
  const next = mergeUnlocked(current, level);
  if (next > current) safeSet(UNLOCK_KEY, String(next));
}

function loadStars(level: number): number {
  return parseStars(safeGet(starKey(level)));
}

/* 星级保留历史最大值 */
function saveStars(level: number, stars: number): number {
  const next = mergeStars(loadStars(level), stars);
  safeSet(starKey(level), String(next));
  return next;
}

function loadBest(level: number): number {
  return parseBest(safeGet(bestKey(level)));
}

/* 最佳成绩保留历史最少翻牌次数，返回写入后的值 */
function saveBest(level: number, flips: number): number {
  const next = mergeBest(loadBest(level), flips);
  safeSet(bestKey(level), String(next));
  return next;
}

/* 构造一个全新关卡状态（与静态线 startLevel 语义一致：同种子同牌阵，进度清零） */
function createLevelState(level: number): MemoryState {
  const safe = clampLevel(level);
  const config = levelConfig(safe);
  const theme = themeForLevel(safe);
  const deck = buildDeck(theme.key, config.pairs, levelSeed(safe));
  return {
    level: safe,
    deck,
    revealed: new Array<boolean>(deck.length).fill(false),
    matched: new Array<boolean>(deck.length).fill(false),
    firstIndex: -1,
    matchedCount: 0,
    flips: 0,
    locked: false,
    phase: "playing",
    resultStars: 0,
    resultBest: 0,
    best: loadBest(safe),
  };
}

/* 进入游戏：优先落到最新解锁关（与静态线一致） */
function createInitialState(): MemoryState {
  return createLevelState(loadUnlockedLevel());
}

export function useMemoryMatch() {
  const [state, setState] = useState<MemoryState>(createInitialState);
  /* 玩法提示条：首次进入（无关闭记录）展示，关闭一次后不再出现 */
  const [tipVisible, setTipVisible] = useState(() => safeGet(TIP_KEY) !== "1");
  /* 关卡选择弹窗：打开瞬间快照解锁进度与各关星级（与静态线打开时读取一致） */
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerUnlocked, setPickerUnlocked] = useState(1);
  const [pickerStars, setPickerStars] = useState<number[]>([]);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  /* 失败翻回 / 过关结算共用一个定时器槽（两条时序互斥，与静态线同一变量一致） */
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimer, [clearTimer]);

  const startLevel = useCallback(
    (level: number) => {
      clearTimer();
      const next = createLevelState(level);
      stateRef.current = next;
      setState(next);
      setPickerOpen(false);
    },
    [clearTimer],
  );

  /* 全部配对后的结算：算星级 → 落盘最佳 / 星级 / 解锁进度 → 弹窗（顺序与静态线一致） */
  const finishLevel = useCallback(() => {
    timerRef.current = null;
    const current = stateRef.current;
    const config = levelConfig(current.level);
    const stars = starRating(current.flips, config.pairs);
    const best = saveBest(current.level, current.flips);
    saveStars(current.level, stars);
    saveUnlockedLevel(current.level + 1);
    const next: MemoryState = { ...current, phase: "won", resultStars: stars, resultBest: best, best };
    stateRef.current = next;
    setState(next);
  }, []);

  /*
   * 点卡主流程：已翻开 / 已配对 / 锁定中一律忽略；
   * 第二张翻开即计 1 次翻牌，配对成功保持正面，失败约 800ms 后翻回。
   */
  const flipCard = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked || current.phase !== "playing") return;
      if (index < 0 || index >= current.deck.length) return;
      if (current.revealed[index]) return;

      const revealed = current.revealed.slice();
      revealed[index] = true;

      /* 第一张：仅记录待配对下标 */
      if (current.firstIndex < 0) {
        const first: MemoryState = { ...current, revealed, firstIndex: index };
        stateRef.current = first;
        setState(first);
        return;
      }

      const firstIndex = current.firstIndex;
      const flips = current.flips + 1;
      const totalPairs = current.deck.length / 2;

      if (evaluatePair(current.deck[firstIndex], current.deck[index])) {
        const matched = current.matched.slice();
        matched[firstIndex] = true;
        matched[index] = true;
        const matchedCount = current.matchedCount + 1;
        const allMatched = matchedCount === totalPairs;
        const settled: MemoryState = {
          ...current,
          revealed,
          matched,
          matchedCount,
          flips,
          firstIndex: -1,
          locked: allMatched,
        };
        stateRef.current = settled;
        setState(settled);
        if (allMatched) {
          /* 与静态线一致：锁定时序，等弹跳动画播完再弹结算 */
          timerRef.current = setTimeout(finishLevel, WIN_DELAY);
        }
        return;
      }

      /* 配对失败：锁定点击，约 800ms 后翻回 */
      const miss: MemoryState = { ...current, revealed, flips, firstIndex: -1, locked: true };
      stateRef.current = miss;
      setState(miss);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        const before = stateRef.current;
        const restored = before.revealed.slice();
        restored[firstIndex] = false;
        restored[index] = false;
        const recovered: MemoryState = { ...before, revealed: restored, locked: false };
        stateRef.current = recovered;
        setState(recovered);
      }, FLIP_BACK_DELAY);
    },
    [finishLevel],
  );

  /* 打开关卡选择：快照最新解锁进度与各关星级 */
  const openLevelPicker = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= levelCount(); level += 1) {
      stars.push(loadStars(level));
    }
    setPickerUnlocked(unlocked);
    setPickerStars(stars);
    setPickerOpen(true);
  }, []);

  const closeLevelPicker = useCallback(() => {
    setPickerOpen(false);
  }, []);

  /* 玩法提示条：关闭一次记入存档，之后不再出现 */
  const dismissTip = useCallback(() => {
    safeSet(TIP_KEY, "1");
    setTipVisible(false);
  }, []);

  return {
    state,
    tipVisible,
    pickerOpen,
    pickerUnlocked,
    pickerStars,
    flipCard,
    startLevel,
    openLevelPicker,
    closeLevelPicker,
    dismissTip,
  };
}
