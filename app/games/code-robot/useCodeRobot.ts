/*
 * 编程小机器人状态 Hook：程序编辑 + 逐步执行状态机 + 撞墙冒烟动画 + 过关结算 + 存档持久化。
 * 时序与状态流转对齐静态线 src/code-robot/script.js（runProgram 的 setTimeout 步进链）：
 *   - 运行启动 240ms（STEP_MS * 0.6）后走第一步，之后每 400ms 一步；
 *   - 撞墙 / 出界立即中断并播放 700ms 冒烟动画，随后恢复可编辑；
 *   - 过关最后一步后再等 400ms 弹出结算（赢得视觉缓冲），星级与解锁进度落盘；
 *   - 机器人归位用 instant 标记禁用 30ms 过渡（对齐静态线 is-instant）。
 * 存档键与静态线逐字一致（双线互通，裸键直存）：
 *   code-robot-unlocked-level   已解锁到第几关（十进制字符串，缺省 1，只增不减，上限 12）
 *   code-robot-stars-<关卡号>   该关历史最高星级（0-3 十进制字符串，只增不减）
 * 进度恢复与静态线一致：从已解锁的最新一关继续，新玩家默认第 1 关。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  CLEAR_STATUS,
  CRASH_MS,
  GEM_STATUS,
  MISS_GEM_ON_GOAL_STATUS,
  OPENING_STATUS,
  PROGRAM_END_STATUS,
  RUN_START_STATUS,
  STOP_STATUS,
  STEP_MS,
  STARS_KEY_PREFIX,
  UNLOCK_KEY,
  WIN_STATUS,
  type Command,
  type Facing,
  type ParsedLevel,
  clampLevel,
  createRunState,
  describeAdd,
  describeCrash,
  describeLimit,
  getLevel,
  levelCount,
  maxProgramLength,
  parseLevel,
  parsePositiveInt,
  parseStarsValue,
  starRating,
  stepRobot,
} from "./logic";

interface RobotPose {
  row: number;
  col: number;
  facing: Facing;
}

interface CodeRobotState {
  level: number;
  /* 当前关卡的解析数据（由关卡号唯一确定） */
  parsed: ParsedLevel;
  /* 待执行的指令序列（点小卡可删） */
  program: Command[];
  /* 程序执行中：锁定全部编辑入口 */
  running: boolean;
  /* 执行高亮的指令小卡下标（-1 = 无） */
  highlightIndex: number;
  /* 状态栏文案（aria-live 播报） */
  status: string;
  /* 机器人当前位姿（渲染层 transition 补间移动） */
  robot: RobotPose;
  /* 已收集宝石格下标（收集后格子缩小淡出） */
  collected: number[];
  /* 撞墙冒烟动画展示中：机器人变 💥、棋盘抖动 */
  crashing: boolean;
  /* 归位瞬间禁用过渡（对齐静态线 is-instant） */
  instant: boolean;
  /* 本关历史最佳星级（0 显示 --） */
  bestStars: number;
  /* 过关结算弹窗展示中 */
  winOpen: boolean;
  /* 关卡选择弹窗展示中 */
  levelsOpen: boolean;
  /* 结算数据（winOpen 时有效；Par 与宝石数由 parsed 直接可读） */
  resultStars: number;
  resultSteps: number;
}

/* 已解锁关数：坏值兜底 1，并收敛到关卡总数（与静态线 loadUnlockedLevel 一致） */
function loadUnlockedLevel(): number {
  return Math.min(parsePositiveInt(safeGet(UNLOCK_KEY), 1), levelCount());
}

/* 解锁只增不减：越界收敛后再比较，已解锁更高关时不回写 */
function saveUnlockedLevel(level: number): void {
  const capped = Math.min(Math.max(1, level), levelCount());
  if (capped > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(capped));
  }
}

function starsKey(level: number): string {
  return STARS_KEY_PREFIX + level;
}

function loadStars(level: number): number {
  return parseStarsValue(safeGet(starsKey(level)));
}

/* 星级只保留历史最好成绩：新值不高于旧值时不落盘 */
function saveStars(level: number, stars: number): void {
  const capped = Math.min(Math.max(0, stars), 3);
  if (capped > loadStars(level)) {
    safeSet(starsKey(level), String(capped));
  }
}

/* 由关卡号构造全新一局（与静态线 startLevel 语义一致：程序清空、弹窗收起、回到起点） */
function buildLevelState(level: number): CodeRobotState {
  const safe = clampLevel(level);
  const parsed = parseLevel(safe);
  return {
    level: safe,
    parsed,
    program: [],
    running: false,
    highlightIndex: -1,
    status: OPENING_STATUS,
    robot: { row: parsed.start.row, col: parsed.start.col, facing: parsed.facing },
    collected: [],
    crashing: false,
    instant: true,
    bestStars: loadStars(safe),
    winOpen: false,
    levelsOpen: false,
    resultStars: 0,
    resultSteps: 0,
  };
}

/* 恢复进度开局：从已解锁的最新一关继续（与静态线启动逻辑一致） */
function loadInitialState(): CodeRobotState {
  return buildLevelState(loadUnlockedLevel());
}

export function useCodeRobot() {
  const [state, setState] = useState<CodeRobotState>(loadInitialState);
  /* 关卡选择弹窗打开瞬间的解锁进度与各关星级快照（与静态线打开时读取一致） */
  const [pickerUnlocked, setPickerUnlocked] = useState(1);
  const [pickerStars, setPickerStars] = useState<number[]>([]);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  /* 运行令牌：每次运行 / 换关自增，旧定时器回调凭令牌失效（对齐静态线 runToken） */
  const runTokenRef = useRef(0);
  const stepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const crashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const instantTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearStepTimer = useCallback(() => {
    if (stepTimerRef.current !== null) {
      clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
  }, []);

  const clearTimers = useCallback(() => {
    clearStepTimer();
    if (crashTimerRef.current !== null) {
      clearTimeout(crashTimerRef.current);
      crashTimerRef.current = null;
    }
    if (instantTimerRef.current !== null) {
      clearTimeout(instantTimerRef.current);
      instantTimerRef.current = null;
    }
  }, [clearStepTimer]);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: CodeRobotState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 归位瞬间禁用过渡，30ms 后恢复补间（对齐静态线 placeSprite instant 分支） */
  const scheduleInstantClear = useCallback(() => {
    if (instantTimerRef.current !== null) {
      clearTimeout(instantTimerRef.current);
    }
    instantTimerRef.current = setTimeout(() => {
      instantTimerRef.current = null;
      commit({ ...stateRef.current, instant: false });
    }, 30);
  }, [commit]);

  /* 运行收尾：停止步进链、解除执行锁、恢复小卡可编辑（对齐静态线 finishRun） */
  const finishRun = useCallback(
    (message: string) => {
      runTokenRef.current += 1;
      clearStepTimer();
      commit({ ...stateRef.current, running: false, highlightIndex: -1, status: message });
    },
    [clearStepTimer, commit],
  );

  /* 撞墙冒烟：机器人变 💥 + 棋盘轻抖 700ms 后复原（对齐静态线 crashAnimation） */
  const crashAnimation = useCallback(() => {
    if (crashTimerRef.current !== null) {
      clearTimeout(crashTimerRef.current);
    }
    commit({ ...stateRef.current, crashing: true });
    crashTimerRef.current = setTimeout(() => {
      crashTimerRef.current = null;
      commit({ ...stateRef.current, crashing: false });
    }, CRASH_MS);
  }, [commit]);

  /* 结算：算星级 → 落盘星级 / 解锁进度 → 刷新最佳展示 → 弹窗（顺序与静态线 winLevel 一致） */
  const settleWin = useCallback(
    (level: number, parsed: ParsedLevel, steps: number) => {
      runTokenRef.current += 1;
      const stars = starRating(steps, parsed.par);
      saveStars(level, stars);
      saveUnlockedLevel(level + 1);
      commit({
        ...stateRef.current,
        running: false,
        highlightIndex: -1,
        winOpen: true,
        resultStars: stars,
        resultSteps: steps,
        bestStars: loadStars(level),
        status: WIN_STATUS,
      });
    },
    [commit],
  );

  /* 逐步执行程序（与静态线 runProgram / stepLoop 的令牌与延时节奏一致）：
     每步 400ms，撞墙 / 出界冒烟中断，集齐宝石到达终点即过关 */
  const startRun = useCallback(
    (program: Command[]) => {
      const current = stateRef.current;
      if (current.running || program.length === 0) return;
      const parsed = current.parsed;
      const level = current.level;
      const token = runTokenRef.current + 1;
      runTokenRef.current = token;
      let run = createRunState(parsed);
      let index = 0;

      clearStepTimer();
      scheduleInstantClear();
      commit({
        ...current,
        running: true,
        highlightIndex: -1,
        robot: { row: run.row, col: run.col, facing: run.facing },
        collected: [],
        instant: true,
        status: RUN_START_STATUS,
      });

      const stepLoop = () => {
        stepTimerRef.current = null;
        if (token !== runTokenRef.current) return;
        if (index >= program.length) {
          /* 程序走完仍未过关：区分「人在终点但宝石没集齐」与「没走到终点」 */
          const onGoal = run.row === parsed.goal.row && run.col === parsed.goal.col;
          finishRun(onGoal ? MISS_GEM_ON_GOAL_STATUS : PROGRAM_END_STATUS);
          return;
        }
        const outcome = stepRobot(parsed, run, program[index]);
        if (outcome.crashed) {
          crashAnimation();
          finishRun(describeCrash(outcome.crashReason ?? "wall", run.steps));
          return;
        }
        run = outcome.state;
        const pickedGem = outcome.gemIndex !== null;
        commit({
          ...stateRef.current,
          highlightIndex: index,
          robot: { row: run.row, col: run.col, facing: run.facing },
          collected: run.collected,
          status: pickedGem ? GEM_STATUS : stateRef.current.status,
        });
        if (outcome.win) {
          /* 最后一步落地后再等一步时长弹出结算，给移动动画留展示时间 */
          stepTimerRef.current = setTimeout(() => {
            stepTimerRef.current = null;
            if (token !== runTokenRef.current) return;
            settleWin(level, parsed, run.steps);
          }, STEP_MS);
          return;
        }
        index += 1;
        stepTimerRef.current = setTimeout(stepLoop, STEP_MS);
      };

      stepTimerRef.current = setTimeout(stepLoop, STEP_MS * 0.6);
    },
    [clearStepTimer, crashAnimation, finishRun, scheduleInstantClear, settleWin],
  );

  const runProgram = useCallback(() => {
    startRun(stateRef.current.program);
  }, [startRun]);

  /* —— 程序编辑（运行中一律忽略，与静态线守卫一致）—— */

  const appendCommand = useCallback(
    (cmd: Command) => {
      const current = stateRef.current;
      if (current.running) return;
      const limit = maxProgramLength(current.level);
      if (current.program.length >= limit) {
        commit({ ...current, status: describeLimit(limit) });
        return;
      }
      commit({ ...current, program: [...current.program, cmd], status: describeAdd(cmd) });
    },
    [commit],
  );

  const removeCommand = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.running) return;
      commit({ ...current, program: current.program.filter((_, i) => i !== index) });
    },
    [commit],
  );

  const clearProgram = useCallback(() => {
    const current = stateRef.current;
    if (current.running) return;
    commit({ ...current, program: [], status: CLEAR_STATUS });
  }, [commit]);

  const stopProgram = useCallback(() => {
    if (!stateRef.current.running) return;
    finishRun(STOP_STATUS);
  }, [finishRun]);

  /* 演示：载入本关参考解法并自动运行，给孩子打样（与静态线 playDemo 一致） */
  const playDemo = useCallback(() => {
    const current = stateRef.current;
    if (current.running) return;
    const program = getLevel(current.level).referenceProgram.slice();
    commit({ ...current, program });
    startRun(program);
  }, [commit, startRun]);

  /* 进入某一关：重建状态并收起弹窗，同时取消未决的步进 / 冒烟 / 归位定时器 */
  const startLevel = useCallback(
    (level: number) => {
      runTokenRef.current += 1;
      clearTimers();
      commit(buildLevelState(level));
      scheduleInstantClear();
    },
    [clearTimers, commit, scheduleInstantClear],
  );

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  /* 打开关卡选择弹窗：解锁进度与星级以存储为准即时刷新 */
  const openLevels = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= levelCount(); level += 1) {
      stars.push(loadStars(level));
    }
    setPickerUnlocked(unlocked);
    setPickerStars(stars);
    commit({ ...stateRef.current, levelsOpen: true });
  }, [commit]);

  const closeLevels = useCallback(() => {
    commit({ ...stateRef.current, levelsOpen: false });
  }, [commit]);

  /* 结算「下一关」：非末关直接进入下一关；末关关闭结算并打开关卡选择（与静态线一致） */
  const nextLevel = useCallback(() => {
    const current = stateRef.current;
    if (current.level < levelCount()) {
      startLevel(current.level + 1);
      return;
    }
    /* openLevels 内已刷新快照并置 levelsOpen，这里只需收起结算弹窗 */
    openLevels();
    commit({ ...stateRef.current, winOpen: false });
  }, [commit, openLevels, startLevel]);

  return {
    state,
    pickerUnlocked,
    pickerStars,
    appendCommand,
    removeCommand,
    clearProgram,
    runProgram,
    stopProgram,
    playDemo,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
  };
}
