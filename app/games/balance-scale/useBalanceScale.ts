/*
 * 天平称重状态 Hook：题目推进状态机 + 存档持久化 + 答题反馈 / 进题定时调度。
 * 存档键与静态线 src/balance-scale/script.js 完全一致（双线互通，裸键直存）：
 *   balance-scale-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减）
 *   balance-scale-stars-<关卡号>   该关历史最高星级（十进制字符串，缺省 0，只增不减）
 * 时序沿用静态线口径：答对后锁定选项 950ms 再进下一题；答错选项抖动 480ms 后可重选；
 * 4 题答完即按首答正确数结算星级并解锁下一关（最后一关通关不再展示“下一关”按钮）。
 * 进入游戏直接落到最新解锁关（静态线 startLevel(loadUnlockedLevel()) 同款，无当前关存档键）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  LEVEL_COUNT,
  QUESTIONS_PER_LEVEL,
  type BalanceQuestion,
  generateEquation,
  generateOptions,
  parseStars,
  parseUnlockedLevel,
  questionSeed,
  starRating,
} from "./logic";

const UNLOCK_KEY = "balance-scale-unlocked-level";
const STARS_KEY_PREFIX = "balance-scale-stars-";
/* 答对后延时进入下一题（毫秒） */
const ADVANCE_DELAY_MS = 950;
/* 答错选项抖动提示时长（毫秒） */
const WRONG_FLASH_MS = 480;

interface BalanceScaleState {
  level: number;
  questionIndex: number;
  /* 当前题目（含等式组与答案），由种子确定性生成 */
  question: BalanceQuestion;
  options: number[];
  firstTryCorrect: number;
  /* 本题是否已作答过至少一次（首答正确才计入星级） */
  attempted: boolean;
  /* 本题是否已答对（答对后锁定选项等待进题） */
  answered: boolean;
  /* 正在抖动提示的错误选项值（null = 无） */
  wrongValue: number | null;
  feedbackText: string;
  feedbackSuccess: boolean;
  /* 答对动效播放序号（0 = 未播放；用作 remount key 重放动画） */
  burstKey: number;
  /* 题面序号：每换一题 / 重开都自增，驱动天平装载动画重放 */
  serial: number;
  showWin: boolean;
  showLevels: boolean;
  resultStars: number;
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照 */
  pickerUnlocked: number;
  pickerStars: number[];
}

function loadUnlockedLevel(): number {
  return parseUnlockedLevel(safeGet(UNLOCK_KEY));
}

/* 解锁进度只增不减 */
function saveUnlockedLevel(level: number): void {
  const current = loadUnlockedLevel();
  if (level > current) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

function loadStars(level: number): number {
  return parseStars(safeGet(`${STARS_KEY_PREFIX}${level}`));
}

/* 星级保留历史最大值 */
function saveStars(level: number, stars: number): void {
  if (stars > loadStars(level)) {
    safeSet(`${STARS_KEY_PREFIX}${level}`, String(stars));
  }
}

/* 由关卡号 + 题号生成一道题（种子确定性，同关同题完全可复现） */
function buildQuestion(level: number, questionIndex: number): { question: BalanceQuestion; options: number[] } {
  const seed = questionSeed(level, questionIndex);
  const question = generateEquation(level, seed);
  return { question, options: generateOptions(question.answer, seed) };
}

/* 构造一个全新关卡状态（与静态线 startLevel 语义一致：进度清零、从第 1 题开始、弹窗全关） */
function createLevelState(level: number): BalanceScaleState {
  const safeLevel = Math.min(Math.max(1, level), LEVEL_COUNT);
  const first = buildQuestion(safeLevel, 0);
  return {
    level: safeLevel,
    questionIndex: 0,
    question: first.question,
    options: first.options,
    firstTryCorrect: 0,
    attempted: false,
    answered: false,
    wrongValue: null,
    feedbackText: "",
    feedbackSuccess: false,
    burstKey: 0,
    serial: 0,
    showWin: false,
    showLevels: false,
    resultStars: 0,
    pickerUnlocked: 1,
    pickerStars: [],
  };
}

/* 进入游戏：直接落到最新解锁关（与静态线启动行为一致） */
function createInitialState(): BalanceScaleState {
  return createLevelState(loadUnlockedLevel());
}

export function useBalanceScale() {
  const [state, setState] = useState<BalanceScaleState>(createInitialState);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (wrongTimerRef.current !== null) {
      clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: BalanceScaleState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 过关结算：算星级 → 落盘星级 / 解锁进度 → 弹窗（顺序与静态线 finishLevel 一致） */
  const finishLevel = useCallback(() => {
    advanceTimerRef.current = null;
    const current = stateRef.current;
    const stars = starRating(current.firstTryCorrect, QUESTIONS_PER_LEVEL);
    saveStars(current.level, stars);
    saveUnlockedLevel(Math.min(current.level + 1, LEVEL_COUNT));
    commit({ ...current, resultStars: stars, showWin: true });
  }, [commit]);

  /* 进入下一题；本题是第 4 题时转为过关结算（与静态线 showNextQuestion 一致） */
  const showNextQuestion = useCallback(() => {
    advanceTimerRef.current = null;
    const current = stateRef.current;
    const nextIndex = current.questionIndex + 1;
    if (nextIndex >= QUESTIONS_PER_LEVEL) {
      finishLevel();
      return;
    }
    const built = buildQuestion(current.level, nextIndex);
    commit({
      ...current,
      questionIndex: nextIndex,
      question: built.question,
      options: built.options,
      attempted: false,
      answered: false,
      wrongValue: null,
      feedbackText: "",
      feedbackSuccess: false,
      serial: current.serial + 1,
    });
  }, [commit, finishLevel]);

  /* 统一结算：首次作答结果计入星级；答错可重选，答对后锁定选项并延时进下一题 */
  const settleAnswer = useCallback(
    (correct: boolean) => {
      const current = stateRef.current;
      if (current.answered) return;
      let { attempted, firstTryCorrect } = current;
      if (!attempted) {
        attempted = true;
        if (correct) firstTryCorrect += 1;
      }
      if (!correct) {
        commit({
          ...current,
          attempted,
          firstTryCorrect,
          feedbackText: "再试一次，你可以的！",
          feedbackSuccess: false,
        });
        return;
      }
      commit({
        ...current,
        attempted,
        firstTryCorrect,
        answered: true,
        feedbackText: "答对啦，真棒！",
        feedbackSuccess: true,
        burstKey: current.burstKey + 1,
      });
      advanceTimerRef.current = setTimeout(showNextQuestion, ADVANCE_DELAY_MS);
    },
    [commit, showNextQuestion],
  );

  /* 点选答案：答错抖动 480ms 后可重选；答对锁定选项、播放答对动效并延时进题 */
  const pickOption = useCallback(
    (value: number) => {
      const current = stateRef.current;
      if (current.answered) return;
      const correct = value === current.question.answer;
      if (!correct) {
        if (wrongTimerRef.current !== null) clearTimeout(wrongTimerRef.current);
        commit({ ...current, wrongValue: value });
        wrongTimerRef.current = setTimeout(() => {
          wrongTimerRef.current = null;
          commit({ ...stateRef.current, wrongValue: null });
        }, WRONG_FLASH_MS);
      }
      settleAnswer(correct);
    },
    [commit, settleAnswer],
  );

  /* 进入某一关：重建状态并关闭全部弹窗，同时取消未决的进题 / 抖动定时器 */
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
    for (let level = 1; level <= LEVEL_COUNT; level += 1) {
      stars.push(loadStars(level));
    }
    commit({ ...stateRef.current, pickerUnlocked: unlocked, pickerStars: stars, showLevels: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, showLevels: false });
  }, [commit]);

  return { state, pickOption, restart, nextLevel, selectLevel, openLevels, closeLevels };
}
