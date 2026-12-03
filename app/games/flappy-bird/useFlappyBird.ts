/*
 * 像素鸟状态 Hook：状态机 + requestAnimationFrame 固定步长主循环 + 音效 + 最高分持久化。
 * 上游出处：MIT 协议开源项目 nebez/floppybird（静态线 src/flappy-bird/script.js 为其原生化移植），
 * 物理参数、判定与计分逐值对齐静态线。
 * 分层与打砖块同构：逐帧模拟量（速度 / 位置 / 管道）放 ref 原地推进，每帧镜像进
 * React state 供 DOM 分层渲染；主循环仅在对局进行中存在：死亡 / 重开 / 卸载即 cancel。
 * 存档键沿用静态线裸键 flappy-bird-best（双线互通，只增不减，坏值兜底 0）。
 * 音效沿用静态线 Web Audio 解码 ogg 方案；素材路径改用 BASE_URL 拼绝对路径
 * （静态版相对路径在 React 路由下会断，dev 与 build 产物都依赖 BASE_URL 前缀）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  BEST_KEY,
  FLY_AREA_HEIGHT,
  JUMP,
  MAX_CATCH_UP,
  MAX_FRAME_MS,
  PIPE_HEIGHT,
  PIPE_REMOVE_X,
  PIPE_SPAWN_INTERVAL_TICKS,
  SCORE_FALLBACK_MS,
  SCORE_IN_DURATION,
  SCORE_OUT_DURATION,
  SPLASH_POSITION,
  TICK_MS,
  birdHitBox,
  dropDistance,
  isDead,
  medalForScore,
  nextPipeHeights,
  parseBestScore,
  passedPipe,
  pipeBox,
  pipeX,
  rotationFromVelocity,
  shouldPersistBest,
  stepPhysics,
  type PipeState,
} from "./logic";

export type Phase = "splash" | "playing" | "dying" | "score" | "restarting";

/* 管道渲染态：x 为当前帧的横向位置（flyarea 内坐标） */
export interface PipeView {
  id: number;
  x: number;
  topheight: number;
  bottomheight: number;
}

/* React 渲染态：每帧由模拟核心镜像 */
export interface FlappyUiState {
  phase: Phase;
  position: number;
  rotation: number;
  dropY: number; // 死亡坠落位移（dying/score 阶段鸟保持坠落姿态）
  score: number;
  highscore: number;
  pipes: PipeView[];
  medal: string;
  panelReady: boolean; // 结算面板淡入完成，奖牌与重开按钮出现的时机
}

/* 模拟核心：rAF 每步原地推进，对象身份全程不变 */
interface SimCore {
  phase: Phase;
  velocity: number;
  position: number;
  rotation: number;
  dropY: number;
  score: number;
  highscore: number;
  pipes: PipeState[];
  tick: number; // 对局内累计步数：驱动管道位置与 1400ms 生成节拍
  nextPipeId: number;
  medal: string;
  panelReady: boolean;
}

type SoundName = "jump" | "score" | "hit" | "die" | "swoosh";

/* 最高分读取：坏值兜底 0（存储不可用由 safeGet 静默降级为无存档） */
function readBest(): number {
  return parseBestScore(safeGet(BEST_KEY));
}

/* 初始模拟核心：与静态线 showSplash 后的初值一致 */
function createCore(): SimCore {
  return {
    phase: "splash",
    velocity: 0,
    position: SPLASH_POSITION,
    rotation: 0,
    dropY: 0,
    score: 0,
    highscore: readBest(),
    pipes: [],
    tick: 0,
    nextPipeId: 1,
    medal: "",
    panelReady: false,
  };
}

/* 从模拟核心裁出 UI 渲染态（管道位置按当前步数即时换算） */
function toUi(core: SimCore): FlappyUiState {
  return {
    phase: core.phase,
    position: core.position,
    rotation: core.rotation,
    dropY: core.dropY,
    score: core.score,
    highscore: core.highscore,
    pipes: core.pipes.map((pipe) => ({
      id: pipe.id,
      x: pipeX(pipe, core.tick),
      topheight: pipe.topheight,
      bottomheight: pipe.bottomheight,
    })),
    medal: core.medal,
    panelReady: core.panelReady,
  };
}

export function useFlappyBird() {
  /* 模拟核心容器：惰性初始化，避免每次渲染重复读存档；对象身份全程不变 */
  const coreRef = useRef<SimCore | null>(null);
  if (coreRef.current === null) coreRef.current = createCore();
  const core = coreRef.current;
  const [ui, setUi] = useState<FlappyUiState>(() => toUi(core));

  const mountedRef = useRef(true);
  const timersRef = useRef<Set<number>>(new Set());

  /* 音效：AudioContext 与解码后的缓冲放 ref（对齐静态线 initAudio） */
  const audioRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Partial<Record<SoundName, AudioBuffer>>>({});

  /* 关键节点同步 UI 渲染态（逐帧推进时每帧调用） */
  const syncUi = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    setUi(toUi(core));
  }, []);

  /* 定时器登记：卸载时统一清理，回调内部再按阶段守卫防过期触发 */
  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, delayMs);
    timersRef.current.add(id);
  }, []);

  const playSound = useCallback((name: SoundName, onEnded?: () => void) => {
    const context = audioRef.current;
    const buffer = buffersRef.current[name];
    if (!context || !buffer) {
      /* 音效未就绪时直接走结束回调，避免卡流程（对齐静态线 playSound） */
      onEnded?.();
      return;
    }
    try {
      const source = context.createBufferSource();
      source.buffer = buffer;
      if (onEnded) source.onended = () => onEnded();
      source.connect(context.destination);
      source.start();
    } catch {
      onEnded?.();
    }
  }, []);

  /* 用户手势时尝试恢复被浏览器挂起的音频上下文 */
  const resumeAudio = useCallback(() => {
    const context = audioRef.current;
    if (context && context.state === "suspended") {
      void context.resume().catch(() => { /* 恢复失败静默，音效不影响游戏 */ });
    }
  }, []);

  /* 拍翅：速度置为起跳值并播翼音（对齐静态线 playerJump） */
  const playerJump = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.velocity = JUMP;
    playSound("jump");
  }, [playSound]);

  /* 结算面板：更新最高分并落盘、算奖牌、600ms 淡入后亮出奖牌与重开按钮（对齐静态线 showScore） */
  const showScore = useCallback(() => {
    const core = coreRef.current;
    if (core === null || !mountedRef.current || core.phase !== "dying") return;
    core.phase = "score";
    if (core.score > core.highscore) {
      core.highscore = core.score;
      if (shouldPersistBest(readBest(), core.score)) {
        safeSet(BEST_KEY, String(core.score));
      }
    }
    core.medal = medalForScore(core.score);
    core.panelReady = false;
    playSound("swoosh");
    schedule(() => {
      const current = coreRef.current;
      if (current === null || current.phase !== "score") return;
      current.panelReady = true;
      playSound("swoosh");
      syncUi();
    }, SCORE_IN_DURATION);
    syncUi();
  }, [playSound, schedule, syncUi]);

  /* 死亡：停循环（由主循环 effect 感知 phase 变化收尾）、撞地音接坠落音后展示结算（对齐静态线 playerDead） */
  const enterDying = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.phase = "dying";
    core.dropY = dropDistance(core.position);
    playSound("hit", () => playSound("die", () => showScore()));
    /* 兜底：音效链被系统策略打断时也保证结算面板出现（静态线 transitionend 兜底同思路） */
    schedule(() => showScore(), SCORE_FALLBACK_MS);
  }, [playSound, schedule, showScore]);

  /* 对局单步：物理 → 生成/清理管道 → 触地/管道死亡 → 天花板钳制 → 计分（对齐静态线 gameloop + updatePipes） */
  const runTick = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    core.tick += 1;

    const step = stepPhysics(core.velocity, core.position);
    core.velocity = step.velocity;
    core.position = step.position;
    core.rotation = rotationFromVelocity(core.velocity);

    /* 管道生成节拍：静态线每 1400ms 一根（84 步 × 1000/60 ms） */
    if (core.tick % PIPE_SPAWN_INTERVAL_TICKS === 0) {
      const heights = nextPipeHeights(FLY_AREA_HEIGHT, PIPE_HEIGHT, Math.random);
      core.pipes.push({
        id: core.nextPipeId,
        spawnTick: core.tick,
        topheight: heights.topheight,
        bottomheight: heights.bottomheight,
      });
      core.nextPipeId += 1;
    }
    /* 移除右缘滑出左边界的管道（管道按生成序排列，队首最旧） */
    if (core.pipes.length > 0 && pipeX(core.pipes[0], core.tick) <= PIPE_REMOVE_X) {
      core.pipes.shift();
    }

    const bird = birdHitBox(core.position, core.rotation);

    /* 触地即死 */
    if (isDead(bird, FLY_AREA_HEIGHT, null)) {
      enterDying();
      return;
    }

    /* 顶到天花板时压回顶部（速度不清零，交由下步物理钳制，与静态线一致） */
    if (bird.top <= 0) {
      core.position = 0;
    }

    if (core.pipes.length === 0) {
      return;
    }

    /* 静态线只对最近一根管道做判定 */
    const box = pipeBox(core.pipes[0], core.tick);
    if (isDead(bird, FLY_AREA_HEIGHT, box)) {
      enterDying();
      return;
    }
    if (passedPipe(bird, box)) {
      core.pipes.shift();
      core.score += 1;
      playSound("score");
    }
  }, [enterDying, playSound]);

  /* 开始游戏：淡出开始画面、计步清零并立即拍翅（对齐静态线 startGame） */
  const startGame = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.phase !== "splash") return;
    core.phase = "playing";
    core.tick = 0;
    playerJump();
    syncUi();
  }, [playerJump, syncUi]);

  /* 重开：结算面板淡出 1s 后回到开始画面（管道清空、鸟归位，对齐静态线 replay + showSplash） */
  const replay = useCallback(() => {
    const core = coreRef.current;
    if (core === null || core.phase !== "score") return;
    playSound("swoosh");
    core.phase = "restarting";
    syncUi();
    schedule(() => {
      const current = coreRef.current;
      if (current === null || !mountedRef.current || current.phase !== "restarting") return;
      current.phase = "splash";
      current.velocity = 0;
      current.position = SPLASH_POSITION;
      current.rotation = 0;
      current.dropY = 0;
      current.score = 0;
      current.pipes = [];
      current.tick = 0;
      current.medal = "";
      current.panelReady = false;
      playSound("swoosh");
      syncUi();
    }, SCORE_OUT_DURATION);
  }, [playSound, schedule, syncUi]);

  /* 屏幕点按：对局中拍翅、开始画面开局；死亡 / 结算阶段不响应（对齐静态线 screenClick） */
  const primaryPress = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    resumeAudio();
    if (core.phase === "playing") playerJump();
    else if (core.phase === "splash") startGame();
  }, [playerJump, resumeAudio, startGame]);

  /* 触屏点按：对局与开始画面阻断默认行为（滚动 / 合成鼠标事件二次触发）；
     结算阶段放行，保证重开按钮的 click 在移动端可正常触发 */
  const handleTouchStart = useCallback(
    (event: TouchEvent) => {
      const core = coreRef.current;
      if (core === null) return;
      if (core.phase === "playing" || core.phase === "splash") event.preventDefault();
      primaryPress();
    },
    [primaryPress],
  );

  /* 主循环：rAF + 固定步长（1000/60 ms）时间累积，物理速率不随显示器刷新率漂移；
     仅对局进行中创建：死亡 / 重开换态 / 卸载即 cancel（含切后台 delta 封顶防瞬移判死） */
  const simActive = ui.phase === "playing";
  useEffect(() => {
    if (!simActive) return;
    let frameId = 0;
    let last = performance.now();
    let accumulator = 0;
    const loop = (now: number) => {
      frameId = requestAnimationFrame(loop);
      const delta = Math.min(MAX_FRAME_MS, Math.max(0, now - last));
      last = now;
      accumulator += delta;
      let stepped = 0;
      while (accumulator >= TICK_MS && stepped < MAX_CATCH_UP) {
        accumulator -= TICK_MS;
        stepped += 1;
        runTick();
        if (coreRef.current === null || coreRef.current.phase !== "playing") break;
      }
      /* 补步达上限后丢弃欠账，避免长时间掉帧后一次性追帧 */
      if (accumulator > TICK_MS) {
        accumulator = 0;
      }
      syncUi();
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [runTick, simActive, syncUi]);

  /* 键盘：空格 = 开始画面开局 / 对局拍翅 / 结算重开（对齐静态线 onKeyDown；保留长按连拍的上游手感） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space") return;
      event.preventDefault();
      const core = coreRef.current;
      if (core === null) return;
      resumeAudio();
      if (core.phase === "score") replay();
      else primaryPress();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [primaryPress, replay, resumeAudio]);

  /* 音频初始化：挂载时建 AudioContext 并解码 5 个 ogg 素材；卸载时关闭上下文防泄漏 */
  useEffect(() => {
    let context: AudioContext | null = null;
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      context = new AudioCtor();
      audioRef.current = context;
      const manifest: Record<SoundName, string> = {
        jump: "sfx_wing.ogg",
        score: "sfx_point.ogg",
        hit: "sfx_hit.ogg",
        die: "sfx_die.ogg",
        swoosh: "sfx_swooshing.ogg",
      };
      (Object.keys(manifest) as SoundName[]).forEach((name) => {
        const url = `${import.meta.env.BASE_URL}src/flappy-bird/assets/sounds/${manifest[name]}`;
        fetch(url)
          .then((response) => response.arrayBuffer())
          .then((buffer) => context?.decodeAudioData(buffer))
          .then((decoded) => {
            if (decoded) buffersRef.current[name] = decoded;
          })
          .catch(() => { /* 音效加载失败不影响游戏 */ });
      });
    } catch {
      audioRef.current = null;
    }
    return () => {
      audioRef.current = null;
      if (context) void context.close().catch(() => { /* 已关闭等场景忽略 */ });
    };
  }, []);

  /* 卸载清理：置卸载标记 + 清空全部登记定时器（音效回调内也以 mountedRef + 阶段守卫兜底） */
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
    };
  }, []);

  /* 开始画面淡入：首帧渲染 opacity 0 后再切 1，让 CSS 过渡生效（对齐静态线 2s 淡入） */
  const [splashIn, setSplashIn] = useState(false);
  useEffect(() => {
    if (ui.phase !== "splash") {
      setSplashIn(false);
      return;
    }
    const frameId = requestAnimationFrame(() => setSplashIn(true));
    return () => cancelAnimationFrame(frameId);
  }, [ui.phase]);

  return { ui, splashIn, primaryPress, handleTouchStart, replay };
}
