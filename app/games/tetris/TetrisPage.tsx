/*
 * 俄罗斯方块（React 线重写）：玩法与视觉对齐静态线 src/tetris/（T069 拍板的掌机外壳观感）。
 * canvas 命令式渲染棋盘/暂存/预告三块画布：React 管状态与 UI 壳，绘制循环直读引擎 ref。
 * 页面专属样式自静态线 style.css 与 mobile-gate.css 逐值移植到页内 <style>
 * （id 与通用词类名统一加 tt- 前缀防全局冲突；React 条件渲染替代 .hidden / .is-dismissed）。
 * 输入：键盘（方向/旋转/软硬降/暂存/暂停/重玩/音效）+ 触屏手柄（按住连发）+ 浮层点击。
 */
import { useEffect, useRef, useState } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { TETRIS_CLEAR_TIME, TETRIS_COLS, TETRIS_HIDDEN, TETRIS_ROTATIONS, TETRIS_ROWS, type PieceType } from "./logic";
import { useTetris, type PadAction } from "./useTetris";

/* 复古掌机 LCD 墨绿：棋盘与暂存/预告小窗的单色方块（对齐静态版 TETRIS_LCD_INK） */
const TETRIS_LCD_INK = "#39482e";
const CELL = 30; // 棋盘逻辑格边长（画布 300×600，CSS 缩放到 356px 显示）

/* 数码管数值：前导空白位透出底下的幽灵 8（\u2007 等宽空格） */
function padDigits(value: number, width: number): string {
  return String(value).padStart(width, "\u2007");
}

/* 复古掌机画法：方块 = 外描边方框 + 中心实心小方块（「回」字格） */
function drawCell(ctx: CanvasRenderingContext2D, px: number, py: number, size: number, alpha = 1, ink = TETRIS_LCD_INK) {
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(2, size * 0.11);
  ctx.strokeRect(px + 1.5, py + 1.5, size - 3, size - 3);
  const inner = Math.max(3, size * 0.34);
  ctx.fillStyle = ink;
  ctx.fillRect(px + (size - inner) / 2, py + (size - inner) / 2, inner, inner);
  ctx.globalAlpha = 1;
}

/* 暂存/预告小窗画法：按出生态居中绘制，32px 与状态列幽灵格同尺寸对齐 */
function drawMini(ctx: CanvasRenderingContext2D, type: PieceType, cx: number, cy: number) {
  const cells = TETRIS_ROTATIONS[type][0];
  const size = 32;
  const xs = cells.map((c) => c[0]);
  const ys = cells.map((c) => c[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const w = (maxX - minX + 1) * size;
  const h = (maxY - minY + 1) * size;
  for (const [x, y] of cells) {
    drawCell(ctx, cx - w / 2 + (x - minX) * size, cy - h / 2 + (y - minY) * size, size);
  }
}

/* 画布高分屏适配：逻辑坐标固定，物理像素乘 dpr */
function setupCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, w: number, h: number) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* 触屏手柄按钮的指针事件组：preventDefault 防焦点滚动，contextmenu 防长按菜单 */
function padButtonProps(act: PadAction, padDown: (act: PadAction) => void, padUp: (act: PadAction) => void) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      padDown(act);
    },
    onPointerUp: () => padUp(act),
    onPointerCancel: () => padUp(act),
    onPointerLeave: () => padUp(act),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

/*
 * 页面专属样式：逐值移植静态线 style.css 与 mobile-gate.css。
 * 命名调整：body/:root → .tt-root；#board-canvas → .tt-board；其余 id/通用词类名 → .tt-<语义> 类；
 * .hidden 与 .is-dismissed 显隐改为 React 条件渲染，不再保留对应规则。
 */
const TETRIS_STYLES = `
.tt-root {
  --page-bg: #009688;
  --console-body: #f0cc19;
  --console-edge: #262004;
  --bezel-black: #1a1c12;
  --lcd-bg: #9ead86;
  --lcd-ink: #1e2418;
  --lcd-ghost: #8f9d77;
  --pad-blue: #5a65f1;
  --pad-blue-hi: #7780f3;
  --pad-blue-lo: #5862ec;
  --key-green: #2dc421;
  --key-red: #dd1a1a;
  /* 回字格纹理：格外框描边 + 中心实心小方块，棋盘与 LCD 共用母题 */
  --cell-texture: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Crect x='2' y='2' width='26' height='26' fill='none' stroke='%23879372' stroke-width='4'/%3E%3Crect x='10' y='10' width='10' height='10' fill='%238A9775'/%3E%3C/svg%3E");
  /* 对齐掌机原版：整页青绿底（替代静态线 body 背景） */
  min-height: 100dvh;
  background: var(--page-bg);
  color: var(--lcd-ink);
}

.tt-shell {
  max-width: 1000px;
  margin: 0 auto;
  padding: max(20px, calc(env(safe-area-inset-top) + 20px)) 16px 40px;
}

/* ===== 机身 ===== */

.tt-console {
  position: relative;
  background: var(--console-body);
  border-radius: 24px;
  padding: 22px 58px 32px;
  /* 浅金高光斜面 + 底部暗边，复刻掌机塑料外壳光影（无深色描边） */
  box-shadow:
    inset 0 0 0 3px rgba(255, 255, 255, 0.32),
    inset 0 -6px 0 rgba(0, 0, 0, 0.08),
    0 16px 36px rgba(0, 0, 0, 0.3);
}

/* ===== 屏幕总成（装饰列 + 标题带 + 黑框屏） ===== */

.tt-screen-zone {
  position: relative;
}

/* 机身两侧的方块形状装饰列（回字格簇） */
.tt-deco-col {
  position: absolute;
  top: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 26px;
}

.tt-deco-col svg {
  width: 56px;
  overflow: visible;
}

.tt-deco-col rect {
  fill: none;
  stroke: var(--console-edge);
  stroke-width: 0.2;
}

.tt-deco-col rect.core {
  fill: var(--console-edge);
  stroke: none;
}

.tt-deco-left { left: -44px; }

.tt-deco-right { right: -44px; }

/* 顶部标题带：粗黑条 + 四黑点 + 居中黑字；负 margin 让粗条与屏框顶边融合 */
.tt-console-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin: 0 6px -12px;
  padding: 0 14px;
  position: relative;
  z-index: 1;
}

.tt-top-bar {
  width: 76px;
  height: 15px;
  background: var(--console-edge);
  border-radius: 2px;
}

.tt-title-dots {
  display: flex;
  gap: 14px;
}

.tt-title-dots i {
  width: 14px;
  height: 14px;
  background: var(--console-edge);
}

.tt-console-top h1 {
  /* 机身黄底遮挡穿过的框顶线，形成旧版「标题区间断线」效果 */
  margin: 0;
  padding: 0 14px 4px;
  background: var(--console-body);
  position: relative;
  z-index: 2;
  font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif;
  font-size: 40px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: #111;
  white-space: nowrap;
}

/* 黑框屏：黑边框 + 内黄圈 + LCD */
.tt-console-screen {
  background: var(--console-body);
  border: 8px solid var(--bezel-black);
  border-radius: 14px;
  padding: 30px 44px;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.18);
}

.tt-screen-body {
  display: flex;
  gap: 10px;
  background: var(--lcd-bg);
  border-radius: 4px;
  padding: 8px;
  /* LCD 凹槽：上内侧暗金阴影 + 下内侧亮金线 + 外缘发丝线 */
  box-shadow:
    inset 0 10px 12px -6px rgba(152, 127, 15, 0.5),
    inset 0 -7px 10px -6px rgba(250, 227, 108, 0.9),
    inset 0 0 0 1px rgba(30, 36, 24, 0.5);
}

/* ===== 棋盘（自带黑边框 + 回字格空格纹理） ===== */

.tt-board-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.tt-board {
  display: block;
  width: 356px;
  height: auto;
  aspect-ratio: 1 / 2;
  border: 3px solid var(--console-edge);
  border-radius: 2px;
  background-image: var(--cell-texture);
  background-size: 35.6px 35.6px;
}

/* ===== LCD 状态列 ===== */

.tt-lcd-col {
  flex: 0 0 218px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 6px 2px 2px 16px;
  color: var(--lcd-ink);
}

.tt-lcd-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  font-size: 16px;
  font-weight: 700;
}

/* 数据行之间的呼吸间距（对齐旧版疏密节奏） */
.tt-lcd-row:not(.tt-lcd-center):not(.tt-lcd-foot) {
  margin-bottom: 14px;
}

/* 数码管数值：底层幽灵 8（低对比常亮段码），实际数字右对齐叠在其上 */
.tt-lcd-num {
  position: relative;
  min-width: 128px;
  text-align: right;
  font-family: Consolas, "Courier New", ui-monospace, monospace;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 4px;
  font-variant-numeric: tabular-nums;
  white-space: pre;
}

.tt-lcd-num::before {
  content: attr(data-ghost);
  position: absolute;
  right: 0;
  top: 0;
  color: var(--lcd-ghost);
  opacity: 0.5;
  letter-spacing: 4px;
}

.tt-lcd-row.tt-lcd-center {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.tt-lcd-col canvas {
  display: block;
  width: 128px;
  height: 128px;
  border: 2px solid #879372;
  border-radius: 3px;
  background-color: var(--lcd-bg);
  background-image: var(--cell-texture);
  background-size: 32px 32px; /* 与 drawMini 的 32px 块格同尺寸对齐 */
}

/* LCD 底部：静音 / 暂停图标 + 实时时钟 */
.tt-lcd-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.tt-lcd-icon {
  width: 24px;
  height: 20px;
  fill: var(--lcd-ghost);
  opacity: 0.75;
}

.tt-lcd-icon .icon-x {
  fill: none;
  stroke: var(--lcd-ghost);
  stroke-width: 2;
}

/* 状态点亮：图标转实色 */
.tt-lcd-icon.tt-is-on {
  fill: var(--lcd-ink);
  opacity: 1;
}

.tt-lcd-music.tt-is-on .icon-x {
  display: none;
}

.tt-lcd-music.tt-is-on path:first-child {
  fill: none;
  stroke: var(--lcd-ink);
  stroke-width: 1.6;
}

.tt-lcd-clock {
  margin-left: auto;
  font-family: Consolas, "Courier New", ui-monospace, monospace;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 3px;
  font-variant-numeric: tabular-nums;
}

/* ===== 开始 / 暂停浮层（透明，透出棋盘回字纹理） ===== */

.tt-board-overlay {
  position: absolute;
  inset: 0;
  border-radius: 2px;
  color: #0c0f08;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
  padding: 16px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

/* 非菜单态（暂停/结束）不展示恐龙与 TETRIS 副标题 */
.tt-board-overlay:not(.tt-is-menu) .tt-pixel-dino,
.tt-board-overlay:not(.tt-is-menu) .tt-overlay-sub {
  display: none;
}

.tt-pixel-dino {
  width: 134px;
  margin-bottom: 6px;
  fill: #000;
  shape-rendering: crispEdges;
}

.tt-board-overlay h2 {
  margin: 0;
  font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0.3em;
  text-indent: 0.3em;
  color: #000;
}

.tt-overlay-sub {
  margin: 0;
  font-family: "Segoe UI", system-ui, sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.55em;
  text-indent: 0.55em;
  color: #000;
}

.tt-board-overlay p:not(.tt-overlay-sub) {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: rgba(30, 36, 24, 0.75);
  line-height: 1.6;
}

.tt-board-overlay p:not(.tt-overlay-sub):empty {
  display: none;
}

/* 开始按钮：触屏设备才显示（桌面按任意键开局），LCD 风格避免突兀 */
.tt-overlay-btn {
  display: none;
  margin-top: 8px;
  padding: 9px 26px;
  border: 2px solid #1e2418;
  border-radius: 6px;
  background: rgba(158, 173, 134, 0.6);
  color: #0c0f08;
  font-size: 14px;
  font-weight: 800;
  font-family: inherit;
  letter-spacing: 2px;
  cursor: pointer;
}

/* ===== 屏幕下方按键区：左列实体小键 + 掉落大钮；右列旋转 + 十字钮 ===== */

.tt-console-bottom {
  margin-top: 14px;
}

.tt-bottom-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.tt-mini-keys {
  display: flex;
  justify-content: center;
  gap: 44px;
}

.tt-mini-key {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 17px;
  font-weight: 700;
  color: var(--console-edge);
  font-family: inherit;
  cursor: pointer;
}

/* 光滑 3D 实体球：细深描边 + 左上高光 → 主色 → 底部暗边 */
.tt-ball {
  width: 66px;
  height: 66px;
  border-radius: 50%;
  border: 2px solid rgba(20, 30, 8, 0.55);
  background: radial-gradient(circle at 32% 28%, #4fd944 0%, var(--key-green) 48%, #1e9c18 100%);
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.25);
  transition: transform 80ms, box-shadow 80ms;
}

.tt-ball-red {
  background: radial-gradient(circle at 32% 28%, #ef4b4b 0%, var(--key-red) 48%, #b01010 100%);
}

.tt-mini-key:active .tt-ball {
  transform: translateY(3px);
  box-shadow: 0 0 0 rgba(0, 0, 0, 0.25);
}

/* ===== 手柄：掉落大蓝球（左）+ 旋转与十字蓝球（右） ===== */

.tt-touch-pad {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  width: 100%;
  padding: 0 7%;
}

.tt-drop-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
}

.tt-pad-ball {
  border: 2px solid rgba(15, 20, 60, 0.55);
  border-radius: 50%;
  background: radial-gradient(circle at 32% 28%, var(--pad-blue-hi) 0%, var(--pad-blue) 50%, var(--pad-blue-lo) 100%);
  box-shadow: 0 5px 0 rgba(30, 36, 130, 0.55), 0 10px 18px rgba(0, 0, 0, 0.22);
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 80ms, box-shadow 80ms;
}

.tt-pad-ball:active {
  transform: translateY(4px);
  box-shadow: 0 1px 0 rgba(30, 36, 130, 0.55);
}

.tt-pad-drop {
  width: 220px;
  height: 220px;
}

.tt-pad-cross {
  width: 122px;
  height: 122px;
}

.tt-pad-label {
  font-size: 18px;
  font-weight: 700;
  color: var(--console-edge);
  white-space: nowrap;
}

.tt-cross-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.tt-rotate-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tt-cross-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.tt-cross-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.tt-cross-down {
  align-self: center;
}

/* 十字中央：四个独立黑色小三角呈菱形排布 */
.tt-cross-center {
  position: relative;
  width: 122px;
  height: 122px;
  margin-top: 2px;
}

.tt-tri {
  position: absolute;
  width: 0;
  height: 0;
  border: 12px solid transparent;
}

.tt-tri-up {
  left: 50%;
  top: 0;
  transform: translateX(-50%);
  border-bottom: 18px solid var(--console-edge);
  border-top: 0;
}

.tt-tri-down {
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  border-top: 18px solid var(--console-edge);
  border-bottom: 0;
}

.tt-tri-left {
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  border-right: 18px solid var(--console-edge);
  border-left: 0;
}

.tt-tri-right {
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  border-left: 18px solid var(--console-edge);
  border-right: 0;
}

.tt-hint {
  margin: 16px 0 0;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
}

/* ===== 触屏设备：显示开始按钮 ===== */

@media (hover: none) and (pointer: coarse) {
  .tt-overlay-btn {
    display: inline-block;
  }
}

/* ===== 手机端：整机收紧 + 按键缩放 ===== */

@media (hover: none) and (pointer: coarse) {
  .tt-root {
    overflow-x: hidden; /* 防御：装饰列等绝对定位元素撑出横向滚动 */
  }

  .tt-shell {
    padding: max(10px, calc(env(safe-area-inset-top) + 10px)) 6px 20px;
  }

  .tt-console {
    padding: 10px 26px 16px;
    border-radius: 16px;
  }

  .tt-deco-col {
    top: 64px;
    gap: 10px;
  }

  .tt-deco-col svg {
    width: 22px;
  }

  .tt-deco-left { left: 2px; }

  .tt-deco-right { right: 2px; }

  .tt-console-top {
    gap: 8px;
    margin: 0 0 -8px;
    padding: 0 6px;
  }

  .tt-top-bar {
    width: 30px;
    height: 7px;
  }

  .tt-title-dots {
    gap: 6px;
  }

  .tt-title-dots i {
    width: 6px;
    height: 6px;
  }

  .tt-console-top h1 {
    font-size: 17px;
  }

  .tt-console-screen {
    border-width: 4px;
    padding: 8px;
    border-radius: 9px;
  }

  .tt-screen-body {
    gap: 6px;
    padding: 5px;
  }

  .tt-lcd-col {
    flex-basis: 86px;
    gap: 5px;
    padding-left: 7px;
  }

  .tt-lcd-row {
    font-size: 10px;
    gap: 3px;
  }

  .tt-lcd-row span {
    white-space: nowrap;
  }

  .tt-lcd-num {
    min-width: 46px;
    font-size: 12px;
    letter-spacing: 1px;
  }

  .tt-lcd-num::before {
    letter-spacing: 1px;
  }

  .tt-lcd-col canvas {
    width: 56px;
    height: 56px;
    background-size: 14px 14px;
  }

  .tt-lcd-icon {
    width: 13px;
    height: 11px;
  }

  .tt-lcd-clock {
    font-size: 12px;
    letter-spacing: 1px;
  }

  .tt-pixel-dino {
    width: 76px;
  }

  .tt-board-overlay h2 {
    font-size: 19px;
  }

  .tt-overlay-sub {
    font-size: 12px;
  }

  /* 棋盘按一屏高度收缩：整机 + 手柄正好一屏放下 */
  .tt-board {
    width: max(
      140px,
      min(300px, calc(100vw - 136px), calc((100vh - 474px) / 2))
    );
  }

  @supports (height: 100dvh) {
    .tt-board {
      width: max(
        140px,
        min(300px, calc(100vw - 136px), calc((100dvh - 474px) / 2))
      );
    }
  }

  .tt-console-bottom {
    margin-top: 8px;
  }

  .tt-bottom-left {
    gap: 8px;
  }

  .tt-mini-keys {
    gap: 14px;
  }

  .tt-mini-key {
    font-size: 10px;
    gap: 3px;
  }

  .tt-ball {
    width: 30px;
    height: 30px;
  }

  .tt-touch-pad {
    padding: 0 2px;
    position: sticky;
    bottom: calc(env(safe-area-inset-bottom) + 4px);
  }

  .tt-drop-group {
    gap: 4px;
  }

  .tt-pad-drop {
    width: 92px;
    height: 92px;
  }

  .tt-pad-cross {
    width: 58px;
    height: 58px;
  }

  .tt-pad-label {
    font-size: 10px;
  }

  .tt-cross-center {
    width: 58px;
    height: 58px;
  }

  .tt-tri {
    border-width: 5px solid transparent;
  }

  .tt-tri-up {
    border-bottom-width: 8px;
  }

  .tt-tri-down {
    border-top-width: 8px;
  }

  .tt-tri-left {
    border-right-width: 8px;
  }

  .tt-tri-right {
    border-left-width: 8px;
  }

  .tt-hint {
    display: none;
  }
}

/* ===== 移动端桌面闸门（移植静态线 mobile-gate.css）：窄视口提示电脑端体验 ===== */

.tt-mobile-gate {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 10000;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.82);
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

/* 手机端布局视口被固定为 640px，此断点恒命中 */
@media (max-width: 640px) {
  .tt-mobile-gate {
    display: flex;
  }
}

.tt-mobile-gate-card {
  max-width: 340px;
  padding: 28px 24px;
  border-radius: 16px;
  background: #fff;
  text-align: center;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
}

.tt-mobile-gate-emoji {
  font-size: 40px;
  line-height: 1;
}

.tt-mobile-gate-tag {
  margin: 12px 0 0;
  color: #b45309;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.tt-mobile-gate-card h3 {
  margin: 6px 0 0;
  color: #111827;
  font-size: 20px;
}

.tt-mobile-gate-desc {
  margin: 10px 0 0;
  color: #4b5563;
  font-size: 14px;
  line-height: 1.6;
}

.tt-mobile-gate-actions {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tt-mobile-gate-primary,
.tt-mobile-gate-continue {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.tt-mobile-gate-primary {
  border: 0;
  background: #2957c8;
  color: #fff;
}

.tt-mobile-gate-continue {
  border: 1px solid #d7dee9;
  background: #f3f4f6;
  color: #374151;
  font-family: inherit;
}
`;

/* 移动端闸门 sessionStorage 键：与静态线逐字一致，本次会话内点「仍要继续」后不再弹 */
const GATE_KEY = "app_tetris_mobile_gate_dismissed";

/* 机身两侧装饰列的 5 组方块形状 SVG（复刻掌机黄边装饰，纯装饰 aria-hidden） */
const DECO_LEFT_SHAPES = ["-0.2 -0.2 3.4 2.4", "-0.2 -0.2 2.4 2.4", "-0.2 -0.2 2.4 3.4", "-0.2 -0.2 3.4 2.4", "-0.2 -0.2 2.4 2.4"];
const DECO_RIGHT_SHAPES = ["-0.2 -0.2 2.4 3.4", "-0.2 -0.2 3.4 2.4", "-0.2 -0.2 2.4 2.4", "-0.2 -0.2 3.4 2.4", "-0.2 -0.2 3.4 2.4"];
/* 每组形状的回字格坐标（x y 宽 高；class="core" 的格子中心实心） */
const DECO_CELLS: string[][] = [
  // 左列 1：横 4 块阶梯
  ["0,0", "0.3,0.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "2,1", "2.3,1.3,0.4,0.4,core"],
  // 左列 2：田字
  ["0,0", "0.3,0.3,0.4,0.4,core", "0,1", "0.3,1.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core"],
  // 左列 3：竖 L
  ["0,0", "0.3,0.3,0.4,0.4,core", "0,1", "0.3,1.3,0.4,0.4,core", "0,2", "0.3,2.3,0.4,0.4,core", "1,2", "1.3,2.3,0.4,0.4,core"],
  // 左列 4：S 形
  ["0,1", "0.3,1.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "2,1", "2.3,1.3,0.4,0.4,core"],
  // 左列 5：田字
  ["0,0", "0.3,0.3,0.4,0.4,core", "0,1", "0.3,1.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core"],
  // 右列 1：J 形
  ["1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "1,2", "1.3,2.3,0.4,0.4,core", "0,2", "0.3,2.3,0.4,0.4,core"],
  // 右列 2：横 3 块
  ["0,0", "0.3,0.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "2,0", "2.3,0.3,0.4,0.4,core"],
  // 右列 3：田字
  ["0,0", "0.3,0.3,0.4,0.4,core", "0,1", "0.3,1.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core"],
  // 右列 4：竖 3 块
  ["1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "0,1", "0.3,1.3,0.4,0.4,core", "2,1", "2.3,1.3,0.4,0.4,core"],
  // 右列 5：横 3 块
  ["0,0", "0.3,0.3,0.4,0.4,core", "1,0", "1.3,0.3,0.4,0.4,core", "1,1", "1.3,1.3,0.4,0.4,core", "2,1", "2.3,1.3,0.4,0.4,core"],
];

function DecoCol({ side }: { side: "left" | "right" }) {
  const shapes = side === "left" ? DECO_LEFT_SHAPES : DECO_RIGHT_SHAPES;
  return (
    <div className={cn("tt-deco-col", side === "left" ? "tt-deco-left" : "tt-deco-right")} aria-hidden="true">
      {shapes.map((viewBox, index) => (
        <svg key={viewBox + String(index)} viewBox={viewBox}>
          {DECO_CELLS[(side === "left" ? 0 : 5) + index].map((cell) => {
            const [x, y, w = "1", h = "1", extra = ""] = cell.split(",");
            return <rect key={cell} x={x} y={y} width={w} height={h} className={extra || undefined} />;
          })}
        </svg>
      ))}
    </div>
  );
}

export default function TetrisPage() {
  const { hud, gameRef, demoRef, startGame, togglePause, toggleMusic, pressHold, padDown, padUp } = useTetris();
  const boardRef = useRef<HTMLCanvasElement>(null);
  const holdRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);

  /* 移动端闸门：读 sessionStorage 决定是否弹出（初始关闭防闪现，挂载后按存储回放） */
  const [gateDismissed, setGateDismissed] = useState(true);
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(GATE_KEY) !== "1") setGateDismissed(false);
    } catch {
      /* 存储不可用（隐私模式等）时每次进页都提示 */
    }
  }, []);
  const dismissGate = () => {
    setGateDismissed(true);
    try {
      window.sessionStorage.setItem(GATE_KEY, "1");
    } catch {
      /* 存储不可用时仅本次生效 */
    }
  };

  /* LCD 时钟：掌机屏幕右下角显示实时时间（卸载时清理定时器） */
  const [clock, setClock] = useState("00:00");
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* 绘制循环：每帧按引擎最新状态重绘三块画布（React 状态不参与逐帧渲染） */
  useEffect(() => {
    const boardCanvas = boardRef.current;
    const holdCanvas = holdRef.current;
    const nextCanvas = nextRef.current;
    const bctx = boardCanvas?.getContext("2d");
    const hctx = holdCanvas?.getContext("2d");
    const nctx = nextCanvas?.getContext("2d");
    if (!bctx || !hctx || !nctx || !boardCanvas || !holdCanvas || !nextCanvas) return;
    setupCanvas(boardCanvas, bctx, TETRIS_COLS * CELL, TETRIS_ROWS * CELL);
    setupCanvas(holdCanvas, hctx, 128, 128);
    setupCanvas(nextCanvas, nctx, 128, 128);

    let frameId = 0;
    const render = () => {
      frameId = requestAnimationFrame(render);
      const W = TETRIS_COLS * CELL;
      const H = TETRIS_ROWS * CELL;
      bctx.clearRect(0, 0, W, H);
      // 空格网格由 CSS 回字纹理背景提供，画布不再重复绘制网格线
      const game = gameRef.current;
      if (!game) {
        // 菜单状态：棋盘留空，仅用演示实例展示预告队列
        hctx.clearRect(0, 0, 128, 128);
        nctx.clearRect(0, 0, 128, 128);
        const demo = demoRef.current;
        if (demo && demo.core.queue[0]) drawMini(nctx, demo.core.queue[0], 64, 64);
        return;
      }
      const { core } = game;

      // 已固定的方块（跳过隐藏行）
      for (let y = TETRIS_HIDDEN; y < TETRIS_ROWS + TETRIS_HIDDEN; y++) {
        for (let x = 0; x < TETRIS_COLS; x++) {
          const type = core.board[y][x];
          if (type) drawCell(bctx, x * CELL, (y - TETRIS_HIDDEN) * CELL, CELL);
        }
      }

      // 消行闪烁
      if (core.clearingRows) {
        const k = 1 - core.clearingT / TETRIS_CLEAR_TIME;
        bctx.globalAlpha = 0.85 * k;
        bctx.fillStyle = "#ffffff";
        for (const y of core.clearingRows) {
          if (y >= TETRIS_HIDDEN) bctx.fillRect(0, (y - TETRIS_HIDDEN) * CELL, W, CELL);
        }
        bctx.globalAlpha = 1;
      }

      const a = core.active;
      if (a && !core.over) {
        // 落点投影
        const gy = game.ghostY();
        for (const [cx, cy] of TETRIS_ROTATIONS[a.type][a.rot]) {
          const y = gy + cy;
          if (y >= TETRIS_HIDDEN) drawCell(bctx, (a.x + cx) * CELL, (y - TETRIS_HIDDEN) * CELL, CELL, 0.22);
        }
        // 当前方块
        for (const [cx, cy] of TETRIS_ROTATIONS[a.type][a.rot]) {
          const y = a.y + cy;
          if (y >= TETRIS_HIDDEN) drawCell(bctx, (a.x + cx) * CELL, (y - TETRIS_HIDDEN) * CELL, CELL);
        }
      }

      // 暂存区（本块已用时加蒙层）
      hctx.clearRect(0, 0, 128, 128);
      if (core.hold) drawMini(hctx, core.hold, 64, 64);
      if (!core.canHold) {
        hctx.globalAlpha = 0.35;
        hctx.fillStyle = "rgba(47, 61, 38, 0.9)";
        hctx.fillRect(0, 0, 128, 128);
        hctx.globalAlpha = 1;
      }

      // 预告区（掌机版只展示下一个）
      nctx.clearRect(0, 0, 128, 128);
      if (core.queue[0]) drawMini(nctx, core.queue[0], 64, 64);
    };
    frameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frameId);
  }, [gameRef, demoRef]);

  const overlay = hud.overlay;

  return (
    <GameShell title="俄罗斯方块 - 游戏平台">
      <style>{TETRIS_STYLES}</style>
      <div className="tt-root">
        <main className="tt-shell" aria-label="俄罗斯方块">
          <div className="tt-console">
            <div className="tt-screen-zone">
              {/* 机身左右两侧的方块形状装饰列（复刻掌机版黄边装饰） */}
              <DecoCol side="left" />
              <DecoCol side="right" />

              {/* 顶部标题带：粗黑条 + 四黑点 + 居中黑字标题（黄底） */}
              <header className="tt-console-top" aria-hidden="true">
                <span className="tt-top-bar"></span>
                <span className="tt-title-dots"><i></i><i></i><i></i><i></i></span>
                <h1>俄罗斯方块</h1>
                <span className="tt-title-dots"><i></i><i></i><i></i><i></i></span>
                <span className="tt-top-bar"></span>
              </header>

              <div className="tt-console-screen">
                <div className="tt-screen-body">
                  <div className="tt-board-wrap">
                    <canvas ref={boardRef} className="tt-board" aria-label="俄罗斯方块棋盘" />
                    {/* 浮层：菜单/暂停/结束显示（React 条件渲染替代静态线 .hidden 类） */}
                    {overlay && (
                      <div
                        className={cn("tt-board-overlay", overlay.isMenu && "tt-is-menu")}
                        onPointerDown={() => {
                          // 点浮层任意处：菜单/结束开局，暂停中继续（掌机版「按任意键开始」习惯）
                          if (hud.phase === "menu" || hud.phase === "over") startGame();
                          else if (hud.phase === "paused") togglePause();
                        }}
                      >
                        <svg className="tt-pixel-dino" viewBox="0 0 20 17" aria-hidden="true">
                          <path d="M10 0h10v1h-10z M9 1h11v1h-11z M9 2h2v1h-2z M12 2h8v1h-8z M9 3h11v1h-11z M9 4h7v1h-7z M9 5h9v1h-9z M9 6h6v1h-6z M9 7h7v1h-7z M0 8h2v1h-2z M9 8h6v1h-6z M0 9h3v1h-3z M8 9h8v1h-8z M0 10h4v1h-4z M7 10h9v1h-9z M16 10h1v1h-1z M0 11h5v1h-5z M6 11h10v1h-10z M16 11h2v1h-2z M0 12h16v1h-16z M1 13h15v1h-15z M8 14h3v1h-3z M12 14h3v1h-3z M8 15h3v1h-3z M12 15h3v1h-3z M8 16h4v1h-4z M12 16h4v1h-4z" />
                        </svg>
                        <h2>{overlay.title}</h2>
                        <p className="tt-overlay-sub" aria-hidden="true">TETRIS</p>
                        {/* 描述为空时直接不渲染：React 空串仍会产出文本节点，CSS :empty 会失效 */}
                        {overlay.desc !== "" && <p>{overlay.desc}</p>}
                        <button type="button" className="tt-overlay-btn">{overlay.btn}</button>
                      </div>
                    )}
                  </div>
                  <aside className="tt-lcd-col" aria-label="状态区">
                    <div className="tt-lcd-row"><span>最高分</span><b className="tt-lcd-num" data-ghost="888888">{padDigits(hud.best, 6)}</b></div>
                    <div className="tt-lcd-row"><span>分数</span><b className="tt-lcd-num" data-ghost="888888">{padDigits(hud.score, 6)}</b></div>
                    <div className="tt-lcd-row"><span>行数</span><b className="tt-lcd-num" data-ghost="888">{padDigits(hud.lines, 3)}</b></div>
                    <div className="tt-lcd-row"><span>级别</span><b className="tt-lcd-num" data-ghost="88">{padDigits(hud.level, 2)}</b></div>
                    <div className="tt-lcd-row tt-lcd-center"><span>暂存</span><canvas ref={holdRef} width={128} height={128} aria-label="暂存的方块" /></div>
                    <div className="tt-lcd-row tt-lcd-center"><span>下一个</span><canvas ref={nextRef} width={128} height={128} aria-label="接下来的方块" /></div>
                    <div className="tt-lcd-foot">
                      <svg className={cn("tt-lcd-icon tt-lcd-music", hud.musicOn && "tt-is-on")} viewBox="0 0 20 16" aria-hidden="true">
                        <path d="M2 5h4l5-4v14l-5-4H2z" />
                        <path className="icon-x" d="M14 5l5 6M19 5l-5 6" />
                      </svg>
                      <svg className={cn("tt-lcd-icon", hud.phase === "paused" && "tt-is-on")} viewBox="0 0 14 16" aria-hidden="true">
                        <rect x="1" y="1" width="4" height="14" />
                        <rect x="9" y="1" width="4" height="14" />
                      </svg>
                      <div className="tt-lcd-clock">{clock}</div>
                    </div>
                  </aside>
                </div>
              </div>
            </div>

            {/* 屏幕下方：左列 = 实体小键 + 掉落大钮；右列 = 旋转钮 + 十字方向钮（复刻掌机版手柄） */}
            <div className="tt-console-bottom">
              <div className="tt-bottom-left">
                <div className="tt-mini-keys">
                  {/* 实体键点击后 blur 归还焦点，避免空格键误触按钮 */}
                  <button
                    type="button"
                    className="tt-mini-key"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      togglePause();
                    }}
                  >
                    <span className="tt-ball" aria-hidden="true"></span>暂停(P)
                  </button>
                  <button
                    type="button"
                    className="tt-mini-key"
                    aria-pressed={hud.musicOn}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      toggleMusic();
                    }}
                  >
                    <span className="tt-ball" aria-hidden="true"></span>音效(S)
                  </button>
                  <button
                    type="button"
                    className="tt-mini-key"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      pressHold();
                    }}
                  >
                    <span className="tt-ball" aria-hidden="true"></span>暂存(C)
                  </button>
                  <button
                    type="button"
                    className="tt-mini-key"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      startGame();
                    }}
                  >
                    <span className="tt-ball tt-ball-red" aria-hidden="true"></span>重玩(R)
                  </button>
                </div>
                <section className="tt-touch-pad" aria-label="手柄按键">
                  <div className="tt-drop-group">
                    <button type="button" className="tt-pad-ball tt-pad-drop" aria-label="掉落，硬降到底" {...padButtonProps("hard", padDown, padUp)} />
                    <span className="tt-pad-label">掉落 (SPACE)</span>
                  </div>
                  <div className="tt-cross-group">
                    <div className="tt-rotate-row">
                      <button type="button" className="tt-pad-ball tt-pad-cross" aria-label="旋转" {...padButtonProps("rotate-cw", padDown, padUp)} />
                      <span className="tt-pad-label">旋转</span>
                    </div>
                    <div className="tt-cross-row">
                      <div className="tt-cross-cell">
                        <button type="button" className="tt-pad-ball tt-pad-cross" aria-label="左移" {...padButtonProps("left", padDown, padUp)} />
                        <span className="tt-pad-label">左移</span>
                      </div>
                      <div className="tt-cross-center" aria-hidden="true">
                        <i className="tt-tri tt-tri-up"></i><i className="tt-tri tt-tri-left"></i><i className="tt-tri tt-tri-right"></i><i className="tt-tri tt-tri-down"></i>
                      </div>
                      <div className="tt-cross-cell">
                        <button type="button" className="tt-pad-ball tt-pad-cross" aria-label="右移" {...padButtonProps("right", padDown, padUp)} />
                        <span className="tt-pad-label">右移</span>
                      </div>
                    </div>
                    <div className="tt-cross-cell tt-cross-down">
                      <button type="button" className="tt-pad-ball tt-pad-cross" aria-label="下移" {...padButtonProps("soft", padDown, padUp)} />
                      <span className="tt-pad-label">下移</span>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>

          <p className="tt-hint">← → 移动 · ↑/X 旋转 · Z 反旋 · ↓ 软降 · 空格硬降 · C 暂存 · P 暂停 · S 音效 · R 重玩</p>
        </main>

        {/* 移动端桌面闸门：窄视口提示电脑端体验（React 条件渲染替代静态线 .is-dismissed 类） */}
        {!gateDismissed && (
          <div className="tt-mobile-gate">
            <div className="tt-mobile-gate-card">
              <span className="tt-mobile-gate-emoji">🕹️</span>
              <p className="tt-mobile-gate-tag">复古掌机</p>
              <h3>键盘手感更佳</h3>
              <p className="tt-mobile-gate-desc">手机上可以畅玩：机身自带手柄按键，棋盘会自动缩放到一屏显示。电脑键盘操作更顺手。</p>
              <div className="tt-mobile-gate-actions">
                {/* 静态线回静态大厅（../../index.html）；React 线回 React 大厅根路径 */}
                <a className="tt-mobile-gate-primary" href={import.meta.env.BASE_URL}>返回选择游戏</a>
                <button type="button" className="tt-mobile-gate-continue" onClick={dismissGate}>用手机继续玩</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
