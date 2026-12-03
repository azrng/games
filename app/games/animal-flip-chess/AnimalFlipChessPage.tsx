/*
 * 动物翻翻棋页面（React 线重写）：布局结构、文案、配色与动效逐值对齐静态线
 * src/animal-flip-chess/index.html + style.css。状态、动画时序与存档全部来自
 * useAnimalFlipChess（存档键与静态线互通）；本页专属样式与 keyframes 以 af- 前缀
 * 内聚在本文件 <style> 中，不改共享样式文件。Tailwind 工具类只承担外壳布局。
 */
import { useLayoutEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { GameShell } from "@/components/common/GameShell";
import { GameTipBar, gameTipHelpClass, useGameTip } from "@/components/common/GameTipBar";
import { cn } from "cn";
import {
  ANIMALS,
  countPieces,
  isCancelOutTarget,
  isValidMoveTarget,
  type BoardCard,
  type CellPos,
  type Player,
} from "./logic";
import { useAnimalFlipChess } from "./useAnimalFlipChess";

/* —— 页面专属样式：选择器与取值逐条对齐静态线 style.css（af- 前缀隔离） —— */
const AF_STYLES = `
/* 调色板与页面底色：静态线 :root 变量收拢到本页根节点，不污染全局 */
.af-page {
  --bg: #f5f0e8;
  --card-bg: #fff;
  --card-back: #4a6741;
  --card-back-pattern: #3d5636;
  --text: #2c2c2c;
  --text-light: #666;
  --accent: #e67e22;
  --accent-light: #f39c12;
  --player-a: #e74c3c;
  --player-a-soft: #fce4e4;
  --player-a-tint: #fff5f5;
  --player-a-strong: #b53a2f;
  --player-b: #3498db;
  --player-b-soft: #dceafc;
  --player-b-tint: #f0f7ff;
  --player-b-strong: #1f6fa8;
  --border: #ddd;
  --shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  --radius: 12px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: var(--text);
  background-color: var(--bg);
  /* 三团柔和的光晕（阵营红/蓝 + 丛林绿），给纯色底加一点氛围 */
  background-image:
    radial-gradient(circle at 15% 10%, rgba(231, 76, 60, 0.08), transparent 42%),
    radial-gradient(circle at 88% 18%, rgba(52, 152, 219, 0.08), transparent 40%),
    radial-gradient(circle at 50% 96%, rgba(74, 103, 65, 0.12), transparent 46%);
  background-attachment: fixed;
}

/* Eyebrow 小标：静态线 .eyebrow */
.af-eyebrow {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-light);
  margin-bottom: 2px;
}

/* 页头标题渐变字：静态线 .game-header h1 */
.af-title {
  font-size: 1.5rem;
  font-weight: 700;
  background: linear-gradient(120deg, var(--card-back) 0%, var(--accent) 70%, var(--accent-light) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

/* 重开按钮：静态线 .restart-btn；armed 为二次确认布防态 */
.af-restart-btn {
  width: 44px;
  height: 44px;
  border: none;
  background: var(--card-bg);
  border-radius: 50%;
  font-size: 1.5rem;
  cursor: pointer;
  box-shadow: var(--shadow);
  transition: transform 0.15s;
}
.af-restart-btn:active {
  transform: scale(0.92);
}
.af-restart-btn.af-armed {
  background: var(--accent);
  color: #fff;
  animation: afRestartPulse 1s ease-in-out infinite;
}
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes afRestartPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(230, 126, 34, 0.45); }
  50% { box-shadow: 0 0 0 6px rgba(230, 126, 34, 0); }
}

/* 页头动作提示气泡：静态线 .header-tip；挂载即播放入场动画（token 变化重挂重放） */
.af-header-tip {
  position: absolute;
  left: 50%;
  top: calc(100% + 8px);
  z-index: 10;
  max-width: min(260px, calc(100vw - 96px));
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--text);
  color: #fff;
  box-shadow: 0 8px 18px rgba(44, 44, 44, 0.18);
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  transform: translate(-50%, -6px);
  opacity: 0;
  animation: afHeaderTipPop 1.25s ease both;
}
@keyframes afHeaderTipPop {
  0% {
    opacity: 0;
    transform: translate(-50%, -6px) scale(0.96);
  }
  15%, 78% {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -4px) scale(0.98);
  }
}

/* 玩家卡片：静态线 .player-card / .active / .player-a.active / .player-b.active */
.af-player-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px;
  border-radius: var(--radius);
  background: var(--card-bg);
  box-shadow: var(--shadow);
  transition: all 0.2s;
}
.af-player-card.af-active {
  box-shadow: 0 0 0 3px var(--accent), var(--shadow);
}
.af-player-card.af-player-a.af-active {
  box-shadow: 0 0 0 3px var(--player-a), var(--shadow);
}
.af-player-card.af-player-b.af-active {
  box-shadow: 0 0 0 3px var(--player-b), var(--shadow);
}
.af-player-label {
  font-size: 0.8rem;
  color: var(--text-light);
}
.af-player-pieces {
  font-size: 1.5rem;
  font-weight: 700;
}
/* 棋子数变化时跳动提醒（token 重挂重放） */
.af-player-pieces.af-bump {
  animation: afCountBump 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes afCountBump {
  35% {
    transform: scale(1.45);
    color: var(--accent);
  }
}

/* 回合指示器：静态线 .turn-indicator；电脑回合切蓝色阵营色 */
.af-turn-indicator {
  padding: 6px 14px;
  background: var(--accent);
  color: #fff;
  border-radius: 20px;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background-color 0.3s ease;
}
.af-turn-indicator.af-turn-b {
  background: var(--player-b);
}
.af-thinking-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.af-thinking-dots .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fff;
  opacity: 0.4;
  animation: afThinkingBounce 1s ease-in-out infinite;
}
.af-thinking-dots .dot:nth-child(2) { animation-delay: 0.15s; }
.af-thinking-dots .dot:nth-child(3) { animation-delay: 0.3s; }
@keyframes afThinkingBounce {
  0%, 80%, 100% { opacity: 0.4; transform: scale(0.8); }
  40% { opacity: 1; transform: scale(1.1); }
}

/* 棋盘：静态线 .game-board */
.af-board {
  display: grid;
  gap: 8px;
  width: 100%;
  max-width: 360px;
  aspect-ratio: 1;
  padding: 10px;
  border-radius: 18px;
  background: linear-gradient(155deg, #efe5d3 0%, #e5d7bf 100%);
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.08),
    inset 0 -1px 0 rgba(255, 255, 255, 0.6),
    0 12px 28px rgba(74, 103, 65, 0.14);
}
/* 开局发牌：整盘牌从下方逐张浮入，延迟由 --cell-index 逐格递增 */
.af-board.af-dealing .af-card {
  animation: afDealIn 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) backwards;
  animation-delay: calc(var(--cell-index, 0) * 40ms);
}
@keyframes afDealIn {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.86);
  }
}

/* 卡片：静态线 .card；按钮占位 + 内层 3D 翻转 */
.af-card {
  position: relative;
  aspect-ratio: 1;
  perspective: 600px;
  cursor: pointer;
  border-radius: var(--radius);
  touch-action: manipulation;
  border: none;
  padding: 0;
  background: transparent;
  font: inherit;
}
/* 按钮内容模型只允许短语内容，内层用 span 并补 display:block（静态线为 div） */
.af-card-inner {
  display: block;
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
}
/* 翻牌动效：动画在选择器命中时必然播放（与静态线同款 keyframes 思路），
   效果：抬起放大 → 翻转 → 落回 */
.af-card.af-flip-animating .af-card-inner {
  animation: afFlipReveal 0.62s cubic-bezier(0.32, 0.72, 0.24, 1) both;
}
/* 终态兜底：reduced-motion 关闭动画后也要停在正面 */
.af-card.af-flip-animating.af-flipped .af-card-inner {
  transform: rotateY(180deg);
}
@keyframes afFlipReveal {
  0%   { transform: rotateY(0deg) scale(1); }
  45%  { transform: rotateY(96deg) scale(1.14); }
  100% { transform: rotateY(180deg) scale(1); }
}
/* 翻开后的高光从左向右扫过新亮出的正面 */
.af-card.af-flip-animating .af-card-front::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.65) 50%, transparent 70%);
  transform: translateX(-130%);
  animation: afRevealShine 0.5s ease-out 0.34s forwards;
  pointer-events: none;
}
@keyframes afRevealShine {
  to { transform: translateX(130%); }
}
/* 按归属阵营扩散一圈光环：用 ::before 避免与可吃/同归角标的 ::after 冲突 */
.af-card.af-flip-animating::before {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: var(--radius);
  pointer-events: none;
  z-index: 2;
  opacity: 0;
  animation: afRevealRing 0.5s ease-out 0.32s;
}
.af-card.af-flip-animating.af-player-a::before {
  box-shadow: 0 0 0 3px var(--player-a), 0 0 22px rgba(231, 76, 60, 0.5);
}
.af-card.af-flip-animating.af-player-b::before {
  box-shadow: 0 0 0 3px var(--player-b), 0 0 22px rgba(52, 152, 219, 0.5);
}
@keyframes afRevealRing {
  0% { opacity: 0; transform: scale(0.92); }
  35% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.1); }
}
/* 翻牌动画播完后：藏背面、正面回到 0 度 */
.af-card.af-flipped:not(.af-flip-animating) .af-card-back {
  display: none;
}
.af-card.af-flipped:not(.af-flip-animating) .af-card-front {
  transform: none;
}
.af-card-face {
  position: absolute;
  width: 100%;
  height: 100%;
  backface-visibility: hidden;
  border-radius: var(--radius);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  font-weight: 700;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.af-card-back {
  background: var(--card-back);
  background-image:
    repeating-linear-gradient(45deg, transparent, transparent 8px, var(--card-back-pattern) 8px, var(--card-back-pattern) 10px),
    repeating-linear-gradient(-45deg, transparent, transparent 8px, var(--card-back-pattern) 8px, var(--card-back-pattern) 10px);
  color: #fff;
  /* 浮雕感：顶部亮边 + 底部暗边 */
  box-shadow:
    var(--shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    inset 0 -3px 6px rgba(0, 0, 0, 0.22);
}
/* 桌面端：可翻的背面牌悬停时轻轻抬起 */
@media (hover: hover) and (pointer: fine) {
  .af-card:not(:disabled):not(.af-flipped):not(.af-captured):hover .af-card-inner {
    transform: translateY(-3px);
    transition: transform 0.15s ease-out;
  }
}
.af-card-back::after {
  content: '?';
  font-size: 1.8rem;
  font-weight: 700;
  opacity: 0.6;
}
.af-card-front {
  transform: rotateY(180deg);
  background: var(--card-bg);
  flex-direction: column;
  gap: 2px;
  border: 2px solid transparent;
}
.af-card-front .af-animal-icon {
  font-size: 2.2rem;
  line-height: 1;
}
.af-card-front .af-animal-name {
  font-size: 0.65rem;
  color: var(--text-light);
}
.af-owner-badge {
  position: absolute;
  top: 4px;
  left: 4px;
  min-width: 24px;
  padding: 2px 5px;
  border-radius: 999px;
  color: #fff;
  font-size: 0.58rem;
  font-weight: 800;
  line-height: 1.2;
}
.af-empty-label {
  color: var(--text-light);
  font-size: 0.75rem;
  font-weight: 700;
}
/* 选中态：描边 + 呼吸 */
.af-card.af-selected .af-card-front {
  box-shadow: 0 0 0 4px var(--accent), 0 10px 20px rgba(230, 126, 34, 0.25);
  transform: translateY(-3px);
  animation: afSelectedPulse 1.6s ease-in-out infinite;
}
/* 选中呼吸：只动 box-shadow，不覆盖 translateY */
@keyframes afSelectedPulse {
  0%, 100% { box-shadow: 0 0 0 4px var(--accent), 0 10px 20px rgba(230, 126, 34, 0.25); }
  50% { box-shadow: 0 0 0 5px var(--accent), 0 12px 26px rgba(230, 126, 34, 0.5); }
}
.af-card.af-flip-animating.af-selected .af-card-front {
  transform: rotateY(180deg) translateY(-3px);
}
/* 阵营配色正面 */
.af-card.af-player-a .af-card-front {
  background: linear-gradient(145deg, var(--player-a-tint) 0%, var(--player-a-soft) 100%);
  border-color: var(--player-a);
}
.af-card.af-player-a .af-owner-badge {
  background: var(--player-a-strong);
}
.af-card.af-player-b .af-card-front {
  background: linear-gradient(145deg, var(--player-b-tint) 0%, var(--player-b-soft) 100%);
  border-color: var(--player-b);
}
.af-card.af-player-b .af-owner-badge {
  background: var(--player-b-strong);
}
/* 空格纹理 */
.af-card.af-captured .af-card-front {
  background: repeating-linear-gradient(135deg, #f4f4f4 0, #f4f4f4 8px, #e8e8e8 8px, #e8e8e8 16px);
  border: 2px dashed var(--border);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.03);
}
.af-card.af-flip-animating.af-captured .af-card-inner {
  transform: rotateY(180deg);
}
/* 走子滑入（FLIP）：起始位移由页面在布局提交后以内联样式定格，再过渡回 0 */
.af-card.af-move-entering .af-card-front {
  transition: transform 0.26s cubic-bezier(0.22, 0.61, 0.36, 1);
}
/* 吃子光环 */
.af-card.af-capture-flash::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--radius);
  border: 3px solid var(--player-a-strong);
  box-shadow: 0 0 14px rgba(181, 58, 47, 0.5);
  pointer-events: none;
  z-index: 3;
  animation: afCaptureFlash 0.4s ease-out forwards;
}
@keyframes afCaptureFlash {
  0% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(0.92); }
}
/* 吃子落定后的冲击缩放：前 55% 保持不动，等滑入(0.26s)结束再弹一下 */
.af-card.af-capture-flash .af-card-inner {
  animation: afCaptureImpact 0.46s ease-out;
}
@keyframes afCaptureImpact {
  0%, 55% { transform: scale(1); }
  72% { transform: scale(1.1); }
  88% { transform: scale(0.97); }
  100% { transform: scale(1); }
}
/* 吃子粒子迸发：八颗橙色碎粒从格子中心向外扩散 */
.af-card.af-capture-flash::after {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 4;
  pointer-events: none;
  background-image:
    radial-gradient(circle, var(--accent-light) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--accent-light) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--accent) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent-light) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--accent) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--accent-light) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent) 0 2.5px, transparent 3px);
  background-repeat: no-repeat;
  background-size: 10px 10px;
  background-position: 8% 12%, 50% 2%, 92% 14%, 96% 52%, 88% 90%, 50% 97%, 10% 88%, 3% 50%;
  opacity: 0;
  animation: afParticleBurst 0.42s ease-out 0.24s forwards;
}
@keyframes afParticleBurst {
  0% { opacity: 1; transform: scale(0.25); }
  70% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.4); }
}
/* 同归于尽：闪光 + 抖动 + 两格各自迸出红色碎粒（与吃子的橙色区分） */
.af-card.af-cancel-out-flash .af-card-front {
  animation: afCancelOutFlash 0.3s ease-out;
}
.af-card.af-cancel-out-flash .af-card-inner {
  animation: afCancelOutShake 0.3s ease-out;
}
@keyframes afCancelOutFlash {
  0% { box-shadow: 0 0 0 3px var(--player-a-strong), 0 0 18px rgba(181, 58, 47, 0.6); }
  100% { box-shadow: none; }
}
@keyframes afCancelOutShake {
  0%, 100% { transform: none; }
  25% { transform: scale(0.94) rotate(-2deg); }
  75% { transform: scale(0.94) rotate(2deg); }
}
.af-card.af-cancel-out-flash::after {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 4;
  pointer-events: none;
  background-image:
    radial-gradient(circle, var(--player-a-strong) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--player-a) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--player-a-strong) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--player-a) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--player-a-strong) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--player-a) 0 2px, transparent 2.5px);
  background-repeat: no-repeat;
  background-size: 10px 10px;
  background-position: 10% 10%, 50% 2%, 90% 12%, 92% 88%, 50% 96%, 8% 90%;
  opacity: 0;
  animation: afParticleBurst 0.4s ease-out 0.05s forwards;
}
/* 可吃 / 可走高亮：橙色呼吸 + 角标 */
.af-card.af-valid-move {
  box-shadow: 0 0 0 3px var(--accent-light), 0 8px 18px rgba(243, 156, 18, 0.25);
  animation: afValidPulse 1.3s ease-in-out infinite;
}
@keyframes afValidPulse {
  0%, 100% { box-shadow: 0 0 0 3px var(--accent-light), 0 8px 18px rgba(243, 156, 18, 0.25); }
  50% { box-shadow: 0 0 0 4px var(--accent-light), 0 8px 24px rgba(243, 156, 18, 0.55); }
}
.af-card.af-valid-move::after {
  content: '可吃';
  position: absolute;
  right: 5px;
  bottom: 5px;
  z-index: 2;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--accent-light);
  color: #fff;
  font-size: 0.56rem;
  font-weight: 800;
}
.af-card.af-valid-move.af-captured::after {
  content: '可走';
}
/* 同级敌子：红色警示同归于尽 */
.af-card.af-valid-cancel {
  box-shadow: 0 0 0 3px var(--player-a-strong), 0 8px 18px rgba(181, 58, 47, 0.3);
  animation: afCancelPulse 1.3s ease-in-out infinite;
}
@keyframes afCancelPulse {
  0%, 100% { box-shadow: 0 0 0 3px var(--player-a-strong), 0 8px 18px rgba(181, 58, 47, 0.3); }
  50% { box-shadow: 0 0 0 4px var(--player-a-strong), 0 8px 24px rgba(181, 58, 47, 0.6); }
}
/* 目标角标（可吃/可走/同归）弹入 */
.af-card.af-valid-move::after,
.af-card.af-valid-cancel::after {
  animation-name: afBadgePop;
  animation-duration: 0.25s;
  animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
  animation-fill-mode: backwards;
}
@keyframes afBadgePop {
  from {
    transform: scale(0.4);
    opacity: 0;
  }
}
.af-card.af-valid-cancel::after {
  content: '同归';
  position: absolute;
  right: 5px;
  bottom: 5px;
  z-index: 2;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--player-a-strong);
  color: #fff;
  font-size: 0.56rem;
  font-weight: 800;
}
/* 你的回合可操作项轻微提饱和 */
.af-card.af-actionable:not(.af-selected):not(.af-valid-move):not(.af-valid-cancel) .af-card-inner {
  filter: saturate(1.05);
}
.af-card:disabled {
  cursor: default;
}
.af-card:focus-visible {
  outline: 3px solid var(--accent-light);
  outline-offset: 3px;
}
/* 按下反馈：静态线 .pressing 由 touchstart 驱动，React 线用 :active 等价映射 */
.af-card:active .af-card-inner {
  transform: scale(0.92);
  transition: transform 0.1s ease-out;
}
.af-card.af-flipped:active .af-card-inner {
  transform: rotateY(180deg) scale(0.92);
}

/* 底部提示与战绩行：静态线 .hint-text / .record-line */
.af-hint-text {
  text-align: center;
  font-size: 0.8rem;
  color: var(--text-light);
  padding-bottom: env(safe-area-inset-bottom, 0);
}
.af-record-line {
  text-align: center;
  font-size: 0.75rem;
  color: var(--text-light);
  opacity: 0.85;
  margin-top: 4px;
  padding-bottom: env(safe-area-inset-bottom, 0);
}

/* 结算弹窗：静态线 .modal / .modal-card；入场背景淡入 + 卡片带回弹上浮 */
.af-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 20px;
  animation: afModalFade 0.25s ease-out;
}
@keyframes afModalFade {
  from { opacity: 0; }
}
@keyframes afModalPop {
  from {
    opacity: 0;
    transform: translateY(26px) scale(0.9);
  }
}
.af-modal-card {
  background: var(--card-bg);
  border-radius: 16px;
  padding: 32px 24px;
  text-align: center;
  max-width: 340px;
  width: 100%;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  animation: afModalPop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.af-modal-card h2 {
  font-size: 1.4rem;
  font-weight: 700;
  margin-bottom: 8px;
}
/* 结果主题色：胜=橙、负=蓝、平=灰 */
.af-modal-card.af-result-win h2 { color: var(--accent); }
.af-modal-card.af-result-lose h2 { color: var(--player-b-strong); }
.af-modal-card.af-result-draw h2 { color: var(--text-light); }
.af-result-desc {
  font-size: 0.95rem;
  color: var(--text-light);
  margin-bottom: 20px;
}
.af-result-grid {
  display: flex;
  justify-content: center;
  gap: 32px;
  margin-bottom: 24px;
}
.af-result-grid > div {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.af-result-grid .label {
  font-size: 0.8rem;
  color: var(--text-light);
}
.af-result-grid strong {
  font-size: 1.8rem;
}
.af-primary-btn {
  width: 100%;
  padding: 14px;
  border: none;
  background: var(--accent);
  color: #fff;
  border-radius: var(--radius);
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}
.af-primary-btn:active {
  transform: scale(0.97);
}
/* 胜利彩带：彩纸片参数由 hook 生成，这里只负责飘落动画 */
.af-confetti {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.af-confetti span {
  position: absolute;
  top: -16px;
  left: var(--x, 50%);
  width: 8px;
  height: 14px;
  border-radius: 2px;
  background: var(--clr, var(--accent));
  opacity: 0;
  animation: afConfettiFall var(--dur, 2s) ease-in var(--delay, 0s) forwards;
}
@keyframes afConfettiFall {
  0% { opacity: 1; transform: translateY(0) rotate(0deg); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translateY(110vh) rotate(var(--rot, 540deg)); }
}

/* 桌面端棋盘放宽：静态线 min-width 768px */
@media (min-width: 768px) {
  .af-board {
    max-width: 400px;
  }
}
/* 横屏矮窗：静态线同款布局切换 */
@media (orientation: landscape) and (max-height: 500px) {
  .af-shell {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .af-header,
  .af-player-info {
    width: 100%;
  }
  .af-board-section {
    flex: none;
    width: 50%;
  }
  .af-hint-text {
    width: 50%;
    align-self: center;
  }
}
/* 减少动态效果偏好：与静态线逐一对应，关闭装饰动画、保留功能状态 */
@media (prefers-reduced-motion: reduce) {
  .af-restart-btn.af-armed { animation: none; }
  .af-header-tip { animation-duration: 1ms; }
  .af-thinking-dots .dot { animation: none; opacity: 0.7; }
  .af-card.af-flip-animating .af-card-inner { animation: none; }
  .af-card.af-flip-animating .af-card-front::after,
  .af-card.af-flip-animating::before { animation: none; content: none; }
  .af-card.af-move-entering .af-card-front { transition: none; }
  .af-card.af-capture-flash::before { animation: none; opacity: 0; }
  .af-card.af-cancel-out-flash .af-card-front,
  .af-card.af-cancel-out-flash .af-card-inner { animation: none; }
  .af-board.af-dealing .af-card,
  .af-card.af-selected .af-card-front,
  .af-card.af-valid-move,
  .af-card.af-valid-cancel,
  .af-card.af-valid-move::after,
  .af-card.af-valid-cancel::after,
  .af-card.af-capture-flash .af-card-inner,
  .af-card.af-capture-flash::after,
  .af-card.af-cancel-out-flash::after,
  .af-modal,
  .af-modal .af-modal-card,
  .af-player-pieces.af-bump { animation: none; }
  .af-card.af-capture-flash::after,
  .af-card.af-cancel-out-flash::after { content: none; }
  .af-confetti { display: none; }
}
`;

/* 目标格高亮类型：none=不高亮，move=可吃/可走，cancel=同级同归 */
type ValidMark = "none" | "move" | "cancel";

/* 选中棋子后该格是否高亮、高亮成哪种（静态线 renderBoard 的 valid-move/valid-cancel 判定） */
function cardValidMark(
  board: BoardCard[][],
  currentPlayer: Player,
  selected: CellPos | null,
  row: number,
  col: number,
): ValidMark {
  if (selected === null) return "none";
  if (!isValidMoveTarget(board, currentPlayer, selected, row, col)) return "none";
  return isCancelOutTarget(board, currentPlayer, selected, row, col) ? "cancel" : "move";
}

/* 卡片无障碍文案：静态线 getCardAriaLabel 逐字对齐 */
function cardAriaLabel(card: BoardCard, row: number, col: number): string {
  const position = `${row + 1}行${col + 1}列`;
  if (card.captured) return `${position}，空格`;
  if (!card.flipped) return `${position}，未翻开的牌`;
  return `${position}，${card.owner === "a" ? "你的" : "电脑的"}${ANIMALS[card.animal].name}`;
}

interface CardViewProps {
  card: BoardCard;
  row: number;
  col: number;
  /* 发牌动画的逐格延迟序号（写入 --cell-index 自定义属性） */
  cellIndex: number;
  flipAnimating: boolean;
  selected: boolean;
  valid: ValidMark;
  actionable: boolean;
  disabled: boolean;
  /* 走子/同归瞬态动画类（由 moveAnim 派生，随 moveAnim 清除自动摘下） */
  moveClass: string;
  onCardClick: (row: number, col: number) => void;
}

/* 单张卡：按钮只做占位与命中区，3D 翻转发生在内层（结构与静态线一致） */
function CardView({ card, row, col, cellIndex, flipAnimating, selected, valid, actionable, disabled, moveClass, onCardClick }: CardViewProps) {
  const flipped = card.flipped || card.captured;
  const ownerLabel = card.flipped && card.owner !== null ? (card.owner === "a" ? "你" : "电脑") : "";
  return (
    <button
      type="button"
      data-cell={`${row}-${col}`}
      style={{ "--cell-index": cellIndex } as CSSProperties}
      disabled={disabled}
      onClick={() => onCardClick(row, col)}
      aria-label={cardAriaLabel(card, row, col)}
      className={cn(
        "af-card",
        flipped && "af-flipped",
        card.captured && "af-captured",
        flipAnimating && "af-flip-animating",
        flipped && card.owner === "a" && "af-player-a",
        flipped && card.owner === "b" && "af-player-b",
        actionable && "af-actionable",
        selected && "af-selected",
        valid === "move" && "af-valid-move",
        valid === "cancel" && "af-valid-cancel",
        moveClass !== "" && moveClass,
      )}
    >
      <span className="af-card-inner" aria-hidden>
        <span className="af-card-face af-card-back" />
        <span className="af-card-face af-card-front">
          {ownerLabel !== "" && <span className="af-owner-badge">{ownerLabel}</span>}
          {card.captured ? (
            <span className="af-empty-label">空</span>
          ) : (
            <>
              <span className="af-animal-icon">{ANIMALS[card.animal].icon}</span>
              <span className="af-animal-name">{ANIMALS[card.animal].name}</span>
            </>
          )}
        </span>
      </span>
    </button>
  );
}

export default function AnimalFlipChessPage() {
  const { state, boardSize, onCardClick, handleRestartClick, playAgain } = useAnimalFlipChess();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const anim = state.moveAnim;
  /* 玩法提示条：同键 app_game_animal-flip-chess_howto_seen，文案逐字对齐静态 game-tip 挂载 */
  const tip = useGameTip("animal-flip-chess");

  /* —— 走子滑入（FLIP）：布局提交后、首次绘制前定格起点位移，再清掉让它滑回原位。
     时序与静态线 animateMoveSlide 一致：内联 transform → 强制回流 → 清空 → 0.26s 过渡。
     内联样式由本 effect 独占（React 不管理 card-front 的 style），不会与渲染互相覆盖 —— */
  useLayoutEffect(() => {
    if (!anim || anim.cancelOut) return;
    const boardEl = boardRef.current;
    if (!boardEl) return;
    const targetEl = boardEl.querySelector<HTMLElement>(`[data-cell="${anim.toRow}-${anim.toCol}"]`);
    if (!targetEl) return;
    const front = targetEl.querySelector<HTMLElement>(".af-card-front");
    if (!front) return;
    const fromEl = boardEl.querySelector<HTMLElement>(`[data-cell="${anim.fromRow}-${anim.fromCol}"]`);
    const tRect = targetEl.getBoundingClientRect();
    const fRect = fromEl !== null ? fromEl.getBoundingClientRect() : tRect;
    const dx = fRect.left + fRect.width / 2 - (tRect.left + tRect.width / 2);
    const dy = fRect.top + fRect.height / 2 - (tRect.top + tRect.height / 2);
    front.style.transition = "none";
    front.style.transform = `translate(${dx}px, ${dy}px)`;
    /* 强制回流，确保起点位移已提交，再清掉触发过渡 */
    void targetEl.offsetWidth;
    front.style.transition = "";
    front.style.transform = "";
    /* 每次动作 token 自增，驱动重放 */
  }, [anim?.token]);

  /* 双方在场棋子数（棋子栏与结算弹窗共用） */
  const countA = countPieces(state.board, "a");
  const countB = countPieces(state.board, "b");

  /* 回合指示文案：静态线 updateUI 逐分支对齐 */
  const turnText =
    state.phase === "end"
      ? "游戏结束"
      : state.aiThinking
        ? state.openingTurn
          ? "电脑先手"
          : "电脑思考中"
        : state.currentPlayer === "a"
          ? state.openingTurn
            ? "你先手"
            : "你的回合"
          : "电脑回合";

  /* 底部提示文案：hintOverride 锁定期优先，其余按静态线 updateHintText 分支 */
  const hintText =
    state.hintOverride !== null
      ? state.hintOverride
      : state.phase === "end"
        ? "本局结束，可以重新开始。"
        : state.aiThinking || state.currentPlayer === "b"
          ? state.openingTurn
            ? "电脑先手：正在思考第一步。"
            : "电脑回合：正在思考下一步。"
          : state.selected !== null
            ? "轮到你：点相邻高亮格移动或吃子。"
            : state.openingTurn
              ? "你先手：点背面牌翻开，或选择你的棋子移动吃子。"
              : "轮到你：点背面牌翻开，或选择你的棋子移动吃子。";

  /* 你的回合且可操作（静态线 actionable 类条件） */
  const humanTurn = state.phase === "play" && state.currentPlayer === "a" && !state.aiThinking;
  const cardsDisabled = state.phase === "end" || state.currentPlayer === "b" || state.aiThinking;

  return (
    <GameShell title="动物翻翻棋 - 游戏平台">
      <style>{AF_STYLES}</style>
      <main className="af-page min-h-[100dvh] overflow-x-hidden [-webkit-tap-highlight-color:transparent]">
        {/* 静态线 .game-shell：428px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <div className="af-shell mx-auto flex min-h-[100dvh] w-full max-w-[428px] flex-col gap-4 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] md:max-w-[480px]">
          <header className="af-header relative flex items-center justify-between">
            <div>
              <p className="af-eyebrow">Animal Chess</p>
              <h1 className="af-title">动物翻翻棋</h1>
            </div>
            {/* 动作提示气泡：token 变化重挂元素重放入场动画，1250ms 后由 hook 收起 */}
            {state.headerTip !== null && (
              <div key={state.headerTip.token} className="af-header-tip" role="status" aria-live="polite">
                {state.headerTip.message}
              </div>
            )}
            {/* 重开：首次点击布防 2500ms 二次确认，终局直接重开（行为在 hook 内） */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestartClick}
                aria-label="重新开始"
                className={cn("af-restart-btn", state.restartArmed && "af-armed")}
              >
                ↻
              </button>
              <button
                type="button"
                aria-label="查看玩法说明"
                aria-expanded={tip.tipVisible}
                className={gameTipHelpClass}
                onClick={tip.showTip}
              >
                ?
              </button>
            </div>
          </header>

          {/* 玩法提示条（首次进入自动展开，关闭一次不再出现；「?」可重开） */}
          {tip.tipVisible && (
            <GameTipBar
              text="点暗棋把它翻开，棋子走相邻格吃对方；大吃小、老鼠吃大象、同级同归于尽，吃光对方就赢。"
              onDismiss={tip.dismissTip}
            />
          )}

          <section className="af-player-info flex items-center justify-between gap-3" aria-label="玩家信息">
            <article
              className={cn("af-player-card af-player-a", state.phase === "play" && state.currentPlayer === "a" && "af-active")}
            >
              <span className="af-player-label">你</span>
              {/* 棋子数跳动：token 变化重挂重放（等价静态线 remove class + reflow + add） */}
              <span key={`a-${state.bumpAToken}`} className={cn("af-player-pieces", state.bumpA && "af-bump")}>
                {countA}
              </span>
            </article>
            <div className={cn("af-turn-indicator", state.phase === "play" && state.currentPlayer === "b" && "af-turn-b")}>
              <span>{turnText}</span>
              {state.phase === "play" && state.aiThinking && (
                <span className="af-thinking-dots" aria-hidden>
                  <span className="dot" />
                  <span className="dot" />
                  <span className="dot" />
                </span>
              )}
            </div>
            <article
              className={cn("af-player-card af-player-b", state.phase === "play" && state.currentPlayer === "b" && "af-active")}
            >
              <span className="af-player-label">电脑</span>
              <span key={`b-${state.bumpBToken}`} className={cn("af-player-pieces", state.bumpB && "af-bump")}>
                {countB}
              </span>
            </article>
          </section>

          <section className="af-board-section flex flex-1 items-center justify-center" aria-label="游戏棋盘">
            <div
              ref={boardRef}
              className={cn("af-board", state.dealing && "af-dealing")}
              style={{ gridTemplateColumns: `repeat(${boardSize}, 1fr)` }}
            >
              {state.board.flatMap((rowCards, r) =>
                rowCards.map((card, c) => {
                  /* 走子/同归瞬态动画类：由 moveAnim 派生（450ms 后 hook 清 moveAnim 自动摘下） */
                  let moveClass = "";
                  if (anim !== null) {
                    const isFrom = r === anim.fromRow && c === anim.fromCol;
                    const isTo = r === anim.toRow && c === anim.toCol;
                    if (anim.cancelOut) {
                      if (isFrom || isTo) moveClass = "af-cancel-out-flash";
                    } else if (isTo) {
                      moveClass = anim.capture ? "af-move-entering af-capture-flash" : "af-move-entering";
                    }
                  }
                  return (
                    <CardView
                      key={card.id}
                      card={card}
                      row={r}
                      col={c}
                      cellIndex={r * boardSize + c}
                      flipAnimating={state.flipAnimatingIds.includes(card.id)}
                      selected={state.selected !== null && state.selected.row === r && state.selected.col === c}
                      valid={cardValidMark(state.board, state.currentPlayer, state.selected, r, c)}
                      actionable={humanTurn && !card.captured && (!card.flipped || card.owner === "a")}
                      disabled={cardsDisabled}
                      moveClass={moveClass}
                      onCardClick={onCardClick}
                    />
                  );
                }),
              )}
            </div>
          </section>

          <p className="af-hint-text" style={state.hintOverride !== null ? { color: "var(--accent)" } : undefined}>
            {hintText}
          </p>
          <p className="af-record-line" aria-label="战绩">
            {`战绩 ${state.stats.wins}胜 ${state.stats.losses}负 ${state.stats.draws}平`}
          </p>
        </div>

        {/* 结算弹窗：phase=end 且有 result 时渲染，主题色随胜负切换 */}
        {state.phase === "end" && state.result !== null && (
          <section className="af-modal" aria-label="游戏结果">
            {state.confettiPieces.length > 0 && (
              <div className="af-confetti" aria-hidden>
                {state.confettiPieces.map((piece, index) => (
                  <span
                    key={index}
                    style={
                      {
                        "--x": `${piece.x}%`,
                        "--delay": `${piece.delay}s`,
                        "--dur": `${piece.dur}s`,
                        "--rot": `${piece.rot}deg`,
                        "--clr": piece.clr,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            )}
            <div
              role="dialog"
              aria-modal="true"
              className={cn(
                "af-modal-card",
                state.result.winner === "a" && "af-result-win",
                state.result.winner === "b" && "af-result-lose",
                state.result.winner === null && "af-result-draw",
              )}
            >
              <p className="af-eyebrow">Game Over</p>
              <h2>{state.result.winner === null ? "平局" : `${state.result.winner === "a" ? "你" : "电脑"}获胜！`}</h2>
              <p className="af-result-desc">{state.result.reason}</p>
              <div className="af-result-grid">
                <div>
                  <span className="label">你</span>
                  <strong>{countA}</strong>
                </div>
                <div>
                  <span className="label">电脑</span>
                  <strong>{countB}</strong>
                </div>
              </div>
              {/* 静态线 endGame 会 focus 再来一局按钮，autoFocus 等价实现 */}
              <button type="button" autoFocus onClick={playAgain} className="af-primary-btn">
                再来一局
              </button>
            </div>
          </section>
        )}
      </main>
    </GameShell>
  );
}
