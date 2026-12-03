/*
 * 记忆翻牌（React 线重写）：玩法、关卡梯度与文案逐字对齐静态线 src/memory-match/。
 * 蓝粉清新配色 / 波点卡背 / 3D 翻牌为该游戏自身视觉（design-system.yaml 允许的游戏内容配色），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes 由页面自带 <style> 承载，不改共享样式文件。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { type MemoryCard, levelConfig, levelCount } from "./logic";
import { useMemoryMatch } from "./useMemoryMatch";

/* 静态线 mmFadeIn / mmBounce / mmStarPop 的重写：仅本游戏使用 */
const MEMORY_KEYFRAMES = `
@keyframes mm-fade-in {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes mm-bounce {
  0% { transform: scale(1); }
  40% { transform: scale(1.1) rotate(-2deg); }
  70% { transform: scale(0.98) rotate(1deg); }
  100% { transform: scale(1) rotate(0deg); }
}
@keyframes mm-star-pop {
  0% { transform: scale(0) rotate(-30deg); opacity: 0; }
  60% { transform: scale(1.25) rotate(6deg); }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}
/* 减少动态效果偏好：关闭翻转过渡与装饰动画，保留功能状态切换 */
@media (prefers-reduced-motion: reduce) {
  .mm-flip-inner { transition: none; }
  .mm-reduce-anim { animation: none !important; }
}
`;

/* 页面底色：双色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 6%, rgba(255, 123, 156, 0.16), transparent 42%), radial-gradient(circle at 84% 90%, rgba(70, 194, 203, 0.18), transparent 46%), linear-gradient(180deg, #d6ecfd 0%, #e8f6ff 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#6f9cbf]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(58,134,255,0.14)]";
const FOCUS_CLASS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#ffb703]";
const GHOST_BUTTON_CLASS = cn(
  "min-h-12 cursor-pointer rounded-2xl border-2 border-[#b5dcf5] bg-white font-extrabold text-[#23557a]",
  SOFT_SHADOW_CLASS,
  FOCUS_CLASS,
  "transition-[transform,opacity] duration-[120ms] ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45",
);
const PRIMARY_BUTTON_CLASS = cn(
  "min-h-[52px] cursor-pointer rounded-2xl bg-[#ff7b9c] text-base font-extrabold text-white",
  "shadow-[0_14px_28px_rgba(255,123,156,0.35)]",
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.97]",
);
const CARD_FACE_CLASS =
  "absolute inset-0 flex items-center justify-center overflow-hidden rounded-2xl border-2 border-[#b5dcf5] shadow-[0_8px_18px_rgba(58,134,255,0.14)] [backface-visibility:hidden] [-webkit-backface-visibility:hidden]";

/* 列数由数据推导；窄屏 6 列按断点自动降列（数据不变，与静态线一致） */
function gridColClass(cols: number): string {
  switch (cols) {
    case 3:
      return "grid-cols-3";
    case 5:
      return "grid-cols-5";
    case 6:
      return "grid-cols-6 max-[480px]:grid-cols-4 max-[350px]:grid-cols-3";
    default:
      return "grid-cols-4";
  }
}

interface CardViewProps {
  card: MemoryCard;
  index: number;
  revealed: boolean;
  matched: boolean;
  onFlip: (index: number) => void;
}

/* 单张卡：按钮只做占位与命中区，3D 翻转发生在内层（结构与静态线一致） */
function MemoryCardView({ card, index, revealed, matched, onFlip }: CardViewProps) {
  return (
    <button
      type="button"
      onClick={() => onFlip(index)}
      aria-label={revealed ? `第 ${index + 1} 张卡：${card.emoji}` : `第 ${index + 1} 张卡，背面朝上`}
      className={cn(
        "group relative aspect-[3/4] min-h-11 w-full cursor-pointer rounded-2xl bg-transparent [perspective:700px]",
        FOCUS_CLASS,
        matched && "pointer-events-none animate-[mm-bounce_520ms_ease] mm-reduce-anim",
      )}
    >
      <span
        className={cn(
          "mm-flip-inner absolute inset-0 block [transform-style:preserve-3d] transition-transform duration-[380ms] [transition-timing-function:cubic-bezier(0.34,1.4,0.64,1)] group-active:scale-[0.96]",
          (revealed || matched) && "[transform:rotateY(180deg)]",
        )}
      >
        {/* 卡背：纯色渐变 + 白色圆点花纹 + 中央问号，不依赖图片（多层背景用 style 传递） */}
        <span
          aria-hidden
          className={cn(
            CARD_FACE_CLASS,
            "bg-[#46c2cb] text-[clamp(22px,6vw,34px)] font-extrabold text-white/75 [text-shadow:0_2px_6px_rgba(35,85,122,0.35)]",
          )}
          style={{
            backgroundImage:
              "radial-gradient(rgba(255, 255, 255, 0.5) 2.5px, transparent 3px), radial-gradient(rgba(255, 255, 255, 0.32) 2.5px, transparent 3px), linear-gradient(150deg, #46c2cb, #3a86ff)",
            backgroundSize: "18px 18px, 18px 18px, 100% 100%",
            backgroundPosition: "0 0, 9px 9px, 0 0",
          }}
        >
          ?
        </span>
        {/* 正面：配对成功后绿色描边高亮 */}
        <span
          className={cn(
            CARD_FACE_CLASS,
            "text-[clamp(26px,7vw,40px)] leading-none [transform:rotateY(180deg)]",
            matched
              ? "border-[#2ec27e] bg-[rgba(46,194,126,0.18)] shadow-[inset_0_0_0_1px_rgba(46,194,126,0.5),0_0_16px_rgba(46,194,126,0.35),0_8px_18px_rgba(58,134,255,0.14)]"
              : "bg-white",
          )}
        >
          {card.emoji}
        </span>
      </span>
    </button>
  );
}

function ScoreCard({ label, value }: { label: string; value: string }) {
  return (
    <article className={cn("min-h-[66px] min-w-0 rounded-2xl border-2 border-[#b5dcf5] bg-white px-[9px] py-2.5", SOFT_SHADOW_CLASS)}>
      <span className={EYEBROW_CLASS}>{label}</span>
      <strong className="mt-1.5 block text-xl leading-none">{value}</strong>
    </article>
  );
}

export default function MemoryMatchPage() {
  const {
    state,
    tipVisible,
    pickerOpen,
    pickerUnlocked,
    pickerStars,
    flipCard,
    startLevel,
    openLevelPicker,
    closeLevelPicker,
    dismissTip,
  } = useMemoryMatch();

  const config = levelConfig(state.level);
  const totalPairs = state.deck.length / 2;
  const winOpen = state.phase === "won";
  const starsAt = (level: number): number => pickerStars[level - 1] ?? 0;

  return (
    <GameShell title="记忆翻牌">
      <style>{MEMORY_KEYFRAMES}</style>
      <div className="min-h-[100dvh] touch-manipulation text-[#23557a] [-webkit-tap-highlight-color:transparent]" style={PAGE_BACKGROUND}>
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] max-[360px]:px-2.5">
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Memory Match</p>
              <h1 className="mt-1 text-[28px] leading-[1.1] font-bold">记忆翻牌</h1>
            </div>
            <div
              aria-label="当前关卡"
              className={cn("inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full border-2 border-[#b5dcf5] bg-white px-4 font-extrabold text-[#e85d80]", SOFT_SHADOW_CLASS)}
            >
              第 {state.level} 关
            </div>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档，之后不再出现 */}
          {tipVisible && (
            <section aria-label="玩法说明" className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-[#ffb703] bg-[rgba(255,183,3,0.2)] px-3.5 py-3 animate-[mm-fade-in_240ms_ease] mm-reduce-anim">
              <p className="m-0 flex-1 text-[13px] leading-[1.6] font-semibold">
                每次翻开两张卡，图案相同就配对成功；把卡阵全部配对即过关，翻牌次数越少星级越高。
              </p>
              <button
                type="button"
                onClick={dismissTip}
                className={cn("min-h-11 shrink-0 cursor-pointer rounded-full bg-[#ffb703] px-4 font-extrabold text-[#5c4300] transition-transform duration-[120ms] ease-out active:scale-95", FOCUS_CLASS)}
              >
                知道了
              </button>
            </section>
          )}

          <section aria-label="本局状态" className="grid grid-cols-3 gap-2 max-[360px]:gap-1.5">
            <ScoreCard label="翻牌次数" value={String(state.flips)} />
            <ScoreCard label="已配对" value={`${state.matchedCount} / ${totalPairs}`} />
            <ScoreCard label="本关最佳" value={state.best > 0 ? String(state.best) : "--"} />
          </section>

          <section aria-label="卡阵" className="flex min-h-0 flex-1 items-center justify-center">
            <div
              aria-live="polite"
              aria-label={`第 ${state.level} 关卡阵，${config.cols} 列 ${config.rows} 行`}
              className={cn("grid w-full gap-[clamp(8px,2.2vw,12px)]", gridColClass(config.cols))}
            >
              {state.deck.map((card, index) => (
                <MemoryCardView
                  key={`${card.pairId}-${index}`}
                  card={card}
                  index={index}
                  revealed={state.revealed[index]}
                  matched={state.matched[index]}
                  onFlip={flipCard}
                />
              ))}
            </div>
          </section>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => startLevel(state.level)} className={GHOST_BUTTON_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevelPicker} className={GHOST_BUTTON_CLASS}>
              关卡选择
            </button>
          </footer>
        </div>

        {/* 过关结算弹窗 */}
        {winOpen && (
          <div className="fixed inset-0 z-20 flex items-center justify-center bg-[rgba(35,85,122,0.42)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="memory-match-win-title"
              className="w-full max-w-[440px] animate-[mm-fade-in_240ms_ease] rounded-[28px] border-2 border-[#b5dcf5] bg-white p-6 text-center shadow-[0_30px_70px_rgba(35,85,122,0.35)] mm-reduce-anim"
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="memory-match-win-title" className="mt-1 text-2xl leading-[1.1] font-bold">
                全部配对成功！
              </h2>
              <p aria-label={`${state.resultStars} 星`} className="m-0 mt-2.5 text-[32px] leading-none tracking-[0.2em] text-[#ffb703]">
                {[0, 1, 2].map((star) => (
                  <span
                    key={star}
                    className={cn(
                      "inline-block animate-[mm-star-pop_460ms_ease_backwards] mm-reduce-anim",
                      star === 1 && "[animation-delay:140ms]",
                      star === 2 && "[animation-delay:280ms]",
                      star >= state.resultStars && "text-[rgba(111,156,191,0.35)]",
                    )}
                  >
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl border-2 border-[#b5dcf5] bg-[#f2faff] p-3">
                  <span className={EYEBROW_CLASS}>翻牌次数</span>
                  <strong className="mt-1.5 block text-xl">{state.flips}</strong>
                </div>
                <div className="rounded-2xl border-2 border-[#b5dcf5] bg-[#f2faff] p-3">
                  <span className={EYEBROW_CLASS}>历史最佳</span>
                  <strong className="mt-1.5 block text-xl">{state.resultBest}</strong>
                </div>
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => startLevel(state.level)} className={GHOST_BUTTON_CLASS}>
                  再玩一次
                </button>
                {state.level < levelCount() && (
                  <button type="button" onClick={() => startLevel(state.level + 1)} className={PRIMARY_BUTTON_CLASS}>
                    下一关
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 关卡选择弹窗（DOM 顺序在结算弹窗之后，同层级时置顶，与静态线一致） */}
        {pickerOpen && (
          <div className="fixed inset-0 z-20 flex items-center justify-center bg-[rgba(35,85,122,0.42)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="memory-match-level-title"
              className="w-full max-w-[440px] animate-[mm-fade-in_240ms_ease] rounded-[28px] border-2 border-[#b5dcf5] bg-white p-6 text-center shadow-[0_30px_70px_rgba(35,85,122,0.35)] mm-reduce-anim"
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="memory-match-level-title" className="mt-1 text-2xl leading-[1.1] font-bold">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2.5 overflow-y-auto">
                {Array.from({ length: levelCount() }, (_, offset) => {
                  const level = offset + 1;
                  const locked = level > pickerUnlocked;
                  const stars = starsAt(level);
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => startLevel(level)}
                      aria-label={locked ? `第 ${level} 关还未解锁` : `第 ${level} 关，${stars} 星`}
                      className={cn(
                        "flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-[#b5dcf5] bg-[#f2faff] px-1 py-1.5 font-extrabold",
                        FOCUS_CLASS,
                        level === state.level && "border-[#ff7b9c] bg-[rgba(255,123,156,0.16)]",
                        locked && "cursor-not-allowed opacity-55",
                      )}
                    >
                      {locked ? (
                        "🔒"
                      ) : (
                        <>
                          <span className="text-lg">{level}</span>
                          <span className="text-[11px] tracking-[0.08em] text-[#e85d80]">
                            {stars > 0 ? "★".repeat(stars) + "☆".repeat(3 - stars) : "未挑战"}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] grid grid-cols-1">
                <button type="button" onClick={closeLevelPicker} className={PRIMARY_BUTTON_CLASS}>
                  返回游戏
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
