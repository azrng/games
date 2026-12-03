/*
 * 五子棋（React 线重写）：玩法与视觉逐值对齐静态线 src/gomoku-advanced/。
 * canvas 命令式绘制棋盘（底色 / 网格 / 星位 / 禁手叉标 / 棋子 / 最后一手 / 提示圈），
 * React 管状态与 UI 壳；落子命中由原生 click + touchstart 监听换算棋盘坐标（触屏可用）。
 * 页面专属样式自静态线 style.css 逐值移植到页内 <style>（通用词类名统一加 gm- 前缀防冲突；
 * .hidden 显隐改为 React 条件渲染）。移动端不再单独开页（静态线 mobile.html 的双入口
 * 不复制），由本页 920px / 640px 断点响应式承载，触屏与鼠标同一直接入口语。
 */
import { useCallback, useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { BOARD_SIZE, STAR_POINTS, THEMES, isForbiddenMove, type ThemeKey } from "./logic";
import { useGomoku } from "./useGomoku";

/*
 * 页面专属样式：逐值移植静态线 style.css。
 * 命名调整：body → .gm-root；.container → .gm-container；其余通用词类名 → .gm-<语义> 类；
 * 元素级 id（#start-btn 等）→ 类选择器；.hidden 显隐改为 React 条件渲染，不再保留对应规则。
 */
const GOMOKU_STYLES = `
.gm-root {
  min-height: 100vh;
  font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
  background:
    radial-gradient(circle at top left, rgba(65, 111, 218, 0.12), transparent 28%),
    linear-gradient(180deg, #f6f7fb 0%, #eef1f6 100%);
  color: #1f2937;
}

.gm-root button,
.gm-root select,
.gm-root canvas {
  font: inherit;
}

.gm-container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px;
}

.gm-page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  margin-bottom: 14px;
  padding: 14px 20px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(214, 221, 234, 0.95);
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(31, 50, 81, 0.12);
}

.gm-eyebrow,
.gm-info-label {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #65728b;
}

.gm-page-header h1 {
  margin: 2px 0 0;
  font-size: 24px;
  line-height: 1.2;
  color: #14264d;
}

.gm-game-info {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.gm-info-card {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 14px;
  background: #f8faff;
  border: 1px solid #dce4f2;
  border-radius: 999px;
}

.gm-info-value {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.gm-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.gm-board-panel,
.gm-panel-card {
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(214, 221, 234, 0.95);
  border-radius: 24px;
  box-shadow: 0 16px 36px rgba(31, 50, 81, 0.1);
}

.gm-board-panel {
  padding: 24px;
}

.gm-board-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 18px;
}

.gm-board-header h2,
.gm-panel-card h2 {
  margin: 0;
  font-size: 22px;
  color: #1f2937;
}

.gm-board-header p {
  margin: 0;
  font-size: 14px;
  color: #6b7280;
}

.gm-board-stage {
  position: relative;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 16px;
  background: linear-gradient(145deg, #f8efe4, #f0dcc1);
  border-radius: 24px;
  box-shadow: inset 0 0 0 1px rgba(141, 98, 53, 0.08);
}

.gm-board-canvas {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  border-radius: 18px;
  box-shadow: 0 10px 26px rgba(84, 58, 23, 0.18);
  cursor: pointer;
  touch-action: none;
}

.gm-control-panel {
  display: grid;
  gap: 16px;
}

.gm-panel-card {
  padding: 20px;
}

.gm-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.gm-actions button,
.gm-modal-buttons button {
  border: none;
  border-radius: 14px;
  padding: 12px 14px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease, opacity 0.18s ease;
}

.gm-actions button:hover:not(:disabled),
.gm-modal-buttons button:hover {
  transform: translateY(-1px);
}

.gm-actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none;
}

.gm-start {
  background: #2f9e44;
  color: #fff;
}

.gm-undo {
  background: #f59f00;
  color: #fff;
}

.gm-resign {
  background: #e8590c;
  color: #fff;
}

.gm-hint {
  background: #1c7ed6;
  color: #fff;
}

.gm-settings {
  display: grid;
  gap: 14px;
  margin-top: 16px;
}

.gm-setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.gm-setting-row label {
  font-size: 15px;
  font-weight: 600;
  color: #374151;
}

.gm-setting-row select {
  min-width: 140px;
  padding: 9px 12px;
  border: 1px solid #d6dce8;
  border-radius: 12px;
  background: #fff;
  color: #1f2937;
  font-size: 14px;
}

.gm-toggle {
  position: relative;
  display: inline-block;
  width: 46px;
  height: 26px;
  flex-shrink: 0;
}

.gm-toggle input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  cursor: pointer;
  z-index: 2;
}

.gm-toggle-slider {
  position: absolute;
  inset: 0;
  cursor: pointer;
  background-color: #cfd5df;
  transition: 0.25s ease;
  border-radius: 999px;
}

.gm-toggle-slider::before {
  content: "";
  position: absolute;
  width: 20px;
  height: 20px;
  left: 3px;
  top: 3px;
  background: #fff;
  border-radius: 50%;
  transition: 0.25s ease;
  box-shadow: 0 2px 6px rgba(17, 24, 39, 0.18);
}

.gm-toggle input:checked + .gm-toggle-slider {
  background-color: #37b24d;
}

.gm-toggle input:checked + .gm-toggle-slider::before {
  transform: translateX(20px);
}

.gm-loading {
  position: absolute;
  inset: 16px;
  background: rgba(17, 24, 39, 0.34);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 700;
  border-radius: 18px;
  z-index: 10;
  backdrop-filter: blur(3px);
}

.gm-result-modal {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(17, 24, 39, 0.48);
  z-index: 100;
}

.gm-modal-content {
  width: min(100%, 360px);
  padding: 28px 24px;
  border-radius: 24px;
  background: #fff;
  text-align: center;
  box-shadow: 0 18px 40px rgba(17, 24, 39, 0.24);
}

.gm-modal-content h2 {
  margin: 0;
  font-size: 24px;
  color: #1f2937;
}

.gm-modal-content p {
  margin: 10px 0 0;
  color: #6b7280;
  line-height: 1.6;
}

.gm-modal-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}

.gm-play-again {
  background: #2f9e44;
  color: #fff;
}

.gm-close-modal {
  background: #eceff4;
  color: #4b5563;
}

@media (max-width: 1339px) {
  /* 窄屏下容器左缘进入固定返回按钮区域，顶部留出避让空间 */
  .gm-container {
    padding-top: 64px;
  }
}

@media (max-width: 920px) {
  .gm-page-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .gm-game-info {
    width: 100%;
  }

  .gm-layout {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .gm-container {
    /* 顶部 64px 为固定返回按钮留出避让空间 */
    padding: 64px 12px 12px;
  }

  .gm-page-header,
  .gm-board-panel,
  .gm-panel-card {
    padding: 18px;
    border-radius: 20px;
  }

  .gm-game-info {
    flex-direction: column;
    align-items: stretch;
  }

  .gm-board-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .gm-board-stage {
    padding: 12px;
    border-radius: 20px;
  }

  .gm-actions,
  .gm-modal-buttons {
    grid-template-columns: 1fr;
  }

  .gm-setting-row {
    align-items: flex-start;
  }

  .gm-setting-row select {
    min-width: 132px;
  }

  .gm-loading {
    inset: 12px;
    font-size: 16px;
  }
}
`;

/* 显示尺寸：canvas 显示宽高的较小值，兜底取内联样式宽度 */
function getDisplaySize(canvas: HTMLCanvasElement): number {
  const rect = canvas.getBoundingClientRect();
  return Math.min(rect.width, rect.height) || parseFloat(canvas.style.width);
}

/* 圆角矩形路径：优先原生 roundRect，缺兜底手绘（静态线 drawRoundedRect 逐行承接） */
function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, width, height, radius);
    return;
  }

  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + safeRadius, y);
  ctx.lineTo(x + width - safeRadius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  ctx.lineTo(x + width, y + height - safeRadius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  ctx.lineTo(x + safeRadius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  ctx.lineTo(x, y + safeRadius);
  ctx.quadraticCurveTo(x, y, x + safeRadius, y);
}

/* 棋子：径向渐变黑白子（静态线 drawPiece 逐行承接，含阴影参数在 fill 后设置的原样保留） */
function drawPiece(ctx: CanvasRenderingContext2D, row: number, col: number, role: number, cellSize: number) {
  const x = (col + 1) * cellSize;
  const y = (row + 1) * cellSize;
  const r = cellSize * 0.42;

  ctx.save();
  if (role === 1) {
    // 黑子
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, "#666");
    grad.addColorStop(1, "#000");
    ctx.fillStyle = grad;
  } else {
    // 白子
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    grad.addColorStop(0, "#fff");
    grad.addColorStop(1, "#ccc");
    ctx.fillStyle = grad;
  }

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // 静态版阴影参数在 fill 之后设置（实际不渲染阴影），原样保留
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;

  ctx.restore();
}

export default function GomokuPage() {
  const { state, settings, stats, startGame, place, undoMove, resign, showHint, playAgain, closeModal, updateSettings } =
    useGomoku();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  /* 棋盘绘制（静态线 render 逐行承接）：底色 / 网格 / 星位 / 禁手叉标 / 棋子 / 最后一手 / 提示圈 */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = getDisplaySize(canvas);
    const cellSize = size / (BOARD_SIZE + 1);
    const theme = THEMES[settings.theme];
    const board = state.board;

    // 清空
    ctx.clearRect(0, 0, size, size);

    // 棋盘底色
    ctx.fillStyle = theme.bg;
    ctx.beginPath();
    drawRoundedRect(ctx, 0, 0, size, size, 8);
    ctx.fill();

    // 网格线
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = 1;
    for (let i = 0; i < BOARD_SIZE; i++) {
      const pos = (i + 1) * cellSize;
      // 横线
      ctx.beginPath();
      ctx.moveTo(cellSize, pos);
      ctx.lineTo(cellSize * BOARD_SIZE, pos);
      ctx.stroke();
      // 竖线
      ctx.beginPath();
      ctx.moveTo(pos, cellSize);
      ctx.lineTo(pos, cellSize * BOARD_SIZE);
      ctx.stroke();
    }

    // 星位
    ctx.fillStyle = theme.line;
    for (const sp of STAR_POINTS) {
      ctx.beginPath();
      ctx.arc((sp[1] + 1) * cellSize, (sp[0] + 1) * cellSize, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 禁手标记（仅黑棋回合绘制）
    if (settings.forbiddenMoves && state.status === "gaming" && state.currentPlayer === 1) {
      for (let fi = 0; fi < BOARD_SIZE; fi++) {
        for (let fj = 0; fj < BOARD_SIZE; fj++) {
          if (board[fi][fj] === 0 && isForbiddenMove(board, fi, fj)) {
            const fx = (fj + 1) * cellSize;
            const fy = (fi + 1) * cellSize;
            ctx.strokeStyle = "#ff0000";
            ctx.lineWidth = 1.5;
            const ms = cellSize * 0.15;
            ctx.beginPath();
            ctx.moveTo(fx - ms, fy - ms);
            ctx.lineTo(fx + ms, fy + ms);
            ctx.moveTo(fx + ms, fy - ms);
            ctx.lineTo(fx - ms, fy + ms);
            ctx.stroke();
          }
        }
      }
    }

    // 棋子
    for (let pi = 0; pi < BOARD_SIZE; pi++) {
      for (let pj = 0; pj < BOARD_SIZE; pj++) {
        if (board[pi][pj] !== 0) {
          drawPiece(ctx, pi, pj, board[pi][pj], cellSize);
        }
      }
    }

    // 最后一手标记
    if (state.history.length > 0) {
      const last = state.history[state.history.length - 1];
      const lx = (last.j + 1) * cellSize;
      const ly = (last.i + 1) * cellSize;
      ctx.fillStyle = last.role === 1 ? "#fff" : "#000";
      ctx.beginPath();
      ctx.arc(lx, ly, cellSize * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // 提示标记
    if (state.hintMove) {
      const hx = (state.hintMove[1] + 1) * cellSize;
      const hy = (state.hintMove[0] + 1) * cellSize;
      ctx.fillStyle = "rgba(255, 200, 0, 0.5)";
      ctx.beginPath();
      ctx.arc(hx, hy, cellSize * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 150, 0, 0.8)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }, [settings.theme, settings.forbiddenMoves, state.status, state.currentPlayer, state.board, state.history, state.hintMove]);

  /* draw 通过 ref 供 resize 回调调用，避免回调随状态重建反复挂卸监听 */
  const drawRef = useRef(draw);
  drawRef.current = draw;

  /* 画布尺寸（静态线 resizeCanvas 逐行承接）：按容器内容宽取 min(可用宽, 600)，随 dpr 缩放 */
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const container = canvas.parentElement;
    if (!container) return;
    const containerStyle = window.getComputedStyle(container);
    const horizontalPadding = parseFloat(containerStyle.paddingLeft) + parseFloat(containerStyle.paddingRight);
    const availableWidth = (container.clientWidth || 600) - horizontalPadding;
    const maxSize = Math.min(availableWidth || 600, 600);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = maxSize * dpr;
    canvas.height = maxSize * dpr;
    canvas.style.width = maxSize + "px";
    canvas.style.height = maxSize + "px";
    canvas.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawRef.current();
  }, []);

  /* 挂载与窗口尺寸变化时重设画布并重绘 */
  useEffect(() => {
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [resizeCanvas]);

  /* 对局状态变化时重绘棋盘 */
  useEffect(() => {
    draw();
  }, [draw]);

  /* 落子命中（静态线 handleCanvasClick + getBoardPointFromEvent 逐行承接）：
     click 覆盖鼠标，touchstart（非 passive，阻止合成 click）覆盖触屏 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleBoardEvent = (e: MouseEvent | TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      // 静态线 getBoardPointFromEvent 同款取点：触摸事件取 changedTouches / touches 首点
      const point =
        "changedTouches" in e ? e.changedTouches[0] : e instanceof TouchEvent ? e.touches[0] : e;
      if (!point) return;
      const displaySize = getDisplaySize(canvas);
      const scaleX = displaySize / rect.width;
      const scaleY = displaySize / rect.height;

      const x = (point.clientX - rect.left) * scaleX;
      const y = (point.clientY - rect.top) * scaleY;
      const cellSize = displaySize / (BOARD_SIZE + 1);
      const col = Math.round(x / cellSize - 1);
      const row = Math.round(y / cellSize - 1);
      place(row, col);
    };

    const onClick = (e: MouseEvent) => {
      handleBoardEvent(e);
    };
    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      handleBoardEvent(e);
    };
    canvas.addEventListener("click", onClick);
    canvas.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => {
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("touchstart", onTouchStart);
    };
  }, [place]);

  /* 按钮禁用条件与静态线 updateUI 一致 */
  const undoDisabled = state.loading || state.status !== "gaming" || state.history.length < 2;
  const resignDisabled = state.loading || state.status !== "gaming";
  const hintDisabled = state.loading || state.status !== "gaming" || state.hints <= 0;

  return (
    <GameShell title="五子棋 - 游戏平台">
      <style>{GOMOKU_STYLES}</style>
      <div className="gm-root">
        <div className="gm-container">
          <header className="gm-page-header">
            <div>
              <p className="gm-eyebrow">智能对局</p>
              <h1>五子棋</h1>
            </div>
            <div className="gm-game-info">
              <div className="gm-info-card">
                <span className="gm-info-label">当前状态</span>
                <span aria-live="polite" className="gm-info-value">
                  {state.statusText}
                </span>
              </div>
              <div className="gm-info-card">
                <span className="gm-info-label">步数</span>
                <span className="gm-info-value">{state.history.length}</span>
              </div>
              <div className="gm-info-card">
                <span className="gm-info-label">战绩</span>
                <span className="gm-info-value">
                  {stats.wins}胜 {stats.losses}负
                </span>
              </div>
            </div>
          </header>

          <main className="gm-layout">
            <section className="gm-board-panel">
              <div className="gm-board-header">
                <h2>棋盘</h2>
                <p>轻触棋盘即可落子，支持移动端操作。</p>
              </div>
              <div className="gm-board-stage">
                <canvas ref={canvasRef} className="gm-board-canvas" />
                {state.loading && <div className="gm-loading">AI 思考中...</div>}
              </div>
            </section>

            <aside className="gm-control-panel">
              <section className="gm-panel-card">
                <h2>对局操作</h2>
                <div className="gm-actions">
                  <button type="button" className="gm-start" onClick={startGame} disabled={state.loading}>
                    开始
                  </button>
                  <button type="button" className="gm-undo" onClick={undoMove} disabled={undoDisabled}>
                    悔棋
                  </button>
                  <button type="button" className="gm-resign" onClick={resign} disabled={resignDisabled}>
                    认输
                  </button>
                  <button type="button" className="gm-hint" onClick={showHint} disabled={hintDisabled}>
                    提示 ({state.hints})
                  </button>
                </div>
              </section>

              <section className="gm-panel-card">
                <h2>对局设置</h2>
                <div className="gm-settings">
                  <div className="gm-setting-row">
                    <label htmlFor="gm-ai-first">电脑先手</label>
                    <div className="gm-toggle">
                      <input
                        type="checkbox"
                        id="gm-ai-first"
                        checked={settings.aiFirst}
                        onChange={(e) => updateSettings({ aiFirst: e.target.checked })}
                      />
                      <span className="gm-toggle-slider"></span>
                    </div>
                  </div>
                  <div className="gm-setting-row">
                    <label htmlFor="gm-difficulty">难度</label>
                    <select
                      id="gm-difficulty"
                      value={String(settings.depth)}
                      onChange={(e) => {
                        const parsed = parseInt(e.target.value, 10);
                        if (!isNaN(parsed)) {
                          updateSettings({ depth: parsed });
                        }
                      }}
                    >
                      <option value="2">入门 (2 层)</option>
                      <option value="4">简单 (4 层)</option>
                      <option value="6">标准 (6 层)</option>
                      <option value="8">困难 (8 层)</option>
                    </select>
                  </div>
                  <div className="gm-setting-row">
                    <label htmlFor="gm-theme">棋盘主题</label>
                    <select
                      id="gm-theme"
                      value={settings.theme}
                      onChange={(e) => updateSettings({ theme: e.target.value as ThemeKey })}
                    >
                      <option value="classic">经典</option>
                      <option value="wood">木纹</option>
                      <option value="modern">现代</option>
                    </select>
                  </div>
                  <div className="gm-setting-row">
                    <label htmlFor="gm-forbidden-toggle">禁手规则</label>
                    <div className="gm-toggle">
                      <input
                        type="checkbox"
                        id="gm-forbidden-toggle"
                        checked={settings.forbiddenMoves}
                        onChange={(e) => updateSettings({ forbiddenMoves: e.target.checked })}
                      />
                      <span className="gm-toggle-slider"></span>
                    </div>
                  </div>
                </div>
              </section>
            </aside>
          </main>
        </div>

        {/* 结算弹窗（文案在弹出时定格，与静态线 showResult 一致） */}
        {state.resultOpen && (
          <div className="gm-result-modal">
            <div className="gm-modal-content">
              <h2>{state.resultMessage}</h2>
              <p>{state.resultSteps}</p>
              <div className="gm-modal-buttons">
                <button type="button" className="gm-play-again" onClick={playAgain}>
                  再来一局
                </button>
                <button type="button" className="gm-close-modal" onClick={closeModal}>
                  关闭
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
