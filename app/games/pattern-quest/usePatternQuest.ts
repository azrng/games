/*
 * 图案找规律状态 Hook：题目推进状态机 + 答对 / 答错交互 + 过关结算与解锁存档持久化。
 * 存档键与静态线 src/pattern-quest/script.js 完全一致（双线互通，裸键直存，无 app_ 前缀）：
 *   pattern-quest-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减，上限 12）
 *   pattern-quest-stars-<关卡号>   该关历史最高星级（0-3 十进制字符串，只增不减）
 * 时序沿用静态线口径：答对后锁定全部备选 950ms 再进下一题；答错的备选保持禁用、
 * 可继续换一张重试（首答标记被清除，不再计入星级）；6 题答完即按首答答对数结算星级
 * 并解锁下一关（最后一关通关不再展示「下一关」按钮）。
 * 进入游戏直接落到最新解锁关（静态线 startLevel(loadUnlockedLevel()) 同款，无当前关存档键）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  PUZZLES_PER_LEVEL,
  TOTAL_LEVELS,
  UNLOCK_KEY,
  STARS_KEY_PREFIX,
  type Puzzle,
  clampLevel,
  generatePuzzle,
  parseStarsValue,
  parseUnlockedLevel,
  puzzleSeed,
  starRating,
  tilesEqual,
} from "./logic";

/* 答对后延时进入下一题（毫秒），与静态线 setTimeout(advanceQuestion, 950) 一致 */
const ADVANCE_DELAY_MS = 950;
/* 每题开局的引导文案（与静态线 renderPuzzle 的 setFeedback 逐字一致） */
const OPENING_FEEDBACK = "想一想，「?」处应该放哪一张？";

/* 反馈语气：good 答对 / bad 答错 / 空为中性引导 */
type FeedbackTone = "" | "good" | "bad";

interface PatternQuestState {
  level: number;
  questionIndex: number;
  /* 首答答对题数（决定星级） */
  correct: number;
  /* 当前题目（种子确定性生成） */
  puzzle: Puzzle;
  /* 本题是否尚未作答（首答答对才计入星级） */
  firstTry: boolean;
  /* 答对后锁定全部备选，等待进下一题 */
  locked: boolean;
  /* 答对选中的备选下标（-1 = 无），用于点亮 ✅ 徽标 */
  correctIndex: number;
  /* 本题答错点过的备选下标集合（保持禁用 + 抖动样式，可换其他卡重试） */
  wrongIndexes: number[];
  feedbackText: string;
  feedbackTone: FeedbackTone;
  /* 题面序号：换题 / 重开自增，驱动序列卡入场动画重放 */
  serial: number;
  showWin: boolean;
  showLevels: boolean;
  /* 结算星级（showWin 时有效） */
  resultStars: number;
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照 */
  pickerUnlocked: number;
  pickerStars: number[];
}

function starsKey(level: number): string {
  return STARS_KEY_PREFIX + clampLevel(level);
}

function loadUnlockedLevel(): number {
  return parseUnlockedLevel(safeGet(UNLOCK_KEY));
}

/* 解锁进度只增不减：越界收敛后再比较，已解锁更高关时不回写 */
function saveUnlockedLevel(level: number): void {
  const next = clampLevel(level);
  if (next > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(next));
  }
}

function loadStars(level: number): number {
  return parseStarsValue(safeGet(starsKey(level)));
}

/* 星级保留历史最大值（与静态线 saveStars 一致：取 max 后落盘） */
function saveStars(level: number, stars: number): void {
  const safe = Math.min(Math.max(Math.floor(stars) || 0, 0), 3);
  safeSet(starsKey(level), String(Math.max(loadStars(level), safe)));
}

/* 构造一个全新关卡状态（与静态线 startLevel 语义一致：进度清零、从第 1 题开始、弹窗全关） */
function createLevelState(level: number): PatternQuestState {
  const safeLevel = clampLevel(level);
  return {
    level: safeLevel,
    questionIndex: 0,
    correct: 0,
    puzzle: generatePuzzle(safeLevel, puzzleSeed(safeLevel, 0)),
    firstTry: true,
    locked: false,
    correctIndex: -1,
    wrongIndexes: [],
    feedbackText: OPENING_FEEDBACK,
    feedbackTone: "",
    serial: 0,
    showWin: false,
    showLevels: false,
    resultStars: 0,
    pickerUnlocked: 1,
    pickerStars: [],
  };
}

/* 进入游戏：优先落到最新解锁关，无存档则从第 1 关开始（与静态线启动行为一致） */
function createInitialState(): PatternQuestState {
  return createLevelState(loadUnlockedLevel());
}

export function usePatternQuest() {
  const [state, setState] = useState<PatternQuestState>(createInitialState);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的进题时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: PatternQuestState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 进入下一题；本题是第 6 题时转为过关结算（与静态线 advanceQuestion → showWinModal 一致） */
  const advanceQuestion = useCallback(() => {
    advanceTimerRef.current = null;
    const current = stateRef.current;
    if (current.questionIndex + 1 >= PUZZLES_PER_LEVEL) {
      const stars = starRating(current.correct, PUZZLES_PER_LEVEL);
      saveStars(current.level, stars);
      saveUnlockedLevel(current.level + 1);
      commit({ ...current, resultStars: stars, showWin: true });
      return;
    }
    const nextIndex = current.questionIndex + 1;
    commit({
      ...current,
      questionIndex: nextIndex,
      puzzle: generatePuzzle(current.level, puzzleSeed(current.level, nextIndex)),
      firstTry: true,
      locked: false,
      correctIndex: -1,
      wrongIndexes: [],
      feedbackText: OPENING_FEEDBACK,
      feedbackTone: "",
      serial: current.serial + 1,
    });
  }, [commit]);

  /* 点选备选卡：答对锁定并揭示「?」卡、延时进题；答错禁用该卡、可换一张重试 */
  const pickOption = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      /* 坏输入兜底：静态线靠事件绑定保证下标合法，React 线在此显式校验 */
      const tile = current.puzzle.options[index];
      if (!tile) return;
      if (tilesEqual(tile, current.puzzle.answer)) {
        const wasFirst = current.firstTry;
        commit({
          ...current,
          firstTry: false,
          correct: wasFirst ? current.correct + 1 : current.correct,
          locked: true,
          correctIndex: index,
          feedbackText: wasFirst ? "答对啦，一次就找对了！" : "答对啦！",
          feedbackTone: "good",
        });
        if (advanceTimerRef.current !== null) clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = setTimeout(advanceQuestion, ADVANCE_DELAY_MS);
        return;
      }
      commit({
        ...current,
        firstTry: false,
        wrongIndexes: [...current.wrongIndexes, index],
        feedbackText: "不对哦，再想想其他卡片～",
        feedbackTone: "bad",
      });
    },
    [advanceQuestion, commit],
  );

  /* 进入某一关：重建状态并关闭全部弹窗，同时取消未决的进题定时器 */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      commit({ ...createLevelState(level), serial: stateRef.current.serial + 1 });
    },
    [clearTimers, commit],
  );

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  /* 打开关卡选择弹窗：解锁进度与各关星级以存储为准即时快照（与静态线 renderLevelPicker 一致） */
  const openLevels = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= TOTAL_LEVELS; level += 1) {
      stars.push(loadStars(level));
    }
    commit({ ...stateRef.current, pickerUnlocked: unlocked, pickerStars: stars, showLevels: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, showLevels: false });
  }, [commit]);

  return { state, pickOption, restart, nextLevel, selectLevel, openLevels, closeLevels };
}
