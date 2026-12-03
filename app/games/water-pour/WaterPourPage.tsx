/*
 * 倒水谜题（React 线重写）：玩法与视觉逐值对齐静态线 src/water-pour/。
 * 清爽水蓝配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影对齐静态线 style.css，本游戏专属 @keyframes（wpHintPulse / wpStarPop）
 * 由页面自带 <style> 承载，不改共享样式文件。
 * 交互：点选杯子互相倒水、选中后「装满 / 倒光」、撤销、提示高亮、重开、关卡选择与结算推进。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { levelCount } from "./logic";
import { useWaterPour } from "./useWaterPour";

/* 静态线 wpHintPulse / wpStarPop 的逐值重写：仅本游戏使用 */
const WATER_POUR_KEYFRAMES = `
@keyframes wpHintPulse {
  0%, 100% { box-shadow: 0 0 0 4px rgba(255, 183, 3, 0.6); }
  50% { box-shadow: 0 0 0 10px rgba(255, 183, 3, 0.14); }
}
@keyframes wpStarPop {
  from { transform: scale(0); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
`;

/* 页面底色：双色光晕 + 三段上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 16% 6%, rgba(46, 196, 182, 0.14), transparent 40%), radial-gradient(circle at 86% 92%, rgba(24, 154, 211, 0.16), transparent 44%), linear-gradient(180deg, #d7f0fd 0%, #eef9ff 48%, #e0f7ee 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#5d8299]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(18,74,112,0.1)]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-md border border-[#a5d3ec] bg-white font-bold text-[#123f5c]",
  SOFT_SHADOW_CLASS,
  "transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
);
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#189ad3] text-base font-extrabold text-white shadow-[0_12px_24px_rgba(24,154,211,0.32)] transition-transform duration-[120ms] active:scale-[0.97]";
/* 提示脉冲动画（杯子与按钮共用金色呼吸圈） */
const HINT_PULSE_CLASS = "[animation:wpHintPulse_1s_ease-in-out_infinite]";

/* 单个杯子：按钮做命中区，杯身 / 水位 / 升数结构与静态线一致 */
interface CupViewProps {
  index: number;
  cap: number;
  amount: number;
  selected: boolean;
  isGoal: boolean;
  isHint: boolean;
  onTap: (index: number) => void;
}

function CupView({ index, cap, amount, selected, isGoal, isHint, onTap }: CupViewProps) {
  return (
    <button
      type="button"
      onClick={() => onTap(index)}
      aria-label={`杯子 ${index + 1}：容量 ${cap}L，当前 ${amount}L`}
      className="group flex min-h-11 w-[clamp(84px,26vw,128px)] cursor-pointer flex-col gap-[7px] border-0 bg-transparent p-0"
    >
      {/* 容量标注：选中时变主色 */}
      <span
        className={cn(
          "text-center text-[17px] font-extrabold transition-colors duration-[160ms]",
          selected ? "text-[#189ad3]" : "text-[#5d8299]",
        )}
      >
        {cap}L
      </span>
      {/* 杯身：按下微缩、选中上浮蓝光、量出目标金光、提示金圈脉冲 */}
      <span
        className={cn(
          "relative block h-[clamp(170px,34vh,250px)] overflow-hidden rounded-[8px_8px_26px_26px] border-[3px] bg-[rgba(255,255,255,0.72)] shadow-[inset_0_4px_12px_rgba(24,154,211,0.08)]",
          "transition-[border-color,box-shadow,transform] duration-[180ms] group-active:scale-[0.97]",
          isHint && HINT_PULSE_CLASS,
          selected
            ? "-translate-y-1 border-[#189ad3] shadow-[0_0_0_4px_rgba(24,154,211,0.2),inset_0_4px_12px_rgba(24,154,211,0.12)]"
            : isGoal
              ? "border-[#ffb703] shadow-[0_0_0_4px_rgba(255,183,3,0.24),inset_0_4px_12px_rgba(24,154,211,0.08)]"
              : "border-[#a5d3ec]",
        )}
      >
        {/* 蓝色水位条：高度按 水量/容量 百分比过渡，顶部白色高光线 */}
        <span
          className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,#56c9f2_0%,#0f86c0_100%)] transition-[height] duration-[440ms] [transition-timing-function:cubic-bezier(0.33,1,0.68,1)] before:absolute before:left-[6%] before:right-[6%] before:top-0 before:h-[5px] before:rounded-full before:bg-white/40 before:content-['']"
          style={{ height: `${(amount / cap) * 100}%` }}
        />
      </span>
      {/* 当前水量：量出目标时变金 */}
      <span
        className={cn(
          "text-center text-[15px] font-extrabold transition-colors duration-[160ms]",
          isGoal ? "text-[#ffb703]" : "text-[#123f5c]",
        )}
      >
        {amount}L
      </span>
    </button>
  );
}

export default function WaterPourPage() {
  const {
    state,
    pickerUnlocked,
    pickerStars,
    tapCup,
    fillSelected,
    emptySelected,
    undo,
    hint,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
  } = useWaterPour();

  /* 按钮禁用条件与静态线 updateHud / updateControls 一致 */
  const noSelection = state.selected < 0;
  const hintDisabled = state.locked || state.hintsLeft <= 0;
  const undoDisabled = state.locked || state.history.length === 0;

  return (
    <GameShell title="倒水谜题 - 游戏平台">
      <style>{WATER_POUR_KEYFRAMES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#123f5c] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局，顶部为悬浮返回按钮预留安全区 */}
        <main
          aria-label="倒水谜题"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[calc(max(16px,env(safe-area-inset-top))+48px)] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Water Pour</p>
              <h1 className="mt-1 mb-0 text-[28px] leading-[1.1]">倒水谜题</h1>
            </div>
            <div
              aria-label="当前关卡"
              className={cn(
                "inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full border-2 border-[#a5d3ec] bg-white px-4 font-extrabold text-[#0f7cae]",
                SOFT_SHADOW_CLASS,
              )}
            >
              第 {state.level} 关
            </div>
          </header>

          <section aria-label="本关状态" className="grid grid-cols-3 gap-2">
            {[
              { label: "步数", value: String(state.steps) },
              { label: "最少步", value: String(state.minSteps) },
              { label: "本关最佳", value: state.best > 0 ? String(state.best) : "--" },
            ].map((card) => (
              <article
                key={card.label}
                className={cn(
                  "min-h-[64px] min-w-0 rounded-md border border-[#cfe7f5] bg-white px-[9px] py-[10px]",
                  SOFT_SHADOW_CLASS,
                )}
              >
                <span className={cn(EYEBROW_CLASS, "block")}>{card.label}</span>
                <strong className="mt-1.5 block text-[19px] leading-[1.1]">{card.value}</strong>
              </article>
            ))}
          </section>

          {/* 目标横幅：亮色渐变胶囊，始终提醒本关要量出的升数 */}
          <section
            aria-label="本关目标"
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#a5d3ec] bg-[linear-gradient(90deg,rgba(24,154,211,0.14),rgba(46,196,182,0.16))] px-4 py-2 font-extrabold"
          >
            <span aria-hidden className="text-[20px] leading-none">
              🎯
            </span>
            <span className="text-[13px] tracking-[0.1em] text-[#5d8299]">目标</span>
            <strong className="text-[19px] text-[#0f7cae]">量出 {state.target}L</strong>
          </section>

          {/* 杯子区：横排对齐杯底，水越接满杯身越亮 */}
          <section aria-label="杯子区" className="flex justify-center">
            <div
              aria-live="polite"
              className="flex w-[min(100%,460px)] items-end justify-center gap-[clamp(14px,6vw,36px)] rounded-lg border border-[#cfe7f5] bg-[linear-gradient(180deg,#ffffff_0%,#f1fbff_100%)] px-3 pt-5 pb-4 shadow-[0_16px_34px_rgba(18,74,112,0.14)] max-[360px]:gap-2.5"
            >
              {state.caps.map((cap, index) => (
                <CupView
                  key={index}
                  index={index}
                  cap={cap}
                  amount={state.cups[index]}
                  selected={state.selected === index}
                  isGoal={state.target > 0 && state.cups[index] === state.target}
                  isHint={state.hintCups.includes(index)}
                  onTap={tapCup}
                />
              ))}
            </div>
          </section>

          <p aria-live="polite" className="m-0 min-h-[22px] text-center text-[13px] leading-[1.55] text-[#5d8299]">
            {state.status}
          </p>

          <section aria-label="选中杯操作" className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={fillSelected}
              disabled={state.locked || noSelection}
              className={cn(
                "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-[3px] rounded-md font-extrabold transition-[transform,opacity] duration-[120ms] active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-50",
                "bg-[#189ad3] text-white shadow-[0_10px_20px_rgba(24,154,211,0.3)]",
                state.hintFill && HINT_PULSE_CLASS,
              )}
            >
              <span aria-hidden className="text-2xl leading-none">
                🚰
              </span>
              <span className="text-[14px]">装满</span>
            </button>
            <button
              type="button"
              onClick={emptySelected}
              disabled={state.locked || noSelection}
              className={cn(
                "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-[3px] rounded-md font-extrabold transition-[transform,opacity] duration-[120ms] active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-50",
                "bg-[#2ec4b6] text-[#00332e] shadow-[0_10px_20px_rgba(46,196,182,0.3)]",
                state.hintEmpty && HINT_PULSE_CLASS,
              )}
            >
              <span aria-hidden className="text-2xl leading-none">
                🫗
              </span>
              <span className="text-[14px]">倒光</span>
            </button>
          </section>

          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" onClick={undo} disabled={undoDisabled} className={GHOST_BTN_CLASS}>
              撤销
            </button>
            <button type="button" onClick={hint} disabled={hintDisabled} className={GHOST_BTN_CLASS}>
              提示<span className="ml-[2px] text-xs text-[#5d8299]">({state.hintsLeft})</span>
            </button>
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
          </footer>
          <footer className="grid grid-cols-1 gap-2.5">
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时控制 */}
        {state.winOpen && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(12,46,66,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="water-pour-win-title"
              className="w-[min(100%,460px)] rounded-[28px] border border-[#cfe7f5] bg-white p-6 shadow-[0_30px_70px_rgba(12,46,66,0.4)]"
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="water-pour-win-title" className="mt-1 mb-0 text-[25px] leading-[1.1]">
                量出来啦！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="mb-0 mt-2.5 text-[30px] leading-none tracking-[0.2em] text-[#ffb703]"
              >
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className={cn(
                      index >= state.resultStars
                        ? "text-[rgba(93,130,153,0.28)]"
                        : "inline-block [animation:wpStarPop_420ms_cubic-bezier(0.34,1.56,0.64,1)_backwards]",
                    )}
                    style={index < state.resultStars ? { animationDelay: `${index * 140}ms` } : undefined}
                  >
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                {[
                  { label: "本关步数", value: String(state.steps) },
                  { label: "最少步", value: String(state.minSteps) },
                  { label: "历史最佳", value: String(state.resultBest) },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-[#cfe7f5] bg-[#f1fbff] p-3">
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-1.5 block text-[20px]">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                  再玩一次
                </button>
                <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                  {state.level < levelCount() ? "下一关" : "选择关卡"}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：锁定关显示 🔒，已解锁关带星级悬浮提示，当前关主色高亮 */}
        {state.levelsOpen && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(12,46,66,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="water-pour-level-title"
              className="w-[min(100%,460px)] rounded-[28px] border border-[#cfe7f5] bg-white p-6 shadow-[0_30px_70px_rgba(12,46,66,0.4)]"
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="water-pour-level-title" className="mt-1 mb-0 text-[25px] leading-[1.1]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-5 gap-2 overflow-y-auto">
                {Array.from({ length: levelCount() }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > pickerUnlocked;
                  const stars = pickerStars[level - 1] ?? 0;
                  if (locked) {
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled
                        aria-label={`第 ${level} 关，暂未解锁`}
                        className="min-h-[52px] cursor-not-allowed rounded-md border border-[#a5d3ec] bg-[#f1fbff] text-[17px] font-extrabold text-[#123f5c] opacity-[0.55]"
                      >
                        🔒
                      </button>
                    );
                  }
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => selectLevel(level)}
                      title={stars > 0 ? `最佳 ${stars} 星` : "尚未获得星级"}
                      aria-label={`第 ${level} 关${stars > 0 ? `，最佳 ${stars} 星` : ""}`}
                      className={cn(
                        "min-h-[52px] cursor-pointer rounded-md border border-[#a5d3ec] bg-[#f1fbff] text-[17px] font-extrabold text-[#123f5c]",
                        level === state.level && "border-[#189ad3] bg-[#189ad3] text-white",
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
