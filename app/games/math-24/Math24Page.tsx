/*
 * 24 点（React 线重写）：玩法与视觉对齐静态线 src/math-24/。
 * 暗棕底 + 金色主题属该游戏自身视觉（游戏内容配色允许 arbitrary value，同 2048 先例）；
 * 卡片抖动关键帧在本组件内以 <style> 定义，不改共享 globals.css、不新建 css 文件。
 * 圆角复用全局 token（rounded-sm/md/lg = 12/16/24px，与静态线 m24 radius 三档同值）。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { OPERATIONS, TIER_META, TIER_ORDER, formatSeconds, fracToStr, type Tier } from "./logic";
import { useMath24 } from "./useMath24";

/* 难度弹窗文案：与静态线 index.html 逐字一致 */
const TIER_OPTIONS: Record<Tier, string> = {
  easy: "入门档 · 1-10 必有解",
  normal: "进阶档 · 1-13 必有解",
  hard: "大师档 · 必须用分数技巧",
};

const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#a89a83]";
const GHOST_BTN_CLASS =
  "min-h-12 cursor-pointer rounded-md border border-[#3d3122] bg-[rgba(36,29,22,0.85)] font-bold text-[#f7f1e5] shadow-[0_10px_24px_rgba(12,8,3,0.4)] [transition:transform_120ms_ease,opacity_120ms_ease] active:scale-[0.97]";
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#f5b942] text-base font-extrabold text-[#241a06] shadow-[0_14px_28px_rgba(245,185,66,0.25)] [transition:transform_120ms_ease] active:scale-[0.97]";
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(10,7,3,0.62)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-full max-w-[480px] rounded-[28px] border border-[#3d3122] bg-[#262019] p-6 shadow-[0_30px_70px_rgba(12,8,3,0.65)]";

const SCORE_CARD_CLASS =
  "min-h-16 min-w-0 rounded-md border border-[#3d3122] bg-[rgba(36,29,22,0.85)] px-2 py-2.5 shadow-[0_10px_24px_rgba(12,8,3,0.4)]";
const SCORE_LABEL_CLASS = "block text-xs font-extrabold tracking-[0.08em] uppercase text-[#a89a83]";

const SELECTED_STYLE = "border-[#f5b942] text-[#f5b942] bg-[rgba(245,185,66,0.14)]";

export default function Math24Page() {
  const { state, selectCard, chooseOp, undo, reset, skip, nextPuzzle, switchTier, openTierModal, closeTierModal } =
    useMath24();

  return (
    <GameShell title="24 点">
      {/* 暗棕 + 金色游戏底色：复刻静态线 body 的双层光晕 + 上下渐变 */}
      <div className="flex min-h-[100dvh] touch-manipulation justify-center text-[#f7f1e5] [-webkit-tap-highlight-color:transparent] [background:radial-gradient(circle_at_20%_10%,rgba(245,185,66,0.1),transparent_44%),radial-gradient(circle_at_84%_90%,rgba(120,85,30,0.18),transparent_46%),linear-gradient(180deg,#1d1712_0%,#171310_100%)]">
        {/* 抖动关键帧：与静态线 cardShake 逐帧一致（0.3s ease） */}
        <style>{`
          @keyframes m24-card-shake {
            0%, 100% { transform: translateX(0); }
            25% { transform: translateX(-5px); }
            50% { transform: translateX(5px); }
            75% { transform: translateX(-3px); }
          }
        `}</style>
        <main
          aria-label="24 点"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[540px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Math 24</p>
              <h1 className="mt-1 text-[30px] leading-[1.08] font-bold">24 点</h1>
            </div>
            <div
              aria-label="当前难度"
              className="inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full bg-[rgba(245,185,66,0.14)] px-4 font-extrabold text-[#f5b942]"
            >
              {TIER_META[state.tier].label}
            </div>
          </header>

          <section aria-label="本局状态" className="grid grid-cols-4 gap-2 max-[400px]:grid-cols-2">
            <article className={SCORE_CARD_CLASS}>
              <span className={SCORE_LABEL_CLASS}>连击</span>
              <strong className="mt-1.5 block text-[19px] leading-none">{state.streakLast}</strong>
            </article>
            <article className={SCORE_CARD_CLASS}>
              <span className={SCORE_LABEL_CLASS}>用时</span>
              <strong className="mt-1.5 block text-[19px] leading-none">{formatSeconds(state.elapsed)}</strong>
            </article>
            <article className={SCORE_CARD_CLASS}>
              <span className={SCORE_LABEL_CLASS}>最快</span>
              <strong className="mt-1.5 block text-[19px] leading-none">
                {state.bestTime === null ? "--" : formatSeconds(state.bestTime)}
              </strong>
            </article>
            <article className={SCORE_CARD_CLASS}>
              <span className={SCORE_LABEL_CLASS}>最高连击</span>
              <strong className="mt-1.5 block text-[19px] leading-none">{state.streakBest}</strong>
            </article>
          </section>

          <section aria-label="题面与操作" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[18px]">
            {state.banner && (
              <p
                className={cn(
                  "m-0 min-h-11 rounded-full px-[18px] py-2.5 text-center font-extrabold",
                  state.banner.tone === "success"
                    ? "bg-[rgba(52,211,153,0.16)] text-[#34d399]"
                    : "bg-[rgba(248,113,113,0.14)] text-[#f87171]",
                )}
              >
                {state.banner.text}
              </p>
            )}

            <div aria-live="polite" className="flex w-full flex-wrap justify-center gap-3">
              {state.cards.map((card, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => selectCard(index)}
                  className={cn(
                    "flex w-[104px] min-h-[104px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-[#3d3122] bg-[linear-gradient(160deg,#2d241a_0%,#241d16_100%)] px-2 py-2.5 text-[#f7f1e5] shadow-[0_10px_24px_rgba(12,8,3,0.4)] [transition:transform_120ms_ease,border-color_160ms_ease] active:scale-95 max-[400px]:w-[84px] max-[400px]:min-h-[88px]",
                    state.selectedIndex === index &&
                      "border-[#f5b942] shadow-[0_0_0_3px_rgba(245,185,66,0.28),0_10px_24px_rgba(12,8,3,0.4)]",
                    state.finished &&
                      state.cards.length === 1 &&
                      "border-[#34d399] shadow-[0_0_0_3px_rgba(52,211,153,0.3),0_10px_24px_rgba(12,8,3,0.4)]",
                    state.shakeIndex === index && "animate-[m24-card-shake_0.3s_ease]",
                  )}
                >
                  <span className="text-[30px] leading-none font-extrabold max-[400px]:text-2xl">
                    {fracToStr(card.value)}
                  </span>
                  <span
                    title={card.expr}
                    className="max-w-full text-xs leading-[1.3] text-[#a89a83] overflow-hidden whitespace-nowrap text-ellipsis"
                  >
                    {card.expr}
                  </span>
                </button>
              ))}
            </div>

            <div className="grid w-full max-w-[320px] grid-cols-4 gap-2.5">
              {OPERATIONS.map((operation) => (
                <button
                  key={operation.op}
                  type="button"
                  onClick={() => chooseOp(operation.op)}
                  className={cn(
                    "min-h-[52px] cursor-pointer rounded-md border text-[22px] font-extrabold [transition:transform_120ms_ease,border-color_160ms_ease] active:scale-95",
                    state.pendingOp === operation.op ? SELECTED_STYLE : "border-[#3d3122] bg-[#1d1712] text-[#f7f1e5]",
                  )}
                >
                  {operation.symbol}
                </button>
              ))}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#a89a83]">
            先点一个数，再点运算符，最后点另一个数：两数合成一数，把四个数算成 24。
          </p>

          <footer className="grid grid-cols-4 gap-2.5 max-[400px]:grid-cols-2">
            <button type="button" onClick={undo} className={GHOST_BTN_CLASS}>
              撤销
            </button>
            <button type="button" onClick={reset} className={GHOST_BTN_CLASS}>
              重置
            </button>
            <button type="button" onClick={skip} className={GHOST_BTN_CLASS}>
              跳过看解法
            </button>
            <button type="button" onClick={openTierModal} className={GHOST_BTN_CLASS}>
              难度
            </button>
          </footer>
        </main>
      </div>

      {state.solutions !== null && (
        <section className={MODAL_OVERLAY_CLASS}>
          <div role="dialog" aria-modal="true" aria-labelledby="m24-solutions-title" className={MODAL_CARD_CLASS}>
            <p className={EYEBROW_CLASS}>Solutions</p>
            <h2 id="m24-solutions-title" className="mt-1 text-[26px] leading-[1.08] font-bold">
              {state.solutions.title}
            </h2>
            <div className="mt-4 flex max-h-[40vh] flex-col gap-2 overflow-y-auto">
              {state.solutions.items.map((solution, index) => (
                <p
                  key={index}
                  className="m-0 rounded-sm border border-[#3d3122] bg-[#1d1712] px-3.5 py-3 text-lg font-bold tracking-[0.02em]"
                >
                  {solution.expr} = 24
                  {solution.usedFrac && <span className="ml-2 text-xs font-semibold text-[#a89a83]">分数技巧</span>}
                </p>
              ))}
            </div>
            <div className="mt-[18px] grid grid-cols-2 gap-2.5">
              <button type="button" onClick={nextPuzzle} className={cn(PRIMARY_BTN_CLASS, "only:col-span-2")}>
                再来一题
              </button>
            </div>
          </div>
        </section>
      )}

      {state.tierModalOpen && (
        <section className={MODAL_OVERLAY_CLASS}>
          <div role="dialog" aria-modal="true" aria-labelledby="m24-tier-title" className={MODAL_CARD_CLASS}>
            <p className={EYEBROW_CLASS}>Difficulty</p>
            <h2 id="m24-tier-title" className="mt-1 text-[26px] leading-[1.08] font-bold">
              选择难度
            </h2>
            <div className="mt-4 flex flex-col gap-2.5">
              {TIER_ORDER.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => switchTier(tier)}
                  className={cn(
                    "min-h-14 cursor-pointer rounded-md border px-4 text-left font-bold [transition:transform_120ms_ease,border-color_160ms_ease]",
                    state.tier === tier ? SELECTED_STYLE : "border-[#3d3122] bg-[#1d1712] text-[#f7f1e5]",
                  )}
                >
                  {TIER_OPTIONS[tier]}
                </button>
              ))}
            </div>
            <div className="mt-[18px] grid grid-cols-2 gap-2.5">
              <button type="button" onClick={closeTierModal} className={PRIMARY_BTN_CLASS}>
                返回游戏
              </button>
            </div>
          </div>
        </section>
      )}
    </GameShell>
  );
}
