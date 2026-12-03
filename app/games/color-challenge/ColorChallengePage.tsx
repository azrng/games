/*
 * 色觉挑战（React 线重写）：玩法与视觉对齐静态线 src/color-challenge/。
 * 面板 / 卡片 / 按钮配色与圆角、阴影优先走全局 token（与静态线变量同源取值），
 * 色块本身颜色由逻辑层生成 HSL 后内联上色（属游戏内容配色）。
 * 输入：点击 / 触屏点按色块（与静态线一致，无键盘操作）；
 * 答错时网格用 Web Animations API 复现静态线 wrongShake 抖动（避免为单条关键帧改动共享样式文件）。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { useColorChallenge } from "./useColorChallenge";

/* 眉标与说明文案（对齐静态线 index.html） */
const EYEBROW = "Kuku Kube";
const HINT_TEXT = "轻触找出唯一不同色。纯色觉游戏可能不适合所有色觉障碍用户。";

/* 记分卡字段随状态实时取值 */
function buildStatCards(round: number, score: number, highScore: number, bestRounds: number) {
  return [
    { label: "轮次", value: String(round) },
    { label: "得分", value: String(score) },
    { label: "最高分", value: String(highScore) },
    { label: "最长轮数", value: String(bestRounds) },
  ];
}

export default function ColorChallengePage() {
  const { state, handleTileClick, startGame } = useColorChallenge();
  const gridRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const { current } = state;

  /* 答错抖动：复现静态线 wrongShake 关键帧（220ms ease，±7px） */
  useEffect(() => {
    if (state.phase !== "over") return;
    gridRef.current?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(7px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 220, easing: "ease" },
    );
  }, [state.phase]);

  /* 弹窗出现后聚焦「再来一局」（对齐静态线 endGame 的 focus 行为） */
  useEffect(() => {
    if (state.modalVisible) restartRef.current?.focus();
  }, [state.modalVisible]);

  const statCards = buildStatCards(state.round, state.score, state.highScore, state.bestRounds);

  return (
    <GameShell title="色觉挑战 - 游戏平台">
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3.5 px-4 pt-4 pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[60px] max-[360px]:px-2.5">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-muted-foreground">{EYEBROW}</p>
            <h1 className="mt-1 mb-0 text-[30px] leading-[1.08]">色觉挑战</h1>
          </div>
          <div className="inline-flex min-h-[44px] min-w-[72px] items-center justify-center rounded-full bg-accent px-3.5 font-extrabold text-primary" aria-label="存活时间">
            {state.elapsedSeconds}秒
          </div>
        </header>

        <section className="grid grid-cols-4 gap-2 max-[360px]:grid-cols-2" aria-label="本局状态">
          {statCards.map((card) => (
            <article
              key={card.label}
              className="min-w-0 min-h-[66px] rounded-md border border-border/90 bg-white/90 px-[9px] py-2.5 shadow-card-soft"
            >
              <span className="block text-xs font-extrabold tracking-[0.08em] uppercase text-muted-foreground">{card.label}</span>
              <strong className="mt-1.5 block text-xl leading-none">{card.value}</strong>
            </article>
          ))}
        </section>

        <section className="flex min-h-0 flex-1 items-center justify-center" aria-label="找出不同色方块">
          <div
            ref={gridRef}
            className="grid aspect-square w-[min(100%,calc(100dvh-208px))] max-w-[488px] min-w-[288px] gap-[clamp(7px,2vw,12px)] rounded-lg border border-border/95 bg-white/78 p-[clamp(10px,3vw,16px)] shadow-card max-[360px]:min-w-[270px]"
            style={{ gridTemplateColumns: `repeat(${current.gridSize}, minmax(0, 1fr))` }}
            aria-label={`第 ${state.round} 轮，${current.gridSize} 乘 ${current.gridSize} 色块`}
            aria-live="polite"
          >
            {Array.from({ length: current.total }, (_, index) => (
              <button
                key={`${state.roundSerial}-${index}`}
                type="button"
                aria-label={`色块 ${index + 1}`}
                onClick={() => handleTileClick(index)}
                className={cn(
                  "min-h-0 min-w-0 w-full cursor-pointer rounded-[clamp(10px,3vw,18px)] [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]",
                  "[transition:transform_130ms_ease,box-shadow_130ms_ease,background-color_180ms_ease] active:scale-[0.94]",
                  "[box-shadow:inset_0_0_0_1px_rgba(255,255,255,0.18),0_8px_18px_rgba(31,50,81,0.09)]",
                  state.correctIndex === index && "scale-[0.92] [box-shadow:0_0_0_4px_rgba(16,185,129,0.22)]",
                )}
                style={{ backgroundColor: index === current.answerIndex ? current.colors.different : current.colors.base }}
              />
            ))}
          </div>
        </section>

        <p className="m-0 text-center text-[13px] leading-[1.55] text-muted-foreground">{HINT_TEXT}</p>
      </main>

      {/* 结算弹窗：底部卡片（答错 180ms 后展示，对齐静态线 result-modal） */}
      {state.modalVisible && state.result && (
        <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(23,32,51,0.42)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="color-challenge-result-title"
            className="w-full max-w-[460px] rounded-[28px] bg-[rgba(255,255,255,0.98)] p-6 shadow-[0_30px_70px_rgba(31,50,81,0.24)]"
          >
            <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-muted-foreground">Challenge Over</p>
            <h2 id="color-challenge-result-title" className="mt-1 mb-0 text-[28px] leading-[1.08]">游戏结束</h2>
            <div className="mt-[18px] grid grid-cols-2 gap-2.5">
              {[
                { label: "本局得分", value: String(state.result.score) },
                { label: "存活轮数", value: String(state.result.rounds) },
                { label: "历史最高", value: String(state.highScore) },
                { label: "最长轮数", value: String(state.bestRounds) },
              ].map((item) => (
                <div key={item.label} className="rounded-md border border-border/85 bg-muted p-3.5">
                  <span className="block text-xs font-extrabold tracking-[0.08em] uppercase text-muted-foreground">{item.label}</span>
                  <strong className="mt-1.5 block text-[22px]">{item.value}</strong>
                </div>
              ))}
            </div>
            <button
              ref={restartRef}
              type="button"
              onClick={startGame}
              className="mt-[18px] min-h-[52px] w-full cursor-pointer rounded-md bg-primary text-base font-extrabold text-primary-foreground shadow-[0_14px_28px_rgba(41,87,200,0.22)]"
            >
              再来一局
            </button>
          </div>
        </section>
      )}
    </GameShell>
  );
}
