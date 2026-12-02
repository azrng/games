/*
 * 贪吃蛇（React 线重写）：玩法与视觉对齐静态线 src/snake/。
 * 深绿游戏主题为该游戏自身视觉（design-system.yaml 允许的游戏内容配色）；
 * canvas 命令式渲染面：React 管状态与 UI 壳，棋盘每帧按最新状态重绘。
 * 输入：方向键 / WASD、空格开始暂停、棋盘滑动转向、按钮与遮罩点击。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  DIRECTION_VECTORS,
  GRID_WIDTH,
  GRID_HEIGHT,
  SWIPE_THRESHOLD,
  type Cell,
  type Direction,
} from "./logic";
import { useSnakeGame } from "./useSnakeGame";

const BOARD_SIZE = 480; // canvas 物理像素（20×20 格，每格 24px）

/* 绘制配色：蛇头高亮、蛇身两档绿色交替、食物对比橙（与静态线一致） */
const COLORS = {
  boardBase: "#0c1a11",
  boardAlt: "#122315",
  head: "#86efac",
  bodyA: "#22c55e",
  bodyB: "#1aa34e",
  food: "#fb923c",
  eye: "#0c2a16",
};

/* 手绘圆角矩形路径，避免依赖兼容性较差的 ctx.roundRect */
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

function drawSnakeCell(ctx: CanvasRenderingContext2D, cell: Cell, cellSize: number, color: string) {
  ctx.fillStyle = color;
  traceRoundRect(ctx, cell.x * cellSize + 1, cell.y * cellSize + 1, cellSize - 2, cellSize - 2, cellSize * 0.32);
  ctx.fill();
}

/* 蛇头按当前方向点两只眼睛 */
function drawSnakeEyes(ctx: CanvasRenderingContext2D, head: Cell, cellSize: number, direction: Direction) {
  const vector = DIRECTION_VECTORS[direction];
  const centerX = head.x * cellSize + cellSize / 2;
  const centerY = head.y * cellSize + cellSize / 2;
  const forwardOffset = cellSize * 0.18;
  const sideOffset = cellSize * 0.16;
  const sideX = vector.x === 0 ? sideOffset : 0;
  const sideY = vector.y === 0 ? sideOffset : 0;
  ctx.fillStyle = COLORS.eye;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(centerX + vector.x * forwardOffset + sideX * sign, centerY + vector.y * forwardOffset + sideY * sign, Math.max(1.5, cellSize * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
}

/* 按状态快照绘制整帧：底色棋盘格 → 食物 → 蛇身 → 蛇眼 */
function drawGame(ctx: CanvasRenderingContext2D, snapshot: { snake: Cell[]; food: Cell | null; direction: Direction }) {
  const boardSize = BOARD_SIZE;
  const cellSize = boardSize / GRID_WIDTH;

  ctx.fillStyle = COLORS.boardBase;
  ctx.fillRect(0, 0, boardSize, boardSize);
  ctx.fillStyle = COLORS.boardAlt;
  for (let y = 0; y < GRID_HEIGHT; y += 1) {
    for (let x = 0; x < GRID_WIDTH; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
      }
    }
  }

  if (snapshot.food) {
    ctx.fillStyle = COLORS.food;
    ctx.beginPath();
    ctx.arc(snapshot.food.x * cellSize + cellSize / 2, snapshot.food.y * cellSize + cellSize / 2, cellSize * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let index = snapshot.snake.length - 1; index >= 0; index -= 1) {
    const cell = snapshot.snake[index];
    if (index === 0) drawSnakeCell(ctx, cell, cellSize, COLORS.head);
    else drawSnakeCell(ctx, cell, cellSize, index % 2 === 0 ? COLORS.bodyA : COLORS.bodyB);
  }
  if (snapshot.snake.length > 0) {
    drawSnakeEyes(ctx, snapshot.snake[0], cellSize, snapshot.direction);
  }
}

export default function SnakeGamePage() {
  const { state, startGame, pauseGame, resumeGame, enqueueDirection } = useSnakeGame();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchStartRef = useRef({ x: 0, y: 0 });

  /* rAF 主循环每帧重绘棋盘（读 ref 最新状态，绘制本身不触发 React 渲染） */
  const drawRef = useRef<() => void>(() => {});
  drawRef.current = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    drawGame(ctx, { snake: state.snake, food: state.food, direction: state.direction });
  };
  useEffect(() => {
    let frameId = 0;
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      drawRef.current();
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, []);

  /* 棋盘滑动转向：touchend 位移超阈值判定方向（监听在 canvas 上，passive 即可） */
  const onTouchStart = (event: React.TouchEvent) => {
    touchStartRef.current = { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY };
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const deltaX = event.changedTouches[0].clientX - touchStartRef.current.x;
    const deltaY = event.changedTouches[0].clientY - touchStartRef.current.y;
    if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD) return;
    const direction = Math.abs(deltaX) > Math.abs(deltaY) ? (deltaX > 0 ? "right" : "left") : deltaY > 0 ? "down" : "up";
    enqueueDirection(direction);
  };

  const bestText = state.storageAvailable ? String(state.best) : "—";
  const bestPill = state.storageAvailable ? `最佳 ${state.best}` : "最佳 —";
  const overlayText = state.phase === "idle" ? "点开始或按空格" : state.phase === "paused" ? "已暂停" : null;
  const showOverlay = overlayText !== null;

  return (
    <GameShell title="贪吃蛇 - 游戏平台">
      <div
        className="min-h-[100dvh] text-[#edfaf0]"
        style={{
          background:
            "radial-gradient(circle at 20% 8%, rgba(34,197,94,0.14), transparent 44%), radial-gradient(circle at 82% 88%, rgba(74,222,128,0.1), transparent 46%), linear-gradient(180deg, #132417 0%, #0e1611 100%)",
        }}
      >
        <main className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-16 pb-5 max-[680px]:pt-[60px]">
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8aab92]">Snake</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] max-[360px]:text-2xl">贪吃蛇</h1>
            </div>
            <div className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[rgba(34,197,94,0.16)] px-4 font-extrabold text-[#4ade80]">
              {bestPill}
            </div>
          </header>

          <section className="grid grid-cols-3 gap-2" aria-label="本局状态">
            {[
              { label: "得分", value: String(state.score) },
              { label: "长度", value: String(state.snake.length) },
              { label: "最高", value: bestText },
            ].map((card) => (
              <article
                key={card.label}
                className="min-h-[66px] rounded-md border border-[#28482f] bg-[rgba(22,36,27,0.82)] px-2.5 py-2.5 shadow-[0_10px_24px_rgba(3,12,6,0.4)]"
              >
                <span className="m-0 block text-xs font-extrabold tracking-[0.08em] uppercase text-[#8aab92]">{card.label}</span>
                <strong className="mt-1.5 block text-xl leading-none">{card.value}</strong>
              </article>
            ))}
          </section>

          <section className="flex flex-1 items-center justify-center" aria-label="贪吃蛇棋盘">
            <div className="w-[min(100%,calc(100dvh-360px))] max-w-[440px] min-w-[264px] rounded-[24px] border border-[#28482f] bg-[rgba(22,36,27,0.85)] p-2.5 shadow-[0_18px_40px_rgba(3,12,6,0.55)] sm:p-4">
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={BOARD_SIZE}
                  height={BOARD_SIZE}
                  className="block h-auto w-full rounded-md [touch-action:none]"
                  onTouchStart={onTouchStart}
                  onTouchEnd={onTouchEnd}
                  aria-label="贪吃蛇画布"
                />
                {showOverlay && (
                  <div
                    className="absolute inset-0 z-2 flex cursor-pointer items-center justify-center rounded-md bg-[rgba(6,14,9,0.66)] backdrop-blur-[3px]"
                    onClick={() => {
                      if (state.phase === "idle") startGame();
                    }}
                  >
                    <p className="m-0 px-3 text-base leading-relaxed font-bold">{overlayText}</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-relaxed text-[#8aab92]">
            方向键 / WASD 或在棋盘上滑动转向，吃食物变长提速，别撞墙、别咬到自己。
          </p>

          <footer className="grid grid-cols-3 gap-2.5">
            {/* 三键语义与静态线一致：开始（待机/结束后）、暂停/继续（对局中）、重开（非待机） */}
            <button
              type="button"
              disabled={state.phase !== "idle" && state.phase !== "over"}
              onClick={startGame}
              className={cn(
                "min-h-12 rounded-md border border-[#28482f] bg-[rgba(22,36,27,0.85)] font-bold shadow-[0_10px_24px_rgba(3,12,6,0.4)] transition-[transform,opacity] duration-120 active:scale-[0.97]",
                "disabled:cursor-not-allowed disabled:opacity-45",
              )}
            >
              开始
            </button>
            <button
              type="button"
              disabled={state.phase !== "running" && state.phase !== "paused"}
              onClick={state.phase === "paused" ? resumeGame : pauseGame}
              className={cn(
                "min-h-12 rounded-md border border-[#28482f] bg-[rgba(22,36,27,0.85)] font-bold shadow-[0_10px_24px_rgba(3,12,6,0.4)] transition-[transform,opacity] duration-120 active:scale-[0.97]",
                "disabled:cursor-not-allowed disabled:opacity-45",
              )}
            >
              {state.phase === "paused" ? "继续" : "暂停"}
            </button>
            <button
              type="button"
              disabled={state.phase === "idle"}
              onClick={startGame}
              className={cn(
                "min-h-12 rounded-md border border-[#28482f] bg-[rgba(22,36,27,0.85)] font-bold shadow-[0_10px_24px_rgba(3,12,6,0.4)] transition-[transform,opacity] duration-120 active:scale-[0.97]",
                "disabled:cursor-not-allowed disabled:opacity-45",
              )}
            >
              重开
            </button>
          </footer>
        </main>

        {/* 结算弹窗：底部卡片（对齐静态线 overlay-modal） */}
        {state.phase === "over" && (
          <section
            className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(4,10,6,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="游戏结算"
              className="w-full max-w-[460px] rounded-[28px] border border-[#28482f] bg-[#17281d] p-6 shadow-[0_30px_70px_rgba(3,12,6,0.65)]"
            >
              <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8aab92]">Game Over</p>
              <h2 className="mt-1 mb-0 text-[26px] leading-[1.08]">{state.victory ? "通关！蛇占满了棋盘" : "游戏结束"}</h2>
              {state.isRecord && (
                <p className="mt-3 inline-flex min-h-[34px] items-center rounded-full bg-[rgba(34,197,94,0.16)] px-3.5 font-extrabold text-[#4ade80] [animation:record-pulse_1.4s_ease-in-out_infinite]">
                  破纪录！新纪录 {state.score} 分
                </p>
              )}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {[
                  { label: "本局得分", value: String(state.score) },
                  { label: "蛇身长度", value: String(state.snake.length) },
                  { label: "历史最高", value: String(state.best) },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-[#28482f] bg-[#121c15] p-3">
                    <span className="block text-xs font-extrabold tracking-[0.08em] uppercase text-[#8aab92]">{item.label}</span>
                    <strong className="mt-1.5 block text-xl">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-1">
                <button
                  type="button"
                  onClick={startGame}
                  className="min-h-[52px] cursor-pointer rounded-md bg-[#22c55e] text-base font-extrabold text-[#052e14] shadow-[0_14px_28px_rgba(34,197,94,0.25)] transition-transform duration-120 active:scale-[0.97]"
                >
                  再来一局
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
