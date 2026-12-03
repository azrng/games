/*
 * 图案找规律（React 线重写）：玩法与视觉逐值对齐静态线 src/pattern-quest/。
 * 暖橙奶油配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes、纯 CSS 图形（同形状变色关卡）
 * 与备选卡多属性过渡由页面自带 <style> 承载，不改共享样式文件。
 * 图案渲染照抄静态线：emoji 直接按数量重复（数量越多字号越小），有色图形用纯 CSS 形状。
 * 交互：点选备选卡、答错禁用该卡可换一张重试、答对揭示「?」卡并自动进题、
 * 重开 / 关卡选择 / 过关结算与解锁推进；首次进入玩法提示接入共享 GameTipBar。
 */
import { GameShell } from "@/components/common/GameShell";
import { GameTipBar, gameTipHelpClass, useGameTip } from "@/components/common/GameTipBar";
import { cn } from "cn";
import {
  HOWTO_TIP_TEXT,
  PUZZLES_PER_LEVEL,
  SLUG,
  TOTAL_LEVELS,
  type Tile,
  describeTile,
} from "./logic";
import { usePatternQuest } from "./usePatternQuest";

/* 静态线 pqFadeIn / pqPop / pqShake / pqReveal 与 gameTipFadeIn（GameTipBar 动画依赖）的逐值重写：
   仅本游戏使用；纯 CSS 图形与备选卡多属性过渡是 Tailwind 工具类无法表达的规则，一并在此承载 */
const PATTERN_QUEST_STYLES = `
@keyframes pqFadeIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes pqPop {
  0% { transform: scale(1); }
  40% { transform: scale(1.14); }
  100% { transform: scale(1); }
}
@keyframes pqShake {
  10%, 90% { transform: translateX(-2px); }
  20%, 80% { transform: translateX(3px); }
  30%, 50%, 70% { transform: translateX(-5px); }
  40%, 60% { transform: translateX(5px); }
}
@keyframes pqReveal {
  from { opacity: 0; transform: scale(0.4) rotate(-10deg); }
  to { opacity: 1; transform: scale(1) rotate(0deg); }
}
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
/* 纯 CSS 图形（同形状变色关卡）：颜色由 pq-tint-* 提供 */
.pq-shape { display: block; width: 62%; max-width: 44px; aspect-ratio: 1 / 1; }
.pq-shape-option { width: 46%; max-width: 52px; }
.pq-shape-circle { border-radius: 50%; }
.pq-shape-square { border-radius: 22%; }
.pq-shape-triangle { clip-path: polygon(50% 8%, 96% 92%, 4% 92%); }
.pq-shape-diamond { clip-path: polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%); }
.pq-tint-red { background: #ff6b6b; }
.pq-tint-blue { background: #54a0ff; }
.pq-tint-green { background: #2ed573; }
.pq-tint-amber { background: #ffa502; }
.pq-tint-purple { background: #a55eea; }
/* 备选卡多属性过渡（时长不一，单一 Tailwind utility 无法表达） */
.pq-option { transition: transform 120ms ease, border-color 160ms ease, background-color 160ms ease, opacity 160ms ease; }
/* 减少动态效果偏好：关闭装饰动画，保留状态切换 */
@media (prefers-reduced-motion: reduce) {
  .pq-anim { animation: none !important; }
}
`;

/* 页面底色：双色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 6%, rgba(255, 159, 67, 0.18), transparent 42%), radial-gradient(circle at 84% 90%, rgba(84, 160, 255, 0.16), transparent 46%), linear-gradient(180deg, #fde8c8 0%, #fef4e3 100%)",
} as const;

/* 与静态线 style.css 对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#b08e6e]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(214,158,96,0.18)]";
const FOCUS_CLASS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#3d8bd4]";
const LEVEL_PILL_CLASS = cn(
  "inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full border-2 border-[#ffd9a8] bg-white px-4 font-extrabold text-[#ef7d1a]",
  SOFT_SHADOW_CLASS,
);
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-[16px] border-2 border-[#ffd9a8] bg-white font-extrabold text-[#5b4636]",
  SOFT_SHADOW_CLASS,
  FOCUS_CLASS,
  "transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45",
);
const PRIMARY_BTN_CLASS = cn(
  "min-h-[52px] cursor-pointer rounded-[16px] bg-[#ff9f43] text-base font-extrabold text-white",
  "shadow-[0_14px_28px_rgba(255,159,67,0.35)]",
  FOCUS_CLASS,
  "transition-transform duration-[120ms] active:scale-[0.97]",
);
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-center justify-center bg-[rgba(91,70,54,0.42)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]";
const MODAL_CARD_CLASS =
  "w-full max-w-[440px] rounded-[28px] border-2 border-[#ffd9a8] bg-white p-6 text-center shadow-[0_30px_70px_rgba(91,70,54,0.35)]";
/* 序列卡与备选卡共用的图案卡片外观（与静态线 .tile-card 一致） */
const TILE_CARD_CLASS = cn(
  "pq-anim flex w-[clamp(48px,13vw,64px)] min-h-[clamp(48px,13vw,64px)] items-center justify-center rounded-[16px] border-2 border-[#ffd9a8] bg-[#fff8ec] p-1",
  SOFT_SHADOW_CLASS,
  "[animation:pqFadeIn_240ms_ease]",
);

/* 图案内容：有色调用纯 CSS 图形，否则渲染 emoji（数量为重复个数，越多字号越小避免撑破卡片） */
function TileContent({ tile, option }: { tile: Tile; option?: boolean }) {
  if (tile.tint) {
    return <span className={cn("pq-shape", `pq-shape-${tile.shape}`, `pq-tint-${tile.tint}`, option && "pq-shape-option")} />;
  }
  const sizeClass =
    tile.count >= 6
      ? "text-[clamp(15px,5vw,20px)]"
      : tile.count >= 4
        ? "text-[clamp(19px,6vw,25px)]"
        : "text-[clamp(26px,8vw,34px)]";
  return (
    <span className={cn("text-center leading-[1.15] [overflow-wrap:anywhere]", sizeClass)}>{tile.shape.repeat(tile.count)}</span>
  );
}

/* 序列中的已展示图案卡 */
function TileCard({ tile }: { tile: Tile }) {
  return (
    <div aria-label={describeTile(tile)} className={TILE_CARD_CLASS}>
      <TileContent tile={tile} />
    </div>
  );
}

/* 「?」问号卡：答对后换 key 重挂载为揭示卡，让 pqReveal 动画重放（等效静态线 replaceChildren） */
function QuestionCard({ revealed, answer, serial }: { revealed: boolean; answer: Tile; serial: number }) {
  if (revealed) {
    return (
      <div
        key={`reveal-${serial}`}
        aria-label={`答案是${describeTile(answer)}`}
        className={cn(
          TILE_CARD_CLASS,
          "border-[#2ed573] bg-[rgba(46,213,115,0.16)] [animation:pqReveal_420ms_ease]",
        )}
      >
        <TileContent tile={answer} />
      </div>
    );
  }
  return (
    <div
      key={`question-${serial}`}
      aria-label="问号卡：想一想下一张是什么？"
      className="flex w-[clamp(48px,13vw,64px)] min-h-[clamp(48px,13vw,64px)] items-center justify-center rounded-[16px] border-2 border-dashed border-[#ff9f43] bg-[rgba(255,159,67,0.16)] p-1"
    >
      <span aria-hidden className="text-[clamp(26px,8vw,34px)] font-extrabold leading-none text-[#ef7d1a]">
        ?
      </span>
    </div>
  );
}

export default function PatternQuestPage() {
  const { state, pickOption, restart, nextLevel, selectLevel, openLevels, closeLevels } = usePatternQuest();
  /* 首次进入玩法提示（game-tip.js 同键 app_game_pattern-quest_howto_seen，由共享 hook 内部处理） */
  const tip = useGameTip(SLUG);

  /* 反馈文案颜色：答对绿 / 答错红 / 默认中性棕灰 */
  const feedbackColorClass =
    state.feedbackTone === "good" ? "text-[#1f9d55]" : state.feedbackTone === "bad" ? "text-[#ff6b6b]" : "text-[#b08e6e]";

  return (
    <GameShell title="图案找规律 - 游戏平台">
      <style>{PATTERN_QUEST_STYLES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#5b4636] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="图案找规律"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Pattern Quest</p>
              <h1 className="mt-1 mb-0 text-[28px] leading-[1.1]">图案找规律</h1>
            </div>
            {/* 关卡胶囊 + game-tip「?」按钮：页头行尾，错过首次提示也能随时找回玩法说明 */}
            <div className="flex shrink-0 items-center gap-2">
              <div aria-label="当前关卡" className={LEVEL_PILL_CLASS}>
                第 {state.level} 关
              </div>
              <button
                type="button"
                className={gameTipHelpClass}
                aria-label="查看玩法说明"
                aria-expanded={tip.tipVisible}
                onClick={tip.showTip}
              >
                ?
              </button>
            </div>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档（game-tip.js 同键），之后不再自动出现 */}
          {tip.tipVisible && <GameTipBar text={HOWTO_TIP_TEXT} onDismiss={tip.dismissTip} />}

          <section aria-label="本关进度" className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5">
            <span className="text-[13px] font-extrabold whitespace-nowrap text-[#b08e6e]">
              第 {state.questionIndex + 1} / {PUZZLES_PER_LEVEL} 题
            </span>
            <div
              role="progressbar"
              aria-label="关卡进度"
              aria-valuemin={0}
              aria-valuemax={PUZZLES_PER_LEVEL}
              aria-valuenow={state.questionIndex}
              className="h-2.5 overflow-hidden rounded-full bg-[rgba(255,217,168,0.55)]"
            >
              <div
                className="h-full w-0 rounded-full bg-[linear-gradient(90deg,#ff9f43,#ffc46b)] transition-[width] duration-[240ms] ease-[ease]"
                style={{ width: `${(state.questionIndex / PUZZLES_PER_LEVEL) * 100}%` }}
              />
            </div>
            <span className="text-[13px] font-extrabold whitespace-nowrap text-[#b08e6e]">首答答对 {state.correct}</span>
          </section>

          <section aria-label="图案序列" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
            {/* serial 换题重建：让序列卡入场动画逐题重放（与静态线 replaceChildren 等效） */}
            <div
              key={state.serial}
              aria-live="polite"
              className="flex w-full flex-wrap items-center justify-center gap-[clamp(8px,2.4vw,12px)] rounded-[24px] border border-[#ffd9a8] bg-white p-[clamp(14px,4vw,22px)] shadow-[0_16px_32px_rgba(214,158,96,0.24)]"
            >
              {state.puzzle.sequence.map((tile, index) => (
                <TileCard key={index} tile={tile} />
              ))}
              <QuestionCard revealed={state.locked} answer={state.puzzle.answer} serial={state.serial} />
            </div>
            <p className="m-0 rounded-full bg-[rgba(84,160,255,0.14)] px-3.5 py-1.5 text-center text-[13px] font-extrabold text-[#3d8bd4]">
              规律提示：{state.puzzle.patternDesc}
            </p>
            <p aria-live="assertive" className={cn("m-0 min-h-[22px] text-center text-sm font-bold", feedbackColorClass)}>
              {state.feedbackText}
            </p>
          </section>

          <section aria-label="备选卡片" className="flex justify-center">
            <div className="grid w-full grid-cols-2 gap-3 max-[360px]:gap-2">
              {state.puzzle.options.map((tile, index) => {
                const isCorrect = state.correctIndex === index;
                const isWrong = state.wrongIndexes.includes(index);
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => pickOption(index)}
                    disabled={state.locked || isWrong}
                    aria-label={`备选 ${index + 1}：${describeTile(tile)}`}
                    className={cn(
                      "pq-option pq-anim relative flex min-h-[88px] cursor-pointer items-center justify-center rounded-[24px] border-2 border-[#ffd9a8] bg-white p-2.5",
                      SOFT_SHADOW_CLASS,
                      FOCUS_CLASS,
                      "active:scale-[0.95] disabled:cursor-default",
                      isCorrect && "border-[#2ed573] bg-[rgba(46,213,115,0.16)] [animation:pqPop_520ms_ease]",
                      isWrong && "border-[#ff6b6b] bg-[rgba(255,107,107,0.1)] opacity-55 [animation:pqShake_420ms_ease]",
                    )}
                  >
                    <TileContent tile={tile} option />
                    {isCorrect && (
                      <span aria-hidden className="absolute -top-2.5 -right-2 text-[22px] leading-none">
                        ✅
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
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

        {/* 过关结算弹窗：居中卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时 950ms 进题链路收口 */}
        {state.showWin && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="pattern-quest-win-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="pattern-quest-win-title" className="mt-1 mb-0 text-[24px] leading-[1.1]">
                规律小达人！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="mt-2.5 mb-0 text-[32px] leading-none tracking-[0.2em] text-[#ff9f43]"
              >
                {[0, 1, 2].map((index) => (
                  <span key={index} className={index >= state.resultStars ? "text-[rgba(176,142,110,0.35)]" : undefined}>
                    ★
                  </span>
                ))}
              </p>
              <p className="mt-2.5 mb-0 font-bold text-[#b08e6e]">
                首次答对 {state.correct} / {PUZZLES_PER_LEVEL} 题
              </p>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                {/* 末关无「下一关」，再玩一次通栏铺满（静态线隐藏下一关按钮的等效收口） */}
                <button type="button" onClick={restart} className={cn(GHOST_BTN_CLASS, state.level >= TOTAL_LEVELS && "col-span-2")}>
                  再玩一次
                </button>
                {state.level < TOTAL_LEVELS && (
                  <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                    下一关
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：锁定关显示 🔒，已解锁关带星级行，当前关主色高亮（DOM 顺序在结算弹窗之后，同层级时置顶） */}
        {state.showLevels && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="pattern-quest-level-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="pattern-quest-level-title" className="mt-1 mb-0 text-[24px] leading-[1.1]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2.5 overflow-y-auto">
                {Array.from({ length: TOTAL_LEVELS }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > state.pickerUnlocked;
                  const stars = state.pickerStars[level - 1] ?? 0;
                  if (locked) {
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled
                        aria-label={`第 ${level} 关还未解锁`}
                        className="flex min-h-[64px] cursor-not-allowed flex-col items-center justify-center rounded-[16px] border-2 border-[#ffd9a8] bg-[#fff8ec] px-1 py-1.5 font-extrabold text-[#5b4636] opacity-55"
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
                      aria-label={`第 ${level} 关，${stars} 星`}
                      className={cn(
                        "flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-[16px] border-2 border-[#ffd9a8] bg-[#fff8ec] px-1 py-1.5 font-extrabold text-[#5b4636]",
                        FOCUS_CLASS,
                        level === state.level && "border-[#ff9f43] bg-[rgba(255,159,67,0.16)]",
                      )}
                    >
                      <span className="text-[18px]">{level}</span>
                      <span className="text-[11px] tracking-[0.08em] text-[#ef7d1a]">
                        {stars > 0 ? "★".repeat(stars) + "☆".repeat(3 - stars) : "未挑战"}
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
