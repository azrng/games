/*
 * 扫雷（React 线重写）：玩法与视觉逐值对齐静态线 src/minesweeper/。
 * 草绿棋盘配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影 / 数字配色对齐静态线 style.css，全部走 Tailwind 任意值，
 * 不改共享样式文件。交互：点按翻开、已开数字快捷开、桌面右键插旗、触屏长按 350ms 插旗、
 * 插旗模式切换、三档难度切换（进行中切难度走页内确认弹窗）与胜利 / 失败结算闭环。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { DIFFICULTIES, type DifficultyKey, formatTime } from "./logic";
import { useMinesweeper } from "./useMinesweeper";

/* 难度键固定顺序（与静态线难度条按钮一致） */
const DIFFICULTY_ORDER: DifficultyKey[] = ["easy", "medium", "hard"];

/* 单格触控目标下限与小屏横向滚动补偿（静态线 CELL_MIN_PX / GRID_GAP_PX / GRID_PADDING_PX 同值） */
const CELL_MIN_PX = 32;
const GRID_GAP_PX = 3;
const GRID_PADDING_PX = 8;

/* 页面底色：斜向绿光晕 + 上下主渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "linear-gradient(140deg, rgba(79, 125, 67, 0.12), transparent 34%), linear-gradient(180deg, #f7f9f5 0%, #f1f3f0 100%)",
} as const;

/* 与静态线 style.css 对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#6b7566]";
const SOFT_SHADOW_CLASS = "shadow-[0_10px_24px_rgba(38,56,30,0.08)]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-[16px] border border-[#d8ddd5] bg-[rgba(255,255,255,0.92)] font-bold text-[#23301f]",
  SOFT_SHADOW_CLASS,
  "transition-transform duration-[120ms] active:scale-[0.97]",
);
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-[16px] bg-[#4f7d43] text-base font-extrabold text-white shadow-[0_14px_28px_rgba(79,125,67,0.24)] transition-transform duration-[120ms] active:scale-[0.97]";
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(35,48,31,0.42)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS = "w-[min(100%,460px)] rounded-[28px] bg-[rgba(255,255,255,0.98)] p-6 shadow-[0_30px_70px_rgba(38,56,30,0.24)]";

/* 数字 1-8 配色（静态线 data-n 规则逐值对应） */
const NUMBER_COLORS: Record<number, string> = {
  1: "text-[#2864c8]",
  2: "text-[#3d8b40]",
  3: "text-[#d23c2a]",
  4: "text-[#7c3aad]",
  5: "text-[#a8622a]",
  6: "text-[#1f8f8f]",
  7: "text-[#333333]",
  8: "text-[#757575]",
};

/* 单格视觉状态推导：终局展示雷 / 错旗（与静态线 revealAllMines 优先级一致），对局中只看开 / 旗 */
interface CellVisual {
  content: string;
  className: string;
}

function cellVisual(
  index: number,
  mines: Set<number>,
  revealed: boolean,
  flagged: boolean,
  count: number,
  finished: boolean,
  boomIndex: number,
): CellVisual {
  /* 基础盖住样式：绿色渐变 + 内白描边；已开为米色渐变 + 墨字 */
  const base = "flex aspect-square w-full items-center justify-center rounded-[8px] p-0 font-extrabold leading-none";
  const cover = cn(
    base,
    "cursor-pointer bg-[linear-gradient(160deg,#a8d08d,#9cc981)] [box-shadow:inset_0_0_0_1px_rgba(255,255,255,0.25)] text-transparent",
    "[font-size:clamp(12px,3.6vw,18px)] transition-transform duration-[100ms] active:scale-[0.94]",
  );
  const revealedBase = cn(
    base,
    "bg-[linear-gradient(160deg,#e9e2d4,#e2dac9)] [box-shadow:inset_0_0_0_1px_rgba(38,56,30,0.06)] text-[#23301f]",
    "[font-size:clamp(12px,3.6vw,18px)]",
  );
  const flagCover = cn(cover, "text-[#23301f]");

  if (finished) {
    const isMine = mines.has(index);
    if (isMine && flagged) return { content: "🚩", className: flagCover };
    if (isMine) {
      return {
        content: "💣",
        className: cn(revealedBase, index === boomIndex && "bg-[#dd4b39]"),
      };
    }
    if (flagged) return { content: "❌", className: cn(cover, "bg-[#f3c1ba] text-[#23301f]") };
  }
  if (revealed) {
    if (count > 0) {
      return { content: String(count), className: cn(revealedBase, NUMBER_COLORS[count] ?? "text-[#23301f]") };
    }
    return { content: "", className: revealedBase };
  }
  if (flagged) return { content: "🚩", className: flagCover };
  return { content: "", className: cover };
}

export default function MinesweeperPage() {
  const { state, getCellHandlers, restart, toggleFlagMode, requestDifficulty, confirmDifficultySwitch, cancelDifficultySwitch } =
    useMinesweeper();
  const config = DIFFICULTIES[state.difficulty];
  const total = state.cols * state.rows;
  /* 棋盘最小宽度：保证每格不低于触控下限，容器放不下时横向滚动（与静态线一致） */
  const gridMinWidth = `${state.cols * CELL_MIN_PX + (state.cols - 1) * GRID_GAP_PX + GRID_PADDING_PX * 2}px`;

  return (
    <GameShell title="扫雷 - 游戏平台">
      <div
        className="min-h-[100dvh] touch-manipulation text-[#23301f] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="扫雷"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          {/* 页头：滚动时吸附顶部，保持雷数与计时可见（与静态线 sticky header 一致） */}
          <header className="-mx-4 sticky top-0 z-[5] flex items-start justify-between gap-3 bg-[rgba(245,249,245,0.92)] px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2.5 backdrop-blur-[8px]">
            <div>
              <p className={EYEBROW_CLASS}>Minesweeper</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08]">扫雷</h1>
            </div>
            <div className="flex gap-2">
              <div
                aria-label="剩余雷数"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#e8f1e4] px-3.5 font-extrabold text-[#4f7d43] [font-variant-numeric:tabular-nums]"
              >
                <span aria-hidden>💣</span>
                <span>{state.mineCount - state.flagsPlaced}</span>
              </div>
              <div
                aria-label="用时"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#e8f1e4] px-3.5 font-extrabold text-[#4f7d43] [font-variant-numeric:tabular-nums]"
              >
                <span aria-hidden>⏱</span>
                <span>{formatTime(state.elapsedSeconds)}</span>
              </div>
            </div>
          </header>

          {/* 难度条：当前难度主色高亮（与静态线 is-active 一致） */}
          <section aria-label="难度选择" className="grid grid-cols-3 gap-2">
            {DIFFICULTY_ORDER.map((difficulty) => {
              const active = difficulty === state.difficulty;
              return (
                <button
                  key={difficulty}
                  type="button"
                  onClick={() => requestDifficulty(difficulty)}
                  aria-pressed={active}
                  className={cn(
                    "min-h-[44px] cursor-pointer rounded-[16px] border font-bold transition-[transform,background-color,color] duration-[160ms] active:scale-[0.97]",
                    SOFT_SHADOW_CLASS,
                    active
                      ? "border-[#4f7d43] bg-[#4f7d43] text-white"
                      : "border-[#d8ddd5] bg-[rgba(255,255,255,0.9)] text-[#6b7566]",
                  )}
                >
                  {DIFFICULTIES[difficulty].label}
                </button>
              );
            })}
          </section>

          {/* 雷区：格子数不足触控下限时横向滚动（与静态线 board-section 一致） */}
          <section aria-label="雷区" className="flex min-h-0 flex-1 items-start overflow-x-auto [justify-content:safe_center]">
            <div
              aria-label={`${config.label}雷区，${state.rows} 行 ${state.cols} 列`}
              aria-live="polite"
              className="grid w-full max-w-[488px] select-none gap-[3px] rounded-[24px] border border-[#d8ddd5] bg-[rgba(255,255,255,0.85)] p-2 shadow-[0_18px_40px_rgba(38,56,30,0.12)] [-webkit-user-select:none]"
              style={{
                gridTemplateColumns: `repeat(${state.cols}, minmax(${CELL_MIN_PX}px, 1fr))`,
                minWidth: gridMinWidth,
              }}
            >
              {Array.from({ length: total }, (_, index) => {
                const visual = cellVisual(
                  index,
                  state.mines,
                  state.revealed[index],
                  state.flagged[index],
                  state.counts[index] ?? 0,
                  state.finished,
                  state.boomIndex,
                );
                return (
                  <button key={index} type="button" aria-label={`格子 ${index + 1}`} {...getCellHandlers(index)} className={visual.className}>
                    {visual.content}
                  </button>
                );
              })}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#6b7566]">
            点击翻开，右键或长按插旗；点数字且旗数吻合可快捷翻开周围。
          </p>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开一局
            </button>
            <button
              type="button"
              onClick={toggleFlagMode}
              aria-pressed={state.flagMode}
              className={cn(
                GHOST_BTN_CLASS,
                state.flagMode && "border-[#4f7d43] bg-[#e8f1e4] text-[#4f7d43]",
              )}
            >
              {state.flagMode ? "模式：插旗 🚩" : "模式：挖掘 ⛏️"}
            </button>
          </footer>
        </main>

        {/* 结算弹窗：胜利 / 失败共用卡片，弹出时机由 Hook 延时控制（胜 500ms / 负 800ms） */}
        {state.resultOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="minesweeper-result-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>{state.resultWon ? "Cleared" : "Boom"}</p>
              <h2 id="minesweeper-result-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                {state.resultWon ? "扫雷成功！" : "踩到地雷了"}
              </h2>
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                {[
                  { label: "用时", value: formatTime(state.elapsedSeconds) },
                  { label: "最短用时", value: state.resultBest > 0 ? formatTime(state.resultBest) : "--" },
                  { label: "胜局", value: String(state.resultWins) },
                  { label: "3BV", value: state.result3BV === null ? "--" : String(state.result3BV) },
                  { label: "3BV效率", value: state.resultEff },
                ].map((item) => (
                  <div key={item.label} className="rounded-[16px] border border-[#d8ddd5] bg-[#f5f7f4] p-3">
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-1.5 block text-[20px]">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-1 gap-2.5">
                <button type="button" onClick={restart} className={PRIMARY_BTN_CLASS}>
                  再来一局
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 切难度确认弹窗：对局进行中弃局重开需确认（静态线 window.confirm 的页内等价实现） */}
        {state.pendingDifficulty !== null && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="minesweeper-confirm-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Confirm</p>
              <h2 id="minesweeper-confirm-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                切换难度？
              </h2>
              <p className="m-0 mt-3 text-[15px] leading-[1.6] text-[#6b7566]">
                当前对局尚未结束，切换难度将重新开局，确定吗？
              </p>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={cancelDifficultySwitch} className={GHOST_BTN_CLASS}>
                  继续对局
                </button>
                <button type="button" onClick={confirmDifficultySwitch} className={PRIMARY_BTN_CLASS}>
                  确定重开
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
