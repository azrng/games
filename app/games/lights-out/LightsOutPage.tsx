/*
 * 点灯（React 线重写）：玩法与视觉对齐静态线 src/lights-out/。
 * 深蓝夜色 + 琥珀灯色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色）；
 * 圆角/阴影优先全局 token（rounded-md=16px、rounded-lg=24px），游戏内容配色用 arbitrary value。
 * 提示脉冲 keyframes 以组件内 <style> 注入（不新增 CSS 文件、不改共享 globals.css）。
 * 交互：点按格子十字翻转、提示 / 重开 / 关卡选择按钮、过关结算与解锁推进。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { starRating } from "./logic";
import { useLightsOut } from "./useLightsOut";

/* 熄灭 / 点亮 / 过关辉光的灯格样式（与静态线 style.css 逐值对齐） */
const CELL_OFF_STYLE =
  "bg-[#232c52] shadow-[inset_0_0_0_1px_rgba(43,53,96,0.9)]";
const CELL_LIT_STYLE =
  "bg-[radial-gradient(circle_at_50%_42%,#ffe6a3_0%,#ffd166_52%,#f5a623_100%)] shadow-[inset_0_0_0_1px_rgba(255,231,172,0.65),0_0_18px_rgba(255,209,102,0.45),0_0_42px_rgba(255,209,102,0.18)]";
const CELL_SOLVED_GLOW_STYLE =
  "shadow-[inset_0_0_0_1px_rgba(255,231,172,0.65),0_0_22px_rgba(255,209,102,0.6),0_0_52px_rgba(255,209,102,0.26)]";

const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8b94b8]";

/* 幽灵按钮 / 主按钮（与静态线 .ghost-btn / .primary-btn 一致） */
const GHOST_BTN_CLASS =
  "min-h-12 cursor-pointer rounded-md border border-[#2b3560] bg-[rgba(26,33,64,0.85)] font-bold text-[#eef1fb] shadow-[0_10px_24px_rgba(4,8,24,0.4)] transition-[transform,opacity] duration-120 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45";
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#f5b942] text-base font-extrabold text-[#24180a] shadow-[0_14px_28px_rgba(245,185,66,0.25)] transition-transform duration-120 active:scale-[0.97]";

export default function LightsOutPage() {
  const { state, tapCell, hint, restart, nextLevel, openLevels, closeLevels, selectLevel } = useLightsOut();
  const stars = starRating(state.steps, state.minSteps);

  return (
    <GameShell title="点灯 - 游戏平台">
      <style>{`@keyframes hintPulse{0%,100%{box-shadow:inset 0 0 0 1px rgba(43,53,96,0.9),0 0 0 3px rgba(245,185,66,0.75)}50%{box-shadow:inset 0 0 0 1px rgba(43,53,96,0.9),0 0 0 8px rgba(245,185,66,0.18)}}`}</style>
      <div
        className="min-h-[100dvh] text-[#eef1fb] [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]"
        style={{
          background:
            "radial-gradient(circle at 22% 8%, rgba(245, 185, 66, 0.12), transparent 42%), radial-gradient(circle at 82% 88%, rgba(96, 118, 232, 0.16), transparent 46%), linear-gradient(180deg, #131a33 0%, #101528 100%)",
        }}
      >
        <main
          aria-label="点灯"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Lights Out</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08]">点灯</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[rgba(245,185,66,0.14)] px-4 font-extrabold text-[#f5b942]"
            >
              第 {state.level} 关
            </div>
          </header>

          <section aria-label="本局状态" className="grid grid-cols-3 gap-2">
            {[
              { label: "步数", value: String(state.steps) },
              { label: "最少步", value: String(state.minSteps) },
              { label: "本关最佳", value: state.best > 0 ? String(state.best) : "--" },
            ].map((card) => (
              <article
                key={card.label}
                className="min-h-[66px] min-w-0 rounded-md border border-[#2b3560] bg-[rgba(26,33,64,0.82)] px-[9px] py-2.5 shadow-[0_10px_24px_rgba(4,8,24,0.4)]"
              >
                <span className={cn(EYEBROW_CLASS, "block")}>{card.label}</span>
                <strong className="mt-1.5 block text-xl leading-none">{card.value}</strong>
              </article>
            ))}
          </section>

          <section aria-label="灯板" className="flex flex-1 items-center justify-center">
            <div
              aria-label={`第 ${state.level} 关，${state.size} 乘 ${state.size} 灯板`}
              aria-live="polite"
              className="grid aspect-square min-w-[272px] w-[min(100%,calc(100dvh-320px))] max-w-[460px] gap-[clamp(8px,2.4vw,14px)] rounded-lg border border-[#2b3560] bg-[rgba(21,27,51,0.85)] p-[clamp(12px,3vw,18px)] shadow-[0_18px_40px_rgba(4,8,24,0.55)] max-[360px]:min-w-[258px]"
              style={{ gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))` }}
            >
              {state.board.map((lit, index) => (
                <button
                  key={index}
                  type="button"
                  aria-label={`灯 ${index + 1}`}
                  aria-pressed={lit}
                  onClick={() => tapCell(index)}
                  className={cn(
                    "min-h-0 min-w-0 w-full cursor-pointer rounded-[clamp(10px,3vw,16px)]",
                    "[transition:background-color_200ms_ease,box-shadow_260ms_ease,transform_120ms_ease] active:scale-[0.93]",
                    state.locked ? CELL_SOLVED_GLOW_STYLE : lit ? CELL_LIT_STYLE : CELL_OFF_STYLE,
                    state.hintIndex === index && "[animation:hintPulse_1s_ease-in-out_infinite]",
                  )}
                />
              ))}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#8b94b8]">
            点一盏灯会翻转它和上下左右相邻的灯，把所有灯全部点亮。
          </p>

          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
            <button
              type="button"
              onClick={hint}
              disabled={state.hintsLeft <= 0 || state.locked}
              className={GHOST_BTN_CLASS}
            >
              提示<span className="ml-0.5 text-xs text-[#8b94b8]">({state.hintsLeft})</span>
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时 620ms 控制 */}
        {state.showWin && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(5,9,24,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="win-title"
              className="w-full max-w-[460px] rounded-[28px] border border-[#2b3560] bg-[#1c2346] p-6 shadow-[0_30px_70px_rgba(4,8,24,0.65)]"
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="win-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                灯火通明！
              </h2>
              <p
                aria-label={`${stars} 星`}
                className="mt-2.5 mb-0 text-[30px] leading-none tracking-[0.2em] text-[#f5b942]"
              >
                {Array.from({ length: 3 }, (_, index) => (
                  <span key={index} className={index >= stars ? "text-[rgba(139,148,184,0.3)]" : undefined}>
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                {[
                  { label: "本关步数", value: String(state.steps) },
                  { label: "最少步", value: String(state.minSteps) },
                  { label: "历史最佳", value: String(state.best) },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-[#2b3560] bg-[#151b33] p-3">
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-1.5 block text-xl">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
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

        {/* 关卡选择弹窗：列出 1..已解锁关卡 */}
        {state.showLevels && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(5,9,24,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="level-title"
              className="w-full max-w-[460px] rounded-[28px] border border-[#2b3560] bg-[#1c2346] p-6 shadow-[0_30px_70px_rgba(4,8,24,0.65)]"
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="level-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-5 gap-2 overflow-y-auto">
                {Array.from({ length: state.unlocked }, (_, index) => index + 1).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => selectLevel(level)}
                    className={cn(
                      "min-h-[52px] cursor-pointer rounded-md border border-[#2b3560] bg-[#151b33] font-extrabold text-[#eef1fb]",
                      level === state.level && "border-[#f5b942] bg-[#f5b942] text-[#24180a]",
                    )}
                  >
                    {level}
                  </button>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={closeLevels} className={cn(PRIMARY_BTN_CLASS, "col-span-2")}>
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
