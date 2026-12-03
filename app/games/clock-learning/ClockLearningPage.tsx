/*
 * 时钟认知（React 线重写）：玩法、关卡梯度、判分与文案逐字对齐静态线 src/clock-learning/。
 * 暖橙奶油配色 + SVG 钟面拖拽拨针为该游戏自身视觉（design-system.yaml 允许的游戏内容配色），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes 由页面自带 <style> 承载，不改共享样式文件。
 * 交互：认时间点选 4 选项、拨时间拖拽或按钮微调指针后确认、过关结算与解锁推进。
 */
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { LEVEL_COUNT, QUESTIONS_PER_LEVEL, angleFromTime, formatTime, wrap360 } from "./logic";
import { useClockLearning } from "./useClockLearning";

/* 静态线 ckShake / ckBurstPop / ckStarFloatA / ckStarFloatB 的重写：仅本游戏使用 */
const CLOCK_KEYFRAMES = `
@keyframes ckShake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-7px); }
  40% { transform: translateX(7px); }
  60% { transform: translateX(-5px); }
  80% { transform: translateX(5px); }
}
@keyframes ckBurstPop {
  0% { opacity: 0; transform: scale(0.4); }
  22% { opacity: 1; transform: scale(1.12); }
  65% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.02); }
}
@keyframes ckStarFloatA {
  0% { opacity: 0; transform: translate(0, 0) scale(0.5) rotate(0deg); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(-54px, -66px) scale(1.15) rotate(-26deg); }
}
@keyframes ckStarFloatB {
  0% { opacity: 0; transform: translate(0, 0) scale(0.5) rotate(0deg); }
  25% { opacity: 1; }
  100% { opacity: 0; transform: translate(50px, -72px) scale(1.15) rotate(24deg); }
}
/* 减少动态效果偏好：关闭答错抖动与答对动效，保留功能状态切换 */
@media (prefers-reduced-motion: reduce) {
  .ck-reduce-anim { animation: none !important; }
}
`;

/* 页面底色：天空蓝 → 奶油黄 → 暖橙的上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage: "linear-gradient(180deg, #d8f1ff 0%, #fff7e6 42%, #ffedd0 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#a3866b]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(214,158,84,0.16)]";
const FOCUS_CLASS = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#f57c00]";
const GHOST_BUTTON_CLASS = cn(
  "min-h-12 cursor-pointer rounded-md border-2 border-[#ffd591] bg-white font-extrabold text-[#5b4636]",
  SOFT_SHADOW_CLASS,
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.97]",
);
const PRIMARY_BUTTON_CLASS = cn(
  "min-h-[52px] cursor-pointer rounded-md bg-[#ff9f43] text-base font-extrabold text-[#6b3a00]",
  "shadow-[0_12px_24px_rgba(245,124,0,0.28)]",
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.97]",
);
const ADJUST_BUTTON_CLASS = cn(
  "min-h-[48px] min-w-[52px] cursor-pointer rounded-sm border-2 border-[#ffd591] bg-[#fffdf7] text-[17px] font-extrabold text-[#5b4636]",
  FOCUS_CLASS,
  "transition-transform duration-[120ms] ease-out active:scale-[0.94]",
);
const OPTION_BUTTON_CLASS = cn(
  "min-h-[56px] cursor-pointer rounded-md border-2 border-[#ffd591] bg-white px-3 py-2 text-[22px] font-extrabold text-[#5b4636]",
  SOFT_SHADOW_CLASS,
  FOCUS_CLASS,
  "transition-[transform,border-color] duration-[120ms] ease-out active:scale-[0.96] disabled:cursor-default disabled:opacity-60 max-[360px]:text-[20px]",
);
const OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(91,70,54,0.45)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]";
const MODAL_CARD_CLASS =
  "w-full max-w-[460px] rounded-[28px] border-2 border-[#ffd591] bg-white p-6 shadow-[0_16px_32px_rgba(214,158,84,0.22)]";
/* 拨针答错抖动 / 答对动效的动画类（配合 .ck-reduce-anim 尊重减少动态偏好） */
const SHAKE_CLASS = "[animation:ckShake_420ms_ease] ck-reduce-anim";

/* 指针位置换算为钟面角：atan2(dx, -dy) 以 12 点方向为 0°，radiusRatio 为相对钟面半径的比例 */
function pointerMetrics(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): { angle: number; radiusRatio: number } {
  const rect = svg.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  return {
    angle: wrap360((Math.atan2(dx, -dy) * 180) / Math.PI),
    radiusRatio: Math.hypot(dx, dy) / (rect.width / 2 || 1),
  };
}

/* 钟面 60 根刻度线（每 5 格一根主刻度），几何取值与静态线 buildClockFace 一致 */
const TICK_LINES = Array.from({ length: 60 }, (_, index) => {
  const major = index % 5 === 0;
  const angle = (index * 6 * Math.PI) / 180;
  const innerRadius = major ? 82 : 87.5;
  return {
    major,
    x1: 100 + innerRadius * Math.sin(angle),
    y1: 100 - innerRadius * Math.cos(angle),
    x2: 100 + 92 * Math.sin(angle),
    y2: 100 - 92 * Math.cos(angle),
  };
});

/* 钟面数字 1~12 的摆放位置 */
const CLOCK_NUMBERS = Array.from({ length: 12 }, (_, offset) => {
  const number = offset + 1;
  const angle = (number * 30 * Math.PI) / 180;
  return { number, x: 100 + 68 * Math.sin(angle), y: 100 - 68 * Math.cos(angle) };
});

function ScoreCard({ label, value }: { label: string; value: string }) {
  return (
    <article
      className={cn(
        "min-h-[66px] min-w-0 rounded-md border-2 border-[#ffd591] bg-white px-3 py-2.5",
        SOFT_SHADOW_CLASS,
      )}
    >
      <span className={EYEBROW_CLASS}>{label}</span>
      <strong className="mt-1.5 block text-xl leading-none">{value}</strong>
    </article>
  );
}

export default function ClockLearningPage() {
  const {
    state,
    startLevel,
    restart,
    nextLevel,
    pickOption,
    adjustDial,
    confirmDial,
    beginDialDrag,
    moveDialDrag,
    endDialDrag,
    openLevels,
    closeLevels,
  } = useClockLearning();

  /* 钟面 SVG 引用：拖拽时把指针坐标换算为钟面角 */
  const svgRef = useRef<SVGSVGElement | null>(null);

  /* 拖拽跟随与结束挂在 window 上（与静态线一致），指针离开钟面也持续跟手 */
  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      const svg = svgRef.current;
      if (!svg) return;
      moveDialDrag(pointerMetrics(svg, event.clientX, event.clientY).angle);
    };
    const handleUp = () => endDialDrag();
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [moveDialDrag, endDialDrag]);

  const question = state.question;
  const isDial = question !== null && question.type === "dial";
  /* 显示指针角度：认时间摆出题目时刻；拨时间跟随玩家拨针角度 */
  const readAngles =
    question !== null && question.type === "read" ? angleFromTime(question.hour, question.minute) : null;
  const hourAngle = isDial ? state.dialHourAngle : readAngles !== null ? readAngles.hourAngle : 0;
  const minuteAngle = isDial ? state.dialMinuteAngle : readAngles !== null ? readAngles.minuteAngle : 0;
  const progress = Math.min(state.questionIndex + 1, QUESTIONS_PER_LEVEL);
  const winOpen = state.phase === "won";

  /* 关卡选择里的星级展示：存储值收敛到 0~3，避免坏值导致 repeat 负数崩溃 */
  const starsAt = (level: number): number => {
    const stored = state.pickerStars[level - 1] ?? 0;
    return Math.min(Math.max(stored, 0), 3);
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    beginDialDrag(pointerMetrics(event.currentTarget, event.clientX, event.clientY));
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* 部分环境不支持指针捕获，忽略后仍可靠全局 move 事件拖拽 */
    }
    event.preventDefault();
  };

  return (
    <GameShell title="时钟认知 - 游戏平台">
      <style>{CLOCK_KEYFRAMES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#5b4636] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="时钟认知"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Clock Learning</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] font-bold">时钟认知</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[rgba(255,159,67,0.16)] px-4 font-extrabold text-[#f57c00]"
            >
              第 {state.level} 关
            </div>
          </header>

          <section aria-label="本关进度" className="grid grid-cols-2 gap-2.5">
            <ScoreCard label="题目" value={`${progress} / ${QUESTIONS_PER_LEVEL}`} />
            <ScoreCard label="首答正确" value={`${state.firstTryCorrect} 题`} />
          </section>

          <section aria-label="答题区" className="flex min-h-0 flex-1 flex-col items-center gap-2.5">
            <p
              className={cn(
                "m-0 flex min-h-[30px] items-center rounded-full px-4 py-[3px] text-sm font-extrabold tracking-[0.06em]",
                isDial ? "bg-[rgba(77,150,255,0.14)] text-[#2f6fd6]" : "bg-[rgba(255,159,67,0.16)] text-[#f57c00]",
              )}
            >
              {isDial ? "拨时间" : "认时间"}
            </p>
            <p className="m-0 text-center text-xl font-extrabold">
              {question === null
                ? ""
                : isDial
                  ? `请拨出 ${formatTime(question.hour, question.minute)}`
                  : "仔细看钟面，现在是几点？"}
            </p>

            <div className="relative w-full max-w-[292px]">
              <svg
                ref={svgRef}
                viewBox="0 0 200 200"
                role="img"
                aria-label="钟面"
                onPointerDown={handlePointerDown}
                className={cn("block h-auto w-full [touch-action:none]", isDial && "cursor-grab active:cursor-grabbing")}
              >
                <circle cx="100" cy="100" r="97" className="fill-[#fffdf7] stroke-[#ffd591]" strokeWidth={4} />
                <g>
                  {TICK_LINES.map((tick, index) => (
                    <line
                      key={index}
                      x1={tick.x1}
                      y1={tick.y1}
                      x2={tick.x2}
                      y2={tick.y2}
                      stroke={tick.major ? "#e8b56a" : "#f0d9b0"}
                      strokeWidth={tick.major ? 3.5 : 1.6}
                      strokeLinecap={tick.major ? "round" : undefined}
                    />
                  ))}
                </g>
                <g>
                  {CLOCK_NUMBERS.map(({ number, x, y }) => (
                    <text
                      key={number}
                      x={x}
                      y={y}
                      dy="0.35em"
                      textAnchor="middle"
                      className="fill-[#5b4636] text-[15px] font-extrabold"
                    >
                      {number}
                    </text>
                  ))}
                </g>
                {/* 指针用 SVG transform 围绕钟心 (100, 100) 旋转 */}
                <g transform={`rotate(${hourAngle} 100 100)`}>
                  <line x1={100} y1={110} x2={100} y2={50} stroke="#ff6b6b" strokeWidth={10} strokeLinecap="round" />
                </g>
                <g transform={`rotate(${minuteAngle} 100 100)`}>
                  <line x1={100} y1={112} x2={100} y2={26} stroke="#4d96ff" strokeWidth={6.5} strokeLinecap="round" />
                </g>
                <circle cx="100" cy="100" r="6.5" className="fill-[#5b4636] stroke-white" strokeWidth={2.5} />
              </svg>
              {/* 答对动效：burstTick 作 key 重挂载重播（等价静态线的强制回流重播手法） */}
              <div
                key={state.burstTick}
                aria-hidden
                className={cn(
                  "pointer-events-none absolute inset-0 z-[5] flex items-center justify-center text-[62px] leading-none",
                  state.burstTick > 0 ? "[animation:ckBurstPop_900ms_ease_forwards] ck-reduce-anim" : "opacity-0",
                )}
              >
                <span>✅</span>
                <span
                  className={cn(
                    "absolute top-[40%] left-1/2 text-[30px]",
                    state.burstTick > 0 && "[animation:ckStarFloatA_900ms_ease_forwards] ck-reduce-anim",
                  )}
                >
                  ⭐
                </span>
                <span
                  className={cn(
                    "absolute top-[40%] left-1/2 text-[30px]",
                    state.burstTick > 0 && "[animation:ckStarFloatB_900ms_ease_forwards] ck-reduce-anim",
                  )}
                >
                  ⭐
                </span>
              </div>
            </div>

            <p
              aria-live="polite"
              className={cn(
                "m-0 min-h-6 text-center text-[15px] font-bold",
                state.feedbackSuccess ? "text-[#2fbf71]" : "text-[#a3866b]",
              )}
            >
              {state.feedbackText}
            </p>

            {/* 认时间：4 个互异时刻选项；答对后统一禁用 */}
            {!isDial && question !== null && (
              <div className="grid w-full grid-cols-2 gap-2.5">
                {question.options.map((label, index) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => pickOption(index)}
                    disabled={state.answered}
                    className={cn(
                      OPTION_BUTTON_CLASS,
                      state.wrongOptionIndex === index && cn("border-[#e85d5d] bg-[rgba(232,93,93,0.12)]", SHAKE_CLASS),
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* 拨时间：按钮微调 + 确认；答错面板整体抖动 */}
            {isDial && question !== null && (
              <div className={cn("flex w-full flex-col gap-2.5", state.dialWrong && SHAKE_CLASS)}>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 rounded-md border-2 border-[#ffd591] bg-white p-2.5">
                    <span className="text-sm font-extrabold text-[#ff6b6b]">时针</span>
                    <button type="button" onClick={() => adjustDial(-1, 0)} aria-label="时针回拨 1 小时" className={ADJUST_BUTTON_CLASS}>
                      −1
                    </button>
                    <button type="button" onClick={() => adjustDial(1, 0)} aria-label="时针前拨 1 小时" className={ADJUST_BUTTON_CLASS}>
                      ＋1
                    </button>
                  </div>
                  <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 rounded-md border-2 border-[#ffd591] bg-white p-2.5">
                    <span className="text-sm font-extrabold text-[#4d96ff]">分针</span>
                    <button type="button" onClick={() => adjustDial(0, -1)} aria-label="分针回拨 5 分钟" className={ADJUST_BUTTON_CLASS}>
                      −5
                    </button>
                    <button type="button" onClick={() => adjustDial(0, 1)} aria-label="分针前拨 5 分钟" className={ADJUST_BUTTON_CLASS}>
                      ＋5
                    </button>
                  </div>
                </div>
                <button type="button" onClick={confirmDial} className={PRIMARY_BUTTON_CLASS}>
                  确定
                </button>
                <p className="m-0 text-center text-[13px] leading-[1.55] text-[#a3866b]">
                  拖动指针或用按钮微调，拨好了点「确定」。
                </p>
              </div>
            )}
          </section>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BUTTON_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BUTTON_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），星级展示首答正确率 */}
        {winOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="clock-learning-win-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="clock-learning-win-title" className="mt-1 mb-0 text-[26px] leading-[1.08] font-bold">
                闯关成功！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="m-0 mt-2.5 text-[32px] leading-none tracking-[0.2em] text-[#ffb020]"
              >
                {Array.from({ length: 3 }, (_, index) => (
                  <span key={index} className={index >= state.resultStars ? "text-[rgba(163,134,107,0.28)]" : undefined}>
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-1 gap-2.5">
                <div className="rounded-md border-2 border-[#ffd591] bg-[#fffdf7] p-3 text-center">
                  <span className={EYEBROW_CLASS}>首答正确</span>
                  <strong className="mt-1.5 block text-xl">
                    {state.firstTryCorrect} / {QUESTIONS_PER_LEVEL}
                  </strong>
                </div>
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BUTTON_CLASS}>
                  再玩一次
                </button>
                {/* 第 12 关后无下一关，仅保留再玩一次（与静态线 nextBtn.hidden 一致） */}
                {state.level < LEVEL_COUNT && (
                  <button type="button" onClick={nextLevel} className={PRIMARY_BUTTON_CLASS}>
                    下一关
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：4 列网格，未解锁置灰，当前关高亮 */}
        {state.levelModalOpen && (
          <section className={OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="clock-learning-level-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="clock-learning-level-title" className="mt-1 mb-0 text-[26px] leading-[1.08] font-bold">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2 overflow-y-auto">
                {Array.from({ length: LEVEL_COUNT }, (_, offset) => {
                  const level = offset + 1;
                  const locked = level > state.pickerUnlocked;
                  const stars = starsAt(level);
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      onClick={() => startLevel(level)}
                      aria-label={locked ? `第 ${level} 关还未解锁` : `第 ${level} 关，${stars} 星`}
                      className={cn(
                        "flex min-h-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-[#ffd591] bg-[#fffdf7] px-1 py-1.5 font-extrabold text-[#5b4636]",
                        FOCUS_CLASS,
                        level === state.level && "border-[#ff9f43] bg-[rgba(255,159,67,0.16)]",
                        locked && "cursor-not-allowed opacity-55",
                      )}
                    >
                      <strong className="text-[18px]">{level}</strong>
                      <span className={cn("text-[11px]", locked ? "text-[#a3866b]" : "text-[#ffb020]")}>
                        {locked ? "未解锁" : stars > 0 ? "★".repeat(stars) + "☆".repeat(3 - stars) : "☆☆☆"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] grid grid-cols-1">
                <button type="button" onClick={closeLevels} className={PRIMARY_BUTTON_CLASS}>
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
