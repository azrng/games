/*
 * 数织（React 线重写）：玩法与视觉逐值对齐静态线 src/nonogram/。
 * 深紫夜空配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影对齐静态线 style.css。棋盘 CSS Grid（行提示在左列、列提示在顶行）
 * 与格子状态样式依赖 CSS 变量 --ng-size 与后代选择器（is-solved 发光），由页面自带 <style>
 * 承载（类名私有、卸载即移除），不改共享样式文件；本游戏专属 @keyframes 一并放页内。
 * 交互：点按三态切换（空→填→叉），右键 / 触屏长按直接标叉，撤销 / 提示 / 重开 / 选关 / 结算推进。
 */
import { Fragment, type CSSProperties } from "react";
import { GameShell } from "@/components/common/GameShell";
import { GameTipBar, gameTipHelpClass, useGameTip } from "@/components/common/GameTipBar";
import { cn } from "cn";
import { formatTime, levelSize, lineFromCells, lineSatisfied } from "./logic";
import { useNonogram } from "./useNonogram";

/* 玩法提示文案（与静态线 index.html 的 game-tip data-text 逐字一致） */
const HOWTO_TIP_TEXT =
  "按行首和列顶的数字提示点格涂色，长按可以标记确定为空的格子；全部填对就显现底图。";

/*
 * 页面自带样式：gameTipFadeIn（GameTipBar 动画依赖）+ 棋盘规则逐值对齐静态线 style.css
 * （.nono-board 依赖 CSS 变量 --ng-size；.is-solved 后代发光规则 Tailwind 无法表达）。
 */
const NONOGRAM_STYLES = `
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
/* 棋盘网格：第 1 行为列提示、第 1 列为行提示，其余为格子（--ng-size 由组件按关卡注入） */
.nono-board {
  width: min(100%, calc(100dvh - 330px));
  max-width: 480px;
  min-width: 280px;
  aspect-ratio: 1;
  display: grid;
  grid-template-columns: max-content repeat(var(--ng-size, 5), minmax(0, 1fr));
  grid-template-rows: max-content repeat(var(--ng-size, 5), minmax(0, 1fr));
  gap: clamp(2px, 0.8vw, 5px);
  padding: clamp(10px, 2.6vw, 16px);
  border: 1px solid #33305c;
  border-radius: 24px;
  background: rgba(25, 22, 49, 0.88);
  box-shadow: 0 18px 40px rgba(5, 6, 18, 0.55);
}
.corner {
  grid-row: 1;
  grid-column: 1;
}
/* 列提示在顶行，行提示在左列 */
.col-clue {
  grid-row: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding-bottom: 2px;
  color: #8f93bb;
  font-size: clamp(10px, 2.4vw, 14px);
  font-weight: 700;
  line-height: 1.1;
  white-space: nowrap;
}
.row-clue {
  grid-column: 1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  padding-right: 4px;
  color: #8f93bb;
  font-size: clamp(10px, 2.4vw, 14px);
  font-weight: 700;
  white-space: nowrap;
}
.col-clue.is-done,
.row-clue.is-done {
  color: #4a4f7d;
}
.nono-cell {
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: clamp(3px, 1vw, 7px);
  background: #191631;
  box-shadow: inset 0 0 0 1px rgba(51, 48, 92, 0.85);
  cursor: pointer;
  font: inherit;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 160ms ease, transform 100ms ease;
}
.nono-cell:active {
  transform: scale(0.9);
}
.nono-cell.is-fill {
  background: linear-gradient(150deg, #c4b5fd 0%, #8b5cf6 100%);
  box-shadow: inset 0 0 0 1px rgba(196, 181, 253, 0.6);
}
.nono-cell.is-mark {
  color: #5b5f8f;
  font-size: clamp(10px, 2.6vw, 15px);
  font-weight: 800;
  line-height: 1;
}
.nono-cell.is-locked {
  background: linear-gradient(150deg, #c4b5fd 0%, #8b5cf6 100%);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.55);
}
/* 过关后底图发光：跨后代选择器，Tailwind 工具类无法表达 */
.nono-board.is-solved .nono-cell.is-fill,
.nono-board.is-solved .nono-cell.is-locked {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.4), 0 0 14px rgba(167, 139, 250, 0.35);
}
@media (max-width: 360px) {
  .nono-board {
    min-width: 258px;
  }
}
`;

/* 页面底色：双色光晕 + 三段上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 10%, rgba(167, 139, 250, 0.14), transparent 44%), radial-gradient(circle at 85% 88%, rgba(96, 118, 232, 0.14), transparent 46%), linear-gradient(180deg, #191632 0%, #141126 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8f93bb]";
const SOFT_SHADOW_CLASS = "shadow-[0_10px_24px_rgba(5,6,18,0.4)]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-[16px] border border-[#33305c] bg-[rgba(30,26,56,0.85)] font-bold text-[#eef1fb]",
  SOFT_SHADOW_CLASS,
  "transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45",
);
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-[16px] bg-[#a78bfa] text-base font-extrabold text-[#221446] shadow-[0_14px_28px_rgba(167,139,250,0.25)] transition-transform duration-[120ms] active:scale-[0.97]";
const LEVEL_PILL_CLASS =
  "inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full bg-[rgba(167,139,250,0.16)] px-4 font-extrabold text-[#a78bfa]";
const SCORE_CARD_CLASS = cn(
  "min-h-[64px] min-w-0 rounded-[16px] border border-[#33305c] bg-[rgba(30,26,56,0.85)] px-[9px] py-[10px]",
  SOFT_SHADOW_CLASS,
);
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(5,6,18,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-[min(100%,460px)] rounded-[28px] border border-[#33305c] bg-[#201c3d] p-6 shadow-[0_30px_70px_rgba(5,6,18,0.65)]";
const RESULT_CELL_CLASS = "rounded-[16px] border border-[#33305c] bg-[#191631] p-3";
const LEVEL_ITEM_CLASS =
  "min-h-[52px] cursor-pointer rounded-[16px] border border-[#33305c] bg-[#191631] font-extrabold text-[#eef1fb]";

/* 结算星标：点亮 ★ 主色、未点亮 ☆ 淡灰（与静态线 .stars / .star-off 一致） */
function ResultStars({ stars }: { stars: number }) {
  return (
    <p aria-label="星级评价" className="mt-2.5 text-[30px] leading-none tracking-[0.2em] text-[#a78bfa]">
      {[0, 1, 2].map((index) => (
        <span key={index} className={index < stars ? undefined : "text-[rgba(143,147,187,0.3)]"}>
          {index < stars ? "★" : "☆"}
        </span>
      ))}
    </p>
  );
}

/* 结算 / 头部共用的三格信息卡 */
function ScoreCard({ label, value }: { label: string; value: string }) {
  return (
    <article className={SCORE_CARD_CLASS}>
      <span className={cn(EYEBROW_CLASS, "block")}>{label}</span>
      <strong className="mt-1.5 block text-[20px] leading-none">{value}</strong>
    </article>
  );
}

export default function NonogramPage() {
  const {
    state,
    pickerMax,
    handleCellClick,
    handleCellContextMenu,
    handleCellTouchStart,
    handleCellTouchEnd,
    handleCellTouchMove,
    handleCellTouchCancel,
    undo,
    revealHint,
    restart,
    nextLevel,
    openLevels,
    closeLevels,
    selectLevel,
  } = useNonogram();
  const tip = useGameTip("nonogram");

  /* 行 / 列提示是否已满足（提示组变灰，仅表示当前填格数量已满，不判对错） */
  const rowDone = state.clues.rows.map((clue, r) => lineSatisfied(lineFromCells(state.cells[r]), clue));
  const colDone = state.clues.cols.map((clue, c) =>
    lineSatisfied(lineFromCells(state.cells.map((row) => row[c])), clue),
  );

  return (
    <GameShell title="数织 - 游戏平台">
      <style>{NONOGRAM_STYLES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#eef1fb] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：620px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="数织"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[620px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Nonogram</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.08]">数织</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div aria-label="当前关卡" className={LEVEL_PILL_CLASS}>
                {state.size}×{state.size} · 第 {state.level} 关
              </div>
              {/* game-tip.js 同款「?」按钮：错过首次提示也能随时找回玩法说明 */}
              <button
                type="button"
                className={gameTipHelpClass}
                aria-label="查看玩法说明"
                onClick={tip.showTip}
              >
                ?
              </button>
            </div>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档（game-tip.js 同键），之后不再自动出现 */}
          {tip.tipVisible && <GameTipBar text={HOWTO_TIP_TEXT} onDismiss={tip.dismissTip} />}

          <section aria-label="本局状态" className="grid grid-cols-3 gap-2">
            <ScoreCard label="用时" value={formatTime(state.elapsed)} />
            <ScoreCard label="提示" value={`(${state.hintsLeft})`} />
            <ScoreCard label="本关最快" value={state.bestMs > 0 ? formatTime(state.bestMs) : "--"} />
          </section>

          <section aria-label="数织棋盘" className="flex min-h-0 flex-1 items-center justify-center">
            {/* 棋盘：CSS Grid，--ng-size 驱动行列模板（结构与静态线 renderBoard 一致） */}
            <div
              aria-live="polite"
              className={cn("nono-board", state.finished && "is-solved")}
              style={{ "--ng-size": state.size } as CSSProperties}
            >
              <div className="corner" />
              {state.clues.cols.map((clue, c) => (
                <div key={`col-${c}`} className={cn("col-clue", colDone[c] && "is-done")}>
                  {clue.map((n, i) => (
                    <span key={i}>{n}</span>
                  ))}
                </div>
              ))}
              {state.cells.map((row, r) => (
                <Fragment key={`row-${r}`}>
                  <div className={cn("row-clue", rowDone[r] && "is-done")}>
                    {state.clues.rows[r].map((n, i) => (
                      <span key={i}>{n}</span>
                    ))}
                  </div>
                  {row.map((value, c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`第 ${r + 1} 行 第 ${c + 1} 列`}
                      className={cn(
                        "nono-cell",
                        value === 1 && "is-fill",
                        value === 2 && "is-mark",
                        value === 3 && "is-locked",
                      )}
                      onClick={() => handleCellClick(r, c)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        handleCellContextMenu(r, c);
                      }}
                      onTouchStart={() => handleCellTouchStart(r, c)}
                      onTouchEnd={handleCellTouchEnd}
                      onTouchMove={handleCellTouchMove}
                      onTouchCancel={handleCellTouchCancel}
                    >
                      {/* 叉态直接渲染字符（静态线用 ::after 画叉，视觉一致） */}
                      {value === 2 ? "×" : null}
                    </button>
                  ))}
                </Fragment>
              ))}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#8f93bb]">
            数字是每行每列连续填格的长度：点按三态切换（空→填→叉），右键或长按直接标叉。
          </p>

          <footer className="grid grid-cols-4 gap-2.5">
            <button type="button" onClick={undo} className={GHOST_BTN_CLASS}>
              撤销
            </button>
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开
            </button>
            <button
              type="button"
              onClick={revealHint}
              disabled={state.hintsLeft === 0}
              className={GHOST_BTN_CLASS}
            >
              提示<span className="ml-[2px] text-xs text-[#8f93bb]">({state.hintsLeft})</span>
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：星级 / 用时 / 历史最快 / 提示数，破纪录标题加「新纪录！」前缀 */}
        {state.winOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="nonogram-win-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Picture Done</p>
              <h2 id="nonogram-win-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                {state.isRecord ? "新纪录！底图显现！" : "底图显现！"}
              </h2>
              <ResultStars stars={state.resultStars} />
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                <div className={RESULT_CELL_CLASS}>
                  <span className={cn(EYEBROW_CLASS, "block")}>本关用时</span>
                  <strong className="mt-1.5 block text-[20px]">{formatTime(state.resultTimeMs)}</strong>
                </div>
                <div className={RESULT_CELL_CLASS}>
                  <span className={cn(EYEBROW_CLASS, "block")}>历史最快</span>
                  <strong className="mt-1.5 block text-[20px]">{formatTime(state.resultBestMs)}</strong>
                </div>
                <div className={RESULT_CELL_CLASS}>
                  <span className={cn(EYEBROW_CLASS, "block")}>提示</span>
                  <strong className="mt-1.5 block text-[20px]">{state.resultHints}</strong>
                </div>
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                  再玩一次
                </button>
                <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                  下一关
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：列出 1..max(已解锁, 当前关)，当前关主色高亮（与静态线 openLevelModal 一致） */}
        {state.levelsOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="nonogram-level-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="nonogram-level-title" className="mt-1 mb-0 text-[26px] leading-[1.08]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-5 gap-2 overflow-y-auto">
                {Array.from({ length: pickerMax }, (_, offset) => offset + 1).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => selectLevel(level)}
                    title={`${levelSize(level)}×${levelSize(level)}`}
                    aria-label={`第 ${level} 关，${levelSize(level)}×${levelSize(level)}`}
                    className={cn(LEVEL_ITEM_CLASS, level === state.level && "border-[#a78bfa] bg-[#a78bfa] text-[#221446]")}
                  >
                    {level}
                  </button>
                ))}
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
