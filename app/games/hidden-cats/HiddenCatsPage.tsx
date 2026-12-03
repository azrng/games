/*
 * 找猫咪（React 线重写）：玩法与视觉对齐静态线 src/hidden-cats/ 的画册版设计。
 * 奶油画册配色 / 衬线标题 / 1180px 书页壳为该游戏拍板视觉（T076 后保持不变）；
 * 本游戏专属 keyframes 与瞬时特效类（hc-*）由页面自带 <style> 承载，不改共享样式文件。
 * 结构：顶部状态栏（标题 / 关卡 / 点击 / 时间）→ 进度条 → 画布场景（拖拽 / 缩放 / 点猫）
 * → 底部操作栏；弹层为通关结算 / 新手引导 / 关卡选择。
 * 场景绘制与全部状态机在 useHiddenCats（canvas 命令式渲染），本文件只做 UI 编排。
 */
import { useRef, type CSSProperties } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { formatTime, ratingText, sceneLabel, sceneTemplateForLevel, starText } from "./logic";
import { useHiddenCats, type ScreenMarker } from "./useHiddenCats";

/* 静态线 style.css 的专属动画逐值重写：hitPop / hitParticle / missFade / hintPulse /
   winConfetti，另补弹层与 toast 的进场动画（React 条件渲染下等效静态线 .show 过渡） */
const HIDDEN_CATS_CSS = `
@keyframes hcHitPop {
  0% { transform: scale(0.5); opacity: 1; }
  60% { transform: scale(1.2); opacity: 1; }
  100% { transform: scale(1); opacity: 0.5; }
}
@keyframes hcHitParticle {
  0% { opacity: 1; transform: translate(-50%, -50%) scale(0.72); }
  100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(0.35); }
}
@keyframes hcMissFade {
  0% { opacity: 1; transform: scale(0.5); }
  30% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1); }
}
@keyframes hcHintPulse {
  0% { opacity: 0; transform: scale(0.6); box-shadow: 0 0 0 0 rgba(255, 138, 61, 0.24); }
  20% { opacity: 1; transform: scale(1); }
  62% { opacity: 0.9; transform: scale(1.16); box-shadow: 0 0 0 18px rgba(255, 138, 61, 0); }
  100% { opacity: 0; transform: scale(1.34); box-shadow: 0 0 0 26px rgba(255, 138, 61, 0); }
}
@keyframes hcWinConfetti {
  0% { opacity: 1; transform: translate(-50%, -50%) rotate(0deg); }
  100% { opacity: 0; transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) rotate(360deg); }
}
@keyframes hcOverlayIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes hcModalIn {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes hcProximityIn {
  from { opacity: 0; transform: translateX(-50%) translateY(8px); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}
@keyframes hcComboIn {
  from { opacity: 0; transform: translateX(-50%) translateY(-8px) scale(0.92); }
  to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}
@keyframes hcShareIn {
  from { opacity: 0; transform: translateX(-50%) translateY(10px); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}

.hc-hit-marker {
  position: absolute;
  pointer-events: none;
  border: 3px solid #ff8a3d;
  border-radius: 50%;
  animation: hcHitPop 500ms ease forwards;
  box-shadow: 0 0 0 8px rgba(255, 138, 61, 0.18);
}
.hc-hit-particle {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #f59e0b;
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.16);
  pointer-events: none;
  transform: translate(-50%, -50%);
  animation: hcHitParticle 620ms ease-out forwards;
  z-index: 18;
}
.hc-miss-marker {
  position: absolute;
  pointer-events: none;
  width: 20px;
  height: 20px;
  animation: hcMissFade 600ms ease forwards;
}
.hc-miss-marker::before,
.hc-miss-marker::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 16px;
  height: 2px;
  background: #ef4444;
  border-radius: 1px;
}
.hc-miss-marker::before { transform: translate(-50%, -50%) rotate(45deg); }
.hc-miss-marker::after { transform: translate(-50%, -50%) rotate(-45deg); }
.hc-hint-marker {
  position: absolute;
  border: 3px solid rgba(255, 138, 61, 0.9);
  border-radius: 999px;
  pointer-events: none;
  animation: hcHintPulse 1200ms ease-out forwards;
  z-index: 15;
}
.hc-win-confetti {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 7px;
  height: 12px;
  border-radius: 2px;
  pointer-events: none;
  animation: hcWinConfetti 780ms ease-out forwards;
  z-index: 115;
}
.hc-proximity-toast {
  position: absolute;
  left: 50%;
  bottom: 18px;
  max-width: min(320px, calc(100% - 32px));
  padding: 8px 12px;
  border-radius: 999px;
  background: rgba(81, 58, 34, 0.88);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  pointer-events: none;
  animation: hcProximityIn 160ms ease both;
  z-index: 20;
}
.hc-combo-toast {
  position: absolute;
  left: 50%;
  top: 18px;
  min-width: 88px;
  padding: 8px 14px;
  border-radius: 999px;
  background: #f59e0b;
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  text-align: center;
  pointer-events: none;
  animation: hcComboIn 180ms ease both;
  box-shadow: 0 10px 22px rgba(245, 158, 11, 0.24);
  z-index: 22;
}
.hc-share-toast {
  position: fixed;
  left: 50%;
  bottom: max(82px, env(safe-area-inset-bottom));
  max-width: min(340px, calc(100% - 32px));
  padding: 10px 14px;
  border-radius: 999px;
  background: #ff8a3d;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  pointer-events: none;
  animation: hcShareIn 160ms ease both;
  z-index: 130;
}

@media (prefers-reduced-motion: reduce) {
  .hc-hit-marker,
  .hc-miss-marker,
  .hc-hint-marker,
  .hc-hit-particle,
  .hc-win-confetti {
    animation-duration: 1ms;
  }
}
`;

/* 页面底色与画布桌面纹理（与静态线画册版一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  background: "#e7d8c4",
} as const;

const CANVAS_WRAP_BACKGROUND = {
  backgroundImage: "repeating-linear-gradient(90deg, transparent 0 119px, rgba(87, 58, 36, 0.035) 120px 121px)",
  backgroundColor: "#d6c4ad",
} as const;

/* 与静态线画册版对齐的共用样式片段 */
const FOOTER_BTN_CLASS = cn(
  "max-w-[176px] min-h-[44px] flex-1 rounded-lg border border-[#d9c7b2] bg-[#fffaf2] px-1.5 py-2 text-[14px] font-extrabold text-[#72513b]",
  "cursor-pointer transition-transform duration-[140ms] active:translate-y-[1px]",
  "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#af7252]",
  "disabled:pointer-events-none disabled:opacity-40",
);
const HINT_BTN_CLASS = cn(FOOTER_BTN_CLASS, "border-[#a76044] bg-[#a76044] text-[#fffaf2]");
const OVERLAY_CLASS =
  "fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(0,0,0,0.4)] [animation:hcOverlayIn_200ms_ease_both]";
const MODAL_CLASS = cn(
  "w-[min(340px,90vw)] rounded-xl border border-[#ddccb6] bg-[#fffaf2] px-6 pb-6 pt-7 text-center shadow-[0_16px_36px_rgba(150,84,22,0.14)]",
  "[animation:hcModalIn_250ms_ease_both]",
);
const FOOTER_BUTTONS_WRAP_CLASS =
  "flex shrink-0 items-center justify-center gap-2 border-t border-[#e5d6c3] bg-[#faf5eb] px-5 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] max-[600px]:gap-1.5 max-[600px]:px-2.5 max-[600px]:pt-2.5 max-[600px]:pb-[max(11px,env(safe-area-inset-bottom))]";

/* CSS 自定义属性（--dx/--dy）在 React style 对象中的类型收窄 */
function cssVars(vars: Record<string, string | number>): CSSProperties {
  return vars as CSSProperties;
}

/* 瞬时特效元素：命中圈 / 未中叉 / 粒子（由 hook 的 markers 状态驱动） */
function MarkerView({ marker }: { marker: ScreenMarker }) {
  if (marker.kind === "hit") {
    return (
      <div
        className="hc-hit-marker"
        style={{ left: marker.left, top: marker.top, width: marker.size, height: marker.size }}
      />
    );
  }
  if (marker.kind === "miss") {
    return <div className="hc-miss-marker" style={{ left: marker.left, top: marker.top }} />;
  }
  return (
    <span
      className="hc-hit-particle"
      style={cssVars({
        left: marker.left,
        top: marker.top,
        "--dx": `${marker.dx ?? 0}px`,
        "--dy": `${marker.dy ?? 0}px`,
        animationDelay: `${marker.delay ?? 0}ms`,
      })}
    />
  );
}

export default function HiddenCatsPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const {
    hud,
    elapsed,
    winOpen,
    levelsOpen,
    introOpen,
    winResult,
    picker,
    hasScroll,
    comboToast,
    proximityToast,
    shareToast,
    markers,
    confetti,
    hintMarker,
    hint,
    resetView,
    restart,
    nextLevel,
    selectLevel,
    openLevels,
    closeLevels,
    closeIntro,
    shareResult,
    updateLevelScrollHint,
  } = useHiddenCats({ canvasRef, wrapRef, gridRef });

  /* 关卡选择列表：可见上限 = 已通关 + 3，至少 12 关（与静态线 openLevelPicker 一致） */
  const maxVisible = Math.max(picker.best + 3, 12);
  const levels = Array.from({ length: maxVisible }, (_, offset) => offset + 1);
  const resultStars = winResult?.stars ?? 1;

  return (
    <GameShell title="找猫咪 - 游戏平台">
      <style>{HIDDEN_CATS_CSS}</style>
      <div className="h-[100dvh] select-none overflow-hidden [-webkit-tap-highlight-color:transparent] [overscroll-behavior:none]" style={PAGE_BACKGROUND}>
        {/* 静态线画册书页壳：1180px 居中 + 大投影 */}
        <main
          aria-label="找猫咪"
          className="mx-auto flex h-full w-full max-w-[1180px] flex-col bg-[#faf5eb] shadow-[0_0_55px_rgba(75,49,32,0.12)]"
        >
          {/* 顶部状态栏：左侧 padding 避让悬浮返回按钮 */}
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#e5d6c3] bg-[#faf5eb] py-3 pl-[104px] pr-[26px] max-[600px]:py-2 max-[600px]:pb-[9px] max-[600px]:pl-[100px] max-[600px]:pr-[14px]">
            <div>
              <h1 className="m-0 font-[Georgia,'Songti_SC','SimSun',serif] text-[23px] font-bold tracking-[0.12em] text-[#513a22] max-[600px]:text-[19px]">
                找猫咪
              </h1>
              <p className="m-0 text-[14px] text-[#856f5a]">
                第 {hud.level} 关
                <small className="pl-2 text-[13px] font-bold text-[#9b6546]">{sceneLabel(hud.sceneTemplate)}</small>
              </p>
            </div>
            <div className="flex flex-wrap gap-[28px] text-[15px] text-[#8b7560] max-[600px]:gap-3 max-[600px]:text-[12px]">
              <span className="flex items-center gap-[9px] max-[600px]:gap-1">
                点击
                <strong className="tabular-nums text-[#503b2e]">{hud.steps}</strong>
              </span>
              <span className="flex items-center gap-[9px] max-[600px]:gap-1">
                时间
                <strong className="tabular-nums text-[#503b2e]">{formatTime(elapsed)}</strong>
              </span>
            </div>
          </header>

          {/* 收集进度条 */}
          <section className="shrink-0 bg-[#faf5eb] px-[26px] pt-[10px] pb-3 max-[600px]:px-[14px] max-[600px]:pt-2 max-[600px]:pb-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[13px]">
              <span className="font-semibold text-[#806c58]">已找到猫咪</span>
              <span className="font-extrabold tabular-nums text-[#a35535]">
                {hud.foundCount} / {hud.totalCats}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#e8dece]">
              <div
                className="h-full rounded-full bg-[#b77250] transition-[width] duration-300 ease-linear"
                style={{ width: `${hud.totalCats > 0 ? (hud.foundCount / hud.totalCats) * 100 : 0}%` }}
              />
            </div>
          </section>

          {/* 画布场景区：拖拽平移 / 滚轮与双指缩放 / 点击找猫 */}
          <div
            ref={wrapRef}
            className="relative min-h-0 flex-1 cursor-grab overflow-hidden [touch-action:none] active:cursor-grabbing"
            style={CANVAS_WRAP_BACKGROUND}
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="找猫咪游戏画布：在插画场景中寻找隐藏猫咪，可拖拽平移、双指或滚轮缩放"
              className="absolute top-0 left-0 shadow-[0_6px_24px_rgba(73,48,30,0.22)]"
            />
            {markers.map((marker) => (
              <MarkerView key={marker.id} marker={marker} />
            ))}
            {hintMarker && (
              <div
                className="hc-hint-marker"
                style={{ left: hintMarker.left, top: hintMarker.top, width: hintMarker.size, height: hintMarker.size }}
              />
            )}
            {proximityToast.show && (
              <div className="hc-proximity-toast" aria-live="polite">
                {proximityToast.text}
              </div>
            )}
            {comboToast.show && (
              <div className="hc-combo-toast" aria-live="polite">
                {comboToast.text}
              </div>
            )}
          </div>

          {/* 底部操作栏 */}
          <footer className={FOOTER_BUTTONS_WRAP_CLASS}>
            <button type="button" onClick={hint} disabled={hud.hints <= 0 || hud.won} className={cn(HINT_BTN_CLASS, "relative")}>
              提示
              <span className="absolute top-[-6px] right-[-4px] min-w-[18px] rounded-full bg-[#d79b65] px-[5px] text-center text-[11px] leading-[18px] font-bold text-white">
                {hud.hints}
              </span>
            </button>
            <button type="button" onClick={resetView} className={FOOTER_BTN_CLASS}>
              重置视图
            </button>
            <button type="button" onClick={openLevels} className={FOOTER_BTN_CLASS}>
              选择关卡
            </button>
            <button type="button" onClick={restart} className={FOOTER_BTN_CLASS}>
              重新开始
            </button>
          </footer>
        </main>

        {/* 通关结算弹层 */}
        {winOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-label="通关结算" className={MODAL_CLASS}>
              {confetti.map((item) => (
                <span
                  key={item.id}
                  className="hc-win-confetti"
                  style={cssVars({
                    background: item.color,
                    "--dx": `${item.dx}px`,
                    "--dy": `${item.dy}px`,
                    animationDelay: `${item.delay}ms`,
                  })}
                />
              ))}
              <div className="mb-3 text-[40px] leading-none">🎉</div>
              <div className="mb-4 text-[20px] font-bold">通关成功</div>
              <div aria-label={`本关 ${resultStars} 星`} className="-mt-1 mb-4 text-[28px] tracking-[2px] text-[#f59e0b]">
                {starText(resultStars)}
              </div>
              <p className="-mt-2 mb-4 text-[13px] leading-[1.5] text-[#a1805e]">
                {winResult && winResult.maxCombo >= 2
                  ? `${ratingText(resultStars)} 最高 ${winResult.maxCombo} 连击已计入星级。`
                  : ratingText(resultStars)}
              </p>
              <div className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-left">
                {[
                  { label: "当前关卡", value: String(hud.level), tone: "text-[#ff8a3d]" },
                  { label: "找到猫咪", value: String(hud.totalCats), tone: "text-[#10b981]" },
                  { label: "点击次数", value: String(hud.steps), tone: "text-[#513a22]" },
                  { label: "用时", value: formatTime(elapsed), tone: "text-[#513a22]" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl bg-[#fdf1de] px-3 py-2.5">
                    <div className="mb-0.5 text-[12px] text-[#a1805e]">{item.label}</div>
                    <div className={cn("text-[18px] font-bold", item.tone)}>{item.value}</div>
                  </div>
                ))}
              </div>
              <div className="mb-5 flex justify-center gap-5 text-[13px] text-[#a1805e]">
                <div>
                  最高关卡: <span className="font-semibold text-[#513a22]">{winResult?.bestLevel ?? 0}</span>
                </div>
                <div>
                  本关最佳:{" "}
                  <span className="font-semibold text-[#513a22]">
                    {winResult?.levelBest
                      ? `${starText(winResult.levelBest.stars)} / ${formatTime(winResult.levelBest.elapsed)} / ${winResult.levelBest.steps} 次`
                      : "--"}
                  </span>
                </div>
              </div>
              <div className="flex gap-2.5">
                <button type="button" onClick={shareResult} className={FOOTER_BTN_CLASS}>
                  分享
                </button>
                <button type="button" onClick={restart} className={FOOTER_BTN_CLASS}>
                  再来一次
                </button>
                <button
                  type="button"
                  onClick={nextLevel}
                  className={cn(
                    FOOTER_BTN_CLASS,
                    "border-[#f57421] bg-[linear-gradient(180deg,#ffa254,#ff8a3d)] text-white [text-shadow:0_1px_0_rgba(160,70,0,0.35)]",
                  )}
                >
                  下一关
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 新手引导弹层 */}
        {introOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-label="玩法说明" className={cn(MODAL_CLASS, "text-left")}>
              <div className="mb-3 text-center text-[40px] leading-none">🐾</div>
              <div className="mb-4 text-center text-[20px] font-bold">找出藏起来的小猫！</div>
              <ul className="mb-5 grid list-none gap-3 p-0 text-[15px] leading-[1.5] text-[#a1805e]">
                {[
                  { emoji: "🐱", text: <span><strong className="font-bold text-[#513a22]">看到小猫点一下</strong>，就能收集它</span> },
                  { emoji: "👆", text: <span><strong className="font-bold text-[#513a22]">拖一拖、放大看</strong>，小猫藏在角落里</span> },
                  { emoji: "💡", text: <span><strong className="font-bold text-[#513a22]">点错了也没关系</strong>，会告诉你近不近</span> },
                ].map((item, index) => (
                  <li key={index} className="flex items-center gap-3">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[#ffedd8] text-[20px]">
                      {item.emoji}
                    </span>
                    {item.text}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={closeIntro}
                className={cn(
                  FOOTER_BTN_CLASS,
                  "max-w-none border-[#f57421] bg-[linear-gradient(180deg,#ffa254,#ff8a3d)] text-white [text-shadow:0_1px_0_rgba(160,70,0,0.35)]",
                )}
              >
                开始找小猫 🐾
              </button>
            </div>
          </section>
        )}

        {/* 关卡选择弹层 */}
        {levelsOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-label="选择关卡" className={cn(MODAL_CLASS, "text-left")}>
              <div className="mb-4 text-center text-[20px] font-bold">选择关卡</div>
              <div>
                <div
                  ref={gridRef}
                  className="mb-2 grid max-h-[260px] grid-cols-4 gap-2 overflow-auto pr-0.5"
                  onScroll={updateLevelScrollHint}
                >
                  {levels.map((level) => {
                    const locked = level > picker.best + 1;
                    const record = picker.records[String(level)];
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled={locked}
                        onClick={() => selectLevel(level)}
                        className={cn(
                          "min-h-[54px] cursor-pointer rounded-xl border border-[#f0e0c8] bg-[#fdf1de] px-1 py-1.5 text-[15px] font-bold text-[#513a22]",
                          "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#af7252]",
                          locked && "cursor-not-allowed opacity-[0.42]",
                        )}
                      >
                        第 {level} 关
                        <small className="mt-0.5 block text-[11px] tracking-normal text-[#f59e0b]">
                          {record ? starText(record.stars) : sceneLabel(sceneTemplateForLevel(level))}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>
              {hasScroll && <div className="mb-3.5 text-center text-[12px] text-[#a1805e]">向下滑动查看更多关卡</div>}
              {!hasScroll && <div className="mb-3.5 text-center text-[12px] text-[#a1805e]">已显示全部可选关卡</div>}
              <button type="button" onClick={closeLevels} className={cn(FOOTER_BTN_CLASS, "max-w-none")}>
                关闭
              </button>
            </div>
          </section>
        )}

        {/* 分享反馈 toast（页面级 fixed） */}
        {shareToast.show && (
          <div className="hc-share-toast" aria-live="polite">
            {shareToast.text}
          </div>
        )}
      </div>
    </GameShell>
  );
}
