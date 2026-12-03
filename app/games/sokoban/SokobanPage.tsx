/*
 * 推箱子（React 线重写）：玩法与视觉逐值对齐静态线 src/sokoban/。
 * 仓库泥土色 + 琥珀箱色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 本游戏专属样式与 keyframes（skDeadNudge）逐值对齐静态线 style.css，由页内 <style> 承载
 * 并作用域收敛在 .sk-page 内，不改共享样式文件。
 * 交互：方向键 / WASD、棋盘滑动、触屏十字键移动；Z / Backspace 或按钮撤销；
 * 重开、选关（三档分组）、过关结算与解锁推进、死角死箱标红与提示条。
 */
import type { CSSProperties, ReactElement } from "react";
import { Fragment, useMemo } from "react";
import { GameShell } from "@/components/common/GameShell";
import { keyOf, tierOfLevel, TIER_GROUPS } from "./logic";
import { useSokoban } from "./useSokoban";

/* 页面底色：双色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 20% 8%, rgba(245, 158, 66, 0.1), transparent 44%), radial-gradient(circle at 84% 90%, rgba(120, 90, 40, 0.16), transparent 46%), linear-gradient(180deg, #1d1913 0%, #171410 100%)",
} as const;

/* 本游戏专属样式：逐值重写静态线 style.css（CSS 变量作用在 .sk-page 上），仅本游戏使用 */
const SOKOBAN_STYLE = `
.sk-page {
  --sk-bg: #171410;
  --sk-panel: #252017;
  --sk-panel-muted: #1d1913;
  --sk-border: #3e3628;
  --sk-text: #f6f1e6;
  --sk-muted: #a99c85;
  --sk-primary: #f59e42;
  --sk-primary-soft: rgba(245, 158, 66, 0.16);
  --sk-wall: #4a3f2d;
  --sk-wall-edge: #6b5b3f;
  --sk-goal: #f5b942;
  --sk-box: #c98b3f;
  --sk-box-goal: #34d399;
  --sk-player: #e8d9b8;
  --sk-shadow: 0 18px 40px rgba(10, 7, 3, 0.55);
  --sk-shadow-soft: 0 10px 24px rgba(10, 7, 3, 0.4);
  --sk-radius-lg: 24px;
  --sk-radius-md: 16px;
  min-height: 100dvh;
  color: var(--sk-text);
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.sk-shell {
  width: min(100%, 560px);
  min-height: 100dvh;
  margin: 0 auto;
  padding: max(16px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sk-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sk-eyebrow,
.sk-label {
  margin: 0;
  color: var(--sk-muted);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sk-title {
  margin: 4px 0 0;
  line-height: 1.08;
  color: var(--sk-text);
  /* 静态线标题为 UA 默认粗体，Tailwind preflight 会重置为 inherit，这里显式补回 */
  font-weight: 700;
}
.sk-title-main { font-size: 30px; }
.sk-title-modal { font-size: 26px; }
.sk-level-pill {
  min-width: 84px;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--sk-primary-soft);
  color: var(--sk-primary);
  font-weight: 800;
}
.sk-scoreboard {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.sk-score-card {
  min-width: 0;
  min-height: 64px;
  padding: 10px 9px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  box-shadow: var(--sk-shadow-soft);
}
.sk-score-card strong {
  display: block;
  margin-top: 6px;
  font-size: 20px;
  line-height: 1;
}
.sk-board-section {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sk-board {
  width: min(100%, calc(100dvh - 400px));
  max-width: 460px;
  min-width: 272px;
  aspect-ratio: calc(var(--sk-cols, 8) / var(--sk-rows, 6));
  display: grid;
  grid-template-columns: repeat(var(--sk-cols, 8), minmax(0, 1fr));
  grid-template-rows: repeat(var(--sk-rows, 6), minmax(0, 1fr));
  gap: clamp(2px, 0.7vw, 4px);
  padding: clamp(10px, 2.6vw, 16px);
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-lg);
  background: rgba(29, 25, 19, 0.88);
  box-shadow: var(--sk-shadow);
  touch-action: none;
}
.sk-cell {
  min-width: 0;
  min-height: 0;
  position: relative;
  border-radius: clamp(3px, 1vw, 7px);
  background: rgba(255, 244, 220, 0.05);
}
.sk-cell.sk-wall {
  background: linear-gradient(160deg, var(--sk-wall-edge) 0%, var(--sk-wall) 100%);
  box-shadow: inset 0 0 0 1px rgba(107, 91, 63, 0.9);
}
.sk-cell.sk-goal::before {
  content: "";
  position: absolute;
  inset: 26%;
  border-radius: 50%;
  border: 2px solid var(--sk-goal);
  opacity: 0.9;
}
.sk-cell.sk-box {
  background: linear-gradient(150deg, #d9a45f 0%, var(--sk-box) 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 224, 170, 0.55), 0 2px 6px rgba(10, 7, 3, 0.4);
}
.sk-cell.sk-box.sk-goal {
  background: linear-gradient(150deg, #6ee7b7 0%, var(--sk-box-goal) 100%);
  box-shadow: inset 0 0 0 1px rgba(209, 250, 229, 0.6), 0 0 14px rgba(52, 211, 153, 0.35);
}
/* 死角死箱：暗红警示并轻抖一下，提示这条推动已无解 */
.sk-cell.sk-box.sk-dead {
  background: linear-gradient(150deg, #c2604f 0%, #8f3a2c 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 190, 178, 0.5), 0 2px 6px rgba(10, 7, 3, 0.4);
  animation: sk-dead-nudge 420ms ease;
}
@keyframes sk-dead-nudge {
  0%, 100% { transform: translateX(0); }
  30% { transform: translateX(-2px); }
  70% { transform: translateX(2px); }
}
.sk-cell.sk-player::after {
  content: "";
  position: absolute;
  inset: 16%;
  border-radius: 50%;
  background: radial-gradient(circle at 38% 32%, #fff6e0 0%, var(--sk-player) 60%, #bfa878 100%);
  box-shadow: 0 2px 8px rgba(10, 7, 3, 0.45);
}
.sk-cell.sk-player.sk-goal::before {
  inset: 30%;
}
/* 死角温和提示条：引导撤销或重开，不阻断操作 */
.sk-deadlock-hint {
  margin: 0;
  padding: 10px 14px;
  border: 1px solid rgba(229, 138, 122, 0.55);
  border-radius: var(--sk-radius-md);
  background: rgba(143, 58, 44, 0.22);
  color: #f0b3a6;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}
.sk-dpad {
  display: grid;
  grid-template-columns: repeat(3, minmax(72px, 96px));
  grid-template-rows: repeat(2, minmax(52px, auto));
  gap: 8px;
  justify-content: center;
}
.sk-dpad-btn {
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  color: var(--sk-text);
  font: inherit;
  font-size: 22px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: var(--sk-shadow-soft);
  transition: transform 100ms ease;
}
.sk-dpad-btn:active {
  transform: scale(0.94);
}
.sk-hint-text {
  margin: 0;
  color: var(--sk-muted);
  font-size: 13px;
  line-height: 1.55;
  text-align: center;
}
.sk-action-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.sk-ghost-btn {
  min-height: 48px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  color: var(--sk-text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--sk-shadow-soft);
  transition: transform 120ms ease, opacity 120ms ease;
}
.sk-ghost-btn:active {
  transform: scale(0.97);
}
.sk-ghost-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.sk-overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 16px max(16px, env(safe-area-inset-bottom));
  background: rgba(8, 6, 3, 0.6);
  backdrop-filter: blur(8px);
}
.sk-modal-card {
  width: min(100%, 460px);
  padding: 24px;
  border: 1px solid var(--sk-border);
  border-radius: 28px;
  background: #282219;
  box-shadow: 0 30px 70px rgba(10, 7, 3, 0.65);
}
.sk-result-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.sk-result-grid > div {
  padding: 12px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: var(--sk-panel-muted);
}
.sk-result-grid strong {
  display: block;
  margin-top: 6px;
  font-size: 20px;
}
.sk-modal-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.sk-modal-actions .sk-primary-btn:only-child {
  grid-column: 1 / -1;
}
.sk-primary-btn {
  min-height: 52px;
  border: 0;
  border-radius: var(--sk-radius-md);
  background: var(--sk-primary);
  color: #2a1a06;
  font: inherit;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 14px 28px rgba(245, 158, 66, 0.25);
  transition: transform 120ms ease;
}
.sk-primary-btn:active {
  transform: scale(0.97);
}
.sk-level-groups {
  margin-top: 16px;
  max-height: 44vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sk-level-group-title {
  margin: 0;
  color: var(--sk-muted);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sk-level-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.sk-level-item {
  min-height: 48px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: var(--sk-panel-muted);
  color: var(--sk-text);
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}
.sk-level-item.sk-current {
  background: var(--sk-primary);
  color: #2a1a06;
  border-color: var(--sk-primary);
}
.sk-level-item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.sk-level-credit {
  margin: 14px 0 0;
  color: var(--sk-muted);
  font-size: 12px;
  text-align: center;
}
/* 移动端顶部为悬浮返回按钮预留安全区，避免页头标题被遮挡 */
@media (max-width: 680px) {
  .sk-shell {
    padding-top: calc(max(16px, env(safe-area-inset-top)) + 44px);
  }
}
@media (max-width: 360px) {
  .sk-shell {
    padding-left: 10px;
    padding-right: 10px;
  }
  .sk-board {
    min-width: 258px;
  }
}
`;

export default function SokobanPage() {
  const { state, boardRef, deadBoxes, solved, move, undo, restart, openLevels, closeLevels, selectLevel } =
    useSokoban();
  const { levelData, game } = state;

  /* 死箱标红：集合化便于逐格查表（死角检测随每次移动/撤销/重开统一驱动） */
  const deadSet = useMemo(() => new Set(deadBoxes), [deadBoxes]);
  /* 死角提示条显隐：无死箱或已过关时隐藏（对齐静态线 refreshCells） */
  const deadlockHidden = deadBoxes.length === 0 || solved;

  /* 按静态线 renderBoard / refreshCells 逐格派生：墙 / 目标点 / 箱 / 死箱 / 人叠加状态类 */
  const cells: ReactElement[] = [];
  for (let y = 0; y < levelData.height; y += 1) {
    for (let x = 0; x < levelData.width; x += 1) {
      const key = keyOf(x, y);
      const classes = ["sk-cell"];
      if (levelData.walls.has(key)) classes.push("sk-wall");
      if (levelData.goals.has(key)) classes.push("sk-goal");
      if (game.boxes.has(key)) {
        classes.push("sk-box");
        if (deadSet.has(key)) classes.push("sk-dead");
      }
      if (game.player.x === x && game.player.y === y) classes.push("sk-player");
      cells.push(<div key={key} className={classes.join(" ")} />);
    }
  }

  const boardStyle = {
    "--sk-cols": String(levelData.width),
    "--sk-rows": String(levelData.height),
  } as CSSProperties;

  return (
    <GameShell title="推箱子 - 游戏平台">
      <style>{SOKOBAN_STYLE}</style>
      <div className="sk-page" style={PAGE_BACKGROUND}>
        <main className="sk-shell" aria-label="推箱子">
          <header className="sk-header">
            <div>
              <p className="sk-eyebrow">Sokoban</p>
              <h1 className="sk-title sk-title-main">推箱子</h1>
            </div>
            <div className="sk-level-pill" aria-label="当前关卡">
              <span>
                {tierOfLevel(state.level)} · 第 {state.level} 关
              </span>
            </div>
          </header>

          <section aria-label="本局状态" className="sk-scoreboard">
            <article className="sk-score-card">
              <span className="sk-label">步数</span>
              <strong>{game.moves}</strong>
            </article>
            <article className="sk-score-card">
              <span className="sk-label">推数</span>
              <strong>{game.pushes}</strong>
            </article>
            <article className="sk-score-card">
              <span className="sk-label">本关最少步</span>
              <strong>{state.best > 0 ? state.best : "--"}</strong>
            </article>
          </section>

          <section className="sk-board-section" aria-label="仓库">
            <div ref={boardRef} className="sk-board" aria-live="polite" style={boardStyle}>
              {cells}
            </div>
          </section>

          {!deadlockHidden && (
            <p className="sk-deadlock-hint">有个箱子卡在角落推不动啦，点「撤销」退一步，或「重开」再来一次～</p>
          )}

          <section aria-label="方向控制" className="sk-dpad">
            <span />
            <button type="button" aria-label="上" onClick={() => move("up")} className="sk-dpad-btn">
              ↑
            </button>
            <span />
            <button type="button" aria-label="左" onClick={() => move("left")} className="sk-dpad-btn">
              ←
            </button>
            <button type="button" aria-label="下" onClick={() => move("down")} className="sk-dpad-btn">
              ↓
            </button>
            <button type="button" aria-label="右" onClick={() => move("right")} className="sk-dpad-btn">
              →
            </button>
          </section>

          <p className="sk-hint-text">
            把所有箱子推到目标点上：箱子只能推不能拉；滑动棋盘、方向键或十字键移动。
          </p>

          <footer className="sk-action-bar">
            <button type="button" onClick={undo} className="sk-ghost-btn">
              撤销
            </button>
            <button type="button" onClick={restart} className="sk-ghost-btn">
              重开
            </button>
            <button type="button" onClick={openLevels} className="sk-ghost-btn">
              选关
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），末关通关后隐藏「下一关」 */}
        {state.winOpen && (
          <section className="sk-overlay">
            <div className="sk-modal-card" role="dialog" aria-modal="true" aria-labelledby="sk-win-title">
              <p className="sk-eyebrow">Level Clear</p>
              <h2 id="sk-win-title" className="sk-title sk-title-modal">
                {state.winTitle}
              </h2>
              <div className="sk-result-grid">
                <div>
                  <span className="sk-label">本关步数</span>
                  <strong>{state.resultMoves}</strong>
                </div>
                <div>
                  <span className="sk-label">本关推数</span>
                  <strong>{state.resultPushes}</strong>
                </div>
                <div>
                  <span className="sk-label">历史最少步</span>
                  <strong>{state.resultBest > 0 ? state.resultBest : "--"}</strong>
                </div>
              </div>
              <div className="sk-modal-actions">
                <button type="button" onClick={restart} className="sk-ghost-btn">
                  再打一遍
                </button>
                {state.showNext && (
                  <button type="button" onClick={() => selectLevel(state.level + 1)} className="sk-primary-btn">
                    下一关
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：三档分组（入门 1-20 / 进阶 21-40 / 挑战 41-60），锁定关置灰、当前关高亮 */}
        {state.levelsOpen && (
          <section className="sk-overlay">
            <div className="sk-modal-card" role="dialog" aria-modal="true" aria-labelledby="sk-levels-title">
              <p className="sk-eyebrow">Levels</p>
              <h2 id="sk-levels-title" className="sk-title sk-title-modal">
                选择关卡
              </h2>
              <div className="sk-level-groups">
                {TIER_GROUPS.map((group) => (
                  <Fragment key={group.name}>
                    <p className="sk-level-group-title">
                      {group.name}（{group.from}-{group.to}）
                    </p>
                    <div className="sk-level-grid">
                      {Array.from({ length: group.to - group.from + 1 }, (_, offset) => group.from + offset).map(
                        (item) => {
                          const disabled = item > Math.max(state.unlocked, state.level);
                          return (
                            <button
                              key={item}
                              type="button"
                              disabled={disabled}
                              onClick={() => selectLevel(item)}
                              className={"sk-level-item" + (item === state.level ? " sk-current" : "")}
                            >
                              {item}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </Fragment>
                ))}
              </div>
              <p className="sk-level-credit">关卡：Microban © David W. Skinner</p>
              <div className="sk-modal-actions">
                <button type="button" onClick={closeLevels} className="sk-primary-btn">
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
