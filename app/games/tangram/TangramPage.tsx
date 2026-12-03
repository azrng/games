/*
 * 七巧板（React 线重写）：玩法、视觉与文案逐字对齐静态线 src/tangram/。
 * 暖橙纸感配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes（tgShake / tgPop / tgTipFadeIn）
 * 与 SVG 槽位 / 已填板块的类规则由页面自带 <style> 承载（tg- 前缀隔离），不改共享样式文件。
 * 交互：托盘点选板块 → 点拼板对应槽位放置（类型不符抖动提醒，零失败）；
 * 纯剪影关可点拼板任意处按最近槽位放置；过关延时弹结算并解锁下一关。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { PIECE_DEFS, TYPE_COLORS, TYPE_NAMES, TOTAL_LEVELS, starsText } from "./logic";
import { useTangram } from "./useTangram";

/* 静态线 tgShake（槽位抖动）/ tgPop（放置弹入）/ gameTipFadeIn（玩法提示条淡入）的逐值重写；
 * SVG 槽位与已填板块的类规则随 keyframes 一并由页内 <style> 承载 */
const TANGRAM_KEYFRAMES = `
@keyframes tgShake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}
@keyframes tgPop {
  0% { transform: scale(0.6); opacity: 0.4; }
  70% { transform: scale(1.06); }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes tgTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
.tg-slot { cursor: pointer; transition: fill 150ms; }
.tg-slot.tg-shake { animation: tgShake 360ms; }
.tg-piece-fill { animation: tgPop 260ms; pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .tg-slot.tg-shake, .tg-piece-fill { animation: none; transition: none; }
}
`;

/* 页面底色：双色光晕 + 三段上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 6%, rgba(255, 138, 61, 0.16), transparent 40%), radial-gradient(circle at 85% 90%, rgba(77, 163, 255, 0.14), transparent 44%), linear-gradient(180deg, #fff3e0 0%, #fff7ec 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#a08c74]";
const PANEL_SHADOW_CLASS = "shadow-[0_12px_28px_rgba(120,80,30,0.14)]";
const GHOST_BTN_CLASS =
  "min-h-12 cursor-pointer rounded-full border-2 border-[#f0dfc8] bg-white px-[18px] text-[15px] font-extrabold text-[#4a3b2c]";
const PRIMARY_BTN_CLASS =
  "min-h-12 cursor-pointer rounded-full bg-[#ff8a3d] px-[18px] text-[15px] font-extrabold text-white";
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(58,40,20,0.5)] p-4";
const MODAL_CARD_CLASS = cn(
  "w-[min(100%,360px)] rounded-[24px] bg-white p-[22px] text-center",
  PANEL_SHADOW_CLASS,
);
/* game-tip.js 同款「?」帮助按钮（与 yibihua 线一致） */
const HELP_BUTTON_CLASS =
  "ml-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#e8a33d] bg-[#fff7e6] text-[18px] font-extrabold leading-none text-[#b07a1e] transition-transform duration-[150ms] active:scale-[0.92]";

/* SVG stroke-width 以 viewBox 用户单位计（不是 px）：槽位描边为拼板短边 1%，已填块白描边更细 */
function slotStrokeWidth(w: number, h: number): number {
  return Math.max(0.04, Math.min(w, h) / 100);
}

function filledStrokeWidth(w: number, h: number): number {
  return Math.max(0.04, Math.min(w, h) / 120);
}

/* 多边形顶点转 SVG points 串（与静态线 svgPolygon 同口径） */
function toPointsString(pts: [number, number][]): string {
  return pts.map((p) => p.join(",")).join(" ");
}

/* 记分卡：标签 + 数值（与静态线 .score-card 一致） */
function ScoreCard({ label, value }: { label: string; value: string }) {
  return (
    <article
      className={cn(
        "flex min-h-[66px] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-[#f0dfc8] bg-white px-[9px] py-[10px]",
        PANEL_SHADOW_CLASS,
      )}
    >
      <span className={cn(EYEBROW_CLASS, "block")}>{label}</span>
      <strong className="text-[20px] leading-none">{value}</strong>
    </article>
  );
}

export default function TangramPage() {
  const {
    state,
    tipVisible,
    tipText,
    pickerUnlocked,
    pickerStars,
    tapTrayPiece,
    tapSlot,
    tapBoardAt,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
    showTip,
    dismissTip,
  } = useTangram();

  const { w, h, hint } = state.levelData;

  return (
    <GameShell title="七巧板 - 游戏平台">
      <style>{TANGRAM_KEYFRAMES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#4a3b2c] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：560px 居中列布局，顶部为悬浮返回按钮预留安全区 */}
        <main
          aria-label="七巧板"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[560px] flex-col gap-[14px] px-4 pt-[calc(max(16px,env(safe-area-inset-top))+48px)] pb-[max(18px,env(safe-area-inset-bottom))]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Tangram</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] font-bold">七巧板</h1>
            </div>
            <div className="flex items-start">
              <div
                aria-label="当前关卡"
                className="inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full bg-[rgba(255,138,61,0.14)] px-4 font-extrabold text-[#ff8a3d]"
              >
                第 {state.level} 关
              </div>
              {/* game-tip.js 同款「?」按钮：错过首次提示也能随时找回玩法说明 */}
              <button
                type="button"
                onClick={showTip}
                aria-label="查看玩法说明"
                aria-controls="tangram-howto-tip"
                aria-expanded={tipVisible}
                className={HELP_BUTTON_CLASS}
              >
                ?
              </button>
            </div>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档（game-tip.js 同键），之后不再自动出现 */}
          {tipVisible && (
            <section
              id="tangram-howto-tip"
              role="note"
              aria-label="玩法说明"
              className="flex items-center gap-3 rounded-[14px] border-2 border-dashed border-[#e8a33d] bg-[#fff7e6] px-3.5 py-3 [animation:tgTipFadeIn_240ms_ease]"
            >
              <p className="m-0 flex-1 text-[13.5px] leading-[1.7] font-semibold text-[#6b4e16]">
                {tipText}
              </p>
              <button
                type="button"
                onClick={dismissTip}
                className="min-h-11 shrink-0 cursor-pointer rounded-full bg-[#e8a33d] px-4 text-sm font-extrabold text-[#5c4300] transition-transform duration-[120ms] active:scale-[0.95]"
              >
                知道了
              </button>
            </section>
          )}

          <section aria-label="本局状态" className="grid grid-cols-2 gap-2">
            <ScoreCard label="已拼" value={`${state.filled.length}/7`} />
            {/* 静态线 updateHud：有记录显示 ★×n，无记录显示 -- */}
            <ScoreCard
              label="本关最佳"
              value={state.bestStars > 0 ? "★".repeat(state.bestStars) : "--"}
            />
          </section>

          {/* 拼板：槽位层在下（提示色 / 灰影 / 深色剪影），已填彩块层在上 */}
          <section
            aria-label="拼板"
            className={cn("rounded-[24px] border border-[#f0dfc8] bg-white p-[10px]", PANEL_SHADOW_CLASS)}
          >
            <svg
              viewBox={`0 0 ${w} ${h}`}
              role="img"
              aria-label="七巧板拼板"
              className="block h-auto w-full max-h-[52vh]"
              onClick={(event) => tapBoardAt(event.currentTarget, event.clientX, event.clientY)}
            >
              {/* 槽位层：按提示模式着色（0 配色 / 1 灰影 / 2 纯剪影），点击精确放置 */}
              {state.levelData.slots.map((slot, index) => {
                const fill =
                  hint === 0 ? TYPE_COLORS[slot.t] + "40" : hint === 1 ? "#e3e7ef" : "#5b5044";
                const stroke = hint === 0 ? TYPE_COLORS[slot.t] : hint === 1 ? "#9aa1b5" : null;
                const shaking = state.shakeSlot === index;
                return (
                  <polygon
                    key={shaking ? `${index}#${state.shakeSeq}` : index}
                    data-slot={index}
                    points={toPointsString(slot.pts)}
                    fill={fill}
                    stroke={stroke ?? undefined}
                    strokeWidth={stroke !== null ? slotStrokeWidth(w, h) : undefined}
                    strokeLinejoin="round"
                    className={cn("tg-slot", shaking && "tg-shake")}
                    onClick={(event) => {
                      /* 阻断冒泡：避免纯剪影关点击再冒到拼板 svg 触发二次放置（与静态线一致） */
                      event.stopPropagation();
                      tapSlot(index);
                    }}
                  />
                );
              })}
              {/* 已填板块层：按槽位真实多边形填充类型色，白色细描边分隔（不拦截点击） */}
              <g>
                {state.filled.map((entry) => {
                  const slot = state.levelData.slots[entry.slot];
                  return (
                    <polygon
                      key={`${entry.slot}-${entry.piece}`}
                      points={toPointsString(slot.pts)}
                      fill={TYPE_COLORS[slot.t]}
                      stroke="#ffffff"
                      strokeWidth={filledStrokeWidth(w, h)}
                      strokeLinejoin="round"
                      className="tg-piece-fill"
                    />
                  );
                })}
              </g>
            </svg>
          </section>

          {/* 托盘：按关卡种子洗牌顺序展示七块；已用块淡化并禁点，选中块主色上浮 */}
          <section
            aria-label="板块托盘"
            className={cn("rounded-[24px] border border-[#f0dfc8] bg-white p-[10px]", PANEL_SHADOW_CLASS)}
          >
            <div className="flex flex-wrap justify-center gap-2">
              {state.trayOrder.map((pieceIndex) => {
                const def = PIECE_DEFS[pieceIndex];
                const used = state.filled.some((entry) => entry.piece === pieceIndex);
                const selected = state.selected === pieceIndex;
                return (
                  <button
                    key={pieceIndex}
                    type="button"
                    aria-label={TYPE_NAMES[def.t]}
                    onClick={() => tapTrayPiece(pieceIndex)}
                    className={cn(
                      "flex size-16 cursor-pointer items-center justify-center rounded-xl border-2 bg-[#fffdf8] p-1.5 transition-[transform_120ms,border-color_120ms,opacity_200ms] max-[420px]:size-14",
                      "border-[#f0dfc8]",
                      used && "pointer-events-none opacity-[0.18]",
                      selected && "-translate-y-1 border-[#ff8a3d] bg-[rgba(255,138,61,0.14)]",
                    )}
                  >
                    <svg viewBox="-0.6 -0.6 9.2 9.2" className="h-full w-full" aria-hidden>
                      <polygon
                        points={toPointsString(def.pts)}
                        fill={TYPE_COLORS[def.t]}
                        stroke="#ffffff"
                        strokeWidth={0.5}
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                );
              })}
            </div>
          </section>

          <p
            aria-live="polite"
            className={cn(
              "m-0 min-h-5 text-center text-sm text-[#a08c74]",
              state.hintWarn && "font-bold text-[#e5484d]",
            )}
          >
            {state.hintText}
          </p>

          <footer className="flex justify-center gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：居中卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时 450ms 控制 */}
        {state.winOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="tangram-win-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="tangram-win-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                拼好啦！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="my-2.5 text-[30px] leading-none tracking-[6px] text-[#ff8a3d]"
              >
                {starsText(state.resultStars)}
              </p>
              <p className="mb-4 text-sm text-[#a08c74]">全部拼对，空间小达人！</p>
              <div className="flex justify-center gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                  再玩一次
                </button>
                {/* 静态线 nextBtn：末关隐藏下一关按钮 */}
                {state.level < TOTAL_LEVELS && (
                  <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                    下一关
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：锁定关禁用（opacity 0.45），当前关主色高亮，每关带历史星级 */}
        {state.levelsOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="tangram-level-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="tangram-level-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                选择关卡
              </h2>
              <div className="mt-[14px] mb-4 grid grid-cols-4 gap-2 max-[420px]:grid-cols-3">
                {Array.from({ length: TOTAL_LEVELS }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > pickerUnlocked;
                  const stars = pickerStars[level - 1] ?? 0;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => selectLevel(level)}
                      aria-label={`第 ${level} 关${locked ? "，暂未解锁" : stars > 0 ? `，最佳 ${stars} 星` : ""}`}
                      className={cn(
                        "flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 bg-[#fffdf8] font-extrabold",
                        "border-[#f0dfc8]",
                        level === state.level && "border-[#ff8a3d] bg-[rgba(255,138,61,0.14)]",
                        locked && "cursor-not-allowed opacity-45",
                      )}
                    >
                      <span>{level}</span>
                      <span className="text-[11px] tracking-[1px] text-[#ff8a3d]">
                        {starsText(stars)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-center">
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
