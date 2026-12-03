/*
 * 天平称重（React 线重写）：玩法与视觉对齐静态线 src/balance-scale/。
 * 青绿清新配色 / 木梁天平为该游戏自身视觉（design-system.yaml 允许的游戏内容配色），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes 由页面自带 <style> 承载，不改共享样式文件。
 * 交互：点选答案、答错抖动可重选、答对动效并自动进题、重开 / 关卡选择 / 过关结算与解锁推进。
 * 天平图形按静态线同款 SVG 几何（viewBox 320×150）内联绘制，emoji 水果摆位逐值对齐。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  FRUITS,
  LEVEL_COUNT,
  QUESTIONS_PER_LEVEL,
  TIER_LABELS,
  type BalanceEquation,
  formatEquation,
  levelConfig,
  questionText,
} from "./logic";
import { useBalanceScale } from "./useBalanceScale";

/* 静态线 bsBalance / bsShake / bsBurstPop / bsStarFloatA / bsStarFloatB 的重写：仅本游戏使用 */
const BALANCE_KEYFRAMES = `
@keyframes bsBalance {
  0% { transform: rotate(-2.4deg); }
  55% { transform: rotate(1.5deg); }
  100% { transform: rotate(0deg); }
}
@keyframes bsShake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-7px); }
  40% { transform: translateX(7px); }
  60% { transform: translateX(-5px); }
  80% { transform: translateX(5px); }
}
@keyframes bsBurstPop {
  0% { opacity: 0; transform: scale(0.4); }
  22% { opacity: 1; transform: scale(1.12); }
  65% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.02); }
}
@keyframes bsStarFloatA {
  0% { opacity: 0; transform: translate(0, 0) scale(0.5) rotate(0deg); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(-54px, -66px) scale(1.15) rotate(-26deg); }
}
@keyframes bsStarFloatB {
  0% { opacity: 0; transform: translate(0, 0) scale(0.5) rotate(0deg); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(50px, -72px) scale(1.15) rotate(24deg); }
}
`;

/* 页面底色：天蓝 → 淡绿渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  background: "linear-gradient(180deg, #d8f3ff 0%, #edfaf3 45%, #dcf3e7 100%)",
} as const;

/* 与静态线 style.css 对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#71a08d]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(38,122,90,0.14)]";
const FOCUS_CLASS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#23b07e]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-md border-2 border-[#a9ddc2] bg-white font-extrabold text-[#2d5b4a]",
  SOFT_SHADOW_CLASS,
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.97]",
);
const PRIMARY_BTN_CLASS = cn(
  "min-h-[52px] cursor-pointer rounded-md bg-[#23b07e] text-base font-extrabold text-white",
  "shadow-[0_12px_24px_rgba(18,138,96,0.3)]",
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.97]",
);
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(45,91,74,0.45)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]";
const MODAL_CARD_CLASS =
  "w-full max-w-[460px] rounded-[28px] border-2 border-[#a9ddc2] bg-white p-6 shadow-[0_16px_32px_rgba(38,122,90,0.2)]";

/* 天平几何常量：viewBox 320×150，横梁 y=22，左右吊挂点 x=40/280，托盘口 y=112 */
const SCALE_GEOMETRY = { beamY: 22, hookY: 31, panY: 112, hooks: [40, 280] } as const;

/* 托盘水果摆放坐标：≤3 个排一行、4~6 个排两行（下多上少），全部以吊挂点为中心 */
function panFruitSpots(count: number, centerX: number): { x: number; y: number }[] {
  const rows = count <= 3 ? [count] : [Math.ceil(count / 2), Math.floor(count / 2)];
  const spots: { x: number; y: number }[] = [];
  rows.forEach((rowSize, rowIndex) => {
    for (let i = 0; i < rowSize; i += 1) {
      spots.push({
        x: centerX + (i - (rowSize - 1) / 2) * 26,
        y: SCALE_GEOMETRY.panY - 8 - rowIndex * 26,
      });
    }
  });
  return spots;
}

interface ScaleViewProps {
  equation: BalanceEquation;
  /* 三元链三台天平时收窄单台宽度，控制整页高度 */
  compact: boolean;
}

/* 构建单台天平：横梁恒水平表达平衡，两侧吊绳 + 托盘按等式数量摆放 emoji 水果 */
function ScaleView({ equation, compact }: ScaleViewProps) {
  return (
    <div className={cn("rounded-md border-2 border-[#a9ddc2] bg-white px-2.5 pt-1.5 pb-1", SOFT_SHADOW_CLASS)}>
      <svg
        viewBox="0 0 320 150"
        role="img"
        aria-label={`天平示意：${formatEquation(equation)}`}
        className={cn(
          "mx-auto block h-auto w-[min(100%,300px)] [animation:bsBalance_700ms_ease]",
          compact && "w-[min(100%,238px)]",
        )}
      >
        <rect x="30" y={SCALE_GEOMETRY.beamY} width="260" height="9" rx="4.5" fill="#c98d5f" />
        <polygon points="160,32 143,72 177,72" fill="#a76f45" />
        <rect x="128" y="72" width="64" height="9" rx="4.5" fill="#a76f45" />
        <text x="160" y="60" textAnchor="middle" fill="#ffffff" fontSize="24" fontWeight="800">
          =
        </text>
        {(["left", "right"] as const).map((side) => {
          const hookX = side === "left" ? SCALE_GEOMETRY.hooks[0] : SCALE_GEOMETRY.hooks[1];
          const fruits = side === "left" ? equation.left : equation.right;
          const spots = panFruitSpots(fruits.length, hookX);
          return (
            <g key={side}>
              <line
                x1={hookX}
                y1={SCALE_GEOMETRY.hookY}
                x2={hookX}
                y2={SCALE_GEOMETRY.panY}
                stroke="#a76f45"
                strokeWidth="2.5"
              />
              <path
                d={`M ${hookX - 32} ${SCALE_GEOMETRY.panY} A 32 26 0 0 0 ${hookX + 32} ${SCALE_GEOMETRY.panY} Z`}
                fill="#ffb84d"
                stroke="#ef9a1e"
                strokeWidth="2"
              />
              {fruits.map((fruit, index) => (
                <text
                  key={`${fruit}-${index}`}
                  x={Math.round(spots[index].x * 10) / 10}
                  y={spots[index].y}
                  textAnchor="middle"
                  fontSize="22"
                >
                  {FRUITS[fruit]}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
      <p className="m-0 mb-1 text-center text-[20px] font-extrabold tracking-[0.06em]">{formatEquation(equation)}</p>
    </div>
  );
}

export default function BalanceScalePage() {
  const { state, pickOption, restart, nextLevel, selectLevel, openLevels, closeLevels } = useBalanceScale();
  const tier = levelConfig(state.level).tier;
  const question = state.question;

  return (
    <GameShell title="天平称重 - 游戏平台">
      <style>{BALANCE_KEYFRAMES}</style>
      <div className="min-h-[100dvh] touch-manipulation text-[#2d5b4a] [-webkit-tap-highlight-color:transparent]" style={PAGE_BACKGROUND}>
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="天平称重"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Balance Scale</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] font-bold">天平称重</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[rgba(35,176,126,0.15)] px-4 font-extrabold text-[#128a60]"
            >
              第 {state.level} 关
            </div>
          </header>

          <section aria-label="本关进度" className="grid grid-cols-2 gap-2.5">
            <article className={cn("min-h-[66px] min-w-0 rounded-md border-2 border-[#a9ddc2] bg-white px-3 py-2.5", SOFT_SHADOW_CLASS)}>
              <span className={EYEBROW_CLASS}>题目</span>
              <strong className="mt-1.5 block text-xl leading-none">
                {Math.min(state.questionIndex + 1, QUESTIONS_PER_LEVEL)} / {QUESTIONS_PER_LEVEL}
              </strong>
            </article>
            <article className={cn("min-h-[66px] min-w-0 rounded-md border-2 border-[#a9ddc2] bg-white px-3 py-2.5", SOFT_SHADOW_CLASS)}>
              <span className={EYEBROW_CLASS}>首答正确</span>
              <strong className="mt-1.5 block text-xl leading-none">{state.firstTryCorrect} 题</strong>
            </article>
          </section>

          <section aria-label="答题区" className="flex min-h-0 flex-1 flex-col items-center gap-2.5">
            <p className="m-0 min-h-[30px] rounded-full bg-[rgba(35,176,126,0.15)] px-4 py-[3px] text-sm font-extrabold tracking-[0.06em] text-[#128a60]">
              {TIER_LABELS[tier]}
            </p>
            <div className="relative w-full">
              {/* serial 换题重建：让天平装载动画逐题重放（与静态线 replaceChildren 等效） */}
              <div key={state.serial} className="grid w-full grid-cols-1 gap-2.5">
                {question.equations.map((equation, index) => (
                  <ScaleView key={index} equation={equation} compact={question.equations.length >= 3} />
                ))}
              </div>
              {/* 答对动效：burstKey 换 key 重挂载即重放（与静态线强制回流重播等效） */}
              {state.burstKey > 0 && (
                <div
                  key={state.burstKey}
                  aria-hidden
                  className="pointer-events-none absolute inset-0 z-[5] flex items-center justify-center text-[62px] leading-none opacity-0 [animation:bsBurstPop_900ms_ease_forwards]"
                >
                  <span>✅</span>
                  <span className="absolute left-1/2 top-[40%] text-[30px] [animation:bsStarFloatA_900ms_ease_forwards]">⭐</span>
                  <span className="absolute left-1/2 top-[40%] text-[30px] [animation:bsStarFloatB_900ms_ease_forwards]">⭐</span>
                </div>
              )}
            </div>
            <p className="m-0 text-center text-[22px] font-extrabold max-[360px]:text-[20px]">
              {questionText(question.question)}
            </p>
            <p
              aria-live="polite"
              className={cn("m-0 min-h-6 text-center text-[15px] font-bold", state.feedbackSuccess ? "text-[#2fbf71]" : "text-[#71a08d]")}
            >
              {state.feedbackText}
            </p>
            <div className="grid w-full grid-cols-2 gap-2.5">
              {state.options.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => pickOption(value)}
                  disabled={state.answered}
                  className={cn(
                    "min-h-[56px] cursor-pointer rounded-md border-2 border-[#a9ddc2] bg-white px-3 py-2 text-[24px] font-extrabold text-[#2d5b4a] max-[360px]:text-[22px]",
                    SOFT_SHADOW_CLASS,
                    FOCUS_CLASS,
                    "transition-[transform,border-color] duration-[120ms] ease-out active:scale-[0.96]",
                    "disabled:cursor-default disabled:opacity-60",
                    state.wrongValue === value &&
                      "border-[#e85d5d] bg-[rgba(232,93,93,0.12)] [animation:bsShake_420ms_ease] max-[360px]:text-[22px]",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <p className="m-0 text-center text-[13px] leading-[1.55] text-[#71a08d]">
              看天平上的等式想一想：一个重的水果能换几个轻的？点出正确答案，答错可以再选一次。
            </p>
          </section>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时 950ms 进题链路收口 */}
        {state.showWin && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="balance-scale-win-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="balance-scale-win-title" className="mt-1 mb-0 text-[26px] leading-[1.08] font-bold">
                称重完成！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="mt-2.5 mb-0 text-[32px] leading-none tracking-[0.2em] text-[#ffb020]"
              >
                {[0, 1, 2].map((index) => (
                  <span key={index} className={index >= state.resultStars ? "text-[rgba(113,160,141,0.28)]" : undefined}>
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-1 gap-2.5">
                <div className="rounded-md border-2 border-[#a9ddc2] bg-[#f6fcf8] p-3 text-center">
                  <span className={EYEBROW_CLASS}>首答正确</span>
                  <strong className="mt-1.5 block text-xl">
                    {state.firstTryCorrect} / {QUESTIONS_PER_LEVEL}
                  </strong>
                </div>
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={restart}
                  className={cn(GHOST_BTN_CLASS, state.level >= LEVEL_COUNT && "col-span-2")}
                >
                  再玩一次
                </button>
                {state.level < LEVEL_COUNT && (
                  <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                    下一关
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：列出全部 12 关，锁定关只读；DOM 顺序在结算弹窗之后，同层级时置顶（与静态线一致） */}
        {state.showLevels && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="balance-scale-level-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="balance-scale-level-title" className="mt-1 mb-0 text-[26px] leading-[1.08] font-bold">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2 overflow-y-auto">
                {Array.from({ length: LEVEL_COUNT }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > state.pickerUnlocked;
                  const earned = state.pickerStars[level - 1] ?? 0;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => selectLevel(level)}
                      aria-label={locked ? `第 ${level} 关还未解锁` : `第 ${level} 关，${earned} 星`}
                      className={cn(
                        "flex min-h-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-[#a9ddc2] bg-[#f6fcf8] px-1 py-1.5 font-extrabold text-[#2d5b4a]",
                        FOCUS_CLASS,
                        level === state.level && "border-[#23b07e] bg-[rgba(35,176,126,0.15)]",
                        locked && "cursor-not-allowed opacity-55",
                      )}
                    >
                      <strong className="text-lg">{level}</strong>
                      <span className={cn("text-[11px]", locked ? "text-[#71a08d]" : "text-[#ffb020]")}>
                        {locked ? "未解锁" : earned > 0 ? "★".repeat(earned) + "☆".repeat(3 - earned) : "☆☆☆"}
                      </span>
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
