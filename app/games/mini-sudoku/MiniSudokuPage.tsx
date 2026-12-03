/*
 * 儿童数独（React 线重写）：玩法、关卡梯度与文案对齐静态线 src/mini-sudoku/。
 * 绿色童趣配色为该游戏自身内容配色，走 Tailwind arbitrary value（先例见 game2048 的 TILE_STYLES）；
 * 抖动 / 星星弹出 / 过关波浪三个关键帧仅本页消费，随页面内联 <style> 注入，不改动共享 globals.css。
 * 输入：点击选格 + 点击图案盘（与静态线一致）、键盘方向键移动选中与数字键填数（可达性补充）。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { EMOJIS, LEVEL_COUNT, conflictCells } from "./logic";
import { loadLevelStars, loadUnlockedLevel, useMiniSudoku } from "./useMiniSudoku";

/* 眉题/标签通用样式（对齐静态线 .eyebrow/.label：12px 加粗大写宽字距灰绿色） */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] text-[#7fa892] uppercase";

/* 静态线卡片柔和阴影 / 棋盘大阴影（游戏自身绿色系阴影，不用全局蓝调 token） */
const SHADOW_SOFT = "shadow-[0_8px_18px_rgba(47,93,70,0.12)]";
const SHADOW_BIG = "shadow-[0_16px_32px_rgba(47,93,70,0.18)]";

/* 底部幽灵按钮 / 弹窗主按钮（对齐静态线 .ghost-btn/.primary-btn） */
const GHOST_BTN = cn(
  "min-h-12 cursor-pointer rounded-md border-2 border-[#9fd8b6] bg-white font-extrabold text-[#2f5d46]",
  SHADOW_SOFT,
  "transition-transform duration-[120ms] active:scale-[0.97]",
);
const PRIMARY_BTN =
  "min-h-[52px] cursor-pointer rounded-md bg-[#34c384] text-base font-extrabold text-white shadow-[0_12px_24px_rgba(31,158,103,0.3)] transition-transform duration-[120ms] active:scale-[0.97]";

/* 星星弹出动画逐颗延迟（对齐静态线 nth-child 80/280/480ms） */
const STAR_DELAYS = ["[animation-delay:80ms]", "[animation-delay:280ms]", "[animation-delay:480ms]"];

/* 仅本页消费的三个关键帧（对齐静态线 sdShake/sdStarPop/sdWave），内联注入避免改共享文件 */
const KEYFRAMES = `
@keyframes sd-shake {
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
}

@keyframes sd-star-pop {
  0% { opacity: 0; transform: scale(0.2) rotate(-30deg); }
  60% { opacity: 1; transform: scale(1.3) rotate(8deg); }
  100% { opacity: 1; transform: scale(1) rotate(0deg); }
}

@keyframes sd-wave {
  0% { transform: scale(0.86); }
  60% { transform: scale(1.06); }
  100% { transform: scale(1); }
}
`;

export default function MiniSudokuPage() {
  const {
    state,
    wrongFlash,
    tapCell,
    pickValue,
    clearBoard,
    restartLevel,
    goNextLevel,
    openLevels,
    closeLevels,
    startLevel,
  } = useMiniSudoku();
  const { level, size, boxRows, boxCols, board, givenFlags, selectedIndex, mistakes, solved, feedback, feedbackWarn, win, levelsOpen } = state;
  const winStars = win !== null ? win.stars : 0;

  const emojis = EMOJIS[size] ?? EMOJIS[4];
  const conflicts = new Set(conflictCells(board, size, boxRows, boxCols));
  let emptyCount = 0;
  for (const value of board) {
    if (!value) emptyCount += 1;
  }

  return (
    <GameShell title="儿童数独">
      <div className="flex min-h-[100dvh] justify-center bg-[linear-gradient(180deg,#e3f2ff_0%,#eefaf2_42%,#d9f2e4_100%)] text-[#2f5d46] [-webkit-tap-highlight-color:transparent] [touch-action:manipulation]">
        <main
          aria-label="儿童数独"
          className="flex w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] max-[360px]:px-2.5"
        >
          {/* 页头：眉题 + 标题 + 关卡胶囊 */}
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Mini Sudoku</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08] text-[#2f5d46]">儿童数独</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[#34c384]/16 px-4 font-extrabold text-[#1f9e67]"
            >
              第 {level} 关
            </div>
          </header>

          {/* 计分板：填错 + 剩余空格 */}
          <section aria-label="本局状态" className="grid grid-cols-2 gap-2.5">
            <article className={cn("min-h-[66px] min-w-0 rounded-md border-2 border-[#9fd8b6] bg-white px-3 py-2.5", SHADOW_SOFT)}>
              <span className={EYEBROW_CLASS}>填错</span>
              <strong className="mt-1.5 block text-xl leading-none">{mistakes}</strong>
            </article>
            <article className={cn("min-h-[66px] min-w-0 rounded-md border-2 border-[#9fd8b6] bg-white px-3 py-2.5", SHADOW_SOFT)}>
              <span className={EYEBROW_CLASS}>剩余空格</span>
              <strong className="mt-1.5 block text-xl leading-none">{emptyCount}</strong>
            </article>
          </section>

          {/* 棋盘 + 反馈文案 */}
          <section aria-label="数独棋盘" className="flex min-h-0 flex-1 flex-col items-center gap-2">
            <div
              aria-label={`第 ${level} 关，${size} 乘 ${size} 数独棋盘`}
              aria-live="polite"
              className={cn(
                "grid w-[min(100%,calc(100dvh-352px))] min-w-[272px] max-w-[440px] gap-0 overflow-hidden rounded-md border-[3px] bg-white p-2.5",
                /* 棋盘阶数决定图案字号：4×4 格子大用大字，6×6 格子小用小字 */
                size === 4 ? "grid-cols-4 text-[clamp(26px,8.6vw,42px)]" : "grid-cols-6 text-[clamp(16px,5.2vw,26px)]",
                solved ? "border-[#34c384] shadow-[0_0_26px_rgba(52,195,132,0.45)]" : cn("border-[#6db98d]", SHADOW_BIG),
              )}
            >
              {board.map((value, index) => {
                const row = Math.floor(index / size);
                const col = index % size;
                const emoji = value ? emojis[value - 1] : "";
                const given = givenFlags[index];
                const selected = index === selectedIndex;
                const isConflict = conflicts.has(index);
                /* 最后一行/列不画线，宫分隔线画在每宫末行/末列（对齐静态线 renderBoard） */
                const edgeRight = col === size - 1;
                const boxRight = !edgeRight && (col + 1) % boxCols === 0;
                const edgeBottom = row === size - 1;
                const boxBottom = !edgeBottom && (row + 1) % boxRows === 0;
                const flashing = wrongFlash !== null && wrongFlash.index === index;
                return (
                  <button
                    key={wrongFlash !== null && wrongFlash.index === index ? `cell-${index}-flash-${wrongFlash.nonce}` : `cell-${index}`}
                    type="button"
                    onClick={() => tapCell(index)}
                    aria-label={`第 ${row + 1} 行第 ${col + 1} 列${emoji ? `，${emoji}` : "，空格"}`}
                    className={cn(
                      "flex aspect-square min-h-[44px] w-full min-w-0 cursor-pointer items-center justify-center p-0 leading-none",
                      "transition-[background-color,box-shadow] duration-150",
                      edgeRight ? "" : boxRight ? "border-r-[3px] border-r-[#6db98d]" : "border-r-2 border-r-[#cde9da]",
                      edgeBottom ? "" : boxBottom ? "border-b-[3px] border-b-[#6db98d]" : "border-b-2 border-b-[#cde9da]",
                      /* 状态优先级对齐静态 CSS 声明顺序：conflict > selected > given/filled */
                      solved
                        ? "animate-[sd-wave_600ms_ease_backwards] bg-[#e6f9ef] shadow-none"
                        : isConflict
                          ? "bg-[#ef5b5b]/12 shadow-[inset_0_0_0_3px_#ef5b5b]"
                          : selected
                            ? "bg-[#ffe9a8] shadow-[inset_0_0_0_3px_#34c384]"
                            : given
                              ? "cursor-default bg-[#edf6f0]"
                              : value > 0
                                ? "bg-[#f5fcf8]"
                                : "bg-white",
                      flashing && "animate-[sd-shake_420ms_ease]",
                    )}
                  >
                    {emoji}
                  </button>
                );
              })}
            </div>
            <p
              aria-live="polite"
              className={cn("m-0 min-h-6 text-center text-[15px] font-bold", feedbackWarn ? "text-[#ef5b5b]" : "text-[#7fa892]")}
            >
              {feedback}
            </p>
          </section>

          {/* 图案盘 */}
          <section aria-label="图案盘" className="w-full">
            <div className="flex w-full justify-center gap-2 max-[360px]:gap-1.5">
              {emojis.map((emoji, emojiIndex) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => pickValue(emojiIndex + 1)}
                  aria-label={`填入 ${emoji}`}
                  className={cn(
                    "min-h-[52px] min-w-[44px] max-w-[72px] flex-1 cursor-pointer rounded-md border-2 border-[#9fd8b6] bg-white p-1 text-[26px] leading-none",
                    SHADOW_SOFT,
                    "transition-[transform,border-color] duration-[120ms] active:scale-[0.93] active:border-[#34c384]",
                    "max-[360px]:text-[22px]",
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#7fa892]">
            每行、每列、每个虚线宫里的图案都不能重复。先点空格，再点下面的图案填进去。
          </p>

          {/* 底部操作 */}
          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" className={GHOST_BTN} onClick={clearBoard}>
              清空重来
            </button>
            <button type="button" className={GHOST_BTN} onClick={restartLevel}>
              重开本关
            </button>
            <button type="button" className={GHOST_BTN} onClick={openLevels}>
              关卡选择
            </button>
          </footer>
        </main>
      </div>

      {/* 胜利弹窗：底部弹出的卡片，星星逐颗弹出 */}
      {win !== null && (
        <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(47,93,70,0.45)] px-4 py-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mini-sudoku-win-title"
            className={cn("w-[min(100%,460px)] rounded-[28px] border-2 border-[#9fd8b6] bg-white p-6", SHADOW_BIG)}
          >
            <p className={EYEBROW_CLASS}>Level Clear</p>
            <h2 id="mini-sudoku-win-title" className="mt-1 mb-0 text-[26px] leading-[1.08] text-[#2f5d46]">
              拼好啦！
            </h2>
            <p aria-label={`${winStars} 星`} className="mt-2.5 mb-0 text-[32px] leading-none tracking-[0.2em] text-[#ffb020]">
              {[0, 1, 2].map((star) => (
                <span
                  key={star}
                  className={cn(
                    "inline-block animate-[sd-star-pop_560ms_ease_backwards]",
                    STAR_DELAYS[star],
                    star >= winStars && "text-[rgba(127,168,146,0.28)]",
                  )}
                >
                  ★
                </span>
              ))}
            </p>
            <div className="mt-4 grid grid-cols-1 gap-2.5">
              <div className="rounded-md border-2 border-[#9fd8b6] bg-[#f5fcf8] p-3 text-center">
                <span className={EYEBROW_CLASS}>填错次数</span>
                <strong className="mt-1.5 block text-xl leading-none">{mistakes} 次</strong>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" className={cn(GHOST_BTN, "only:col-span-2")} onClick={restartLevel}>
                再玩一次
              </button>
              {level < LEVEL_COUNT && (
                <button type="button" className={PRIMARY_BTN} onClick={goNextLevel}>
                  下一关
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 关卡选择弹窗：解锁进度与星级每次打开时现读存档 */}
      {levelsOpen && (
        <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(47,93,70,0.45)] px-4 py-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[6px]">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mini-sudoku-levels-title"
            className={cn("w-[min(100%,460px)] rounded-[28px] border-2 border-[#9fd8b6] bg-white p-6", SHADOW_BIG)}
          >
            <p className={EYEBROW_CLASS}>Levels</p>
            <h2 id="mini-sudoku-levels-title" className="mt-1 mb-0 text-[26px] leading-[1.08] text-[#2f5d46]">
              选择关卡
            </h2>
            <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2 overflow-y-auto">
              {Array.from({ length: LEVEL_COUNT }, (_, itemIndex) => itemIndex + 1).map((itemLevel) => {
                const isLocked = itemLevel > loadUnlockedLevel();
                const earned = loadLevelStars(itemLevel);
                return (
                  <button
                    key={itemLevel}
                    type="button"
                    disabled={isLocked}
                    onClick={() => startLevel(itemLevel)}
                    className={cn(
                      "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md border-2 px-1 py-1.5 font-extrabold text-[#2f5d46]",
                      isLocked ? "cursor-not-allowed bg-[#f5fcf8] opacity-55" : "cursor-pointer bg-[#f5fcf8]",
                      itemLevel === level ? "border-[#34c384] bg-[#34c384]/16" : "border-[#9fd8b6]",
                    )}
                  >
                    <strong className="text-[18px]">{itemLevel}</strong>
                    <span className={cn("text-[11px]", isLocked ? "text-[#7fa892]" : "text-[#ffb020]")}>
                      {isLocked ? "未解锁" : earned > 0 ? "★".repeat(earned) + "☆".repeat(3 - earned) : "☆☆☆"}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 grid">
              <button type="button" className={PRIMARY_BTN} onClick={closeLevels}>
                返回游戏
              </button>
            </div>
          </div>
        </section>
      )}

      <style>{KEYFRAMES}</style>
    </GameShell>
  );
}
