/*
 * 炫酷 2048（React 线重写）：玩法与视觉对齐静态线 src/2048/。
 * 紫色渐变 + 毛玻璃容器 + 橙色渐变标题/按钮属该游戏自身视觉（design-system.yaml 允许的游戏内容配色）；
 * 方块配色沿用经典 2048 色板，>2048 使用 tile-super 渐变（静态版挂类遗漏，此处修正）。
 * 输入：方向键 / WASD、棋盘区域触屏滑动（原生监听保证 preventDefault 生效）。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { GRID_SIZE } from "./logic";
import { useGame2048, type DisplayTile, type MoveDir } from "./useGame2048";

/* 经典 2048 方块配色：值 → 背景/文字（>2048 走 super 渐变） */
const TILE_STYLES: Record<number, string> = {
  2: "bg-[#eee4da] text-[#776e65]",
  4: "bg-[#ede0c8] text-[#776e65]",
  8: "bg-[#f2b179] text-white",
  16: "bg-[#f59563] text-white",
  32: "bg-[#f67c5f] text-white",
  64: "bg-[#f65e3b] text-white",
  128: "bg-[#edcf72] text-white shadow-[0_0_10px_rgba(243,215,116,0.5),0_0_10px_rgba(243,215,116,0.5)]",
  256: "bg-[#edcc61] text-white shadow-[0_0_10px_rgba(243,215,116,0.5),0_0_10px_rgba(243,215,116,0.5)]",
  512: "bg-[#edc850] text-white shadow-[0_0_10px_rgba(243,215,116,0.5),0_0_10px_rgba(243,215,116,0.5)]",
  1024: "bg-[#edc53f] text-white shadow-[0_0_10px_rgba(243,215,116,0.5),0_0_10px_rgba(243,215,116,0.5)]",
  2048: "bg-gradient-to-br from-[#ff7e5f] to-[#feb47b] text-white shadow-[0_0_10px_rgba(243,215,116,0.5),0_0_10px_rgba(243,215,116,0.5)]",
};

const TILE_SUPER_STYLE = "bg-gradient-to-br from-[#3a1c71] via-[#d76d77] to-[#ffaf7b] text-white";

/* 字号随位数收敛（与静态线口径一致） */
function tileFontClass(value: number): string {
  if (value >= 4096) return "text-[0.8rem]";
  if (value >= 1024) return "text-base";
  if (value >= 128) return "text-xl";
  return "text-2xl";
}

const KEY_DIRS: Record<string, MoveDir> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  a: "left",
  d: "right",
  w: "up",
  s: "down",
};

/* 滑动方向判定阈值与静态线一致（>10px，主轴判定） */
function swipeDir(dx: number, dy: number): MoveDir | null {
  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) return dx > 0 ? "right" : "left";
  if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) return dy > 0 ? "down" : "up";
  return null;
}

function Tile({ tile }: { tile: DisplayTile }) {
  const superStyle = tile.value > 2048;
  /* 与空格层共用网格几何：cell 宽由变量统一推导，方块与空格逐格对齐（修正静态版 25% 步进的累积漂移） */
  return (
    <div
      className={cn(
        "absolute flex items-center justify-center rounded-lg font-bold transition-all duration-150 ease-out",
        tileFontClass(tile.value),
        superStyle ? TILE_SUPER_STYLE : TILE_STYLES[tile.value],
        tile.effect === "new" && "animate-[tile-appear_0.2s_ease]",
        tile.effect === "merged" && "z-20 animate-[tile-merge_0.3s_ease]",
      )}
      style={{
        left: `calc(var(--board-pad) + ${tile.x} * (var(--cell-w) + var(--tile-gap)))`,
        top: `calc(var(--board-pad) + ${tile.y} * (var(--cell-w) + var(--tile-gap)))`,
        width: "var(--cell-w)",
        height: "var(--cell-w)",
      }}
    >
      {tile.value}
    </div>
  );
}

export default function Game2048Page() {
  const { state, tiles, scorePops, move, newGame, undo, keepPlaying } = useGame2048();
  const gridAreaRef = useRef<HTMLDivElement>(null);

  /* 键盘输入：方向键阻止页面滚动 */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const dir = KEY_DIRS[event.key];
      if (!dir) return;
      event.preventDefault();
      move(dir);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [move]);

  /* 触屏滑动：React 合成事件在部分场景为被动监听，preventDefault 需原生监听 */
  useEffect(() => {
    const area = gridAreaRef.current;
    if (!area) return;
    let startX = 0;
    let startY = 0;

    const onTouchStart = (event: TouchEvent) => {
      event.preventDefault();
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    };
    const onTouchEnd = (event: TouchEvent) => {
      event.preventDefault();
      const dx = event.changedTouches[0].clientX - startX;
      const dy = event.changedTouches[0].clientY - startY;
      const dir = swipeDir(dx, dy);
      if (dir) move(dir);
    };
    const onTouchMove = (event: TouchEvent) => {
      event.preventDefault();
    };

    area.addEventListener("touchstart", onTouchStart, { passive: false });
    area.addEventListener("touchend", onTouchEnd, { passive: false });
    area.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      area.removeEventListener("touchstart", onTouchStart);
      area.removeEventListener("touchend", onTouchEnd);
      area.removeEventListener("touchmove", onTouchMove);
    };
  }, [move]);

  const showWin = state.won && !state.keepPlayingAfterWin;
  const terminated = showWin || state.over;

  return (
    <GameShell title="炫酷 2048">
      <div className="flex min-h-[100dvh] justify-center bg-[linear-gradient(135deg,#8a2be2,#4b0082)] p-5 text-white">
        <div className="my-auto w-full max-w-[500px] rounded-[20px] bg-white/10 p-[25px] shadow-[0_10px_30px_rgba(0,0,0,0.3)] backdrop-blur-[10px] max-[480px]:p-4">
          <header className="mb-5 flex items-center justify-between">
            <h1 className="m-0 bg-gradient-to-r from-[#ff7e5f] to-[#feb47b] bg-clip-text text-[2.5rem] leading-tight font-bold text-transparent max-[480px]:text-[1.8rem]">
              炫酷 2048
            </h1>
            <div className="relative flex gap-2.5">
              <div className="min-w-20 rounded-[10px] bg-white/20 px-4 py-2.5 text-center shadow-[0_4px_6px_rgba(0,0,0,0.1)] max-[480px]:min-w-[70px] max-[480px]:px-3 max-[480px]:py-2">
                <span className="mb-1 block text-[0.8rem] tracking-[1px] uppercase">分数</span>
                <span className="text-[1.2rem] font-semibold max-[480px]:text-base">{state.score}</span>
              </div>
              <div className="min-w-20 rounded-[10px] bg-white/20 px-4 py-2.5 text-center shadow-[0_4px_6px_rgba(0,0,0,0.1)] max-[480px]:min-w-[70px] max-[480px]:px-3 max-[480px]:py-2">
                <span className="mb-1 block text-[0.8rem] tracking-[1px] uppercase">最高分</span>
                <span className="text-[1.2rem] font-semibold max-[480px]:text-base">{state.best}</span>
              </div>
              {/* 合并加分漂浮提示（+N，0.8s 后移除） */}
              {scorePops.map((pop) => (
                <span
                  key={pop.key}
                  className="pointer-events-none absolute right-7 text-[1.2rem] font-bold whitespace-nowrap text-white [text-shadow:0_0_5px_rgba(255,126,95,0.8)] animate-[score-addition_0.8s_ease-out_forwards]"
                >
                  +{pop.value}
                </span>
              ))}
            </div>
          </header>

          <div className="mb-5 flex justify-between">
            <button
              type="button"
              onClick={newGame}
              className="cursor-pointer rounded-[30px] bg-gradient-to-r from-[#ff7e5f] to-[#feb47b] px-5 py-2.5 font-semibold text-white shadow-[0_4px_6px_rgba(0,0,0,0.1)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_6px_8px_rgba(0,0,0,0.15)] active:translate-y-0 max-[480px]:px-4 max-[480px]:py-2 max-[480px]:text-[0.9rem]"
            >
              新游戏
            </button>
            <button
              type="button"
              onClick={undo}
              className="cursor-pointer rounded-[30px] bg-gradient-to-r from-[#ff7e5f] to-[#feb47b] px-5 py-2.5 font-semibold text-white shadow-[0_4px_6px_rgba(0,0,0,0.1)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_6px_8px_rgba(0,0,0,0.15)] active:translate-y-0 max-[480px]:px-4 max-[480px]:py-2 max-[480px]:text-[0.9rem]"
            >
              撤销
            </button>
          </div>

          <div ref={gridAreaRef} className="relative mb-5 aspect-square overflow-hidden rounded-[10px]">
            {/* 背景空格（绝对定位铺满正方形棋盘区，网格变量与方块层共享） */}
            <div
              className="absolute inset-0 grid grid-cols-4 grid-rows-4 gap-[var(--tile-gap)] rounded-[10px] bg-white/15 p-[var(--board-pad)]"
              style={{ "--tile-gap": "10px", "--board-pad": "10px", "--cell-w": "calc((100% - 2 * var(--board-pad) - 3 * var(--tile-gap)) / 4)" } as React.CSSProperties}
            >
              {Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, index) => (
                <div key={index} className="rounded-lg bg-white/10" />
              ))}
            </div>
            {/* 滑动/合并/出现的方块层 */}
            <div
              className="absolute inset-0 z-2"
              style={{ "--tile-gap": "10px", "--board-pad": "10px", "--cell-w": "calc((100% - 2 * var(--board-pad) - 3 * var(--tile-gap)) / 4)" } as React.CSSProperties}
            >
              {tiles.map((tile) => (
                <Tile key={tile.key} tile={tile} />
              ))}
            </div>

            {/* 胜利 / 结束遮罩（覆盖棋盘区，语义与静态线一致） */}
            {terminated && (
              <div
                className={cn(
                  "absolute inset-0 z-30 flex animate-[overlay-fade_0.5s_ease] flex-col items-center justify-center rounded-[10px] text-center",
                  showWin ? "bg-[rgba(237,194,46,0.5)]" : "bg-[rgba(238,64,86,0.5)]",
                )}
              >
                <p className="mb-5 text-[1.5rem] font-semibold">{showWin ? "游戏胜利！" : "游戏结束！"}</p>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={newGame}
                    className="cursor-pointer rounded-[30px] bg-gradient-to-r from-[#ff7e5f] to-[#feb47b] px-5 py-2.5 font-semibold text-white shadow-[0_4px_6px_rgba(0,0,0,0.1)] transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
                  >
                    再试一次
                  </button>
                  {showWin && (
                    <button
                      type="button"
                      onClick={keepPlaying}
                      className="cursor-pointer rounded-[30px] bg-gradient-to-r from-[#ff7e5f] to-[#feb47b] px-5 py-2.5 font-semibold text-white shadow-[0_4px_6px_rgba(0,0,0,0.1)] transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
                    >
                      继续游戏
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-[10px] bg-white/10 p-4 text-[0.9rem] leading-[1.4] max-[480px]:p-2.5 max-[480px]:text-[0.8rem]">
            <p className="m-0">使用方向键 / WASD 或滑动移动方块，相同数字合并翻倍，合成 2048 即获胜。</p>
          </div>
        </div>
      </div>
    </GameShell>
  );
}
