/*
 * 打砖块（React 线重写）：玩法与视觉对齐静态线 src/breakout/。
 * 深蓝游戏主题为该游戏自身视觉（design-system.yaml 允许的游戏内容配色）；
 * canvas 命令式渲染面：React 管状态与 UI 壳，棋盘按模拟核心逐帧重绘。
 * 输入：鼠标移动 / 触屏拖动 / 方向键控板，点击或空格发射，空格暂停。
 * 专属 @keyframes（boRecordPulse）由页面自带 <style> 承载，不改共享样式文件。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  BALL_RADIUS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BRICK_CELL_H,
  BRICK_CELL_W,
  BRICK_HEIGHT,
  BRICK_WIDTH,
  GRID_LEFT,
  GRID_TOP,
  INITIAL_LIVES,
  PADDLE_HEIGHT,
  PADDLE_WIDTH,
  PADDLE_Y,
  TOTAL_LEVELS,
  type BallState,
  type Layout,
} from "./logic";
import { useBreakout, type Phase } from "./useBreakout";

/* 破纪录徽标脉冲（静态线 recordPulse 的逐值重写）：仅本页面使用 */
const BREAKOUT_KEYFRAMES = `
@keyframes boRecordPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(96, 165, 250, 0.45); }
  50% { box-shadow: 0 0 0 6px rgba(96, 165, 250, 0); }
}
`;

/* 页面底色：双色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 20% 8%, rgba(37, 99, 235, 0.16), transparent 44%), radial-gradient(circle at 82% 88%, rgba(96, 165, 250, 0.1), transparent 46%), linear-gradient(180deg, #111b3e 0%, #0b1226 100%)",
} as const;

/* 绘制配色：砖块按行取蓝色系由浅到深，与平台主色呼应（与静态线一致） */
const BRICK_ROW_COLORS = ["#8db9ff", "#77aaff", "#6199fd", "#4b8bf9", "#3780f4", "#2563eb", "#1d4ed8"];
const COLORS = {
  boardBase: "#0d1530",
  paddle: "#60a5fa",
  ball: "#f8fafc",
  hint: "rgba(234, 240, 255, 0.88)",
};
const HINT_FONT = 'bold 20px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8d99c7]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-md border border-[#28366b] bg-[rgba(20,29,58,0.85)] font-bold text-[#eaf0ff]",
  "shadow-[0_10px_24px_rgba(3,8,26,0.4)] transition-[transform,opacity] duration-[120ms] active:scale-[0.97]",
  "disabled:cursor-not-allowed disabled:opacity-45",
);
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#2563eb] text-base font-extrabold text-[#f8fbff] shadow-[0_14px_28px_rgba(37,99,235,0.3)] transition-transform duration-[120ms] active:scale-[0.97]";
const OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(4,8,24,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-[min(100%,460px)] rounded-[28px] border border-[#28366b] bg-[#16204a] p-6 shadow-[0_30px_70px_rgba(3,8,26,0.65)]";

/* 待机 / 待发 / 暂停时在棋盘中央给操作提示（与静态线 drawBoardHint 一致） */
function boardHintText(phase: Phase): string {
  if (phase === "idle") return "点「开始」或按空格开局";
  if (phase === "ready") return "点击 / 空格发射小球";
  if (phase === "paused") return "已暂停 — 空格继续";
  return "";
}

/* 手绘圆角矩形路径，避免依赖兼容性较差的 ctx.roundRect API */
function traceRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/* 按状态快照绘制整帧：底色 → 砖阵（按行取色）→ 挡板 → 球 → 中央提示 */
function drawGame(
  ctx: CanvasRenderingContext2D,
  snapshot: { phase: Phase; layout: Layout | null; ball: BallState; paddleX: number },
  renderScale: number,
) {
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  ctx.fillStyle = COLORS.boardBase;
  ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

  const layout = snapshot.layout;
  if (layout !== null) {
    for (let row = 0; row < layout.rows; row += 1) {
      const color = BRICK_ROW_COLORS[row % BRICK_ROW_COLORS.length];
      for (let col = 0; col < layout.cols; col += 1) {
        if (!layout.bricks[row][col]) continue;
        ctx.fillStyle = color;
        traceRoundRect(ctx, GRID_LEFT + col * BRICK_CELL_W, GRID_TOP + row * BRICK_CELL_H, BRICK_WIDTH, BRICK_HEIGHT, 6);
        ctx.fill();
      }
    }
  }

  ctx.fillStyle = COLORS.paddle;
  traceRoundRect(ctx, snapshot.paddleX - PADDLE_WIDTH / 2, PADDLE_Y, PADDLE_WIDTH, PADDLE_HEIGHT, 7);
  ctx.fill();

  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(snapshot.ball.x, snapshot.ball.y, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();

  const hint = boardHintText(snapshot.phase);
  if (hint !== "") {
    ctx.fillStyle = COLORS.hint;
    ctx.font = HINT_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(hint, BOARD_WIDTH / 2, BOARD_HEIGHT / 2 + 40);
  }
}

export default function BreakoutPage() {
  const {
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
  } = useBreakout();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderScaleRef = useRef(1);

  /* 屏幕横坐标 → 逻辑横坐标：按 canvas 实际显示宽度换算（考虑 CSS 等比缩放） */
  const toLogicX = (clientX: number): number => {
    const canvas = canvasRef.current;
    const core = coreRef.current;
    if (canvas === null || core === null) return 0;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return core.paddleX;
    return ((clientX - rect.left) / rect.width) * BOARD_WIDTH;
  };

  /* 绘制闭包：每帧从模拟核心直读最新状态（不经过 React 渲染） */
  const drawRef = useRef<() => void>(() => {});
  drawRef.current = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const core = coreRef.current;
    if (ctx === null || ctx === undefined || core === null) return;
    drawGame(ctx, { phase: core.phase, layout: core.layout, ball: core.ball, paddleX: core.paddleX }, renderScaleRef.current);
  };

  /* 指针控板：暂停态没有绘制循环，移动后补画一帧保持跟手 */
  const movePaddle = (clientX: number) => {
    setPaddleCenter(toLogicX(clientX));
    drawRef.current();
  };
  const movePaddleRef = useRef(movePaddle);
  movePaddleRef.current = movePaddle;

  /* 渲染缩放：canvas 物理像素 = 逻辑尺寸 × 容器宽缩放比 × dpr（对齐静态线 resizeCanvas） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const resize = () => {
      const clientWidth = canvas.clientWidth;
      const fitScale = clientWidth > 0 ? clientWidth / BOARD_WIDTH : 1;
      const dpr = window.devicePixelRatio || 1;
      renderScaleRef.current = fitScale * dpr;
      canvas.width = Math.round(BOARD_WIDTH * renderScaleRef.current);
      canvas.height = Math.round(BOARD_HEIGHT * renderScaleRef.current);
      drawRef.current();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  /* 绘制循环：对局进行中逐帧重绘；暂停 / 弹窗 / 待机即 cancel，静止态补画一帧（提示文案） */
  useEffect(() => {
    const simulating = ui.modal === "" && (ui.phase === "running" || ui.phase === "ready");
    if (!simulating) {
      drawRef.current();
      return;
    }
    let frameId = 0;
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      drawRef.current();
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [ui.modal, ui.phase]);

  /* 触屏拖动控板：touchmove 需非被动监听阻断默认滚动（React 合成事件为被动，改挂原生监听） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onTouchMove = (event: TouchEvent) => {
      event.preventDefault();
      movePaddleRef.current(event.touches[0].clientX);
    };
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => canvas.removeEventListener("touchmove", onTouchMove);
  }, []);

  const livesText = "●".repeat(ui.lives) + "○".repeat(Math.max(0, INITIAL_LIVES - ui.lives));
  /* 主按钮文案随阶段切换（对齐静态线 syncButtons） */
  const primaryLabel =
    ui.phase === "running" ? "暂停" : ui.phase === "paused" ? "继续" : ui.phase === "ready" ? "发射" : ui.phase === "over" ? "重开" : "开始";

  /* 三种结算共用弹窗：文案随种类切换（对齐静态线 showResultModal） */
  const resultOpen = ui.modal === "clear" || ui.modal === "win" || ui.modal === "lose";
  const resultEyebrow = ui.modal === "clear" ? "Level Clear" : ui.modal === "win" ? "You Win" : "Game Over";
  const resultTitle = ui.modal === "clear" ? `第 ${ui.level} 关过关！` : ui.modal === "win" ? "🎉 通关！六层砖阵全清！" : "命尽收场";
  const resultPrimaryLabel = ui.modal === "clear" ? "下一关" : ui.modal === "win" ? "再玩一次" : "再来一次";

  return (
    <GameShell title="打砖块 - 游戏平台">
      <style>{BREAKOUT_KEYFRAMES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#eaf0ff] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局，顶部为悬浮返回按钮预留安全区 */}
        <main
          aria-label="打砖块"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[calc(max(16px,env(safe-area-inset-top))+48px)] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Breakout</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] max-[360px]:text-[24px]">打砖块</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[96px] items-center justify-center rounded-full bg-[rgba(37,99,235,0.2)] px-4 font-extrabold text-[#60a5fa] max-[360px]:min-w-[84px] max-[360px]:text-[14px]"
            >
              第 {ui.level}/{TOTAL_LEVELS} 关
            </div>
          </header>

          <section aria-label="本局状态" className="grid grid-cols-3 gap-2">
            {[
              { label: "总分", value: String(ui.score) },
              { label: "本关剩余", value: String(ui.bricksLeft) },
              { label: "命", value: livesText },
            ].map((card) => (
              <article
                key={card.label}
                className="min-h-[66px] min-w-0 rounded-md border border-[#28366b] bg-[rgba(20,29,58,0.82)] px-[9px] py-[10px] shadow-[0_10px_24px_rgba(3,8,26,0.4)]"
              >
                <span className={cn(EYEBROW_CLASS, "block")}>{card.label}</span>
                <strong className="mt-1.5 block text-xl leading-none">{card.value}</strong>
              </article>
            ))}
          </section>

          <section aria-label="打砖块棋盘" className="flex flex-1 items-center justify-center">
            {/* 逻辑画布 480×640（3:4），宽度随容器与视口高度收缩，高度按比例跟随 */}
            <canvas
              ref={canvasRef}
              width={BOARD_WIDTH}
              height={BOARD_HEIGHT}
              aria-label="打砖块画布"
              className="block h-auto w-[min(100%,calc((100dvh-400px)*0.75))] min-w-[248px] max-w-[420px] rounded-[24px] border border-[#28366b] bg-[#0d1530] shadow-[0_18px_40px_rgba(3,8,26,0.55)] [touch-action:none]"
              onMouseMove={(event) => movePaddle(event.clientX)}
              onClick={handleBoardClick}
              onTouchStart={(event) => movePaddle(event.touches[0].clientX)}
            />
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#8d99c7] max-[360px]:text-[12px]">
            移动鼠标 / 方向键 / 触屏拖动控板，点击或按空格发射；空格暂停。
          </p>

          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" onClick={primaryAction} className={GHOST_BTN_CLASS}>
              {primaryLabel}
            </button>
            <button type="button" onClick={restart} disabled={ui.phase === "idle"} className={GHOST_BTN_CLASS}>
              重开
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              选关
            </button>
          </footer>
        </main>

        {/* 结算弹窗：过关（下一关）/ 通关（庆祝）/ 失败（总分+最高分+破纪录） */}
        {resultOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="breakout-result-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>{resultEyebrow}</p>
              <h2 id="breakout-result-title" className="mt-1 mb-0 text-[26px] leading-[1.08] max-[360px]:text-[22px]">
                {resultTitle}
              </h2>
              {ui.isRecord && (
                <p className="mt-3 inline-flex min-h-[34px] items-center rounded-full bg-[rgba(37,99,235,0.2)] px-3.5 font-extrabold text-[#60a5fa] [animation:boRecordPulse_1.4s_ease-in-out_infinite]">
                  破纪录！新纪录 {ui.score} 分
                </p>
              )}
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                {[
                  { label: "总分", value: String(ui.score) },
                  { label: "最高分", value: String(ui.best) },
                  { label: "当前关卡", value: String(ui.level) },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-[#28366b] bg-[#101832] p-3">
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-1.5 block text-xl">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
                  选关
                </button>
                <button type="button" onClick={handleResultPrimary} className={PRIMARY_BTN_CLASS}>
                  {resultPrimaryLabel}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 选关弹窗：1-6 关网格，未解锁的置灰不可点，当前关主色高亮 */}
        {ui.modal === "levels" && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="breakout-level-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="breakout-level-title" className="mt-1 mb-0 text-[26px] leading-[1.08] max-[360px]:text-[22px]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto">
                {Array.from({ length: TOTAL_LEVELS }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > pickerUnlocked;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => pickLevel(level)}
                      className={cn(
                        "min-h-[52px] rounded-md border border-[#28366b] bg-[#101832] font-extrabold text-[#eaf0ff]",
                        !locked && "cursor-pointer",
                        locked && "cursor-not-allowed opacity-[0.38]",
                        level === ui.level && "border-[#2563eb] bg-[#2563eb] text-[#f8fbff]",
                      )}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] grid grid-cols-1">
                <button type="button" onClick={closeLevels} className={PRIMARY_BTN_CLASS}>
                  返回游戏
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
