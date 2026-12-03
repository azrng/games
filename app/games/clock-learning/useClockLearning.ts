/*
 * 时钟认知状态 Hook：出题推进状态机 + 拖拽/按钮拨针 + 判分与递进提示 + 过关结算与存档持久化。
 * 存档键与静态线 src/clock-learning/script.js 完全一致（双线互通，一律走 @/lib/storage 裸键读写）：
 * - clock-learning-unlocked-level：已解锁到第几关，纯数字字符串
 * - clock-learning-stars-<level>：各关历史最高星级，纯数字字符串
 * 值格式逐字对齐静态线：均为十进制数字字符串，坏值解析兜底在 logic.ts（语义与静态线一致）。
 * 时序沿用静态线口径：答对后延时 950ms 进下一题；答错红框 / 面板抖动展示 480ms；8 题答完落盘星级与解锁进度并弹结算。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  LEVEL_COUNT,
  QUESTIONS_PER_LEVEL,
  angleDiff,
  angleFromTime,
  formatTime,
  generateQuestion,
  parseStars,
  parseUnlockedLevel,
  questionSeed,
  starRating,
  validateDialAngles,
  wrap360,
  type ClockQuestion,
} from "./logic";

const UNLOCK_KEY = "clock-learning-unlocked-level";
const STARS_KEY_PREFIX = "clock-learning-stars-";
/* 答对后进入下一题的延时（毫秒） */
const NEXT_QUESTION_DELAY = 950;
/* 答错时选项红框 / 拨针面板抖动的展示时长（毫秒） */
const WRONG_FLASH_MS = 480;

/* 游戏阶段：playing 答题中；won 本关 8 题答完、结算弹窗展示中 */
export type ClockPhase = "playing" | "won";

interface ClockLearningState {
  level: number;
  questionIndex: number;
  question: ClockQuestion | null;
  firstTryCorrect: number;
  /* 本题是否已作答过（只有首答正确才计入星级） */
  attempted: boolean;
  /* 本题是否已答对（答对后锁定输入，等待进入下一题） */
  answered: boolean;
  wrongAttempts: number;
  /* 拨针模式下指针的原始角度（确认时按角度口径判分，拖拽容差真实生效） */
  dialHourAngle: number;
  dialMinuteAngle: number;
  feedbackText: string;
  feedbackSuccess: boolean;
  /* 答错闪红框的选项下标（-1 = 无） */
  wrongOptionIndex: number;
  /* 拨针面板答错抖动标记 */
  dialWrong: boolean;
  /* 答对动效播放计数：每次答对 +1，页面以它为 key 重挂载动效层实现重播 */
  burstTick: number;
  phase: ClockPhase;
  /* 结算星级（phase=won 时有效） */
  resultStars: number;
  levelModalOpen: boolean;
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照（与静态线打开时读取一致） */
  pickerUnlocked: number;
  pickerStars: number[];
}

function loadUnlockedLevel(): number {
  return parseUnlockedLevel(safeGet(UNLOCK_KEY));
}

/* 解锁进度只增不减 */
function saveUnlockedLevel(level: number): void {
  if (level > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

function loadStars(level: number): number {
  return parseStars(safeGet(STARS_KEY_PREFIX + level));
}

/* 星级保留历史最大值 */
function saveStars(level: number, stars: number): void {
  if (stars > loadStars(level)) {
    safeSet(STARS_KEY_PREFIX + level, String(stars));
  }
}

/* 由关卡与题号生成一题：题型由种子奇偶交替（每关认/拨各半）；
   拨针初始时刻把正确答案整体错开（时针 +1 小时、分针 +30 分钟），避免开局即命中 */
function withQuestion(state: ClockLearningState, level: number, index: number): ClockLearningState {
  const question = generateQuestion(level, questionSeed(level, index));
  const dialAngles =
    question.type === "dial" ? angleFromTime((question.hour % 12) + 1, (question.minute + 30) % 60) : null;
  return {
    ...state,
    level,
    questionIndex: index,
    question,
    attempted: false,
    answered: false,
    wrongAttempts: 0,
    dialHourAngle: dialAngles ? dialAngles.hourAngle : 0,
    dialMinuteAngle: dialAngles ? dialAngles.minuteAngle : 0,
    feedbackText: "",
    feedbackSuccess: false,
    wrongOptionIndex: -1,
    dialWrong: false,
    phase: "playing",
  };
}

/* 进入游戏：落到最新解锁关并生成第一题（与静态线 startLevel(loadUnlockedLevel()) 一致） */
function createInitialState(): ClockLearningState {
  const level = loadUnlockedLevel();
  return withQuestion(
    {
      level,
      questionIndex: 0,
      question: null,
      firstTryCorrect: 0,
      attempted: false,
      answered: false,
      wrongAttempts: 0,
      dialHourAngle: 0,
      dialMinuteAngle: 0,
      feedbackText: "",
      feedbackSuccess: false,
      wrongOptionIndex: -1,
      dialWrong: false,
      burstTick: 0,
      phase: "playing",
      resultStars: 0,
      levelModalOpen: false,
      pickerUnlocked: 1,
      pickerStars: [],
    },
    level,
    0,
  );
}

export function useClockLearning() {
  const [state, setState] = useState<ClockLearningState>(createInitialState);

  /* ref 保存最新状态，供定时器与拖拽回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;

  /* 拖拽中抓取的指针（"" = 未拖拽） */
  const dragHandRef = useRef<"hour" | "minute" | "">("");
  /* 进入下一题 / 选项红框 / 面板抖动三个定时器槽，重开与卸载时统一清理 */
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const optionFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dialFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    for (const timer of [advanceTimerRef, optionFlashTimerRef, dialFlashTimerRef]) {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: ClockLearningState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 过关结算：算星级 → 落盘星级与解锁进度 → 弹窗（顺序与静态线 finishLevel 一致） */
  const finishLevel = useCallback(() => {
    const current = stateRef.current;
    const stars = starRating(current.firstTryCorrect, QUESTIONS_PER_LEVEL);
    saveStars(current.level, stars);
    saveUnlockedLevel(Math.min(current.level + 1, LEVEL_COUNT));
    commit({ ...current, phase: "won", resultStars: stars });
  }, [commit]);

  /* 进入某题：重置本题作答状态并生成新题（与静态线 showQuestion 一致） */
  const showQuestion = useCallback(
    (level: number, index: number) => {
      commit(withQuestion(stateRef.current, level, index));
    },
    [commit],
  );

  /* 答对后推进：答完第 8 题即过关结算（与静态线 showNextQuestion 一致） */
  const showNextQuestion = useCallback(() => {
    advanceTimerRef.current = null;
    const current = stateRef.current;
    const index = current.questionIndex + 1;
    if (index >= QUESTIONS_PER_LEVEL) {
      commit({ ...current, questionIndex: index });
      finishLevel();
    } else {
      showQuestion(current.level, index);
    }
  }, [commit, finishLevel, showQuestion]);

  /* 统一结算：首次作答结果计入星级；答错给递进提示，答对延时进入下一题（与静态线 settleAnswer 一致） */
  const settleAnswer = useCallback(
    (correct: boolean) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || current.question === null || current.answered) return;
      let { attempted, firstTryCorrect, wrongAttempts } = current;
      if (!attempted) {
        attempted = true;
        if (correct) firstTryCorrect += 1;
      }
      if (!correct) {
        wrongAttempts += 1;
        /* 递进提示：半点拨针题第 2 次答错起追加一句点拨，避免孩子反复把时针
           对齐到整点数字却始终判负而不知道原因 */
        let message = "再试一次，你可以的！";
        if (current.question.type === "dial" && current.question.minute === 30 && wrongAttempts >= 2) {
          message += "半点的时候，时针要指在两个数字的正中间哦";
        }
        commit({ ...current, attempted, firstTryCorrect, wrongAttempts, feedbackText: message, feedbackSuccess: false });
        return;
      }
      commit({
        ...current,
        attempted,
        firstTryCorrect,
        answered: true,
        feedbackText: "答对啦，真棒！",
        feedbackSuccess: true,
        burstTick: current.burstTick + 1,
      });
      advanceTimerRef.current = setTimeout(showNextQuestion, NEXT_QUESTION_DELAY);
    },
    [commit, showNextQuestion],
  );

  /* 进入某一关：清空全部时序、进度归零并生成第一题；同时关闭关卡选择弹窗（与静态线 startLevel 一致） */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      const safe = Math.min(Math.max(1, level), LEVEL_COUNT);
      commit({
        ...stateRef.current,
        level: safe,
        firstTryCorrect: 0,
        phase: "playing",
        resultStars: 0,
        levelModalOpen: false,
      });
      showQuestion(safe, 0);
    },
    [clearTimers, commit, showQuestion],
  );

  /* 认时间：点选选项，答错闪红框 480ms；判分统一走 settleAnswer */
  const pickOption = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || current.question === null || current.question.type !== "read" || current.answered) {
        return;
      }
      const label = current.question.options[index];
      /* 选项标签均由 formatTime 生成，字符串等值比较与静态线的数值逐位比较完全等价 */
      const correct = label === formatTime(current.question.hour, current.question.minute);
      if (!correct) {
        commit({ ...stateRef.current, wrongOptionIndex: index });
        if (optionFlashTimerRef.current !== null) clearTimeout(optionFlashTimerRef.current);
        optionFlashTimerRef.current = setTimeout(() => {
          optionFlashTimerRef.current = null;
          commit({ ...stateRef.current, wrongOptionIndex: -1 });
        }, WRONG_FLASH_MS);
      }
      settleAnswer(correct);
    },
    [commit, settleAnswer],
  );

  /* 拨针微调按钮：时针 ±1 小时 = 30°，分针 ±5 分钟 = 30°；调整即清空反馈文案（与静态线 adjustDial 一致） */
  const adjustDial = useCallback(
    (hourSteps: number, minuteSteps: number) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || current.question === null || current.question.type !== "dial" || current.answered) {
        return;
      }
      commit({
        ...current,
        dialHourAngle: wrap360(current.dialHourAngle + hourSteps * 30),
        dialMinuteAngle: wrap360(current.dialMinuteAngle + minuteSteps * 30),
        feedbackText: "",
        feedbackSuccess: false,
      });
    },
    [commit],
  );

  /* 拨时间确认：直接用拖拽/微调的原始角度判分（角度口径，容差真实生效）；答错面板抖动 480ms */
  const confirmDial = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing" || current.question === null || current.question.type !== "dial" || current.answered) {
      return;
    }
    const correct = validateDialAngles(
      current.dialHourAngle,
      current.dialMinuteAngle,
      { hour: current.question.hour, minute: current.question.minute },
      current.level,
    );
    if (!correct) {
      commit({ ...stateRef.current, dialWrong: true });
      if (dialFlashTimerRef.current !== null) clearTimeout(dialFlashTimerRef.current);
      dialFlashTimerRef.current = setTimeout(() => {
        dialFlashTimerRef.current = null;
        commit({ ...stateRef.current, dialWrong: false });
      }, WRONG_FLASH_MS);
    }
    settleAnswer(correct);
  }, [commit, settleAnswer]);

  /* 拖拽开始：靠近钟心（半径 < 34%）抓时针；否则抓与当前角度更接近的那根（角距相同优先分针） */
  const beginDialDrag = useCallback(
    (metrics: { angle: number; radiusRatio: number }) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || current.question === null || current.question.type !== "dial" || current.answered) {
        return;
      }
      let hand: "hour" | "minute" = "minute";
      if (metrics.radiusRatio < 0.34) {
        hand = "hour";
      } else {
        const hourDist = angleDiff(metrics.angle, current.dialHourAngle);
        const minuteDist = angleDiff(metrics.angle, current.dialMinuteAngle);
        hand = hourDist < minuteDist ? "hour" : "minute";
      }
      dragHandRef.current = hand;
      commit({ ...current, feedbackText: "", feedbackSuccess: false });
    },
    [commit],
  );

  /* 拖拽移动：按抓取的指针更新对应角度 */
  const moveDialDrag = useCallback(
    (angle: number) => {
      const current = stateRef.current;
      if (dragHandRef.current === "") return;
      if (current.phase !== "playing" || current.question === null || current.question.type !== "dial" || current.answered) {
        return;
      }
      commit(dragHandRef.current === "hour" ? { ...current, dialHourAngle: angle } : { ...current, dialMinuteAngle: angle });
    },
    [commit],
  );

  const endDialDrag = useCallback(() => {
    dragHandRef.current = "";
  }, []);

  /* 打开关卡选择：打开瞬间快照解锁进度与各关星级（与静态线 renderLevelPicker 读取一致） */
  const openLevels = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= LEVEL_COUNT; level += 1) {
      stars.push(loadStars(level));
    }
    commit({ ...stateRef.current, pickerUnlocked: unlocked, pickerStars: stars, levelModalOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelModalOpen: false });
  }, [commit]);

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  return {
    state,
    startLevel,
    restart,
    nextLevel,
    pickOption,
    adjustDial,
    confirmDial,
    beginDialDrag,
    moveDialDrag,
    endDialDrag,
    openLevels,
    closeLevels,
  };
}
