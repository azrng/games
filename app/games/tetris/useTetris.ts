/*
 * 俄罗斯方块状态 Hook：对局状态机（menu/playing/paused/over）+ rAF 主循环
 * （消行动画、重力下落、锁定延迟、DAS/ARR 与软降连发）+ 键盘与触屏输入 + 最高分持久化。
 * 输入与循环行为对齐静态线 src/tetris/script.js 的 initTetrisPage；
 * 引擎本体在 ./logic：可变实例放 ref（渲染层 canvas 直读，不走 React 状态），
 * React 状态只承载 HUD 数值、阶段与浮层文案。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  TETRIS_ARR,
  TETRIS_DAS,
  TETRIS_MAX_DT,
  TETRIS_SOFT_REPEAT,
  createTetrisCore,
  type TetrisGame,
} from "./logic";

export type TetrisPhase = "menu" | "playing" | "paused" | "over";

/* 存档键与静态线逐字一致，取值为十进制数字字符串，两线互通 */
const BEST_KEY = "app_tetris_best_v1";

/* 触屏设备的浮层文案改为触控话术（桌面保持键盘话术）；CSR 页面初始化时求值一次 */
const IS_TOUCH = typeof window !== "undefined" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;

/* 棋盘浮层内容：isMenu 为 true 时展示像素恐龙与 TETRIS 副标题（仅菜单态） */
export interface TetrisOverlay {
  title: string;
  desc: string;
  btn: string;
  isMenu: boolean;
}

/* HUD 渲染状态：引擎数值每帧与 core 比对按需同步，避免无谓重渲染 */
export interface TetrisHud {
  phase: TetrisPhase;
  score: number;
  lines: number;
  level: number;
  best: number;
  canHold: boolean; // false 时暂存区加蒙层（本块已用）
  musicOn: boolean;
  overlay: TetrisOverlay | null; // playing 态为 null（浮层隐藏）
}

/* 触屏手柄动作（与静态版 data-act 一致） */
export type PadAction = "left" | "right" | "soft" | "rotate-cw" | "hard" | "hold";

interface HeldKeys {
  left: boolean;
  right: boolean;
  soft: boolean;
}

/* 读最高分：静态版同款 Number(...) || 0 语义，存储不可用时按 0 处理 */
function readBest(): number {
  return Number(safeGet(BEST_KEY)) || 0;
}

function createMenuOverlay(): TetrisOverlay {
  return { title: "俄罗斯方块", desc: "", btn: "开始游戏", isMenu: true };
}

export function useTetris() {
  const [hud, setHud] = useState<TetrisHud>(() => ({
    phase: "menu",
    score: 0,
    lines: 0,
    level: 1,
    best: readBest(),
    canHold: true,
    musicOn: false,
    overlay: createMenuOverlay(),
  }));
  const hudRef = useRef(hud);
  hudRef.current = hud;

  /* 引擎实例：菜单态为 null；菜单下用演示实例渲染预告区，未开局也能看到下一个方块（对齐掌机版观感） */
  const gameRef = useRef<TetrisGame | null>(null);
  const demoRef = useRef<TetrisGame | null>(null);
  if (demoRef.current === null) {
    const demo = createTetrisCore();
    demo.start();
    demoRef.current = demo;
  }

  /* 背景音乐实例：首次开启时创建（受浏览器自动播放策略约束，交互后才可出声） */
  const musicRef = useRef<HTMLAudioElement | null>(null);
  /* 组件卸载（路由切走）时停止播放：SPA 页面不会随导航销毁，需手动释放 */
  useEffect(() => {
    return () => {
      musicRef.current?.pause();
    };
  }, []);

  /* 按住连发状态（DAS/ARR、软降）与计时器：不属于渲染状态，放 ref */
  const heldRef = useRef<HeldKeys>({ left: false, right: false, soft: false });
  const heldDirRef = useRef(0); // -1 左 / 1 右（后按覆盖先按）
  const dasTimerRef = useRef(0);
  const arrTimerRef = useRef(0);
  const softTimerRef = useRef(0);

  const setPartial = useCallback((partial: Partial<TetrisHud>) => {
    const next = { ...hudRef.current, ...partial };
    hudRef.current = next;
    setHud(next);
  }, []);

  /* 每帧比对引擎数值与 HUD，变化才触发 React 渲染（对齐静态版每帧 updateHud 的观感） */
  const syncFromCore = useCallback(
    (game: TetrisGame) => {
      const cur = hudRef.current;
      const { score, lines, level, canHold } = game.core;
      if (cur.score !== score || cur.lines !== lines || cur.level !== level || cur.canHold !== canHold) {
        setPartial({ score, lines, level, canHold });
      }
    },
    [setPartial],
  );

  const startGame = useCallback(() => {
    const game = createTetrisCore();
    game.start();
    gameRef.current = game;
    setPartial({ phase: "playing", score: 0, lines: 0, level: 1, canHold: true, overlay: null });
  }, [setPartial]);

  const togglePause = useCallback(() => {
    const phase = hudRef.current.phase;
    if (phase === "playing") {
      setPartial({
        phase: "paused",
        overlay: { title: "已暂停", desc: IS_TOUCH ? "点击屏幕继续" : "按 P 或点击屏幕继续", btn: "继续", isMenu: false },
      });
    } else if (phase === "paused") {
      setPartial({ phase: "playing", overlay: null });
    }
  }, [setPartial]);

  /* 结束结算：更新最高分浮层文案（对齐静态版 endGameIfOver + saveBest） */
  const endGameIfOver = useCallback(
    (game: TetrisGame) => {
      if (!game.core.over || hudRef.current.phase === "over") return;
      const { score, lines } = game.core;
      let best = hudRef.current.best;
      if (score > best) {
        best = score;
        safeSet(BEST_KEY, String(best)); // 与静态版一致：数字字符串落盘
      }
      setPartial({
        phase: "over",
        best,
        overlay: { title: "游戏结束", desc: `本局 ${score} 分 · ${lines} 行`, btn: "再来一局", isMenu: false },
      });
    },
    [setPartial],
  );

  /* 背景音乐：循环播放 0.35 音量；播放被浏览器拒绝时回落为关闭态 */
  const toggleMusic = useCallback(() => {
    if (!musicRef.current) {
      /* 静态版相对路径 music.mp3 在 React 路由下会断，改用 BASE_URL 拼静态资源绝对路径
       * （Vite 构建把 src/ 整体拷入 dist/src，dev 与产物路径都可达；mp3 不复制进 app/） */
      const audio = new Audio(`${import.meta.env.BASE_URL}src/tetris/music.mp3`);
      audio.loop = true;
      audio.volume = 0.35;
      musicRef.current = audio;
    }
    const music = musicRef.current;
    if (hudRef.current.musicOn) {
      music.pause();
      music.currentTime = 0;
      setPartial({ musicOn: false });
    } else {
      music
        .play()
        .then(() => setPartial({ musicOn: true }))
        .catch(() => setPartial({ musicOn: false }));
    }
  }, [setPartial]);

  /* 实体暂存键（仅对局中生效，对齐静态版 hold-btn handler） */
  const pressHold = useCallback(() => {
    const game = gameRef.current;
    if (hudRef.current.phase === "playing" && game) game.doHold();
  }, []);

  /* 触屏手柄按下：与键盘同一动作入口；左右/软降支持按住连发（连发在主循环里驱动） */
  const padDown = useCallback(
    (act: PadAction) => {
      const phase = hudRef.current.phase;
      if (phase === "menu" || phase === "over") {
        startGame(); // 掌机版习惯：任意手柄键开局
        return;
      }
      if (phase !== "playing") return;
      const game = gameRef.current;
      if (!game) return;
      if (act === "left") {
        heldRef.current.left = true;
        heldDirRef.current = -1;
        dasTimerRef.current = 0;
        game.tryMove(-1);
      } else if (act === "right") {
        heldRef.current.right = true;
        heldDirRef.current = 1;
        dasTimerRef.current = 0;
        game.tryMove(1);
      } else if (act === "soft") {
        heldRef.current.soft = true;
      } else if (act === "rotate-cw") {
        game.rotate(1);
      } else if (act === "hard") {
        game.hardDrop();
      } else if (act === "hold") {
        game.doHold();
      }
    },
    [startGame],
  );

  /* 触屏手柄松开（触屏单指，不检查另一方向键状态；与静态版 release 一致） */
  const padUp = useCallback((act: PadAction) => {
    if (act === "left") {
      heldRef.current.left = false;
      if (heldDirRef.current === -1) heldDirRef.current = 0;
      dasTimerRef.current = 0;
    }
    if (act === "right") {
      heldRef.current.right = false;
      if (heldDirRef.current === 1) heldDirRef.current = 0;
      dasTimerRef.current = 0;
    }
    if (act === "soft") heldRef.current.soft = false;
  }, []);

  /* 主循环：rAF 驱动，仅 playing 态推进引擎；卸载/暂停时取消帧回调 */
  useEffect(() => {
    let frameId = 0;
    let lastT = performance.now();
    const loop = (t: number) => {
      frameId = requestAnimationFrame(loop);
      const dt = Math.min(TETRIS_MAX_DT, (t - lastT) / 1000);
      lastT = t;
      const game = gameRef.current;
      if (!game || hudRef.current.phase !== "playing") return;
      // 消行动画期间不处理输入与重力
      if (game.core.clearingRows) {
        game.advance(dt);
      } else {
        // DAS/ARR 水平连发
        if (heldDirRef.current !== 0) {
          dasTimerRef.current += dt;
          if (dasTimerRef.current >= TETRIS_DAS) {
            arrTimerRef.current += dt;
            while (arrTimerRef.current >= TETRIS_ARR) {
              arrTimerRef.current -= TETRIS_ARR;
              if (!game.tryMove(heldDirRef.current)) break;
            }
          }
        }
        // 软降连发
        if (heldRef.current.soft) {
          softTimerRef.current += dt;
          while (softTimerRef.current >= TETRIS_SOFT_REPEAT) {
            softTimerRef.current -= TETRIS_SOFT_REPEAT;
            if (!game.softDrop()) break;
          }
        } else {
          softTimerRef.current = 0;
        }
        game.advance(dt);
      }
      syncFromCore(game);
      endGameIfOver(game);
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [syncFromCore, endGameIfOver]);

  /* 键盘输入：menu/over 按任意键开局；P/Esc 暂停、R 重玩、S 音效；对局中方向/旋转/硬降/暂存 */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const phase = hudRef.current.phase;
      if (phase === "menu" || phase === "over") {
        // 掌机版习惯：按任意键开局（保留刷新/开发者工具等系统键不拦截）
        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key !== "F5" && !e.key.startsWith("F")) {
          if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
          startGame();
        }
        return;
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.code === "KeyR") {
        e.preventDefault();
        startGame();
        return;
      }
      if (e.code === "KeyS") {
        e.preventDefault();
        toggleMusic();
        return;
      }
      if (phase !== "playing") return;
      const game = gameRef.current;
      if (!game) return;
      switch (e.code) {
        case "ArrowLeft":
          // 忽略长按 repeat，连发由 DAS 统一驱动
          if (!e.repeat) {
            heldRef.current.left = true;
            heldDirRef.current = -1;
            dasTimerRef.current = 0;
            arrTimerRef.current = 0;
            game.tryMove(-1);
          }
          e.preventDefault();
          break;
        case "ArrowRight":
          if (!e.repeat) {
            heldRef.current.right = true;
            heldDirRef.current = 1;
            dasTimerRef.current = 0;
            arrTimerRef.current = 0;
            game.tryMove(1);
          }
          e.preventDefault();
          break;
        case "ArrowDown":
          if (!e.repeat) heldRef.current.soft = true;
          e.preventDefault();
          break;
        case "ArrowUp":
        case "KeyX":
          if (!e.repeat) game.rotate(1);
          e.preventDefault();
          break;
        case "KeyZ":
          if (!e.repeat) game.rotate(-1);
          e.preventDefault();
          break;
        case "Space":
          if (!e.repeat) game.hardDrop();
          e.preventDefault();
          break;
        case "KeyC":
        case "ShiftLeft":
        case "ShiftRight":
          if (!e.repeat) game.doHold();
          e.preventDefault();
          break;
        default:
          break;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      // 键盘双方向可同时按住：松开一侧时若另一侧仍按着则切换连发方向
      if (e.code === "ArrowLeft") {
        heldRef.current.left = false;
        if (heldDirRef.current === -1) heldDirRef.current = heldRef.current.right ? 1 : 0;
        dasTimerRef.current = 0;
      }
      if (e.code === "ArrowRight") {
        heldRef.current.right = false;
        if (heldDirRef.current === 1) heldDirRef.current = heldRef.current.left ? -1 : 0;
        dasTimerRef.current = 0;
      }
      if (e.code === "ArrowDown") heldRef.current.soft = false;
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, [startGame, togglePause, toggleMusic]);

  /* 失焦：清按住状态（松开的按键不会再触发 keyup，否则回来后 DAS/软降自动连移）+ 对局自动暂停 */
  useEffect(() => {
    const onBlur = () => {
      heldRef.current.left = false;
      heldRef.current.right = false;
      heldRef.current.soft = false;
      heldDirRef.current = 0;
      dasTimerRef.current = 0;
      arrTimerRef.current = 0;
      softTimerRef.current = 0;
      if (hudRef.current.phase === "playing") togglePause();
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [togglePause]);

  return { hud, gameRef, demoRef, startGame, togglePause, toggleMusic, pressHold, padDown, padUp };
}
