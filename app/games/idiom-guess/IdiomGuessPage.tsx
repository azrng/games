/*
 * 猜成语（React 线重写）：玩法与视觉对齐静态线 src/idiom-guess/。
 * 深玫瑰夜色主题属该游戏自身视觉配色，取值逐条对齐静态版 style.css，用 Tailwind arbitrary value 表达；
 * inputShake 抖动关键帧因不改动共享 globals.css，以页面内联 <style> 注入。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { type Tone, MAX_ATTEMPTS } from "./logic";
import { useIdiomGuess } from "./useIdiomGuess";

/* 格子基础样式 + 待填写高亮 + 三种判定色（取值对齐静态线 .guess-cell 及其修饰类） */
const CELL_BASE =
  "flex aspect-square max-h-[58px] items-center justify-center rounded-[16px] border text-[26px] leading-none font-extrabold transition-[background-color,border-color] duration-[160ms] max-[360px]:text-[21px]";
const CELL_IDLE = "border-[#472b3a] bg-[#231520]";
const CELL_ACTIVE = "border-[#fb7185] shadow-[0_0_0_2px_rgba(251,113,133,0.35)]";
const CELL_TONES: Record<Tone, string> = {
  green: "border-[#34d399] bg-[rgba(52,211,153,0.24)] text-[#34d399]",
  orange: "border-[#f59e0b] bg-[rgba(245,158,11,0.2)] text-[#f59e0b]",
  gray: "border-[#4b3a45] bg-[#4b3a45] text-[#b490a1]",
};

/* 主按钮与幽灵按钮（对齐静态线 .primary-btn / .ghost-btn） */
const BTN_PRIMARY =
  "min-h-[50px] cursor-pointer rounded-[16px] bg-[#fb7185] px-[22px] text-[16px] font-extrabold text-[#33060f] shadow-[0_14px_28px_rgba(251,113,133,0.25)] transition-transform duration-[120ms] active:scale-[0.97]";
const BTN_GHOST =
  "min-h-[48px] cursor-pointer rounded-[16px] border border-[#472b3a] bg-[rgba(43,26,36,0.85)] font-bold text-[#fbeef3] shadow-[0_10px_24px_rgba(12,4,8,0.4)] transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45";

/* 输入无效抖动关键帧（对齐静态线 @keyframes inputShake） */
const KEYFRAMES_SHAKE =
  "@keyframes inputShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}50%{transform:translateX(6px)}75%{transform:translateX(-4px)}}";

export default function IdiomGuessPage() {
  const { stats, round, input, shaking, setInput, submitGuess, takeHint, forfeit, nextRound, pinyinFor } =
    useIdiomGuess();

  return (
    <GameShell title="猜成语">
      <style>{KEYFRAMES_SHAKE}</style>
      {/* 页面底色：双色光晕 + 上下渐变（对齐静态线 body 背景） */}
      <div className="min-h-[100dvh] bg-[radial-gradient(circle_at_20%_8%,rgba(251,113,133,0.12),transparent_44%),radial-gradient(circle_at_84%_90%,rgba(120,40,70,0.18),transparent_46%),linear-gradient(180deg,#241520_0%,#1c1118_100%)] text-[#fbeef3] touch-manipulation [-webkit-tap-highlight-color:transparent]">
        <main
          aria-label="猜成语"
          className="mx-auto flex min-h-[100dvh] w-[min(100%,560px)] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] max-[360px]:px-2.5"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#b490a1]">Idiom Guess</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08]">猜成语</h1>
            </div>
            <div
              aria-label="连胜统计"
              className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[rgba(251,113,133,0.16)] px-4 font-extrabold whitespace-nowrap text-[#fb7185]"
            >
              连胜 {stats.last} · 最高 {stats.best}
            </div>
          </header>

          <section aria-label="猜测记录" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2.5">
            <div aria-label="提示揭示的字" className="flex min-h-[34px] gap-2">
              {round.hintSet.map((index) => (
                <span
                  key={index}
                  className="min-w-[40px] rounded-[16px] bg-[rgba(251,113,133,0.16)] px-2 py-1 text-center text-base font-extrabold text-[#fb7185]"
                >
                  <span className="mr-1 text-[11px] text-[#b490a1]">第{index + 1}字</span>
                  {round.answer.w[index]}
                </span>
              ))}
            </div>
            <div aria-live="polite" className="flex w-[min(100%,340px)] flex-col gap-[7px]">
              {/* 预渲染 9 行猜测行：历史行带判定色与拼音，当前行高亮待填写 */}
              {Array.from({ length: MAX_ATTEMPTS }, (_, rowIndex) => {
                const attempt = round.attempts[rowIndex];
                const isActive = rowIndex === round.attempts.length && !round.finished;
                return (
                  <div key={rowIndex} className="flex flex-col gap-[3px]">
                    <div className="grid grid-cols-4 gap-[7px]">
                      {Array.from({ length: 4 }, (_, colIndex) => (
                        <div
                          key={colIndex}
                          className={cn(
                            CELL_BASE,
                            attempt
                              ? CELL_TONES[attempt.feedback[colIndex]]
                              : isActive
                                ? CELL_ACTIVE
                                : CELL_IDLE,
                          )}
                        >
                          {attempt ? attempt.guess[colIndex] : null}
                        </div>
                      ))}
                    </div>
                    <div className="min-h-[14px] overflow-hidden text-ellipsis whitespace-nowrap text-center text-[11px] tracking-[0.14em] text-[#b490a1]">
                      {attempt ? pinyinFor(attempt.guess) : ""}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="flex gap-2.5">
            <input
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submitGuess();
                }
              }}
              placeholder="输入四个汉字"
              aria-label="输入四个汉字"
              className={cn(
                "min-h-[50px] min-w-0 flex-1 rounded-[16px] border border-[#472b3a] bg-[#2b1a24] px-4 text-center text-[18px] tracking-[0.08em] text-[#fbeef3] outline-none focus:border-[#fb7185]",
                shaking && "animate-[inputShake_0.3s_ease]",
              )}
            />
            <button type="button" onClick={submitGuess} className={BTN_PRIMARY}>
              提交
            </button>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#b490a1]">
            九次机会猜一个四字成语：绿=字和位置都对，橙=字对位置错，灰=没有这个字。
          </p>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={takeHint} disabled={round.hintsLeft === 0} className={BTN_GHOST}>
              提示<span className="ml-[2px] text-[12px] text-[#b490a1]">({round.hintsLeft})</span>
            </button>
            <button type="button" onClick={forfeit} className={BTN_GHOST}>
              看答案
            </button>
          </footer>
        </main>

        {/* 结果弹层：底部卡片式（对齐静态线 .overlay-modal / .modal-card） */}
        {round.finished && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(12,4,8,0.6)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="idiom-result-title"
              className="w-[min(100%,480px)] rounded-[28px] border border-[#472b3a] bg-[#2e1c26] p-6 shadow-[0_30px_70px_rgba(12,4,8,0.65)]"
            >
              <p className="m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#b490a1]">Result</p>
              <h2 id="idiom-result-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                {round.won ? "猜中了！" : "差一点点，答案是："}
              </h2>
              <p className="mt-3.5 mb-0 text-center text-[40px] leading-[1.1] font-extrabold tracking-[0.12em]">
                {round.answer.w}
              </p>
              <p className="mt-1.5 mb-0 text-center text-[15px] tracking-[0.1em] text-[#fb7185]">
                {round.answer.p.join(" ")}
              </p>
              <div className="mt-4 rounded-[16px] border border-[#472b3a] bg-[#231520] p-3.5">
                <p className="m-0 text-[15px] leading-[1.7]">{round.answer.e}</p>
                {/* 静态线 :empty 隐藏，此处改为条件渲染 */}
                {round.answer.s ? (
                  <p className="mt-2 mb-0 text-[13px] leading-[1.6] text-[#b490a1]">{round.answer.s}</p>
                ) : null}
              </div>
              <p className="mt-3.5 mb-0 text-center text-[13px] text-[#b490a1]">
                {round.won
                  ? `连胜 ${stats.last} · 最高 ${stats.best} · 累计猜中 ${stats.total} 局（本局用 ${round.attempts.length} 次）`
                  : `连胜清零 · 最高 ${stats.best} · 累计猜中 ${stats.total} 局`}
              </p>
              <div className="mt-[18px] grid grid-cols-1 gap-2.5">
                <button type="button" onClick={nextRound} className={BTN_PRIMARY}>
                  下一局
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
