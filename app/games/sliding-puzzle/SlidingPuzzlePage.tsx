/*
 * 滑块数字华容道（React 线重写）：玩法与视觉逐值对齐静态线 src/sliding-puzzle/。
 * 蓝白清新配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影对齐静态线 style.css，本游戏专属样式（方块多层渐变、
 * 提示高亮、滑动 / 通关波浪 / 彩带等 keyframes）由页面自带 <style> 承载（sp- 前缀），
 * 不改共享样式文件。
 * 交互：点击滑块滑入空格、触屏滑动（18px 阈值）、撤销 / 提示（每局 3 次）/ 打乱 / 重置、
 * 尺寸选择（3×3/4×4/5×5）与通关结算（星级 + 双最佳纪录）。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { formatTime } from "./logic";
import { useSlidingPuzzle } from "./useSlidingPuzzle";

/* 静态线 statBump / tileSlide / solvedPulse / hintPulse / overlayFade / sheetUp /
   confettiFall 与方块视觉的逐值重写：仅本游戏使用（sp- 前缀防冲突） */
const SLIDING_PUZZLE_STYLES = `
@keyframes spStatBump {
  40% { transform: scale(1.3); color: #2957c8; }
}
@keyframes spTileSlide {
  from {
    transform: translate(
      calc(var(--slide-x, 0) * (100% + var(--gap, 8px))),
      calc(var(--slide-y, 0) * (100% + var(--gap, 8px)))
    );
  }
  to { transform: translate(0, 0); }
}
@keyframes spSolvedPulse {
  35% {
    transform: translateY(-7%) scale(1.05);
    box-shadow: 0 16px 28px rgba(20, 143, 128, 0.38), inset 0 2px 0 rgba(255, 255, 255, 0.32);
  }
}
@keyframes spHintPulse {
  50% { transform: scale(1.05); }
}
@keyframes spOverlayFade {
  from { opacity: 0; }
}
@keyframes spSheetUp {
  from { opacity: 0; transform: translateY(48px); }
}
@keyframes spConfettiFall {
  0% { opacity: 1; transform: translateY(0) rotate(0deg); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translateY(110vh) rotate(var(--rot, 540deg)); }
}

.sp-board {
  gap: var(--gap, 8px);
  background: linear-gradient(160deg, #ffffff 0%, #eef2fa 100%);
  box-shadow: 0 18px 40px rgba(31, 50, 81, 0.12), inset 0 2px 6px rgba(31, 50, 81, 0.06);
}
.sp-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: clamp(10px, 3vw, 18px);
  background: linear-gradient(160deg, #5a7fe0 0%, #2957c8 55%, #1e46ab 100%);
  color: #ffffff;
  text-shadow: 0 2px 3px rgba(15, 35, 90, 0.4);
  box-shadow:
    0 10px 22px rgba(41, 87, 200, 0.22),
    inset 0 2px 0 rgba(255, 255, 255, 0.32),
    inset 0 -3px 6px rgba(15, 35, 90, 0.3);
  user-select: none;
  touch-action: none;
  transition: transform 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}
.sp-tile:active {
  transform: scale(0.96);
}
/* 已归位的方块：沉静蓝绿 + 角落小白点（色弱玩家可辨） */
.sp-tile-placed {
  background: linear-gradient(160deg, #2fa39a 0%, #148f80 55%, #0c6f63 100%);
  box-shadow:
    0 10px 22px rgba(20, 143, 128, 0.22),
    inset 0 2px 0 rgba(255, 255, 255, 0.28),
    inset 0 -3px 6px rgba(8, 78, 70, 0.3);
  text-shadow: 0 2px 3px rgba(8, 78, 70, 0.4);
}
.sp-tile-placed::after {
  content: '';
  position: absolute;
  right: 9%;
  bottom: 9%;
  width: clamp(5px, 1.6vw, 7px);
  height: clamp(5px, 1.6vw, 7px);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.75);
}
.sp-empty-tile {
  border-radius: clamp(10px, 3vw, 18px);
  background: linear-gradient(145deg, rgba(232, 239, 255, 0.72), rgba(246, 248, 251, 0.9));
  box-shadow: inset 0 0 0 1px rgba(184, 196, 216, 0.56), inset 0 2px 6px rgba(31, 50, 81, 0.08);
}
/* 提示高亮：琥珀色描边 + 轻微脉冲，2 秒后由脚本清状态 */
.sp-tile-hint {
  box-shadow:
    0 0 0 3px #f59e0b,
    0 10px 22px rgba(245, 158, 11, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
  animation: spHintPulse 0.8s ease-in-out 2;
}
/* 每步移动都换 key 重挂载棋盘，滑入动画在新节点插入时必然播放：
   从上一格的偏移(--slide-x/--slide-y × 格宽+间距)滑到原位 */
.sp-tile-sliding {
  animation: spTileSlide 150ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
/* 通关波浪：全部方块按格序错峰弹跳 */
.sp-board-solved .sp-tile {
  animation: spSolvedPulse 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
  animation-delay: calc(var(--cell-index, 0) * 35ms);
}
.sp-bump {
  animation: spStatBump 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sp-overlay-in {
  animation: spOverlayFade 0.22s ease-out;
}
.sp-sheet-card {
  animation: spSheetUp 0.38s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sp-confetti-piece {
  position: absolute;
  top: -16px;
  left: var(--x, 50%);
  width: 8px;
  height: 14px;
  border-radius: 2px;
  background: var(--clr, #2957c8);
  opacity: 0;
  animation: spConfettiFall var(--dur, 2s) ease-in var(--delay, 0s) forwards;
}

@media (prefers-reduced-motion: reduce) {
  .sp-tile-sliding,
  .sp-board-solved .sp-tile,
  .sp-bump,
  .sp-tile-hint,
  .sp-overlay-in,
  .sp-sheet-card,
  .sp-confetti-piece {
    animation: none;
  }
  .sp-tile {
    transition: none;
  }
}
`;

/* 页面底色：三色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 12% 6%, rgba(41, 87, 200, 0.16), transparent 42%), radial-gradient(circle at 92% 14%, rgba(245, 158, 11, 0.10), transparent 38%), radial-gradient(circle at 50% 100%, rgba(20, 143, 128, 0.08), transparent 44%), linear-gradient(180deg, #f7f9fc 0%, #eff3f8 100%)",
} as const;

/* 与静态线 style.css 对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#5d6880]";
const SOFT_SHADOW_CLASS = "shadow-[0_10px_24px_rgba(31,50,81,0.08)]";
const CARD_CLASS = cn("border border-[rgba(215,222,234,0.9)] bg-[rgba(255,255,255,0.92)]", SOFT_SHADOW_CLASS);
const ACTION_BTN_CLASS = cn(
  "cursor-pointer rounded-[16px] text-[15px] font-extrabold",
  "transition-[transform,box-shadow] duration-[120ms]",
  "active:translate-y-[2px] active:scale-[0.98] active:shadow-[0_4px_10px_rgba(31,50,81,0.1)]",
  "disabled:cursor-not-allowed disabled:opacity-[0.45] disabled:shadow-none",
);
const GHOST_BTN_CLASS = cn(ACTION_BTN_CLASS, "min-h-[50px] bg-white text-[#172033]", SOFT_SHADOW_CLASS);
const PRIMARY_BTN_CLASS = cn(
  ACTION_BTN_CLASS,
  "min-h-[50px] bg-[linear-gradient(160deg,#4a71dd_0%,#2957c8_100%)] text-white shadow-[0_10px_22px_rgba(41,87,200,0.28)]",
);
const DANGER_BTN_CLASS = cn(
  ACTION_BTN_CLASS,
  "min-h-[50px] bg-[linear-gradient(160deg,#e35563_0%,#dc3545_100%)] text-white shadow-[0_10px_22px_rgba(220,53,69,0.22)]",
);
const MODAL_OVERLAY_CLASS =
  "sp-overlay-in fixed inset-0 z-20 flex items-end justify-center bg-[rgba(23,32,51,0.42)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "sp-sheet-card w-[min(100%,460px)] rounded-[28px] border border-[rgba(215,222,234,0.9)] bg-white p-6 shadow-[0_30px_70px_rgba(31,50,81,0.24)]";

/* 尺寸卡片文案（与静态线 index.html 逐字一致） */
const SIZE_OPTIONS = [
  { size: 3, title: "3×3 入门", desc: "8 个方块，轻松上手", featured: false },
  { size: 4, title: "4×4 经典", desc: "15 个方块，经典挑战", featured: true },
  { size: 5, title: "5×5 挑战", desc: "24 个方块，终极考验", featured: false },
] as const;

export default function SlidingPuzzlePage() {
  const {
    state,
    moveByTile,
    handleTouchStart,
    handleTouchEnd,
    undo,
    requestHint,
    shuffle,
    resetToSizePanel,
    startGame,
    playAgain,
    changeSize,
    openSizePanel,
  } = useSlidingPuzzle();

  /* 按钮禁用条件与静态线 updateStats 一致 */
  const undoDisabled = state.history.length === 0 || state.solved;
  const hintDisabled = state.hintsLeft <= 0 || state.solved;

  return (
    <GameShell title="数字华容道 - 游戏平台">
      <style>{SLIDING_PUZZLE_STYLES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#172033] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="数字华容道"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(14px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] max-[360px]:px-2.5"
        >
          <header className="flex items-start justify-between gap-3.5">
            <div>
              <p className={EYEBROW_CLASS}>Sliding Puzzle</p>
              <h1 className="mt-1 mb-0 bg-[linear-gradient(120deg,#172033_0%,#2957c8_80%)] bg-clip-text text-[29px] leading-[1.08] text-transparent [-webkit-text-fill-color:transparent]">
                数字华容道
              </h1>
            </div>
            <button
              type="button"
              onClick={openSizePanel}
              className="min-h-[44px] min-w-[68px] cursor-pointer rounded-full bg-[#e8efff] px-[15px] font-extrabold text-[#2957c8]"
            >
              规格
            </button>
          </header>

          <section aria-label="游戏状态" className="grid grid-cols-3 gap-2">
            <article className={cn(CARD_CLASS, "min-h-[68px] rounded-[16px] p-[10px]")}>
              <span className={cn(EYEBROW_CLASS, "block")}>规格</span>
              <strong className="mt-[6px] block text-[20px] leading-none">
                {state.size}×{state.size}
              </strong>
            </article>
            {/* 步数变化换 key 重挂载播放跳动提醒（等效静态线重挂 bump 类） */}
            <article className={cn(CARD_CLASS, "min-h-[68px] rounded-[16px] p-[10px]")}>
              <span className={cn(EYEBROW_CLASS, "block")}>步数</span>
              <strong
                key={state.steps}
                className={cn("mt-[6px] block text-[20px] leading-none", state.steps > 0 && "sp-bump")}
              >
                {state.steps}
              </strong>
            </article>
            <article className={cn(CARD_CLASS, "min-h-[68px] rounded-[16px] p-[10px]")}>
              <span className={cn(EYEBROW_CLASS, "block")}>时间</span>
              <strong className="mt-[6px] block text-[20px] leading-none">{formatTime(state.seconds)}</strong>
            </article>
          </section>

          <section
            aria-label="历史最优"
            className={cn(
              CARD_CLASS,
              "flex min-h-[42px] items-center justify-between gap-3 rounded-[16px] px-[13px] text-[13px] text-[#5d6880]",
            )}
          >
            <span>
              🏆 最少步数：
              <strong className="text-[#172033]">{state.bestSteps > 0 ? String(state.bestSteps) : "--"}</strong>
            </span>
            <span>
              ⏱️ 最短用时：
              <strong className="text-[#172033]">{state.bestTime > 0 ? formatTime(state.bestTime) : "--"}</strong>
            </span>
          </section>

          <section aria-label="拼图棋盘" className="flex min-h-0 flex-1 items-center justify-center">
            {/* serial 换 key 重建棋盘：滑入 / 通关波浪动画必然重播（等效静态线每步全量重建 DOM） */}
            <div
              key={state.serial}
              className={cn(
                "sp-board grid aspect-square w-[min(100%,calc(100dvh-230px))] min-w-[288px] max-w-[488px] rounded-[24px] p-[clamp(10px,3vw,16px)]",
                "max-[360px]:min-w-[270px]",
                state.solved && "sp-board-solved",
              )}
              style={
                {
                  "--gap": "clamp(7px, 2vw, 10px)",
                  gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
                } as React.CSSProperties
              }
            >
              {state.board.map((tile, index) => {
                if (tile === 0) {
                  return <div key={index} className="sp-empty-tile" />;
                }
                const placed = tile === index + 1;
                const isHint = state.hintTile === tile;
                const sliding = state.lastMove !== null && state.lastMove.tile === tile;
                return (
                  <button
                    key={index}
                    type="button"
                    aria-label={`移动 ${tile}`}
                    onClick={() => moveByTile(tile)}
                    onTouchStart={(event) => handleTouchStart(event, tile)}
                    onTouchEnd={(event) => handleTouchEnd(event, tile)}
                    style={
                      {
                        "--cell-index": index,
                        "--slide-x": sliding ? state.lastMove?.dx : 0,
                        "--slide-y": sliding ? state.lastMove?.dy : 0,
                      } as React.CSSProperties
                    }
                    className={cn(
                      "sp-tile min-h-0 min-w-0 cursor-pointer border-0 p-0 text-[clamp(23px,9vw,42px)] font-black",
                      placed && "sp-tile-placed",
                      isHint && "sp-tile-hint",
                      sliding && "sp-tile-sliding",
                    )}
                  >
                    {tile}
                  </button>
                );
              })}
            </div>
          </section>

          <nav aria-label="游戏操作" className="grid grid-cols-4 gap-2">
            <button type="button" onClick={undo} disabled={undoDisabled} className={GHOST_BTN_CLASS}>
              撤销
            </button>
            <button type="button" onClick={requestHint} disabled={hintDisabled} className={GHOST_BTN_CLASS}>
              提示<span className="ml-[2px] text-xs font-bold opacity-[0.72]">({state.hintsLeft})</span>
            </button>
            <button type="button" onClick={shuffle} className={PRIMARY_BTN_CLASS}>
              打乱
            </button>
            <button type="button" onClick={resetToSizePanel} className={DANGER_BTN_CLASS}>
              重置
            </button>
          </nav>
        </main>

        {/* 尺寸选择面板：底部卡片（与静态线 size-panel 一致），开局默认展示 */}
        {state.sizePanelOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="sp-size-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>选择难度</p>
              <h2 id="sp-size-title" className="mt-1 mb-0 text-[28px] leading-[1.08]">
                数字华容道
              </h2>
              {SIZE_OPTIONS.map((option) => (
                <button
                  key={option.size}
                  type="button"
                  onClick={() => startGame(option.size)}
                  className={cn(
                    "mt-[10px] flex min-h-[74px] w-full cursor-pointer flex-col items-start gap-[5px] rounded-[16px] p-[15px] text-left transition-transform duration-[120ms] active:scale-[0.97]",
                    "bg-[#f6f8fb] text-[#172033]",
                    option.featured && "bg-[#e8efff] shadow-[inset_0_0_0_2px_rgba(41,87,200,0.35)]",
                  )}
                >
                  <span className="text-[18px] font-black">{option.title}</span>
                  <small className="text-[#5d6880]">{option.desc}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 通关结算弹窗：星级 + 本局成绩与双最佳纪录（彩纸铺满弹窗层，卡片在上层） */}
        {state.resultOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            {state.confetti.length > 0 && (
              <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
                {state.confetti.map((piece, index) => (
                  <span
                    key={index}
                    className="sp-confetti-piece"
                    style={
                      {
                        "--x": `${piece.x}%`,
                        "--delay": `${piece.delay}s`,
                        "--dur": `${piece.dur}s`,
                        "--rot": `${piece.rot}deg`,
                        "--clr": piece.color,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
            )}
            <div role="dialog" aria-modal="true" aria-labelledby="sp-result-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Puzzle Solved</p>
              <h2 id="sp-result-title" className="mt-1 mb-0 text-[28px] leading-[1.08]">
                通关成功
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="mt-2.5 mb-0 text-[30px] leading-none tracking-[0.2em] text-[#2957c8]"
              >
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className={index >= state.resultStars ? "text-[rgba(93,104,128,0.28)]" : undefined}
                  >
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                {[
                  { label: "规格", value: `${state.size}×${state.size}` },
                  { label: "步数", value: String(state.steps) },
                  { label: "用时", value: formatTime(state.seconds) },
                  {
                    label: "最少步数",
                    value: state.resultBestSteps > 0 ? String(state.resultBestSteps) : "--",
                  },
                  {
                    label: "最短用时",
                    value: state.resultBestTime > 0 ? formatTime(state.resultBestTime) : "--",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-[16px] border border-[rgba(215,222,234,0.86)] bg-[#f6f8fb] p-[14px]"
                  >
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-[6px] block text-[20px]">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2">
                <button type="button" onClick={playAgain} className={PRIMARY_BTN_CLASS}>
                  再来一局
                </button>
                <button type="button" onClick={changeSize} className={GHOST_BTN_CLASS}>
                  换个规格
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
