/*
 * 迷宫冒险（React 线重写）：玩法与视觉对齐静态线 src/maze/index.html。
 * 渲染分层：棋盘用双层 canvas——底层静态迷宫（石墙 / 羊皮纸路 / 琥珀足迹，仅棋盘或足迹变化时重绘），
 * 上层角色层（终点信标脉动、玩家提灯呼吸与 100ms 滑动、找到后的伙伴；rAF 只做装饰绘制）。
 * 相机跟随沿用静态线做法：容器 translate3d 取景 + CSS 过渡，核心逻辑不经 rAF 驱动。
 * 本游戏专属样式（探险手账主题、侧栏 HUD、弹窗、彩带、虚拟方向键）由页内 <style> 承载
 * （mz- 前缀隔离，不改共享样式；探险配色属游戏自身内容配色）。
 * 输入：方向键 / WASD 长按连走（hook 内 document 监听）、触屏虚拟方向键（仅粗指针设备显示）。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  formatDuration,
  keyOf,
  levelConfigOf,
  type Cell,
  type DifficultyId,
  type Direction,
  type LevelViewConfig,
} from "./logic";
import { useMaze } from "./useMaze";

/* ===== 视觉常量（取自静态线 CSS 变量与角色内联 SVG）===== */
const CELL_RADIUS = 4; // 静态线 .cell 圆角（≤720px 为 3px，差距 1px 不再分支，属有意简化）
const PLAYER_MOVE_MS = 100; // 角色滑动时长（静态线 #player transition 0.1s linear）
const BEACON_MS = 1600; // 信标脉动周期（静态线 beacon）
const LANTERN_MS = 2400; // 提灯呼吸周期（静态线 lantern）

/* ===== 页面专属样式：静态线 style 的逐值重写（mz- 前缀隔离）===== */
const MAZE_STYLES = `
.mz-page {
  --mz-page: #eff3f8;
  --mz-panel: #ffffff;
  --mz-panel-muted: #f6f8fb;
  --mz-stage: #f9fbff;
  --mz-border-strong: #b8c4d8;
  --mz-text: #172033;
  --mz-ink: #1d3157;
  --mz-muted: #5d6880;
  --mz-primary: #2957c8;
  --mz-primary-bright: #3f74ff;
  --mz-primary-soft: #e8efff;
  --mz-success: #2f9e44;
  --mz-success-soft: #eaf7ef;
  --mz-amber: #f59e0b;
  --mz-amber-deep: #d97706;
  --mz-amber-soft: #fff3d8;
  --mz-coral: #ff6f5b;
  --mz-coral-deep: #e8503c;
  --mz-shadow: 0 18px 40px rgba(31, 50, 81, 0.12);
  --mz-shadow-soft: 0 10px 24px rgba(31, 50, 81, 0.08);
  --mz-r-xl: 24px;
  --mz-r-lg: 16px;
  position: fixed;
  inset: 0;
  overflow: hidden;
  overscroll-behavior: none;
  touch-action: manipulation;
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: var(--mz-text);
  background:
    radial-gradient(1100px 560px at 88% -12%, rgba(255, 202, 120, 0.38), transparent 62%),
    radial-gradient(900px 520px at -8% 112%, rgba(41, 87, 200, 0.15), transparent 60%),
    linear-gradient(180deg, #f7f9fc 0%, var(--mz-page) 100%);
}

.mz-page button {
  font: inherit;
  border: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

/* 舞台：藏宝图坐标网格（经纬线 + 交点圆点）与暖色晨光 / 四角暗角 */
.mz-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--mz-stage);
}

.mz-stage::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(rgba(41, 87, 200, 0.1) 1.2px, transparent 1.2px),
    linear-gradient(rgba(151, 170, 205, 0.14) 1px, transparent 1px),
    linear-gradient(90deg, rgba(151, 170, 205, 0.14) 1px, transparent 1px);
  background-size: 36px 36px, 36px 36px, 36px 36px;
  background-position: 18px 18px, 0 0, 0 0;
}

.mz-stage::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(720px 460px at 78% 16%, rgba(255, 196, 110, 0.14), transparent 65%),
    radial-gradient(140% 120% at 50% 50%, transparent 60%, rgba(31, 50, 81, 0.08) 100%);
}

/* 迷宫平面：translate3d 取景 + CSS 过渡（对应静态线 #maze-container） */
.mz-plane {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: top left;
  transition: transform 0.12s linear;
  will-change: transform;
  contain: layout style paint;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  box-shadow: 0 18px 44px rgba(31, 50, 81, 0.16);
}

.mz-canvas-base,
.mz-canvas-actor {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
}

/* ===== 侧栏 HUD ===== */
.mz-sidebar {
  position: fixed;
  top: max(64px, calc(env(safe-area-inset-top) + 46px));
  left: max(18px, env(safe-area-inset-left));
  bottom: max(18px, env(safe-area-inset-bottom));
  /* 页内层级整体缩放：静态线侧栏 120 / 方向键 130 / 弹窗 200，而共享外壳返回按钮为 z-50，
     故压为 20 / 30 / 40，保持「弹窗 > 方向键 > 侧栏」相对关系且返回按钮仍在最上层（同静态线 9999） */
  z-index: 20;
  width: 318px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  pointer-events: auto;
}

.mz-hud {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 22px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(215, 222, 234, 0.9);
  border-radius: var(--mz-r-xl);
  box-shadow: var(--mz-shadow);
  backdrop-filter: blur(14px);
  animation: mzRise 0.5s ease backwards;
}

/* 卡片顶部的探险配色光带 */
.mz-hud::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--mz-amber), var(--mz-coral) 40%, var(--mz-primary-bright));
}

/* 地图水印 */
.mz-hud::after {
  content: "🗺️";
  position: absolute;
  right: -8px;
  bottom: -16px;
  font-size: 76px;
  line-height: 1;
  opacity: 0.07;
  transform: rotate(-12deg);
  pointer-events: none;
}

.mz-hud-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  align-self: flex-start;
}

.mz-stat-label,
.mz-difficulty-tag,
.mz-hint-title {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--mz-muted);
}

.mz-hud-copy h1 {
  margin: 10px 0 8px;
  font-size: clamp(24px, 2.4vw, 32px);
  line-height: 1.18;
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--mz-ink);
}

.mz-hud-copy h1 em {
  font-style: normal;
  background: linear-gradient(120deg, var(--mz-amber-deep), var(--mz-coral) 55%, var(--mz-primary-bright));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.mz-goal {
  margin: 0;
  padding-top: 10px;
  border-top: 1px dashed var(--mz-border-strong);
  font-size: 13px;
  line-height: 1.6;
  color: var(--mz-muted);
}

.mz-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

.mz-stat-card {
  min-height: 72px;
  padding: 12px 14px;
  border-radius: var(--mz-r-lg);
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(215, 222, 234, 0.9);
  box-shadow: var(--mz-shadow-soft);
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  animation: mzRise 0.5s ease backwards;
}

.mz-stat-card:nth-child(1) { animation-delay: 0.05s; }
.mz-stat-card:nth-child(2) { animation-delay: 0.08s; }
.mz-stat-card:nth-child(3) { animation-delay: 0.11s; }
.mz-stat-card:nth-child(4) { animation-delay: 0.14s; }
.mz-stat-card:nth-child(5) { animation-delay: 0.17s; }
.mz-stat-card:nth-child(6) { animation-delay: 0.2s; }

.mz-stat-card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.45);
}

.mz-stat-value {
  display: block;
  margin-top: 6px;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.25;
  color: var(--mz-ink);
  font-variant-numeric: tabular-nums;
  word-break: break-word;
}

.mz-control-hint {
  margin-top: auto;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px dashed var(--mz-border-strong);
  border-radius: var(--mz-r-lg);
  backdrop-filter: blur(10px);
  animation: mzRise 0.5s ease backwards 0.22s;
}

.mz-hint-title {
  margin-bottom: 8px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.mz-hint-keys {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mz-key-group {
  display: inline-flex;
  gap: 4px;
}

.mz-page kbd {
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  color: var(--mz-ink);
  background: #ffffff;
  border: 1px solid var(--mz-border-strong);
  border-bottom-width: 2px;
  border-radius: 6px;
  box-shadow: 0 1px 0 rgba(31, 50, 81, 0.08);
}

.mz-hint-sep {
  font-size: 11px;
  color: var(--mz-muted);
}

.mz-restart-btn {
  padding: 12px 16px;
  border-radius: var(--mz-r-lg);
  background: rgba(255, 255, 255, 0.85);
  border: 1px dashed var(--mz-border-strong);
  color: var(--mz-muted);
  font-size: 13px;
  font-weight: 700;
  backdrop-filter: blur(10px);
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
  animation: mzRise 0.5s ease backwards 0.2s;
}

.mz-restart-btn:hover {
  color: var(--mz-amber-deep);
  border-color: rgba(245, 158, 11, 0.55);
  background: #ffffff;
}

.mz-restart-btn.armed {
  color: #ffffff;
  background: linear-gradient(135deg, var(--mz-coral), var(--mz-coral-deep));
  border-color: transparent;
  box-shadow: 0 10px 22px rgba(232, 80, 60, 0.28);
}

.mz-restart-btn:focus-visible {
  outline: 3px solid rgba(41, 87, 200, 0.4);
  outline-offset: 2px;
}

/* ===== 触屏虚拟方向键：仅粗指针（触屏）设备显示，固定右下角 ===== */
.mz-dpad {
  position: fixed;
  right: calc(max(14px, env(safe-area-inset-right)) + 2px);
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 2px);
  z-index: 30;
  display: none;
  grid-template-columns: repeat(3, 54px);
  grid-template-rows: repeat(3, 54px);
  gap: 5px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.mz-dpad-btn[data-direction="up"] { grid-area: 1 / 2; }
.mz-dpad-btn[data-direction="left"] { grid-area: 2 / 1; }
.mz-dpad-btn[data-direction="right"] { grid-area: 2 / 3; }
.mz-dpad-btn[data-direction="down"] { grid-area: 3 / 2; }

.mz-dpad-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(184, 196, 216, 0.85);
  color: var(--mz-ink);
  font-size: 17px;
  line-height: 1;
  box-shadow: var(--mz-shadow-soft);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.mz-dpad-btn.pressed {
  background: rgba(41, 87, 200, 0.28);
  border-color: rgba(41, 87, 200, 0.5);
  color: var(--mz-primary);
}

@media (hover: none) and (pointer: coarse) {
  .mz-dpad { display: grid; }
}

/* ===== 选择页 / 结算弹窗 ===== */
.mz-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background:
    radial-gradient(900px 600px at 72% 18%, rgba(255, 193, 110, 0.16), transparent 60%),
    rgba(23, 32, 51, 0.42);
  backdrop-filter: blur(10px);
}

.mz-overlay-card {
  position: relative;
  overflow: hidden;
  width: min(100%, 1000px);
  padding: 34px 36px 32px;
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid rgba(215, 222, 234, 0.95);
  box-shadow: 0 30px 70px rgba(31, 50, 81, 0.24);
  animation: mzPop 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards;
}

.mz-overlay-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--mz-amber), var(--mz-coral) 40%, var(--mz-primary-bright));
}

.mz-difficulty-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.mz-overlay-card h2 {
  margin: 14px 0 10px;
  font-size: clamp(30px, 4vw, 44px);
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--mz-ink);
}

.mz-overlay-sub {
  margin: 0;
  max-width: 680px;
  color: var(--mz-muted);
  line-height: 1.7;
  font-size: 15px;
}

.mz-difficulty-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 26px;
}

.mz-difficulty-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 20px 20px 18px;
  text-align: left;
  color: var(--mz-text);
  border-radius: 20px;
  background: var(--mz-panel-muted);
  border: 1px solid rgba(215, 222, 234, 0.9);
  transition: transform 0.22s ease, border-color 0.22s ease, background-color 0.22s ease, box-shadow 0.22s ease;
}

/* 每档难度的大号水印徽记 */
.mz-difficulty-card::after {
  position: absolute;
  right: -10px;
  top: -14px;
  font-size: 88px;
  line-height: 1;
  opacity: 0.1;
  transform: rotate(12deg);
  pointer-events: none;
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.mz-difficulty-card[data-difficulty="easy"]::after { content: "🌿"; }
.mz-difficulty-card[data-difficulty="medium"]::after { content: "🧭"; }
.mz-difficulty-card[data-difficulty="hard"]::after { content: "🌋"; }

.mz-difficulty-card:hover {
  transform: translateY(-4px);
  background: #ffffff;
}

.mz-difficulty-card:hover::after {
  transform: rotate(4deg) scale(1.08);
  opacity: 0.16;
}

.mz-difficulty-card[data-difficulty="easy"]:hover {
  border-color: rgba(47, 158, 68, 0.4);
  box-shadow: 0 18px 34px rgba(47, 158, 68, 0.16);
}

.mz-difficulty-card[data-difficulty="medium"]:hover {
  border-color: rgba(245, 158, 11, 0.45);
  box-shadow: 0 18px 34px rgba(245, 158, 11, 0.18);
}

.mz-difficulty-card[data-difficulty="hard"]:hover {
  border-color: rgba(232, 80, 60, 0.4);
  box-shadow: 0 18px 34px rgba(232, 80, 60, 0.16);
}

.mz-difficulty-card:focus-visible,
.mz-primary-btn:focus-visible {
  outline: 3px solid rgba(41, 87, 200, 0.4);
  outline-offset: 2px;
}

.mz-difficulty-card h3 {
  margin: 6px 0 2px;
  font-size: 24px;
  font-weight: 800;
  color: var(--mz-ink);
}

.mz-difficulty-card p {
  margin: 0;
  color: var(--mz-muted);
  line-height: 1.65;
  font-size: 13.5px;
}

.mz-difficulty-highlight {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  background: var(--mz-primary-soft);
  color: var(--mz-primary);
}

.mz-difficulty-card[data-difficulty="easy"] .mz-difficulty-highlight {
  background: var(--mz-success-soft);
  color: #1f7a33;
}

.mz-difficulty-card[data-difficulty="medium"] .mz-difficulty-highlight {
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
}

.mz-difficulty-card[data-difficulty="hard"] .mz-difficulty-highlight {
  background: #ffe9e4;
  color: var(--mz-coral-deep);
}

.mz-difficulty-cta {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 800;
  color: var(--mz-primary);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.mz-difficulty-card:hover .mz-difficulty-cta,
.mz-difficulty-card:focus-visible .mz-difficulty-cta {
  opacity: 1;
  transform: none;
}

.mz-difficulty-record {
  margin-top: 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--mz-muted);
}

/* ===== 通关结算卡片 ===== */
.mz-message-card {
  width: min(100%, 440px);
  padding: 34px 30px 30px;
  text-align: center;
}

.mz-message-emoji {
  display: block;
  font-size: 52px;
  line-height: 1;
  margin-bottom: 10px;
  animation: mzBounceIn 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.4) backwards 0.1s;
}

.mz-message-card h3 {
  margin: 12px 0 10px;
  font-size: 30px;
  font-weight: 800;
  color: var(--mz-ink);
}

.mz-message-card p {
  margin: 0;
  color: var(--mz-muted);
  line-height: 1.7;
}

.mz-message-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 18px;
}

.mz-mini-stat {
  padding: 10px 6px;
  border-radius: 14px;
  background: var(--mz-panel-muted);
  border: 1px solid rgba(215, 222, 234, 0.9);
}

.mz-mini-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--mz-muted);
}

.mz-mini-value {
  display: block;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 800;
  color: var(--mz-ink);
  font-variant-numeric: tabular-nums;
}

.mz-message-card .mz-message-record {
  margin-top: 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--mz-amber-deep);
}

/* 通关彩带：仅在结算卡片内循环飘落 */
.mz-confetti {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.mz-confetti i {
  position: absolute;
  top: -14px;
  width: 8px;
  height: 14px;
  border-radius: 2px;
  opacity: 0;
  animation: mzConfettiFall 2.8s ease-in infinite;
}

.mz-confetti i:nth-child(1) { left: 4%; background: var(--mz-amber); animation-delay: 0s; }
.mz-confetti i:nth-child(2) { left: 12%; background: var(--mz-coral); animation-delay: 0.5s; animation-duration: 2.4s; }
.mz-confetti i:nth-child(3) { left: 22%; background: var(--mz-primary-bright); animation-delay: 0.2s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(4) { left: 30%; background: var(--mz-success); animation-delay: 0.9s; animation-duration: 3.1s; }
.mz-confetti i:nth-child(5) { left: 38%; background: var(--mz-amber); animation-delay: 0.4s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(6) { left: 47%; background: var(--mz-coral); animation-delay: 1.2s; animation-duration: 2.5s; }
.mz-confetti i:nth-child(7) { left: 55%; background: var(--mz-primary-bright); animation-delay: 0.7s; }
.mz-confetti i:nth-child(8) { left: 63%; background: var(--mz-success); animation-delay: 0.1s; animation-duration: 3s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(9) { left: 72%; background: var(--mz-amber); animation-delay: 1s; animation-duration: 2.3s; }
.mz-confetti i:nth-child(10) { left: 80%; background: var(--mz-coral); animation-delay: 0.3s; }
.mz-confetti i:nth-child(11) { left: 88%; background: var(--mz-primary-bright); animation-delay: 0.8s; animation-duration: 2.6s; }
.mz-confetti i:nth-child(12) { left: 95%; background: var(--mz-success); animation-delay: 0.6s; border-radius: 50%; height: 9px; }

.mz-primary-btn {
  margin-top: 24px;
  min-height: 50px;
  padding: 0 26px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--mz-primary-bright), var(--mz-primary));
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.02em;
  box-shadow: 0 14px 28px rgba(41, 87, 200, 0.28);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.mz-primary-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 18px 34px rgba(41, 87, 200, 0.34);
}

.mz-primary-btn:active {
  transform: translateY(0) scale(0.98);
}

@keyframes mzConfettiFall {
  0% {
    opacity: 0;
    transform: translateY(0) rotate(0deg);
  }

  8% { opacity: 1; }

  100% {
    opacity: 0;
    transform: translateY(430px) rotate(540deg);
  }
}

@keyframes mzRise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}

@keyframes mzPop {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.96);
  }
}

@keyframes mzBounceIn {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}

@media (max-width: 1100px) {
  .mz-sidebar { width: 286px; }
  .mz-hud { padding: 18px; }
  .mz-stat-value { font-size: 15px; }
}

@media (max-width: 900px) {
  .mz-sidebar {
    top: max(58px, calc(env(safe-area-inset-top) + 46px));
    left: max(14px, env(safe-area-inset-left));
    right: max(14px, env(safe-area-inset-right));
    bottom: auto;
    width: auto;
  }

  .mz-hud {
    padding: 14px 16px;
    border-radius: 20px;
  }

  .mz-hud::after { display: none; }

  .mz-control-hint { display: none; }

  .mz-restart-btn { display: none; }

  .mz-stats {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .mz-stat-card {
    min-height: 58px;
    padding: 9px 10px;
  }

  .mz-stat-value { font-size: 13px; }
}

@media (max-width: 720px) {
  .mz-plane {
    transition: none;
    box-shadow: none;
  }

  .mz-hud-copy h1 { font-size: 22px; }
  .mz-goal { font-size: 12px; }
  .mz-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .mz-message-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .mz-overlay-card { padding: 22px; border-radius: 24px; }
  .mz-difficulty-grid { grid-template-columns: 1fr; }
}

@media (prefers-reduced-motion: reduce) {
  .mz-hud,
  .mz-stat-card,
  .mz-control-hint,
  .mz-restart-btn,
  .mz-overlay-card,
  .mz-message-emoji,
  .mz-confetti i {
    animation: none;
  }

  .mz-plane {
    transition: none;
  }
}
`;

/* ===== canvas 绘制辅助 ===== */

interface ExplorerColors {
  body: string;
  edge: string;
  cheek: string;
}

interface MoveAnim {
  from: Cell;
  to: Cell;
  start: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToDevicePixel(value: number): number {
  const ratio = window.devicePixelRatio || 1;
  return Math.round(value * ratio) / ratio;
}

/* prefers-reduced-motion：与静态线一致，关闭装饰动画与角色滑动 */
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* 手绘圆角矩形路径，避免依赖兼容性较差的 ctx.roundRect */
function traceRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/* 160deg 对角渐变（静态线 .path / .visited 的地面渐变方向） */
function diagonalGradient(ctx: CanvasRenderingContext2D, px: number, py: number, size: number, from: string, to: string): CanvasGradient {
  const rad = (160 * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const cx = px + size / 2;
  const cy = py + size / 2;
  const half = ((Math.abs(dx) + Math.abs(dy)) * size) / 2;
  const grad = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  return grad;
}

/* 石墙：顶部受光、底部落影的立体砖块（对应 .wall 渐变 + inset 阴影） */
function drawWallCell(ctx: CanvasRenderingContext2D, px: number, py: number, size: number) {
  const grad = ctx.createLinearGradient(0, py, 0, py + size);
  grad.addColorStop(0, "#3d5786");
  grad.addColorStop(0.45, "#2c4166");
  grad.addColorStop(1, "#22334f");
  ctx.fillStyle = grad;
  traceRoundRect(ctx, px, py, size, size, CELL_RADIUS);
  ctx.fill();

  ctx.save();
  traceRoundRect(ctx, px, py, size, size, CELL_RADIUS);
  ctx.clip();
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fillRect(px, py, size, 1);
  ctx.fillStyle = "rgba(12, 22, 40, 0.4)";
  ctx.fillRect(px, py + size - 2, size, 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.fillRect(px, py, 1, size);
  ctx.restore();
}

/* 羊皮纸地面（对应 .path） */
function drawPathCell(ctx: CanvasRenderingContext2D, px: number, py: number, size: number) {
  ctx.fillStyle = diagonalGradient(ctx, px, py, size, "#fffdf7", "#f3ecda");
  traceRoundRect(ctx, px, py, size, size, CELL_RADIUS);
  ctx.fill();
  ctx.strokeStyle = "rgba(180, 141, 87, 0.07)";
  ctx.lineWidth = 1;
  traceRoundRect(ctx, px + 0.5, py + 0.5, size - 1, size - 1, CELL_RADIUS);
  ctx.stroke();
}

/* 走过的路：琥珀色足迹光点（对应 .visited 渐变 + 中心光斑） */
function drawVisitedCell(ctx: CanvasRenderingContext2D, px: number, py: number, size: number) {
  ctx.fillStyle = diagonalGradient(ctx, px, py, size, "#fdeecb", "#fbe4b8");
  traceRoundRect(ctx, px, py, size, size, CELL_RADIUS);
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 158, 11, 0.18)";
  ctx.lineWidth = 1;
  traceRoundRect(ctx, px + 0.5, py + 0.5, size - 1, size - 1, CELL_RADIUS);
  ctx.stroke();

  const cx = px + size / 2;
  const cy = py + size / 2;
  const radius = size * 0.72; // radial-gradient 默认 farthest-corner ≈ 半对角
  const dot = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  dot.addColorStop(0, "rgba(217, 119, 6, 0.5)");
  dot.addColorStop(0.12, "rgba(217, 119, 6, 0.5)");
  dot.addColorStop(0.34, "rgba(245, 158, 11, 0.16)");
  dot.addColorStop(0.6, "rgba(245, 158, 11, 0)");
  ctx.fillStyle = dot;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

/* 底层整幅重绘：墙 / 路 / 足迹（终点信标与角色在上层绘制） */
function drawMazeBase(ctx: CanvasRenderingContext2D, maze: number[][], visited: Set<string>, cellSize: number) {
  const height = maze.length;
  const width = maze[0].length;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const px = x * cellSize;
      const py = y * cellSize;
      if (maze[y][x] === 1) {
        drawWallCell(ctx, px, py, cellSize);
      } else if (visited.has(keyOf(x, y))) {
        drawVisitedCell(ctx, px, py, cellSize);
      } else {
        drawPathCell(ctx, px, py, cellSize);
      }
    }
  }
}

/* 终点营火信标：随 beacon 1.6s 呼吸脉动（scale 1→1.05、光晕与亮度起伏） */
function drawBeacon(ctx: CanvasRenderingContext2D, cell: Cell, size: number, now: number, reduced: boolean) {
  const pulse = reduced ? 0 : (1 - Math.cos(((now % BEACON_MS) / BEACON_MS) * Math.PI * 2)) / 2;
  const scale = 1 + 0.05 * pulse;
  const cx = cell.x * size + size / 2;
  const cy = cell.y * size + size / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.shadowColor = `rgba(255, 111, 91, ${(0.3 + 0.25 * pulse).toFixed(3)})`;
  ctx.shadowBlur = 14 + 12 * pulse;
  /* 径向配色锚在 50% 38%（营火偏上），半径到最远角 */
  const grad = ctx.createRadialGradient(0, -size * 0.12, 0, 0, -size * 0.12, size * 0.8);
  grad.addColorStop(0, "#ffd9a8");
  grad.addColorStop(0.26, "#ffd9a8");
  grad.addColorStop(0.55, "#ffb066");
  grad.addColorStop(1, "#ff6f5b");
  ctx.fillStyle = grad;
  traceRoundRect(ctx, -size / 2, -size / 2, size, size, CELL_RADIUS);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1;
  traceRoundRect(ctx, -size / 2 + 0.5, -size / 2 + 0.5, size - 1, size - 1, CELL_RADIUS);
  ctx.stroke();
  ctx.restore();
}

/* 角色贴图：静态线内联 SVG 的等比重绘（100 视窗坐标） */
function drawExplorer(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, colors: ExplorerColors) {
  const k = size / 100;
  /* 落影（对应 filter: drop-shadow(0 6px 8px ...)） */
  ctx.save();
  ctx.shadowColor = "rgba(31, 50, 81, 0.32)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.arc(cx, cy, 44 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = colors.edge;
  ctx.lineWidth = 4 * k;
  ctx.beginPath();
  ctx.arc(cx, cy, 44 * k, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#262626";
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + 15 * k * sign, cy - 8 * k, 5.5 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + 13 * k * sign, cy - 10 * k, 1.8 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = colors.cheek;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + 24 * k * sign, cy + 6 * k, 6 * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#262626";
  ctx.lineWidth = 5 * k;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 14 * k, cy + 13 * k);
  ctx.quadraticCurveTo(cx, cy + 27 * k, cx + 14 * k, cy + 13 * k);
  ctx.stroke();
}

/* 玩家：提灯光晕呼吸（lantern 2.4s）+ 角色本体 */
function drawPlayer(ctx: CanvasRenderingContext2D, pos: { x: number; y: number }, size: number, now: number, reduced: boolean) {
  const bodySize = size * 0.9;
  const cx = pos.x * size + size / 2;
  const cy = pos.y * size + size / 2;
  const pulse = reduced ? 0 : (1 - Math.cos(((now % LANTERN_MS) / LANTERN_MS) * Math.PI * 2)) / 2;
  const glowAlpha = 0.85 + 0.15 * pulse;
  const glowRadius = bodySize * 1.3 * (1 + 0.08 * pulse);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
  glow.addColorStop(0, `rgba(255, 187, 92, ${(0.4 * glowAlpha).toFixed(3)})`);
  glow.addColorStop(0.45, `rgba(255, 187, 92, ${(0.14 * glowAlpha).toFixed(3)})`);
  glow.addColorStop(0.7, "rgba(255, 187, 92, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
  ctx.fill();
  drawExplorer(ctx, cx, cy, bodySize, { body: "#ffd166", edge: "#e8a93c", cheek: "rgba(255, 159, 104, 0.55)" });
}

/* 伙伴：找到后盖在玩家之上（静态线 partner 元素 DOM 序靠后） */
function drawPartner(ctx: CanvasRenderingContext2D, cell: Cell, size: number) {
  drawExplorer(ctx, cell.x * size + size / 2, cell.y * size + size / 2, size * 0.9, {
    body: "#ff9fb2",
    edge: "#e97b93",
    cheek: "rgba(255, 111, 143, 0.4)",
  });
}

/* 角色滑动插值：100ms 线性滑到最新格（对应 #player transition，reduced-motion 直接落位） */
function resolvePlayerDrawPosition(player: Cell, anim: MoveAnim | null, now: number, reduced: boolean): { x: number; y: number } {
  if (!anim || reduced) {
    return { x: player.x, y: player.y };
  }
  const t = clamp((now - anim.start) / PLAYER_MOVE_MS, 0, 1);
  return {
    x: anim.from.x + (anim.to.x - anim.from.x) * t,
    y: anim.from.y + (anim.to.y - anim.from.y) * t,
  };
}

/* ===== 难度选择卡文案（与静态线标记逐字一致）===== */
const DIFFICULTY_CARDS: Array<{ id: DifficultyId; highlight: string; title: string; desc: string }> = [
  { id: "easy", highlight: "🌿 轻探模式", title: "简单", desc: "13×13 起步，适合熟悉玩法。每一关迷宫都会继续增长，后续也需要认真找路。" },
  { id: "medium", highlight: "🧭 追踪模式", title: "中等", desc: "19×19 起步，转角更多、回溯成本更高，适合想要稳定挑战的玩家。" },
  { id: "hard", highlight: "🌋 深渊模式", title: "困难", desc: "27×27 起步，视野更紧、路线更长。通关后增长也更明显，真正考验方向感。" },
];

/* 虚拟方向键：映射到与键盘同名的方向键，保证按住节奏完全一致 */
const DPAD_KEY_BY_DIRECTION: Record<Direction, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
};
const DPAD_SYMBOL: Record<Direction, string> = { up: "▲", left: "◀", right: "▶", down: "▼" };
const DPAD_ARIA: Record<Direction, string> = { up: "向上移动", left: "向左移动", right: "向右移动", down: "向下移动" };
const DPAD_ORDER: Direction[] = ["up", "left", "right", "down"];

export default function MazePage() {
  const { state, startGame, nextLevel, returnToLevelSelect, pressDirection, releaseDirection } = useMaze();
  const stageRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const hudRef = useRef<HTMLElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const actorCanvasRef = useRef<HTMLCanvasElement>(null);
  const [dpr, setDpr] = useState(() => window.devicePixelRatio || 1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [pressedDirs, setPressedDirs] = useState<Set<Direction>>(() => new Set());
  const [restartArmed, setRestartArmed] = useState(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusFrameRef = useRef(0);
  const moveAnimRef = useRef<MoveAnim | null>(null);
  const prevPlayerRef = useRef(state.player);

  const config: LevelViewConfig | null = useMemo(
    () => (state.difficulty ? levelConfigOf(state.difficulty, state.level) : null),
    [state.difficulty, state.level],
  );

  /* rAF 装饰绘制 / 相机取景用的最新视图快照（避免过时闭包） */
  const viewRef = useRef({ phase: state.phase, maze: state.maze, player: state.player, partner: state.partner, partnerFound: state.partnerFound, config });
  viewRef.current = { phase: state.phase, maze: state.maze, player: state.player, partner: state.partner, partnerFound: state.partnerFound, config };

  /* ===== 相机取景：避让侧栏后把玩家居中（与静态线 focusOnPlayer 同一算法）===== */
  const focusOnPlayer = useCallback(() => {
    const stage = stageRef.current;
    const sidebar = sidebarRef.current;
    const view = viewRef.current;
    if (!stage || !sidebar || !view.config) return;

    const { cellSize, width, height } = view.config;
    const narrowLayout = window.innerWidth <= 900;
    const gutter = narrowLayout ? 14 : 18;
    const rect = sidebar.getBoundingClientRect();

    let safeTop = gutter;
    let safeRight = gutter;
    let safeBottom = gutter;
    let safeLeft = gutter;

    if (rect.width > 0 && rect.height > 0) {
      if (narrowLayout) {
        safeTop = Math.max(safeTop, rect.bottom + gutter);
      } else {
        safeLeft = Math.max(safeLeft, rect.right + gutter);
      }
    } else {
      const hud = hudRef.current?.getBoundingClientRect();
      if (hud && hud.height > 0) {
        safeTop = Math.max(safeTop, hud.bottom + gutter);
      }
    }

    const availableWidth = Math.max(120, stage.clientWidth - safeLeft - safeRight);
    const availableHeight = Math.max(120, stage.clientHeight - safeTop - safeBottom);
    const mazeWidth = width * cellSize;
    const mazeHeight = height * cellSize;
    const playerCenterX = view.player.x * cellSize + cellSize / 2;
    const playerCenterY = view.player.y * cellSize + cellSize / 2;
    const viewportCenterX = safeLeft + availableWidth / 2;
    const viewportCenterY = safeTop + availableHeight / 2;
    const targetX = viewportCenterX - playerCenterX;
    const targetY = viewportCenterY - playerCenterY;

    const nextX = mazeWidth <= availableWidth ? safeLeft + (availableWidth - mazeWidth) / 2 : clamp(targetX, safeLeft + availableWidth - mazeWidth, safeLeft);
    const nextY = mazeHeight <= availableHeight ? safeTop + (availableHeight - mazeHeight) / 2 : clamp(targetY, safeTop + availableHeight - mazeHeight, safeTop);

    setTranslate({ x: roundToDevicePixel(nextX), y: roundToDevicePixel(nextY) });
  }, []);

  const scheduleFocus = useCallback(() => {
    if (focusFrameRef.current) {
      cancelAnimationFrame(focusFrameRef.current);
    }
    focusFrameRef.current = requestAnimationFrame(() => {
      focusFrameRef.current = 0;
      focusOnPlayer();
    });
  }, [focusOnPlayer]);

  /* 卸载时清理未触发的取景帧 */
  useEffect(() => {
    return () => {
      if (focusFrameRef.current) {
        cancelAnimationFrame(focusFrameRef.current);
      }
    };
  }, []);

  /* 棋盘 / 玩家变化后重新取景（对应静态线 renderMaze / movePlayer 后的聚焦调度） */
  useEffect(() => {
    if (state.maze && state.phase !== "select") {
      scheduleFocus();
    }
  }, [state.maze, state.player, state.phase, scheduleFocus]);

  /* 窗口尺寸 / 像素比变化：更新 dpr 并重取景（对应静态线 resize 监听） */
  useEffect(() => {
    const onResize = () => {
      setDpr(window.devicePixelRatio || 1);
      if (viewRef.current.maze && viewRef.current.phase !== "select") {
        scheduleFocus();
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [scheduleFocus]);

  /* ===== 底层静态迷宫：仅在棋盘 / 足迹 / 尺寸 / dpr 变化时整幅重绘 ===== */
  useEffect(() => {
    const canvas = baseCanvasRef.current;
    const maze = state.maze;
    if (!canvas || !maze || !config) return;

    const cssWidth = config.width * config.cellSize;
    const cssHeight = config.height * config.cellSize;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    drawMazeBase(ctx, maze, state.visited, config.cellSize);
  }, [state.maze, state.visited, config, dpr]);

  /* ===== 上层角色画布：随棋盘重建（配置 / dpr 变化时重设背衬尺寸）===== */
  useEffect(() => {
    const canvas = actorCanvasRef.current;
    if (!canvas || !state.maze || !config) return;
    const cssWidth = config.width * config.cellSize;
    const cssHeight = config.height * config.cellSize;
    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [state.maze, config, dpr]);

  /* 换关重置滑动动画：与静态线重建角色元素一致，新棋盘不做跨关滑动 */
  useEffect(() => {
    moveAnimRef.current = null;
    prevPlayerRef.current = state.player;
  }, [state.maze]);

  /* 玩家换格时登记滑动动画起点 */
  useEffect(() => {
    const prev = prevPlayerRef.current;
    if (state.maze && (prev.x !== state.player.x || prev.y !== state.player.y)) {
      moveAnimRef.current = { from: prev, to: state.player, start: performance.now() };
    }
    prevPlayerRef.current = state.player;
  }, [state.player, state.maze]);

  /* ===== 上层装饰绘制循环：信标脉动 / 提灯呼吸 / 角色滑动（仅装饰，不驱动逻辑）===== */
  const drawActorsRef = useRef<() => void>(() => {});
  drawActorsRef.current = () => {
    const canvas = actorCanvasRef.current;
    const view = viewRef.current;
    if (!canvas || !view.config) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { cellSize, width, height } = view.config;
    ctx.clearRect(0, 0, width * cellSize, height * cellSize);

    const now = performance.now();
    const reduced = prefersReducedMotion();
    drawBeacon(ctx, view.partner, cellSize, now, reduced);
    const pos = resolvePlayerDrawPosition(view.player, moveAnimRef.current, now, reduced);
    drawPlayer(ctx, pos, cellSize, now, reduced);
    if (view.partnerFound) {
      drawPartner(ctx, view.partner, cellSize);
    }
  };

  useEffect(() => {
    if (!state.maze) return;
    let frameId = 0;
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      drawActorsRef.current();
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, [state.maze]);

  /* ===== 侧栏重开：二次点击确认（与静态线 restart-btn 一致）===== */
  const handleRestartClick = useCallback(() => {
    if (state.phase === "select") return;

    if (!restartArmed) {
      setRestartArmed(true);
      if (restartTimerRef.current !== null) {
        clearTimeout(restartTimerRef.current);
      }
      restartTimerRef.current = setTimeout(() => {
        restartTimerRef.current = null;
        setRestartArmed(false);
      }, 2500);
      return;
    }

    if (restartTimerRef.current !== null) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    setRestartArmed(false);
    returnToLevelSelect();
  }, [restartArmed, returnToLevelSelect, state.phase]);

  /* 卸载时清理未触发的重开确认 */
  useEffect(() => {
    return () => {
      if (restartTimerRef.current !== null) {
        clearTimeout(restartTimerRef.current);
      }
    };
  }, []);

  /* ===== 虚拟方向键：按住等价于键盘按住，复用长按连走节奏 ===== */
  const handleDpadDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>, direction: Direction) => {
      // 阻止触摸滚动 / 双击缩放等默认行为，并捕获指针保证手指滑出按钮也能收到抬起
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);

      if (state.phase !== "playing") return;

      setPressedDirs((prev) => {
        if (prev.has(direction)) return prev;
        const next = new Set(prev);
        next.add(direction);
        return next;
      });
      pressDirection(DPAD_KEY_BY_DIRECTION[direction]);
    },
    [pressDirection, state.phase],
  );

  const handleDpadRelease = useCallback(
    (direction: Direction) => {
      setPressedDirs((prev) => {
        if (!prev.has(direction)) return prev;
        const next = new Set(prev);
        next.delete(direction);
        return next;
      });
      releaseDirection(DPAD_KEY_BY_DIRECTION[direction]);
    },
    [releaseDirection],
  );

  const cssWidth = config ? config.width * config.cellSize : 0;
  const cssHeight = config ? config.height * config.cellSize : 0;

  const difficultyRecord = state.difficulty ? state.records[state.difficulty] || null : null;
  const statCards = [
    { label: "🚩 关卡", value: String(state.level) },
    { label: "👣 步数", value: String(state.steps) },
    { label: "⏱️ 耗时", value: formatDuration(state.elapsedTime) },
    { label: "🗺️ 尺寸", value: config ? `${config.width}×${config.height}` : "--" },
    { label: "⚡ 模式", value: config ? config.label : "未开始" },
    { label: "🏆 最深", value: state.difficulty ? (difficultyRecord ? `第 ${difficultyRecord.maxLevel} 关` : "--") : "--" },
  ];

  return (
    <GameShell title="迷宫冒险">
      <style>{MAZE_STYLES}</style>
      <div className="mz-page">
        <div ref={stageRef} className="mz-stage">
          {state.maze && config && (
            <div
              className="mz-plane"
              style={{
                width: cssWidth,
                height: cssHeight,
                transform: `translate3d(${translate.x}px, ${translate.y}px, 0)`,
              }}
              aria-hidden="true"
            >
              <canvas
                ref={baseCanvasRef}
                className="mz-canvas-base"
                style={{ width: cssWidth, height: cssHeight }}
              />
              <canvas
                ref={actorCanvasRef}
                className="mz-canvas-actor"
                style={{ width: cssWidth, height: cssHeight }}
              />
            </div>
          )}
        </div>

        <aside ref={sidebarRef} className="mz-sidebar">
          <section className="mz-hud">
            <div className="mz-hud-copy">
              <p className="mz-hud-kicker">🧭 迷宫冒险</p>
              <h1>
                穿过迷宫，<em>找到伙伴</em>
              </h1>
              <p className="mz-goal">{state.missionText}</p>
            </div>
          </section>

          <section className="mz-stats" aria-label="对局统计">
            {statCards.map((card) => (
              <article key={card.label} className="mz-stat-card">
                <p className="mz-stat-label">{card.label}</p>
                <span className="mz-stat-value">{card.value}</span>
              </article>
            ))}
          </section>

          <button type="button" className={cn("mz-restart-btn", restartArmed && "armed")} onClick={handleRestartClick}>
            {restartArmed ? "⚠️ 再点一次确认重开" : "🔄 重新选择难度"}
          </button>

          <section className="mz-control-hint">
            <p className="mz-hint-title">操作方式</p>
            <div className="mz-hint-keys">
              <span className="mz-key-group">
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd>
              </span>
              <span className="mz-hint-sep">或</span>
              <span className="mz-key-group">
                <kbd>↑</kbd>
                <kbd>←</kbd>
                <kbd>↓</kbd>
                <kbd>→</kbd>
              </span>
              <span className="mz-hint-sep">移动，触屏设备可按住右下角虚拟方向键</span>
            </div>
          </section>
        </aside>

        {/* 虚拟方向键：仅触屏（粗指针）设备经 CSS 显示；选择页不挂载 */}
        {state.phase !== "select" && (
          <div className="mz-dpad" role="group" aria-label="虚拟方向键" onContextMenu={(event) => event.preventDefault()}>
            {DPAD_ORDER.map((direction) => (
              <button
                key={direction}
                type="button"
                className={cn("mz-dpad-btn", pressedDirs.has(direction) && "pressed")}
                data-direction={direction}
                aria-label={DPAD_ARIA[direction]}
                onPointerDown={(event) => handleDpadDown(event, direction)}
                onPointerUp={() => handleDpadRelease(direction)}
                onPointerCancel={() => handleDpadRelease(direction)}
              >
                {DPAD_SYMBOL[direction]}
              </button>
            ))}
          </div>
        )}

        {/* 难度选择页 */}
        {state.phase === "select" && (
          <section className="mz-overlay">
            <div className="mz-overlay-card">
              <p className="mz-difficulty-tag">🧭 难度选择</p>
              <h2>迷宫冒险</h2>
              <p className="mz-overlay-sub">
                不同难度不只是入口尺寸不同，后续每一关都会继续扩张迷宫规模。越高难度，棋盘越大、单格越小，移动和观察都会更吃力。
              </p>
              <div className="mz-difficulty-grid">
                {DIFFICULTY_CARDS.map((card) => {
                  const record = state.records[card.id] || null;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className="mz-difficulty-card"
                      data-difficulty={card.id}
                      onClick={() => startGame(card.id)}
                    >
                      <span className="mz-difficulty-highlight">{card.highlight}</span>
                      <h3>{card.title}</h3>
                      <p>{card.desc}</p>
                      <span className="mz-difficulty-record">
                        {record ? `🏆 最深到过第 ${record.maxLevel} 关` : "尚未留下纪录"}
                      </span>
                      <span className="mz-difficulty-cta">开始探索 →</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 通关结算弹窗 */}
        {state.phase === "won" && state.win && (
          <section className="mz-overlay">
            <div className="mz-overlay-card mz-message-card">
              <div className="mz-confetti" aria-hidden="true">
                {Array.from({ length: 12 }, (_, index) => (
                  <i key={index} />
                ))}
              </div>
              <span className="mz-message-emoji">🎉</span>
              <p className="mz-difficulty-tag">通关完成</p>
              <h3>找到伙伴了</h3>
              <p>{`${state.win.note}下一关迷宫会继续扩大。`}</p>
              <div className="mz-message-stats">
                <div className="mz-mini-stat">
                  <span className="mz-mini-label">用时</span>
                  <span className="mz-mini-value">{formatDuration(state.win.time)}</span>
                </div>
                <div className="mz-mini-stat">
                  <span className="mz-mini-label">步数</span>
                  <span className="mz-mini-value">{`${state.win.steps} 步`}</span>
                </div>
                <div className="mz-mini-stat">
                  <span className="mz-mini-label">最短步数</span>
                  <span className="mz-mini-value">{state.win.optimalSteps > 0 ? `${state.win.optimalSteps} 步` : "--"}</span>
                </div>
                <div className="mz-mini-stat">
                  <span className="mz-mini-label">路线评级</span>
                  <span className="mz-mini-value">{state.win.grade}</span>
                </div>
              </div>
              <p className="mz-message-record">{state.win.recordMessage}</p>
              <button type="button" className="mz-primary-btn" onClick={nextLevel}>
                {`进入第 ${state.level + 1} 关`}
              </button>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
