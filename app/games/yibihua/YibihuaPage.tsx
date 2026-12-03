/*
 * 一笔画（React 线重写）：玩法、视觉与文案逐字对齐静态线 src/yibihua/。
 * 浅蓝学术配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes 与「命中区悬停点亮圆点」
 * 这类跨相邻兄弟元素的规则由页面自带 <style> 承载，不改共享样式文件。
 * 棋盘沿用静态线的 SVG 内联渲染：先画边线、再逐节点叠「命中区 + 圆点」两层圆。
 */
import { Fragment } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { HOWTO_TIP_TEXT, TOTAL_LEVELS, starString } from "./logic";
import { useYibihua } from "./useYibihua";

/* 静态线 hintPulse（提示边脉冲）/ gameTipFadeIn（玩法提示条淡入）的重写 */
const YIBIHUA_KEYFRAMES = `
@keyframes hintPulse {
  from { opacity: 0.6; }
  to { opacity: 1; }
}
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
/* 命中区悬停时点亮圆点：跨相邻兄弟元素的规则，Tailwind 工具类无法表达 */
.yibi-board .node-hit:hover + .node-dot {
  fill: #2957c8;
}
/* 减少动态效果偏好：关闭装饰动画，保留状态切换 */
@media (prefers-reduced-motion: reduce) {
  .yibi-anim {
    animation: none !important;
  }
}
`;

/* 页面底色：与静态线 body 背景一致（多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "linear-gradient(135deg, rgba(41, 87, 200, 0.12), transparent 32%), linear-gradient(180deg, #f7f9fc 0%, #eff3f8 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#5d6880]";
const ICON_BUTTON_CLASS =
  "inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-full bg-[#e8efff] text-[#2957c8] transition-colors duration-[120ms] active:bg-[#2957c8] active:text-white";
const HELP_BUTTON_CLASS =
  "ml-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#e8a33d] bg-[#fff7e6] text-[18px] font-extrabold leading-none text-[#b07a1e] transition-transform duration-[150ms] active:scale-[0.92]";
const RESET_BUTTON_CLASS =
  "cursor-pointer rounded-sm border border-[#d7deea] bg-[#f6f8fb] px-5 py-2 text-sm font-semibold text-[#5d6880] transition-colors duration-[120ms] active:bg-[#d7deea] active:text-[#172033]";
const PRIMARY_BUTTON_CLASS =
  "min-h-[50px] flex-1 cursor-pointer rounded-md bg-[#2957c8] text-base font-extrabold text-white shadow-[0_14px_28px_rgba(41,87,200,0.22)] disabled:cursor-default disabled:opacity-35";
const SECONDARY_BUTTON_CLASS =
  "min-h-[50px] cursor-pointer rounded-md border border-[#d7deea] bg-[#f6f8fb] px-5 text-[15px] font-bold text-[#5d6880]";
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-center justify-center bg-[rgba(23,32,51,0.42)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-full max-w-[460px] rounded-[28px] bg-white/[0.98] p-6 shadow-[0_30px_70px_rgba(31,50,81,0.24)]";

/* 结算 / 选关弹窗星标的公共路径（与静态线内联 SVG 一致） */
const STAR_PATH = "M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 6.91-1.01z";

/* SVG 棋盘坐标换算：viewBox 0..100，四周留 10 内边距 */
const BOARD_PAD = 10;
const BOARD_INNER = 100 - BOARD_PAD * 2;

/* 星标图标：未点亮为描边灰、点亮为琥珀黄（与静态线 .result-star / .level-cell-star 一致） */
function StarIcon({ size, filled }: { size: number; filled: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      className={cn("transition-colors duration-200", filled ? "text-[#f59e0b]" : "text-[#d7deea]")}
    >
      <path d={STAR_PATH} />
    </svg>
  );
}

/* 记分卡：标签 + 数值（与静态线 .score-card 一致） */
function ScoreCard({ label, value }: { label: string; value: string }) {
  return (
    <article className="min-h-[60px] min-w-0 rounded-md border border-[#d7deea]/90 bg-white/90 px-[9px] py-2 shadow-card-soft">
      <span className={cn(EYEBROW_CLASS, "block")}>{label}</span>
      <strong className="mt-1 block text-[20px] leading-none">{value}</strong>
    </article>
  );
}

export default function YibihuaPage() {
  const {
    state,
    tipVisible,
    drawTo,
    undo,
    hint,
    resetLevel,
    nextLevel,
    replayLevel,
    openLevels,
    closeLevels,
    selectLevel,
    showTip,
    dismissTip,
  } = useYibihua();

  /* 可达节点：与笔尖之间尚有未画边的节点（静态线 updateBoardVisuals 同款推导） */
  const drawnSet = new Set(state.drawnEdges);
  const reachable = new Set<number>();
  for (const edge of state.levelData.edges) {
    if (drawnSet.has(edge.key)) continue;
    if (edge.from === state.currentNodeId) reachable.add(edge.to);
    else if (edge.to === state.currentNodeId) reachable.add(edge.from);
  }

  return (
    <GameShell title="一笔画 - 游戏平台">
      <style>{YIBIHUA_KEYFRAMES}</style>
      <div className="min-h-[100dvh] touch-manipulation text-[#172033] [-webkit-tap-highlight-color:transparent]" style={PAGE_BACKGROUND}>
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="一笔画"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>One Stroke</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] font-bold">一笔画</h1>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={undo} aria-label="撤销" title="撤销" className={ICON_BUTTON_CLASS}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="1 4 1 10 7 10" />
                  <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                </svg>
              </button>
              <button type="button" onClick={hint} aria-label="提示" title="提示" className={ICON_BUTTON_CLASS}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
              </button>
              <button type="button" onClick={openLevels} aria-label="选关" title="选关" className={ICON_BUTTON_CLASS}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                </svg>
              </button>
            </div>
            {/* game-tip.js 同款「?」按钮：错过首次提示也能随时找回玩法说明 */}
            <button
              type="button"
              onClick={showTip}
              aria-label="查看玩法说明"
              aria-controls="yibihua-howto-tip"
              aria-expanded={tipVisible}
              className={HELP_BUTTON_CLASS}
            >
              ?
            </button>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档（game-tip.js 同键），之后不再自动出现 */}
          {tipVisible && (
            <section
              id="yibihua-howto-tip"
              role="note"
              aria-label="玩法说明"
              className="yibi-anim flex items-center gap-3 rounded-[14px] border-2 border-dashed border-[#e8a33d] bg-[#fff7e6] px-3.5 py-3 animate-[gameTipFadeIn_240ms_ease]"
            >
              <p className="m-0 flex-1 text-[13.5px] leading-[1.7] font-semibold text-[#6b4e16]">{HOWTO_TIP_TEXT}</p>
              <button
                type="button"
                onClick={dismissTip}
                className="min-h-11 shrink-0 cursor-pointer rounded-full bg-[#e8a33d] px-4 text-sm font-extrabold text-[#5c4300] transition-transform duration-[120ms] active:scale-[0.95]"
              >
                知道了
              </button>
            </section>
          )}

          <section aria-label="本局状态" className="grid grid-cols-4 gap-2 max-[360px]:grid-cols-2">
            <ScoreCard label="关卡" value={String(state.level)} />
            <ScoreCard label="星级" value={state.recordStars >= 0 ? starString(state.recordStars) : "-"} />
            <ScoreCard label="步数" value={String(state.steps)} />
            <ScoreCard label="提示" value={String(state.hintsUsed)} />
          </section>

          <section aria-label="一笔画画布" className="flex min-h-0 flex-1 items-center justify-center">
            <svg
              viewBox="0 0 100 100"
              aria-live="polite"
              className="yibi-board aspect-square w-[min(100%,calc(100dvh-240px))] min-w-[280px] max-w-[480px] rounded-lg border border-[#d7deea]/95 bg-white/[0.78] shadow-card max-[360px]:min-w-[260px]"
            >
              {/* 边线层：未画为浅灰细线，已画为主蓝加粗，提示边绿色脉冲 1.5s */}
              {state.levelData.edges.map((edge) => {
                const nodeA = state.levelData.nodes[edge.from];
                const nodeB = state.levelData.nodes[edge.to];
                const drawn = drawnSet.has(edge.key);
                const hinted = state.hintKey === edge.key && !drawn;
                return (
                  <line
                    key={edge.key}
                    x1={BOARD_PAD + nodeA.x * BOARD_INNER}
                    y1={BOARD_PAD + nodeA.y * BOARD_INNER}
                    x2={BOARD_PAD + nodeB.x * BOARD_INNER}
                    y2={BOARD_PAD + nodeB.y * BOARD_INNER}
                    strokeLinecap="round"
                    className={cn(
                      "[transition:stroke_160ms_ease,stroke-width_160ms_ease]",
                      drawn ? "stroke-[#2957c8] [stroke-width:3]" : "stroke-[#d7deea] [stroke-width:2]",
                      hinted && "yibi-anim stroke-[#10b981] [stroke-width:3] [animation:hintPulse_600ms_ease_infinite_alternate]",
                    )}
                  />
                );
              })}
              {/* 节点层：命中区（r=7，接管点击）在下、圆点（r=4，展示状态色）在上，与静态线叠放次序一致 */}
              {state.levelData.nodes.map((node) => {
                const cx = BOARD_PAD + node.x * BOARD_INNER;
                const cy = BOARD_PAD + node.y * BOARD_INNER;
                const isCurrent = node.id === state.currentNodeId && !state.solved;
                const isStart = node.id === state.levelData.startNode && node.id !== state.currentNodeId;
                const isReachable = reachable.has(node.id) && !state.solved;
                const dotClass = state.solved
                  ? "fill-[#10b981]"
                  : isCurrent
                    ? "fill-[#2957c8]"
                    : isStart
                      ? "fill-[#10b981]"
                      : isReachable
                        ? "fill-[#2957c8] opacity-45"
                        : "fill-[#d7deea]";
                return (
                  <Fragment key={node.id}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={7}
                      className="node-hit cursor-pointer fill-transparent"
                      onClick={() => drawTo(node.id)}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4}
                      className={cn("node-dot [transition:fill_160ms_ease]", dotClass)}
                    />
                  </Fragment>
                );
              })}
            </svg>
          </section>

          <footer className="flex flex-col items-center gap-2.5">
            <p className="m-0 text-center text-[13px] leading-[1.55] text-[#5d6880]">点击相邻节点画线，一笔画完所有边。</p>
            <button type="button" onClick={resetLevel} className={RESET_BUTTON_CLASS}>
              重置本关
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：星级 / 关卡 / 步数 / 用时 / 提示，50 关时下一关禁用（与静态线一致） */}
        {state.showResult && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="result-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="result-title" className="mt-1 mb-0 text-[28px] leading-[1.08] font-bold">
                通关
              </h2>
              <div aria-label="星级" className="mt-3.5 flex justify-center gap-2">
                {[0, 1, 2].map((index) => (
                  <StarIcon key={index} size={36} filled={index < state.resultStars} />
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-[#d7deea]/86 bg-[#f6f8fb] p-3">
                  <span className={cn(EYEBROW_CLASS, "block")}>关卡</span>
                  <strong className="mt-1 block text-[20px]">{state.level}</strong>
                </div>
                <div className="rounded-md border border-[#d7deea]/86 bg-[#f6f8fb] p-3">
                  <span className={cn(EYEBROW_CLASS, "block")}>步数</span>
                  <strong className="mt-1 block text-[20px]">{state.steps}</strong>
                </div>
                <div className="rounded-md border border-[#d7deea]/86 bg-[#f6f8fb] p-3">
                  <span className={cn(EYEBROW_CLASS, "block")}>用时</span>
                  <strong className="mt-1 block text-[20px]">{state.seconds}秒</strong>
                </div>
                <div className="rounded-md border border-[#d7deea]/86 bg-[#f6f8fb] p-3">
                  <span className={cn(EYEBROW_CLASS, "block")}>提示</span>
                  <strong className="mt-1 block text-[20px]">{state.hintsUsed}</strong>
                </div>
              </div>
              <div className="mt-[18px] flex gap-2.5">
                <button
                  type="button"
                  onClick={nextLevel}
                  disabled={state.level >= TOTAL_LEVELS}
                  autoFocus
                  className={PRIMARY_BUTTON_CLASS}
                >
                  下一关
                </button>
                <button type="button" onClick={replayLevel} className={SECONDARY_BUTTON_CLASS}>
                  再玩一次
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：50 格网格式选关，锁定关禁用并半透明（DOM 顺序在结算弹窗之后，与静态线一致） */}
        {state.showLevels && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="levels-title" className={MODAL_CARD_CLASS}>
              <div className="flex items-center justify-between">
                <h2 id="levels-title" className="m-0 text-[22px] font-bold leading-[1.08]">
                  选择关卡
                </h2>
                <button type="button" onClick={closeLevels} aria-label="关闭" className={ICON_BUTTON_CLASS}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
              <div className="mt-[18px] grid max-h-[50vh] grid-cols-5 gap-2 overflow-y-auto">
                {Array.from({ length: TOTAL_LEVELS }, (_, offset) => {
                  const level = offset + 1;
                  const locked = level > state.levelsUnlocked;
                  const stars = state.levelsStars[offset] ?? 0;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => selectLevel(level)}
                      aria-label={locked ? `第 ${level} 关还未解锁` : `第 ${level} 关，${stars} 星`}
                      className={cn(
                        "flex aspect-square cursor-pointer flex-col items-center justify-center gap-0.5 rounded-sm border border-[#d7deea] bg-white text-[15px] font-bold transition-colors duration-[120ms] active:border-[#2957c8] active:bg-[#e8efff]",
                        locked && "cursor-default opacity-40",
                      )}
                    >
                      <span>{level}</span>
                      <span className="flex gap-px">
                        {[0, 1, 2].map((star) => (
                          <StarIcon key={star} size={10} filled={star < stars} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
