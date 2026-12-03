/*
 * 转管道（React 线重写）：玩法与视觉逐值对齐静态线 src/pipes/。
 * 清爽水蓝配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影对齐静态线 style.css。SVG 画法与静态 buildCellSvg 一致：
 * 每个开口一条 M50 50 → 边缘中线的圆头线段（stroke-width 18），端点/水源画储水圆节点；
 * 旋转动画与 hook 约定一致——SVG 只承载开局形状（baseMasks），点击改累计旋转角（+90°/击），
 * 逻辑旋转结果在 state.cells 供连通性 / 通关判定。
 */
import { Fragment } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { DIRS, type Dir } from "./logic";
import { usePipes } from "./usePipes";

/* 管道格子/形状/连通与通关态：静态线 style.css .pipe-* 逐值重写（仅本游戏使用，pp- 前缀隔离） */
const PIPES_STYLE = `
.pp-grid { border: 1px solid rgba(213, 223, 233, 0.95); background: rgba(255, 255, 255, 0.82); box-shadow: 0 18px 40px rgba(24, 55, 86, 0.12); }
.pp-grid-solved { border: 1px solid rgba(213, 223, 233, 0.95); box-shadow: 0 18px 40px rgba(24, 55, 86, 0.12); }
.pp-cell { background: #f5f8fb; box-shadow: inset 0 0 0 1px rgba(213, 223, 233, 0.7); transition: background-color 200ms ease, box-shadow 200ms ease; }
.pp-cell-connected { background: #e3f2fd; box-shadow: inset 0 0 0 1px rgba(42, 165, 224, 0.4); transition: background-color 200ms ease, box-shadow 200ms ease; }
.pp-cell-solved { background: #ddf3e9; box-shadow: inset 0 0 0 1px rgba(16, 185, 129, 0.4); }
.pp-shape { stroke: #9aa8b8; transition: stroke 200ms ease; }
.pp-node { fill: #ffffff; stroke: #9aa8b8; transition: stroke 200ms ease, fill 200ms ease; }
.pp-cell-connected .pp-shape { stroke: #2aa5e0; }
.pp-cell-connected .pp-node { stroke: #1279b5; fill: #d5eefc; }
.pp-grid .pp-cell-solved .pp-shape, .pp-grid-solved .pp-shape { stroke: #10b981; }
.pp-grid-solved .pp-node { stroke: #10b981; fill: #c9efdf; }
.pp-cell.is-source .pp-node { fill: #2aa5e0; stroke: #1279b5; }
.pp-grid-solved .pp-shape { stroke: #10b981; }
.pp-grid-solved .pp-node { stroke: #10b981; fill: #c9efdf; }
`;


const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#5a6b80]";
const SOFT_SHADOW_CLASS = "shadow-[0_10px_24px_rgba(24,55,86,0.08)]";
const CARD_CLASS = cn("border border-[rgba(213,223,233,0.9)] bg-[rgba(255,255,255,0.92)]", SOFT_SHADOW_CLASS);
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-[16px] bg-white text-[15px] font-extrabold text-[#172033]",
  SOFT_SHADOW_CLASS,
  "transition-[transform,box-shadow] duration-[120ms] active:translate-y-[2px] active:scale-[0.98]",
);
const PRIMARY_BTN_CLASS = cn(
  GHOST_BTN_CLASS,
  "bg-[linear-gradient(160deg,#0e9bdb_0%,#0e7fc0_100%)] text-white shadow-[0_10px_22px_rgba(14,127,192,0.32)]",
);
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-40 flex items-end justify-center bg-[rgba(20,38,58,0.45)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS = cn(
  "w-[min(100%,460px)] rounded-[24px] border border-[rgba(213,223,233,0.9)] bg-white p-6",
  "shadow-[0_30px_70px_rgba(24,55,86,0.28)]",
);

/* 单格管道 SVG（画法逐值对齐静态 buildCellSvg）：开口连线到边缘 + 端点/水源储水节点 */
function PipeCellSvg({ mask, isSource }: { mask: number; isSource: boolean }) {
  const openDirs = DIRS.filter((dir: Dir) => (mask & dir.bit) !== 0);
  const segments = openDirs
    .map((dir) => `M50 50 L${50 + dir.dx * 50} ${50 + dir.dy * 50}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="block h-full w-full">
      <path
        d={segments}
        fill="none"
        strokeWidth={18}
        strokeLinecap="round"
        className="pp-shape"
      />
      {(isSource || openDirs.length === 1) && (
        <circle
          cx={50}
          cy={50}
          r={isSource ? 22 : 15}
          strokeWidth={8}
          className="pp-node"
        />
      )}
    </svg>
  );
}

export default function PipesPage() {
  const { state, tapCell, restart, nextLevel, openLevels, closeLevels, selectLevel } = usePipes();
  const solved = state.locked;

  return (
    <GameShell title="转管道 - 游戏平台">
      <style>{PIPES_STYLE}</style>
      <main
        aria-label="转管道"
        className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className={EYEBROW_CLASS}>Pipes</p>
            <h1 className="mt-1 mb-0 text-[26px] leading-[1.1] font-bold text-[#14263a]">转管道</h1>
          </div>
          <div
            aria-label="当前关卡"
            className={cn(CARD_CLASS, "mt-1 shrink-0 rounded-full px-4 py-2 text-sm font-extrabold text-[#0e7fc0]")}
          >
            第 {state.level} 关
          </div>
        </header>

        <section aria-label="本局状态" className="grid grid-cols-3 gap-2.5">
          {(
            [
              { label: "步数", value: String(state.steps) },
              { label: "最少步", value: String(state.minSteps) },
              { label: "本关最佳", value: state.best > 0 ? String(state.best) : "--" },
            ] as const
          ).map((card) => (
            <article key={card.label} className={cn(CARD_CLASS, "rounded-[16px] px-3 py-2.5 text-center")}>
              <span className="block text-xs font-semibold text-[#5a6b80]">{card.label}</span>
              <strong className="mt-0.5 block text-[20px] leading-tight font-extrabold text-[#14263a]">
                {card.value}
              </strong>
            </article>
          ))}
        </section>

        <section aria-label="管道棋盘" className="flex justify-center">
          <div
            aria-live="polite"
            className={cn(
              "grid aspect-square w-[min(100%,calc(100dvh-300px))] max-w-[488px] min-w-[280px] gap-1 rounded-[24px] border p-2.5",
              solved ? "pp-grid-solved" : "pp-grid",
            )}
            style={{
              gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
              backgroundColor: solved ? "rgba(221,243,233,0.6)" : "rgba(255,255,255,0.82)",
            }}
          >
            {state.cells.map((_mask, index) => {
              const connected = state.connected.has(index);
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={`第 ${Math.floor(index / state.size) + 1} 行 第 ${(index % state.size) + 1} 列 管道`}
                  onClick={() => tapCell(index)}
                  className={cn(
                    "relative m-0 h-full w-full min-w-0 cursor-pointer rounded-[10px] p-0 transition-colors duration-200",
                    solved ? "pp-cell-solved" : connected ? "pp-cell-connected" : "pp-cell",
                    index === state.source && "is-source",
                  )}
                >
                  <div
                    className="h-full w-full transition-transform duration-[160ms] ease-linear"
                    style={{ transform: `rotate(${state.rotationDegrees[index]}deg)` }}
                  >
                    <PipeCellSvg mask={state.baseMasks[index]} isSource={index === state.source} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <p className="m-0 text-center text-[13px] leading-[1.55] text-[#5a6b80]">
          点击格子旋转管道，把水从水源接通到每一个端点。
        </p>

        <footer className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
            重开本关
          </button>
          <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
            关卡选择
          </button>
        </footer>
      </main>

      {/* 通关结算弹窗（hook 在通关 560ms 后置 showWin） */}
      {state.showWin && (
        <section className={MODAL_OVERLAY_CLASS}>
          <div className={MODAL_CARD_CLASS} role="dialog" aria-modal="true" aria-labelledby="pipes-win-title">
            <p className={EYEBROW_CLASS}>Level Clear</p>
            <h2 id="pipes-win-title" className="mt-1 mb-0 text-[24px] leading-[1.08] font-bold text-[#14263a]">
              管道接通！
            </h2>
            <p className="mt-2 mb-0 text-center text-[28px] font-extrabold tracking-[0.2em] text-[#f59e0b]" aria-label="星级评价">
              {"★".repeat(state.resultStars)}
              <span className="text-[#d8dee6]">{"★".repeat(3 - state.resultStars)}</span>
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  { label: "本关步数", value: String(state.steps) },
                  { label: "最少步", value: String(state.minSteps) },
                  { label: "历史最佳", value: state.resultBest > 0 ? String(state.resultBest) : "--" },
                ] as const
              ).map((item) => (
                <Fragment key={item.label}>
                  <span className="text-xs font-semibold text-[#5a6b80]">{item.label}</span>
                  <strong className="text-[16px] font-extrabold text-[#14263a]">{item.value}</strong>
                </Fragment>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                再玩一次
              </button>
              <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                下一关
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 关卡选择弹窗 */}
      {state.showLevels && (
        <section className={MODAL_OVERLAY_CLASS}>
          <div className={MODAL_CARD_CLASS} role="dialog" aria-modal="true" aria-labelledby="pipes-level-title">
            <p className={EYEBROW_CLASS}>Levels</p>
            <h2 id="pipes-level-title" className="mt-1 mb-3 text-[24px] leading-[1.08] font-bold text-[#14263a]">
              选择关卡
            </h2>
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: state.unlocked }, (_, i) => i + 1).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => selectLevel(level)}
                  className={cn(
                    "min-h-12 cursor-pointer rounded-[12px] border text-[15px] font-extrabold transition-transform duration-[120ms] active:scale-[0.95]",
                    level === state.level
                      ? "border-[#0e7fc0] bg-[#e3f2fd] text-[#0e7fc0]"
                      : "border-[rgba(213,223,233,0.9)] bg-[#f5f8fb] text-[#14263a]",
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
            <div className="mt-4">
              <button type="button" onClick={closeLevels} className={cn(PRIMARY_BTN_CLASS, "w-full")}>
                返回游戏
              </button>
            </div>
          </div>
        </section>
      )}
    </GameShell>
  );
}
