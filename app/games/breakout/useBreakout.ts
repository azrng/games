/*
 * 打砖块状态 Hook：对局状态机 + requestAnimationFrame 主循环 + 关卡解锁与最高分持久化。
 * 存档键沿用静态线裸键（双线互通，十进制字符串直存）：
 *   breakout-unlocked-level   已解锁到第几关（1 起整数，只增不减，坏值兜底 1）
 *   breakout-best             历史最高总分（只增不减，坏值兜底 0）
 * 分层与 math-hero / snake 同构：逐帧模拟量（球 / 挡板 / 砖阵）放 ref 原地推进，
 * canvas 每帧直读；UI 可见状态（分数 / 生命 / 弹窗等）在关键节点镜像进 React state，
 * 避免每帧重渲染。主循环仅在对局进行中（无弹窗）存在：暂停 / 结算 / 卸载即 cancel。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  BASE_SEED,
  BALL_RADIUS,
  BOARD_WIDTH,
  INITIAL_LIVES,
  PADDLE_SPEED,
  PADDLE_WIDTH,
  PADDLE_Y,
  TOTAL_LEVELS,
  UNLOCK_KEY,
  BEST_KEY,
  applyBallLoss,
  baseSpeed,
  clampPaddleCenter,
  countBricks,
  generateLayout,
  initialBall,
  isRecordScore,
  nextBest,
  nextUnlocked,
  parseBestScore,
  parsePositiveLevel,
  rampVelocity,
  reflectAngle,
  resultKindFor,
  scoreForBrick,
  stepBall,
  targetSpeed,
  type BallState,
  type Layout,
} from "./logic";

export type Phase = "idle" | "ready" | "running" | "paused" | "over";
export type ModalKind = "" | "clear" | "win" | "lose" | "levels";
export type ResultKind = "clear" | "win" | "lose";

/* React 渲染态：只承载 UI 需要的字段（球 / 挡板逐帧量不进 state） */
export interface BreakoutUiState {
  phase: Phase;
  level: number;
  score: number;
  lives: number;
  best: number;
  bricksLeft: number;
  modal: ModalKind;
  /* 结算弹窗打开时有效的破纪录标识 */
  isRecord: boolean;
}

/* 模拟核心：rAF 每帧原地推进，canvas 绘制直读，对象身份全程不变 */
interface SimCore {
  phase: Phase;
  level: number;
  layout: Layout | null;
  score: number;
  lives: number;
  best: number;
  recordBase: number; // 本局开始时的最高分，用于结算时判断是否破纪录
  ball: BallState;
  paddleX: number;
  aliveTime: number; // 球本次存活秒数，驱动球速缓增
  modal: ModalKind; // 弹窗打开时冻结对局输入
  isRecord: boolean;
  keysHeld: { left: boolean; right: boolean };
}

/* 已解锁关数：无存档或坏数据兜底 1（解析规则在纯逻辑层，见 parsePositiveLevel） */
function readUnlocked(): number {
  return parsePositiveLevel(safeGet(UNLOCK_KEY));
}

/* 解锁只增不减，返回写入后的值（对齐静态线 writeUnlocked） */
function writeUnlocked(level: number): number {
  const next = nextUnlocked(readUnlocked(), level);
  safeSet(UNLOCK_KEY, String(next));
  return next;
}

/* 历史最高分：无存档或坏数据兜底 0 */
function readBest(): number {
  return parseBestScore(safeGet(BEST_KEY));
}

/* 写入最高分：只增不减，返回写入后的值（对齐静态线 writeBest） */
function writeBest(score: number): number {
  const next = nextBest(readBest(), score);
  safeSet(BEST_KEY, String(next));
  return next;
}

/* 初始模拟核心：与静态线 state 初值一致（待机、无砖阵、球贴板上方） */
function createCore(): SimCore {
  return {
    phase: "idle",
    level: Math.min(readUnlocked(), TOTAL_LEVELS),
    layout: null,
    score: 0,
    lives: INITIAL_LIVES,
    best: readBest(),
    recordBase: 0,
    ball: initialBall(),
    paddleX: BOARD_WIDTH / 2,
    aliveTime: 0,
    modal: "",
    isRecord: false,
    keysHeld: { left: false, right: false },
  };
}

/* 从模拟核心裁出 UI 可见状态 */
function toUi(core: SimCore): BreakoutUiState {
  return {
    phase: core.phase,
    level: core.level,
    score: core.score,
    lives: core.lives,
    best: core.best,
    bricksLeft: core.layout === null ? 0 : countBricks(core.layout.bricks),
    modal: core.modal,
    isRecord: core.isRecord,
  };
}

export function useBreakout() {
  /* 模拟核心容器：惰性初始化，避免每次渲染重复读存档；对象身份全程不变 */
  const coreRef = useRef<SimCore | null>(null);
  if (coreRef.current === null) coreRef.current = createCore();
  const core = coreRef.current;
  const [ui, setUi] = useState<BreakoutUiState>(() => toUi(core));
  /* 选关弹窗打开瞬间的解锁进度快照（与静态线 renderLevelPicker 读取时机一致） */
  const [pickerUnlocked, setPickerUnlocked] = useState(1);

  /* 关键节点同步 UI 状态（逐帧模拟不调用，仅事件 / 碰撞时调用） */
  const syncUi = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    setUi(toUi(core));
  }, []);

  /* 球重置贴板待发（ready 态），存活计时清零（对齐静态线 resetBall） */
  const resetBall = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.ball = initialBall(core.paddleX);
    core.aliveTime = 0;
    core.phase = "ready";
  }, []);

  /* 开一层：keepProgress 为真时保留总分与命（过关推进），否则全新一局 */
  const startLevel = useCallback(
    (level: number, keepProgress: boolean) => {
      const core = coreRef.current;
      if (core === null) return;
      core.level = level;
      core.layout = generateLayout(level, BASE_SEED);
      if (!keepProgress) {
        core.score = 0;
        core.lives = INITIAL_LIVES;
        core.recordBase = readBest();
      }
      core.paddleX = BOARD_WIDTH / 2;
      core.modal = "";
      resetBall();
      syncUi();
    },
    [resetBall, syncUi],
  );

  /* 待发态发射：以本关基础速度、带少量随机偏角出射（±18° 内），避免开局轨迹完全竖直 */
  const launchBall = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.phase !== "ready") return;
    const speed = baseSpeed(core.level);
    const angle = reflectAngle(Math.random() * 0.6 - 0.3);
    core.ball.vx = Math.cos(angle) * speed;
    core.ball.vy = Math.sin(angle) * speed;
    core.aliveTime = 0;
    core.phase = "running";
    syncUi();
  }, [syncUi]);

  const pauseGame = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.phase !== "running") return;
    core.phase = "paused";
    syncUi();
  }, [syncUi]);

  const resumeGame = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.phase !== "paused") return;
    core.phase = "running";
    syncUi();
  }, [syncUi]);

  /* 三种结算共用弹窗：破纪录标识在弹窗打开时判定一次 */
  const showResult = useCallback(
    (kind: ResultKind) => {
      const core = coreRef.current;
      if (core === null) return;
      core.modal = kind;
      core.isRecord = isRecordScore(core.score, core.recordBase);
      syncUi();
    },
    [syncUi],
  );

  /* 命尽失败：最高分落盘后进入失败结算 */
  const endRun = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.phase = "over";
    core.best = writeBest(core.score);
    showResult("lose");
  }, [showResult]);

  /* 砖清空过关：解锁下一关并持久化；末关通关走庆祝结算 */
  const handleLevelClear = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    writeUnlocked(Math.min(core.level + 1, TOTAL_LEVELS));
    core.phase = "over";
    showResult(resultKindFor(core.level));
  }, [showResult]);

  /* 球落底：扣 1 命；还有命则球重置贴板待发，命尽进入失败结算 */
  const handleBallLoss = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.lives = applyBallLoss(core.lives);
    if (core.lives <= 0) endRun();
    else resetBall();
    syncUi();
  }, [endRun, resetBall, syncUi]);

  /* 单帧推球：球速随存活时间缓增并封顶，物理判定全部在纯逻辑层（对齐静态线 updateBall） */
  const updateBall = useCallback(
    (delta: number) => {
      const core = coreRef.current;
      const layout = core === null ? null : core.layout;
      if (core === null || layout === null) return;
      core.aliveTime += delta;
      const ramped = rampVelocity(core.ball.vx, core.ball.vy, targetSpeed(core.level, core.aliveTime));
      core.ball.vx = ramped.vx;
      core.ball.vy = ramped.vy;

      const result = stepBall({
        x: core.ball.x,
        y: core.ball.y,
        vx: core.ball.vx,
        vy: core.ball.vy,
        dt: delta,
        paddleX: core.paddleX,
        paddleWidth: PADDLE_WIDTH,
        bricks: layout.bricks,
      });
      core.ball.x = result.x;
      core.ball.y = result.y;
      core.ball.vx = result.vx;
      core.ball.vy = result.vy;
      layout.bricks = result.bricks;

      if (result.brickHit) {
        core.score += scoreForBrick(core.level);
        /* 最高分实时持久化，中途退出不丢 */
        if (core.score > core.best) core.best = writeBest(core.score);
        if (countBricks(layout.bricks) === 0) {
          handleLevelClear();
          return;
        }
        syncUi();
      }
      if (result.bottom) handleBallLoss();
    },
    [handleBallLoss, handleLevelClear, syncUi],
  );

  /* 单帧推进：方向键控板 → running 推球 / ready 球贴板（对齐静态线 frame） */
  const stepFrame = useCallback(
    (delta: number) => {
      const core = coreRef.current;
      if (core === null || core.modal !== "" || (core.phase !== "running" && core.phase !== "ready")) return;
      let offset = 0;
      if (core.keysHeld.left) offset -= PADDLE_SPEED * delta;
      if (core.keysHeld.right) offset += PADDLE_SPEED * delta;
      if (offset !== 0) core.paddleX = clampPaddleCenter(core.paddleX + offset);
      if (core.phase === "running") {
        updateBall(delta);
      } else {
        /* 待发态：球贴着挡板顶随板移动 */
        core.ball.x = core.paddleX;
        core.ball.y = PADDLE_Y - BALL_RADIUS - 1;
      }
    },
    [updateBall],
  );

  /* 空格 / 开始按钮：idle 开局、ready 发射、running 暂停、paused 继续、over 重开 */
  const primaryAction = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.modal !== "") return;
    if (core.phase === "idle") startLevel(Math.min(readUnlocked(), TOTAL_LEVELS), false);
    else if (core.phase === "ready") launchBall();
    else if (core.phase === "running") pauseGame();
    else if (core.phase === "paused") resumeGame();
    else startLevel(core.level, false);
  }, [launchBall, pauseGame, resumeGame, startLevel]);

  /* 重开：本关全新一局（总分与命清零） */
  const restart = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    startLevel(core.level, false);
  }, [startLevel]);

  /* 选关：指定关卡全新一局（同时收起选关弹窗） */
  const pickLevel = useCallback(
    (level: number) => {
      startLevel(level, false);
    },
    [startLevel],
  );

  /* 结算弹窗主按钮：过关进下一关（保留总分与命），通关从第 1 关再来，失败重打本关 */
  const handleResultPrimary = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    if (core.modal === "clear") startLevel(core.level + 1, true);
    else if (core.modal === "win") startLevel(1, false);
    else if (core.modal === "lose") startLevel(core.level, false);
  }, [startLevel]);

  /* 指针控板：横坐标钳制入棋盘；弹窗打开或非对局态时忽略（对齐静态线 handlePointerMove） */
  const setPaddleCenter = useCallback((x: number) => {
    const core = coreRef.current;
    if (core === null || core.modal !== "") return;
    if (core.phase !== "running" && core.phase !== "ready" && core.phase !== "paused") return;
    core.paddleX = clampPaddleCenter(x);
  }, []);

  /* 棋盘点击：ready 发射、running 暂停、paused 继续（对齐静态线 click） */
  const handleBoardClick = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.modal !== "") return;
    if (core.phase === "ready") launchBall();
    else if (core.phase === "running") pauseGame();
    else if (core.phase === "paused") resumeGame();
  }, [launchBall, pauseGame, resumeGame]);

  /* 打开选关弹窗：解锁进度以存储为准即时刷新 */
  const openLevels = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    setPickerUnlocked(Math.min(readUnlocked(), TOTAL_LEVELS));
    core.modal = "levels";
    syncUi();
  }, [syncUi]);

  const closeLevels = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.modal = "";
    syncUi();
  }, [syncUi]);

  /* 主循环：仅对局进行中（无弹窗）创建 rAF；暂停 / 结算 / 重开换态 / 卸载即 cancel。
     dt 封顶 0.05s，掉帧不穿墙（物理内部还有位移分片兜底） */
  const simActive = ui.modal === "" && (ui.phase === "running" || ui.phase === "ready");
  useEffect(() => {
    if (!simActive) return;
    let frameId = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frameId = requestAnimationFrame(loop);
      const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      stepFrame(delta);
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [simActive, stepFrame]);

  /* 键盘输入：空格主动作（忽略长按自动重复），方向键按住持续控板（对齐静态线 keydown/keyup） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) primaryAction();
        return;
      }
      const core = coreRef.current;
      if (core === null) return;
      if (event.key === "ArrowLeft") {
        event.preventDefault(); // 阻止方向键滚动页面
        core.keysHeld.left = true;
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        core.keysHeld.right = true;
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const core = coreRef.current;
      if (core === null) return;
      if (event.key === "ArrowLeft") core.keysHeld.left = false;
      else if (event.key === "ArrowRight") core.keysHeld.right = false;
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [primaryAction]);

  return {
    ui,
    coreRef,
    pickerUnlocked,
    primaryAction,
    restart,
    pickLevel,
    handleResultPrimary,
    setPaddleCenter,
    handleBoardClick,
    openLevels,
    closeLevels,
  };
}
