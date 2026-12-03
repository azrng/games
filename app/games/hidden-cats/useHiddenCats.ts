/*
 * 找猫咪状态 Hook：关卡状态机 + canvas 场景渲染 + 视口平移缩放 + 点击命中流程
 * + 提示动画 + 计时器 + 连击 / 距离反馈 + 通关结算与存档持久化。
 * 行为对齐静态线 src/hidden-cats/script.js：场景优先用画册 webp 铺底（加载失败时
 * 回退种子线稿），猫咪用精灵图贴纸绘制；视图动画与提示脉冲沿用静态线的 3 处 rAF。
 * 引擎可变数据（猫咪点位、视口、随机游标）放 ref（渲染层 canvas 直读，不走 React 状态），
 * React 状态只承载 HUD 数值、弹层与瞬时特效，与 tetris 的组织方式一致。
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  BEST_LEVEL_KEY,
  CAT_POSE_COUNT,
  INTRO_SEEN_KEY,
  LEVEL_RECORDS_KEY,
  MAX_SCALE,
  MIN_SCALE,
  type CatPoint,
  type DifficultyTier,
  type LevelRecord,
  type Obstacle,
  calculateStars,
  decoyRegionsForScene,
  formatTime,
  generateLevelData,
  hitTest,
  nextCombo,
  parseBestLevel,
  parseLevelRecords,
  pickFrom,
  proximityMessage,
  seededRandom,
  starText,
  upsertLevelRecord,
} from "./logic";

/* ===== 资源地址：静态相对路径在 React 路由下会断，统一走 BASE_URL 绝对路径 ===== */
const ASSET_BASE = `${import.meta.env.BASE_URL}src/hidden-cats/assets/`;

/* ===== 绘制常量（与静态线逐值一致） ===== */
const SKETCH_LINE = "#8c7a6b";
const SKETCH_LIGHT = "#b8a696";
const CAT_LINE = "#8a5a3b";
const CAT_SPRITE_SIZE = 144;
const CAT_SPRITE_COLUMNS = 4;

/* 单块画布背板的最大边长（px）。部分 iOS Safari 的画布面积上限约
   1677 万像素（4096²）：高关卡 size≥2200 且 dpr≥2 时主画布+背景缓存
   双份背板可能分配失败导致白屏，需按尺寸反向钳制 dpr */
const MAX_CANVAS_EDGE = 4096;

type Ctx2D = CanvasRenderingContext2D;

/* ===== 绘制工具（静态线逐函数迁移，ctx 改为参数传入） ===== */

function sketchStyle(ctx: Ctx2D, width = 1.4, color = SKETCH_LINE): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}

function strokeEllipse(ctx: Ctx2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.stroke();
}

function drawCloud(ctx: Ctx2D, x: number, y: number, scale = 1, random: () => number = Math.random): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  sketchStyle(ctx, 1.5, SKETCH_LIGHT);
  const lift = (random() - 0.5) * 18;
  ctx.beginPath();
  ctx.moveTo(-86, 10);
  ctx.bezierCurveTo(-64, -24 + lift, -32, -24, -18, -4);
  ctx.bezierCurveTo(2, -44, 50, -38 + lift, 60, -2);
  ctx.bezierCurveTo(94, -4, 112, 14, 94, 32);
  ctx.lineTo(-72, 32);
  ctx.bezierCurveTo(-108, 30, -112, 14, -86, 10);
  ctx.stroke();
  ctx.restore();
}

function drawBird(ctx: Ctx2D, x: number, y: number, scale = 1, rotation = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  sketchStyle(ctx, 1.6, SKETCH_LINE);
  ctx.beginPath();
  ctx.moveTo(-52, 0);
  ctx.quadraticCurveTo(-22, -40, 0, -6);
  ctx.quadraticCurveTo(28, -42, 56, -2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(20, 6);
  ctx.lineTo(0, 12);
  ctx.stroke();
  ctx.restore();
}

function drawColosseum(ctx: Ctx2D, x: number, y: number, w: number, h: number, lean = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  sketchStyle(ctx, 2, SKETCH_LINE);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.16);
  ctx.quadraticCurveTo(w * 0.46, -h * 0.05, w, h * 0.12);
  ctx.lineTo(w * 0.92, h);
  ctx.lineTo(w * 0.05, h);
  ctx.closePath();
  ctx.stroke();

  for (let row = 0; row < 5; row++) {
    const yy = h * (0.2 + row * 0.16);
    ctx.beginPath();
    ctx.moveTo(w * 0.03, yy);
    ctx.quadraticCurveTo(w * 0.48, yy - h * 0.05, w * 0.96, yy);
    ctx.stroke();
  }

  for (let row = 0; row < 4; row++) {
    const yy = h * (0.27 + row * 0.16);
    for (let i = 0; i < 9; i++) {
      const ax = w * (0.1 + i * 0.09);
      const aw = w * 0.055;
      const ah = h * 0.09;
      ctx.beginPath();
      ctx.moveTo(ax, yy + ah);
      ctx.lineTo(ax, yy + ah * 0.38);
      ctx.quadraticCurveTo(ax + aw * 0.5, yy - ah * 0.25, ax + aw, yy + ah * 0.38);
      ctx.lineTo(ax + aw, yy + ah);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawLeaningTower(ctx: Ctx2D, x: number, y: number, w: number, h: number, lean = -0.08): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  sketchStyle(ctx, 2, SKETCH_LINE);
  ctx.strokeRect(0, 0, w, h);
  for (let row = 0; row < 7; row++) {
    const yy = h * (0.08 + row * 0.125);
    ctx.beginPath();
    ctx.moveTo(-w * 0.08, yy);
    ctx.lineTo(w * 1.08, yy);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const ax = w * (0.12 + i * 0.17);
      ctx.beginPath();
      ctx.moveTo(ax, yy + h * 0.08);
      ctx.lineTo(ax, yy + h * 0.03);
      ctx.quadraticCurveTo(ax + w * 0.055, yy - h * 0.02, ax + w * 0.11, yy + h * 0.03);
      ctx.lineTo(ax + w * 0.11, yy + h * 0.08);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStreetBlocks(ctx: Ctx2D, size: number, random: () => number): void {
  sketchStyle(ctx, 1.5, SKETCH_LINE);
  const baseY = size * (0.44 + random() * 0.05);
  const count = 6 + Math.floor(random() * 3);
  for (let i = 0; i < count; i++) {
    const x = size * (0.39 + i * (0.046 + random() * 0.015));
    const y = baseY - (i % 3) * size * (0.025 + random() * 0.018);
    const w = size * (0.055 + random() * 0.03);
    const h = size * (0.15 + random() * 0.08);
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.08, y);
    ctx.lineTo(x + w * 0.5, y - h * 0.18);
    ctx.lineTo(x + w * 1.08, y);
    ctx.stroke();
    for (let yy = y + h * 0.18; yy < y + h * 0.86; yy += h * 0.22) {
      for (let xx = x + w * 0.18; xx < x + w * 0.78; xx += w * 0.32) {
        ctx.strokeRect(xx, yy, w * 0.16, h * 0.12);
      }
    }
  }
}

function drawAirship(ctx: Ctx2D, size: number, random: () => number): void {
  const x = size * (0.48 + random() * 0.16);
  const y = size * (0.04 + random() * 0.06);
  const w = size * (0.22 + random() * 0.1);
  const h = size * (0.075 + random() * 0.035);
  ctx.save();
  sketchStyle(ctx, 1.7, SKETCH_LINE);
  strokeEllipse(ctx, x + w * 0.5, y + h * 0.5, w * 0.5, h * 0.5);
  for (let i = 1; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + w * (i / 6), y + h * 0.06);
    ctx.quadraticCurveTo(x + w * 0.52, y + h * 0.5, x + w * (i / 6), y + h * 0.94);
    ctx.stroke();
  }
  ctx.strokeRect(x + w * 0.26, y + h * 0.78, w * 0.32, h * 0.28);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.98, y + h * 0.5);
  ctx.lineTo(x + w * 1.1, y + h * 0.38);
  ctx.lineTo(x + w * 1.08, y + h * 0.62);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawArtistAndTable(ctx: Ctx2D, size: number, random: () => number): void {
  ctx.save();
  sketchStyle(ctx, 1.8, SKETCH_LINE);
  const cx = size * (0.79 + random() * 0.08);
  const cy = size * (0.18 + random() * 0.05);
  strokeEllipse(ctx, cx, cy, size * 0.04, size * 0.055);
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.045, cy - size * 0.05);
  ctx.quadraticCurveTo(cx, cy - size * 0.12, cx + size * 0.055, cy - size * 0.05);
  ctx.stroke();
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.055 + i * size * 0.014, cy + size * 0.05);
    ctx.quadraticCurveTo(cx - size * 0.03 + i * size * 0.01, cy + size * 0.13, cx - size * 0.015 + i * size * 0.01, cy + size * 0.19);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.07, cy + size * 0.08);
  ctx.lineTo(cx - size * 0.12, cy + size * 0.32);
  ctx.moveTo(cx + size * 0.07, cy + size * 0.08);
  ctx.lineTo(cx + size * 0.12, cy + size * 0.32);
  ctx.stroke();

  const tx = size * (0.61 + random() * 0.04);
  const ty = size * (0.56 + random() * 0.05);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(size * 0.98, ty + size * 0.04);
  ctx.lineTo(size * 0.93, size * 0.93);
  ctx.lineTo(tx - size * 0.03, size * 0.82);
  ctx.closePath();
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    strokeEllipse(ctx, tx + size * (0.06 + i * 0.035), ty + size * (0.09 + (i % 3) * 0.075), size * 0.035, size * 0.02, i * 0.35);
  }
  ctx.restore();
}

function drawHillsAndRoads(ctx: Ctx2D, size: number, random: () => number): void {
  sketchStyle(ctx, 1.4, SKETCH_LIGHT);
  for (let i = 0; i < 6; i++) {
    const y = size * (0.56 + i * (0.038 + random() * 0.012));
    ctx.beginPath();
    ctx.moveTo(size * 0.28, y);
    for (let x = size * 0.34; x < size * 0.68; x += size * 0.08) {
      ctx.quadraticCurveTo(x, y - size * 0.04, x + size * 0.07, y);
    }
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(size * 0.45, size * 0.95);
  ctx.bezierCurveTo(size * 0.5, size * 0.78, size * 0.58, size * 0.75, size * 0.63, size * 0.58);
  ctx.stroke();
}

function drawHarborScene(ctx: Ctx2D, size: number, random: () => number): void {
  drawCloud(ctx, size * (0.16 + random() * 0.08), size * (0.08 + random() * 0.06), size / 1250, random);
  drawCloud(ctx, size * (0.66 + random() * 0.14), size * (0.11 + random() * 0.05), size / 1180, random);
  drawBird(ctx, size * 0.78, size * 0.18, size / 1450, -0.08);

  sketchStyle(ctx, 1.5, SKETCH_LIGHT);
  for (let i = 0; i < 6; i++) {
    const y = size * (0.42 + i * 0.055);
    ctx.beginPath();
    ctx.moveTo(size * 0.04, y);
    for (let x = size * 0.12; x < size * 0.96; x += size * 0.11) {
      ctx.quadraticCurveTo(x, y - size * (0.018 + random() * 0.014), x + size * 0.08, y);
    }
    ctx.stroke();
  }

  sketchStyle(ctx, 1.9, SKETCH_LINE);
  const hulls = [
    { x: 0.08, y: 0.5, w: 0.34, h: 0.14, mast: 0.3 },
    { x: 0.52, y: 0.47, w: 0.38, h: 0.16, mast: 0.34 },
  ];
  hulls.forEach((boat) => {
    const x = size * (boat.x + random() * 0.025);
    const y = size * (boat.y + random() * 0.03);
    const w = size * boat.w;
    const h = size * boat.h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.quadraticCurveTo(x + w * 0.78, y + h, x + w * 0.18, y + h * 0.92);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.44, y);
    ctx.lineTo(x + w * 0.44, y - size * boat.mast);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.45, y - size * boat.mast * 0.94);
    ctx.lineTo(x + w * 0.45, y - size * boat.mast * 0.16);
    ctx.lineTo(x + w * 0.78, y - size * boat.mast * 0.18);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w * 0.41, y - size * boat.mast * 0.82);
    ctx.lineTo(x + w * 0.12, y - size * boat.mast * 0.12);
    ctx.lineTo(x + w * 0.41, y - size * boat.mast * 0.08);
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      strokeEllipse(ctx, x + w * (0.18 + i * 0.13), y + h * 0.32, size * 0.018, size * 0.012);
    }
  });

  sketchStyle(ctx, 1.6, SKETCH_LINE);
  for (let i = 0; i < 10; i++) {
    const x = size * (0.05 + i * 0.1 + random() * 0.012);
    ctx.beginPath();
    ctx.moveTo(x, size * 0.62);
    ctx.lineTo(x - size * 0.025, size * 0.9);
    ctx.moveTo(x + size * 0.035, size * 0.62);
    ctx.lineTo(x + size * 0.012, size * 0.9);
    ctx.stroke();
    ctx.strokeRect(x - size * 0.03, size * 0.62, size * 0.09, size * 0.024);
  }

  for (let i = 0; i < 8; i++) {
    const cx = size * (0.12 + random() * 0.78);
    const cy = size * (0.72 + random() * 0.18);
    strokeEllipse(ctx, cx, cy, size * (0.03 + random() * 0.02), size * 0.018, random() * 0.6);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.04, cy);
    ctx.lineTo(cx + size * 0.04, cy);
    ctx.stroke();
  }
}

function drawLibraryScene(ctx: Ctx2D, size: number, random: () => number): void {
  sketchStyle(ctx, 1.9, SKETCH_LINE);
  const shelfCount = 4;
  for (let row = 0; row < shelfCount; row++) {
    const y = size * (0.16 + row * 0.18);
    ctx.strokeRect(size * 0.06, y, size * 0.88, size * 0.12);
    ctx.beginPath();
    ctx.moveTo(size * 0.06, y + size * 0.12);
    ctx.lineTo(size * 0.94, y + size * 0.12);
    ctx.stroke();
    let x = size * 0.08;
    while (x < size * 0.91) {
      const w = size * (0.018 + random() * 0.018);
      const h = size * (0.07 + random() * 0.04);
      ctx.strokeRect(x, y + size * 0.11 - h, w, h);
      if (random() < 0.28) {
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y + size * 0.11 - h);
        ctx.lineTo(x + w * 0.5, y + size * 0.11);
        ctx.stroke();
      }
      x += w + size * (0.006 + random() * 0.01);
    }
  }

  sketchStyle(ctx, 1.7, SKETCH_LINE);
  const deskY = size * 0.78;
  ctx.strokeRect(size * 0.17, deskY, size * 0.66, size * 0.055);
  ctx.beginPath();
  ctx.moveTo(size * 0.22, deskY + size * 0.055);
  ctx.lineTo(size * 0.18, size * 0.94);
  ctx.moveTo(size * 0.78, deskY + size * 0.055);
  ctx.lineTo(size * 0.83, size * 0.94);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const x = size * (0.22 + i * 0.052);
    const y = deskY - size * (0.018 + random() * 0.05);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((random() - 0.5) * 0.35);
    ctx.strokeRect(-size * 0.025, -size * 0.018, size * 0.05, size * 0.036);
    ctx.restore();
  }

  sketchStyle(ctx, 1.3, SKETCH_LIGHT);
  for (let i = 0; i < 16; i++) {
    const x = size * (0.1 + random() * 0.8);
    const y = size * (0.1 + random() * 0.82);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + size * 0.025, y - size * 0.012, x + size * 0.055, y + size * 0.006);
    ctx.stroke();
  }
}

function drawGardenScene(ctx: Ctx2D, size: number, random: () => number): void {
  drawCloud(ctx, size * 0.18, size * 0.08, size / 1350, random);
  drawCloud(ctx, size * 0.72, size * 0.12, size / 1280, random);

  sketchStyle(ctx, 1.5, SKETCH_LIGHT);
  for (let i = 0; i < 5; i++) {
    const y = size * (0.56 + i * 0.055);
    ctx.beginPath();
    ctx.moveTo(size * 0.05, y);
    for (let x = size * 0.12; x < size * 0.96; x += size * 0.12) {
      ctx.quadraticCurveTo(x, y - size * (0.025 + random() * 0.015), x + size * 0.08, y);
    }
    ctx.stroke();
  }

  sketchStyle(ctx, 1.8, SKETCH_LINE);
  for (let i = 0; i < 7; i++) {
    const x = size * (0.08 + i * 0.135 + random() * 0.018);
    const y = size * (0.32 + random() * 0.08);
    const h = size * (0.28 + random() * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + h * 0.24);
    ctx.stroke();
    for (let b = 0; b < 4; b++) {
      const side = b % 2 === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y + h * (0.32 + b * 0.13));
      ctx.quadraticCurveTo(x + side * size * 0.055, y + h * (0.2 + b * 0.12), x + side * size * 0.11, y + h * (0.28 + b * 0.12));
      ctx.stroke();
    }
    strokeEllipse(ctx, x, y + h * 0.18, size * 0.055, size * 0.035, random() * 0.5);
  }

  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 8; i++) {
      const x = size * (0.08 + i * 0.115 + random() * 0.03);
      const y = size * (0.72 + row * 0.07 + random() * 0.025);
      ctx.beginPath();
      ctx.moveTo(x, y + size * 0.035);
      ctx.lineTo(x, y - size * 0.025);
      ctx.stroke();
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * size * 0.022, y - size * 0.04 + Math.sin(a) * size * 0.018, size * 0.012, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  sketchStyle(ctx, 1.6, SKETCH_LINE);
  ctx.beginPath();
  ctx.moveTo(size * 0.08, size * 0.84);
  ctx.quadraticCurveTo(size * 0.5, size * 0.96, size * 0.92, size * 0.84);
  ctx.stroke();
  const bhx = size * (0.72 + (random() - 0.5) * 0.04);
  const bhy = size * (0.34 + (random() - 0.5) * 0.03);
  ctx.strokeRect(bhx, bhy, size * 0.12, size * 0.1);
  ctx.beginPath();
  ctx.moveTo(bhx - size * 0.01, bhy);
  ctx.lineTo(bhx + size * 0.06, bhy - size * 0.07);
  ctx.lineTo(bhx + size * 0.13, bhy);
  ctx.stroke();
}

function drawKitchenTileBand(ctx: Ctx2D, size: number, xRatio: number, yRatio: number, cols: number, rows: number): void {
  const tileW = size * 0.07;
  const tileH = size * 0.045;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ctx.strokeRect(size * (xRatio + col * 0.085), size * (yRatio + row * 0.055), tileW, tileH);
    }
  }
}

function drawKitchenScene(ctx: Ctx2D, size: number, random: () => number): void {
  sketchStyle(ctx, 1.8, SKETCH_LINE);
  ctx.strokeRect(size * 0.06, size * 0.18, size * 0.88, size * 0.18);
  ctx.strokeRect(size * 0.08, size * 0.38, size * 0.84, size * 0.24);
  for (let i = 0; i < 8; i++) {
    const x = size * (0.1 + i * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, size * 0.18);
    ctx.lineTo(x, size * 0.36);
    ctx.moveTo(x, size * 0.38);
    ctx.lineTo(x, size * 0.62);
    ctx.stroke();
    ctx.strokeRect(x + size * 0.025, size * 0.45, size * 0.026, size * 0.012);
  }

  sketchStyle(ctx, 1.5, SKETCH_LINE);
  for (let i = 0; i < 7; i++) {
    const x = size * (0.14 + i * 0.11);
    const y = size * (0.22 + random() * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, size * 0.18);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (i % 2 === 0) {
      strokeEllipse(ctx, x, y + size * 0.035, size * 0.025, size * 0.045);
    } else {
      ctx.strokeRect(x - size * 0.018, y, size * 0.036, size * 0.075);
    }
  }

  const tableY = size * 0.74;
  sketchStyle(ctx, 1.9, SKETCH_LINE);
  ctx.strokeRect(size * 0.16, tableY, size * 0.68, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(size * 0.21, tableY + size * 0.06);
  ctx.lineTo(size * 0.17, size * 0.95);
  ctx.moveTo(size * 0.79, tableY + size * 0.06);
  ctx.lineTo(size * 0.83, size * 0.95);
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const x = size * (0.22 + random() * 0.56);
    const y = tableY - size * (0.02 + random() * 0.08);
    strokeEllipse(ctx, x, y, size * (0.025 + random() * 0.02), size * 0.016, random() * 0.6);
  }

  sketchStyle(ctx, 1.3, SKETCH_LIGHT);
  drawKitchenTileBand(ctx, size, 0.07, 0.045, 10, 2);
  drawKitchenTileBand(ctx, size, 0.07, 0.64, 10, 2);
}

/* 静态线博物馆场景为固定坐标绘制，random 参数仅为统一 drawer 签名保留 */
function drawMuseumScene(ctx: Ctx2D, size: number, _random: () => number): void {
  sketchStyle(ctx, 2, SKETCH_LINE);
  ctx.beginPath();
  ctx.moveTo(size * 0.08, size * 0.22);
  ctx.lineTo(size * 0.5, size * 0.08);
  ctx.lineTo(size * 0.92, size * 0.22);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeRect(size * 0.12, size * 0.22, size * 0.76, size * 0.52);
  for (let i = 0; i < 6; i++) {
    const x = size * (0.18 + i * 0.125);
    ctx.beginPath();
    ctx.moveTo(x, size * 0.26);
    ctx.lineTo(x, size * 0.72);
    ctx.moveTo(x - size * 0.035, size * 0.26);
    ctx.lineTo(x + size * 0.035, size * 0.26);
    ctx.moveTo(x - size * 0.04, size * 0.72);
    ctx.lineTo(x + size * 0.04, size * 0.72);
    ctx.stroke();
  }

  const frames = [
    { x: 0.16, y: 0.33, w: 0.16, h: 0.14 },
    { x: 0.42, y: 0.31, w: 0.18, h: 0.16 },
    { x: 0.68, y: 0.34, w: 0.15, h: 0.13 },
  ];
  frames.forEach((frame, index) => {
    const x = size * frame.x;
    const y = size * frame.y;
    const w = size * frame.w;
    const h = size * frame.h;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeRect(x + size * 0.012, y + size * 0.012, w - size * 0.024, h - size * 0.024);
    ctx.beginPath();
    if (index === 0) {
      ctx.moveTo(x + w * 0.18, y + h * 0.75);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.25, x + w * 0.82, y + h * 0.72);
    } else if (index === 1) {
      ctx.arc(x + w * 0.5, y + h * 0.5, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x + w * 0.18, y + h * 0.2);
      ctx.lineTo(x + w * 0.82, y + h * 0.8);
      ctx.moveTo(x + w * 0.82, y + h * 0.2);
      ctx.lineTo(x + w * 0.18, y + h * 0.8);
    }
    ctx.stroke();
  });

  sketchStyle(ctx, 1.6, SKETCH_LINE);
  for (let i = 0; i < 4; i++) {
    const x = size * (0.2 + i * 0.18);
    ctx.strokeRect(x, size * 0.78, size * 0.11, size * 0.08);
    strokeEllipse(ctx, x + size * 0.055, size * 0.74, size * 0.035, size * 0.05);
  }

  sketchStyle(ctx, 1.2, SKETCH_LIGHT);
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(size * (0.08 + i * 0.12), size * 0.9);
    ctx.lineTo(size * (0.18 + i * 0.12), size * 0.78);
    ctx.stroke();
  }
}

function drawTravelScene(ctx: Ctx2D, size: number, random: () => number): void {
  const cloudCount = 4 + Math.floor(random() * 3);
  for (let i = 0; i < cloudCount; i++) {
    drawCloud(ctx, size * (0.08 + random() * 0.86), size * (0.04 + random() * 0.16), size / (1050 + random() * 360), random);
  }

  drawAirship(ctx, size, random);

  const birdCount = 2 + Math.floor(random() * 4);
  for (let i = 0; i < birdCount; i++) {
    drawBird(ctx, size * (0.04 + random() * 0.3), size * (0.06 + random() * 0.2), size / (1200 + random() * 500), random() - 0.5);
  }

  const colosseumX = size * (0.005 + random() * 0.035);
  drawColosseum(ctx, colosseumX, size * (0.29 + random() * 0.04), size * (0.25 + random() * 0.06), size * (0.42 + random() * 0.08), (random() - 0.5) * 0.06);
  drawLeaningTower(ctx, size * (0.27 + random() * 0.06), size * (0.18 + random() * 0.06), size * (0.12 + random() * 0.04), size * (0.54 + random() * 0.08), -0.12 + random() * 0.08);
  drawStreetBlocks(ctx, size, random);
  drawHillsAndRoads(ctx, size, random);
  drawArtistAndTable(ctx, size, random);
}

const SCENE_DRAWERS: Record<string, (ctx: Ctx2D, size: number, random: () => number) => void> = {
  travel: drawTravelScene,
  harbor: drawHarborScene,
  library: drawLibraryScene,
  garden: drawGardenScene,
  kitchen: drawKitchenScene,
  museum: drawMuseumScene,
};

function drawGardenTexture(ctx: Ctx2D, size: number, random: () => number, boost: number): void {
  sketchStyle(ctx, 1, "rgba(117,123,132,0.62)");
  const count = Math.floor(40 * boost);
  for (let i = 0; i < count; i++) {
    const x = size * (0.06 + random() * 0.88);
    const y = size * (0.56 + random() * 0.36);
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.018);
    ctx.quadraticCurveTo(x + size * 0.018, y - size * 0.02, x + size * 0.04, y + size * 0.012);
    ctx.moveTo(x, y + size * 0.018);
    ctx.quadraticCurveTo(x - size * 0.018, y - size * 0.015, x - size * 0.034, y + size * 0.008);
    ctx.stroke();
  }
}

function drawKitchenTexture(ctx: Ctx2D, size: number, random: () => number, boost: number): void {
  sketchStyle(ctx, 1, "rgba(117,123,132,0.64)");
  const count = Math.floor(26 * boost);
  for (let i = 0; i < count; i++) {
    const x = size * (0.08 + random() * 0.84);
    const y = size * (0.18 + random() * 0.66);
    if (random() < 0.5) {
      strokeEllipse(ctx, x, y, size * (0.018 + random() * 0.016), size * 0.01, random() * 0.4);
    } else {
      ctx.strokeRect(x, y, size * (0.018 + random() * 0.02), size * (0.024 + random() * 0.02));
    }
  }
}

function drawMuseumTexture(ctx: Ctx2D, size: number, random: () => number, boost: number): void {
  sketchStyle(ctx, 1, "rgba(117,123,132,0.58)");
  const count = Math.floor(22 * boost);
  for (let i = 0; i < count; i++) {
    const x = size * (0.1 + random() * 0.78);
    const y = size * (0.22 + random() * 0.64);
    const w = size * (0.035 + random() * 0.035);
    const h = size * (0.028 + random() * 0.03);
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, y + h * 0.72);
    ctx.lineTo(x + w * 0.45, y + h * 0.36);
    ctx.lineTo(x + w * 0.82, y + h * 0.68);
    ctx.stroke();
  }
}

const SCENE_TEXTURES: Record<string, (ctx: Ctx2D, size: number, random: () => number, boost: number) => void> = {
  garden: drawGardenTexture,
  kitchen: drawKitchenTexture,
  museum: drawMuseumTexture,
};

function drawSceneTexture(ctx: Ctx2D, sceneTemplate: string, difficulty: DifficultyTier, size: number, random: () => number): void {
  const textureFn = SCENE_TEXTURES[sceneTemplate];
  if (textureFn) {
    textureFn(ctx, size, random, difficulty.textureBoost || 1);
  }
}

/* 干扰物：残缺的猫形线条（圆头带双耳起伏但没有完整身体），
   与真猫同一造型语言，颜色更淡、只有线条没有填充，保持可区分 */
function drawCatDecoy(ctx: Ctx2D, x: number, y: number, size: number, rotation = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  const s = size;
  const M = (px: number, py: number): void => ctx.moveTo(px * s, py * s);
  const C = (x1: number, y1: number, x2: number, y2: number, px: number, py: number): void => ctx.bezierCurveTo(x1 * s, y1 * s, x2 * s, y2 * s, px * s, py * s);
  const Q = (x1: number, y1: number, px: number, py: number): void => ctx.quadraticCurveTo(x1 * s, y1 * s, px * s, py * s);
  sketchStyle(ctx, Math.max(1.4, s * 0.05), SKETCH_LIGHT);
  /* 圆头轮廓（开放弧，带双耳起伏） */
  ctx.beginPath();
  M(-0.26, -0.02);
  C(-0.3, -0.18, -0.26, -0.32, -0.18, -0.38);
  Q(-0.16, -0.5, -0.1, -0.52);
  Q(-0.04, -0.44, 0.02, -0.42);
  Q(0.06, -0.52, 0.13, -0.53);
  Q(0.19, -0.46, 0.2, -0.36);
  C(0.27, -0.28, 0.28, -0.16, 0.24, -0.04);
  ctx.stroke();
  /* 残缺的背部弧线 */
  ctx.beginPath();
  M(-0.3, 0.1);
  C(-0.08, 0.22, 0.18, 0.2, 0.38, 0.08);
  ctx.stroke();
  /* 尾巴样弧线 */
  ctx.beginPath();
  M(0.32, 0.12);
  Q(0.55, 0.02, 0.44, -0.22);
  ctx.stroke();
  ctx.restore();
}

function drawDenseLinework(ctx: Ctx2D, sceneTemplate: string, difficulty: DifficultyTier, size: number, random: () => number): void {
  const textureBoost = difficulty.textureBoost || 1;
  sketchStyle(ctx, 1, "rgba(117,123,132,0.72)");
  const windowCount = Math.floor((75 + Math.floor(random() * 45)) * textureBoost);
  for (let i = 0; i < windowCount; i++) {
    const x = size * (0.03 + random() * 0.92);
    const y = size * (0.18 + random() * 0.68);
    const w = size * (0.012 + random() * 0.018);
    const h = size * (0.018 + random() * 0.026);
    if (random() < 0.55) {
      ctx.strokeRect(x, y, w, h);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, y);
      ctx.lineTo(x + w * 0.5, y + h);
      ctx.moveTo(x, y + h * 0.5);
      ctx.lineTo(x + w, y + h * 0.5);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + h * 0.35);
      ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.15, x + w, y + h * 0.35);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
    }
  }

  const textureCount = Math.floor((95 + Math.floor(random() * 60)) * textureBoost);
  for (let i = 0; i < textureCount; i++) {
    const x = size * random();
    const y = size * random();
    const len = size * (0.015 + random() * 0.035);
    const angle = random() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(angle + 0.8) * len * 0.45,
      y + Math.sin(angle + 0.8) * len * 0.45,
      x + Math.cos(angle) * len,
      y + Math.sin(angle) * len,
    );
    ctx.stroke();
  }

  const decoyCount = difficulty.decoyBase + Math.floor(random() * 12);
  const decoyRegions = decoyRegionsForScene(sceneTemplate);
  for (let i = 0; i < decoyCount; i++) {
    const region = pickFrom(decoyRegions, random);
    drawCatDecoy(
      ctx,
      size * (region.xMin + random() * (region.xMax - region.xMin)),
      size * (region.yMin + random() * (region.yMax - region.yMin)),
      size * (0.018 + random() * 0.014),
      random() * 1.2 - 0.6,
    );
  }
}

/* 绘制干扰物 */
function drawObstacle(ctx: Ctx2D, o: Obstacle): void {
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.rotate(o.rotation);
  ctx.scale(o.scale, o.scale);
  ctx.strokeStyle = SKETCH_LINE;
  ctx.lineWidth = 1.4;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const s = o.size;

  switch (o.type) {
    case "tree":
      ctx.beginPath();
      ctx.moveTo(0, s * 0.4);
      ctx.lineTo(0, -s * 0.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.3, s * 0.1);
      ctx.lineTo(0, -s * 0.35);
      ctx.lineTo(s * 0.3, s * 0.1);
      ctx.closePath();
      ctx.stroke();
      break;
    case "house":
      ctx.strokeRect(-s * 0.3, -s * 0.1, s * 0.6, s * 0.5);
      ctx.beginPath();
      ctx.moveTo(-s * 0.35, -s * 0.1);
      ctx.lineTo(0, -s * 0.4);
      ctx.lineTo(s * 0.35, -s * 0.1);
      ctx.closePath();
      ctx.stroke();
      break;
    case "flower":
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.lineTo(0, -s * 0.05);
      ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * s * 0.12, -s * 0.15 + Math.sin(a) * s * 0.12, s * 0.07, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    case "bottle":
      ctx.beginPath();
      ctx.moveTo(-s * 0.1, -s * 0.35);
      ctx.lineTo(-s * 0.1, -s * 0.2);
      ctx.lineTo(-s * 0.2, -s * 0.15);
      ctx.lineTo(-s * 0.2, s * 0.3);
      ctx.lineTo(s * 0.2, s * 0.3);
      ctx.lineTo(s * 0.2, -s * 0.15);
      ctx.lineTo(s * 0.1, -s * 0.2);
      ctx.lineTo(s * 0.1, -s * 0.35);
      ctx.stroke();
      break;
    case "book":
      ctx.strokeRect(-s * 0.25, -s * 0.2, s * 0.5, s * 0.4);
      ctx.beginPath();
      ctx.moveTo(-s * 0.05, -s * 0.2);
      ctx.lineTo(-s * 0.05, s * 0.2);
      ctx.stroke();
      break;
    case "star":
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const outerA = ((i * 72 - 90) * Math.PI) / 180;
        const innerA = ((i * 72 + 36 - 90) * Math.PI) / 180;
        const ox = Math.cos(outerA) * s * 0.25;
        const oy = Math.sin(outerA) * s * 0.25;
        const ix = Math.cos(innerA) * s * 0.1;
        const iy = Math.sin(innerA) * s * 0.1;
        if (i === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
        ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    case "cloud":
      ctx.beginPath();
      ctx.arc(-s * 0.15, 0, s * 0.15, 0, Math.PI * 2);
      ctx.arc(s * 0.05, -s * 0.08, s * 0.18, 0, Math.PI * 2);
      ctx.arc(s * 0.2, 0, s * 0.13, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "fish":
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.25, s * 0.12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 0.2, 0);
      ctx.lineTo(s * 0.38, -s * 0.1);
      ctx.lineTo(s * 0.38, s * 0.1);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.1, -s * 0.02, s * 0.02, 0, Math.PI * 2);
      ctx.fillStyle = SKETCH_LINE;
      ctx.fill();
      break;
    case "mushroom":
      ctx.beginPath();
      ctx.moveTo(-s * 0.05, s * 0.25);
      ctx.lineTo(-s * 0.05, 0);
      ctx.lineTo(s * 0.05, 0);
      ctx.lineTo(s * 0.05, s * 0.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.05, s * 0.2, s * 0.15, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "window":
      ctx.strokeRect(-s * 0.22, -s * 0.3, s * 0.44, s * 0.6);
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.3);
      ctx.lineTo(0, s * 0.3);
      ctx.moveTo(-s * 0.22, 0);
      ctx.lineTo(s * 0.22, 0);
      ctx.stroke();
      break;
    case "plate":
      strokeEllipse(ctx, 0, 0, s * 0.34, s * 0.2, 0.08);
      strokeEllipse(ctx, 0, 0, s * 0.2, s * 0.1, 0.08);
      break;
    case "leaf":
      ctx.beginPath();
      ctx.moveTo(-s * 0.28, s * 0.18);
      ctx.quadraticCurveTo(0, -s * 0.36, s * 0.3, s * 0.16);
      ctx.quadraticCurveTo(0, s * 0.28, -s * 0.28, s * 0.18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, s * 0.16);
      ctx.lineTo(s * 0.2, -s * 0.08);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawSceneBackground(ctx: Ctx2D, sceneTemplate: string, difficulty: DifficultyTier, size: number, random: () => number): void {
  ctx.fillStyle = "#fffbf0";
  ctx.fillRect(0, 0, size, size);
  const drawer = SCENE_DRAWERS[sceneTemplate] || SCENE_DRAWERS.travel;
  drawer(ctx, size, random);
  drawSceneTexture(ctx, sceneTemplate, difficulty, size, random);
  drawDenseLinework(ctx, sceneTemplate, difficulty, size, random);
}

/* ===== 猫咪绘制 ===== */

/*
 * 描绘猫咪的躯干剪影（单个闭合路径，供贴纸层填充+描边）。
 * 儿童简笔画比例：躯干浑圆饱满，具体形状按姿势区分；
 * 头、耳、尾在 drawCat 中按"贴纸层叠"补齐（后画的填充
 * 会盖住先画部位的交线，避免旧版多形状叠加暴露内部线条）。
 */
function traceCatOutline(ctx: Ctx2D, pose: number, s: number): void {
  ctx.beginPath();
  if (pose === 0) {
    /* 正面坐姿：梨形圆身 */
    ctx.ellipse(0, 0.16 * s, 0.3 * s, 0.28 * s, 0, 0, Math.PI * 2);
  } else if (pose === 1) {
    /* 面包蹲：横向圆 loaf */
    ctx.ellipse(-0.08 * s, 0.18 * s, 0.4 * s, 0.24 * s, 0, 0, Math.PI * 2);
  } else if (pose === 2) {
    /* 蜷睡：大圆球 */
    ctx.arc(-0.05 * s, 0.1 * s, 0.4 * s, 0, Math.PI * 2);
  } else if (pose === 3) {
    /* 站立：横向胶囊身 */
    ctx.ellipse(-0.05 * s, 0.05 * s, 0.34 * s, 0.2 * s, 0, 0, Math.PI * 2);
  } else if (pose === 4) {
    /* 伸懒腰：前低后高的斜长身 */
    ctx.ellipse(0.1 * s, 0.0 * s, 0.42 * s, 0.17 * s, -0.42, 0, Math.PI * 2);
  } else if (pose === 5) {
    /* 拱背：半圆拱形背 */
    ctx.arc(-0.02 * s, 0.26 * s, 0.4 * s, Math.PI, Math.PI * 2);
    ctx.closePath();
  } else if (pose === 6) {
    /* 趴平：贴地的扁宽身 */
    ctx.ellipse(-0.02 * s, 0.2 * s, 0.4 * s, 0.15 * s, 0, 0, Math.PI * 2);
  } else {
    /* 回望：朝左的横向圆身 */
    ctx.ellipse(0.08 * s, 0.16 * s, 0.36 * s, 0.22 * s, 0, 0, Math.PI * 2);
  }
}

/* 闭眼弧（"∪"形安睡眼） */
function drawSleepyEye(ctx: Ctx2D, x: number, y: number, s: number, r = 0.05): void {
  ctx.beginPath();
  ctx.arc(x * s, y * s, r * s, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
}

/* 贴纸层：一次 beginPath 内画完形状后填充+描边 */
function sticker(ctx: Ctx2D, shape: () => void): void {
  ctx.beginPath();
  shape();
  ctx.fill();
  ctx.stroke();
}

/* 圆角三角耳：耳基埋进头部（被头贴纸层盖住），耳尖伸出到头缘上方 */
function drawCatEar(ctx: Ctx2D, hx: number, hy: number, hr: number, s: number, dir: number): void {
  const bx2 = hx + dir * hr * 0.25; // 耳基内侧（头圆内）
  const bx = hx + dir * hr * 0.72; // 耳基外侧（头圆内）
  const tipx = hx + dir * hr * 1.05; // 耳尖略向外撇
  const tipy = hy - hr - 0.16; // 高出头顶
  sticker(ctx, () => {
    ctx.moveTo(bx2 * s, (hy - hr * 0.72) * s);
    ctx.quadraticCurveTo(bx * s, (hy - hr * 0.95) * s, tipx * s, tipy * s);
    ctx.quadraticCurveTo((bx + dir * 0.03) * s, (hy - hr * 0.55) * s, bx * s, (hy - hr * 0.42) * s);
    ctx.closePath();
  });
}

/* 精灵图与场景图缓存：模块级共享，一次加载全关复用（与静态线一致） */
let catSprites: HTMLImageElement | null = null;
const sceneImages: Record<string, HTMLImageElement> = {};

function drawCatFallback(ctx: Ctx2D, cx: number, cy: number, size: number, rotation: number, variant: number, found: boolean): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  const s = size;
  const pose = variant % 8;
  /* 回望姿势头朝左，脸部细节需要镜像 */
  const facing = pose === 7 ? -1 : 1;
  /* 未找到：淡奶油暖底若隐若现；找到：亮橙点亮庆祝 */
  const fillColor = found ? "rgba(255, 152, 56, 0.55)" : "rgba(255, 216, 168, 0.14)";
  const lineColor = found ? "#d97706" : CAT_LINE;
  const detailColor = found ? "#b45309" : "#7a4a28";

  ctx.fillStyle = fillColor;
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = Math.max(2.2, s * 0.06);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  /* 各姿势的头部圆心/半径与身体形状（单位坐标 ×s） */
  let hx = 0;
  let hy = -0.28;
  let hr = 0.3; // 正面坐姿默认
  if (pose === 1) { hx = 0.3; hy = -0.2; hr = 0.24; }
  else if (pose === 2) { hx = 0.26; hy = -0.24; hr = 0.22; }
  else if (pose === 3) { hx = 0.34; hy = -0.24; hr = 0.24; }
  else if (pose === 4) { hx = -0.46; hy = 0.12; hr = 0.21; }
  else if (pose === 5) { hx = 0.34; hy = 0.02; hr = 0.23; }
  else if (pose === 6) { hx = 0.3; hy = -0.04; hr = 0.23; }
  else if (pose === 7) { hx = -0.28; hy = -0.18; hr = 0.24; }

  /* 1) 尾巴（最底层，粗笔触曲线） */
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = Math.max(2.4, s * 0.075);
  ctx.beginPath();
  if (pose === 0) {
    /* 从身左后绕到身前的粗尾巴 */
    ctx.moveTo(-0.26 * s, 0.34 * s);
    ctx.bezierCurveTo(-0.52 * s, 0.42 * s, -0.5 * s, 0.1 * s, -0.24 * s, 0.1 * s);
  } else if (pose === 1) {
    /* 沿身前收拢 */
    ctx.moveTo(-0.42 * s, 0.28 * s);
    ctx.bezierCurveTo(-0.56 * s, 0.34 * s, -0.46 * s, 0.44 * s, -0.26 * s, 0.4 * s);
    ctx.bezierCurveTo(-0.12 * s, 0.37 * s, -0.02 * s, 0.34 * s, 0.06 * s, 0.3 * s);
  } else if (pose === 2) {
    /* 环抱身前，尾尖收到脸颊旁 */
    ctx.moveTo(-0.4 * s, 0.16 * s);
    ctx.bezierCurveTo(-0.34 * s, 0.4 * s, -0.06 * s, 0.5 * s, 0.18 * s, 0.36 * s);
    ctx.bezierCurveTo(0.3 * s, 0.28 * s, 0.36 * s, 0.16 * s, 0.36 * s, 0.04 * s);
  } else {
    /* S 形上翘 */
    ctx.moveTo(-0.34 * s, -0.02 * s);
    ctx.bezierCurveTo(-0.52 * s, -0.1 * s, -0.54 * s, -0.34 * s, -0.4 * s, -0.44 * s);
  }
  if (pose === 4) {
    /* 伸懒腰：从高抬的臀部向上翘 */
    ctx.moveTo(0.45 * s, -0.15 * s);
    ctx.bezierCurveTo(0.63 * s, -0.27 * s, 0.61 * s, -0.45 * s, 0.47 * s, -0.51 * s);
  } else if (pose === 5) {
    /* 拱背：尾根在左，尾尖上勾 */
    ctx.moveTo(-0.38 * s, 0.18 * s);
    ctx.bezierCurveTo(-0.56 * s, 0.26 * s, -0.58 * s, -0.02 * s, -0.44 * s, -0.12 * s);
  } else if (pose === 6) {
    /* 趴平：贴地绕到身前 */
    ctx.moveTo(-0.36 * s, 0.28 * s);
    ctx.bezierCurveTo(-0.52 * s, 0.34 * s, -0.5 * s, 0.44 * s, -0.32 * s, 0.42 * s);
  } else if (pose === 7) {
    /* 回望：尾从右后方上扬 */
    ctx.moveTo(0.4 * s, 0.1 * s);
    ctx.bezierCurveTo(0.56 * s, 0.02 * s, 0.58 * s, -0.18 * s, 0.46 * s, -0.28 * s);
  }
  ctx.stroke();

  ctx.lineWidth = Math.max(2.2, s * 0.06);

  /* 2) 站立/伸懒腰/趴平姿势先补腿脚 */
  if (pose === 3) {
    ctx.beginPath();
    ctx.moveTo(-0.2 * s, 0.22 * s);
    ctx.lineTo(-0.2 * s, 0.44 * s);
    ctx.moveTo(0.12 * s, 0.22 * s);
    ctx.lineTo(0.12 * s, 0.44 * s);
    ctx.stroke();
  } else if (pose === 4) {
    /* 前爪向前下方伸展 */
    ctx.beginPath();
    ctx.moveTo(-0.26 * s, 0.18 * s);
    ctx.lineTo(-0.46 * s, 0.28 * s);
    ctx.moveTo(-0.18 * s, 0.24 * s);
    ctx.lineTo(-0.38 * s, 0.34 * s);
    ctx.stroke();
  } else if (pose === 6) {
    /* 趴平：下巴前的小前爪 */
    ctx.beginPath();
    ctx.moveTo(0.38 * s, 0.24 * s);
    ctx.lineTo(0.38 * s, 0.4 * s);
    ctx.moveTo(0.48 * s, 0.2 * s);
    ctx.lineTo(0.48 * s, 0.36 * s);
    ctx.stroke();
  }

  /* 3) 耳朵（会被头部覆盖耳根） */
  drawCatEar(ctx, hx, hy, hr, s, -1);
  drawCatEar(ctx, hx, hy, hr, s, 1);

  /* 4) 身体贴纸层 */
  sticker(ctx, () => traceCatOutline(ctx, pose, s));

  /* 5) 头部贴纸层（盖住耳根与身体交线） */
  sticker(ctx, () => {
    ctx.arc(hx * s, hy * s, hr * s, 0, Math.PI * 2);
  });

  /* 6) 脸部细节：闭眼 + 小鼻头 + 胡须（更轻的笔触） */
  const detailWidth = Math.max(1.5, s * 0.035);
  const whiskerSpread = 0.12;
  ctx.strokeStyle = detailColor;
  ctx.lineWidth = detailWidth;

  const eyeY = hy + 0.02;
  const noseY = hy + 0.1;
  drawSleepyEye(ctx, hx - facing * hr * 0.42, eyeY, s, 0.045);
  if (pose === 0) drawSleepyEye(ctx, hx + facing * hr * 0.42, eyeY, s, 0.045);
  /* 小三角鼻头 */
  ctx.beginPath();
  ctx.moveTo((hx - 0.022) * s, (noseY - 0.012) * s);
  ctx.lineTo((hx + 0.022) * s, (noseY - 0.012) * s);
  ctx.lineTo(hx * s, (noseY + 0.018) * s);
  ctx.closePath();
  ctx.fillStyle = detailColor;
  ctx.fill();
  ctx.fillStyle = fillColor;
  /* 胡须（朝向侧伸出） */
  const wx = hx + facing * hr * 0.86;
  ctx.beginPath();
  ctx.moveTo((wx - facing * 0.02) * s, (hy + 0.06) * s);
  ctx.quadraticCurveTo((wx + facing * 0.06) * s, (hy + 0.03) * s, (wx + facing * 0.13) * s, (hy + 0.02 - whiskerSpread * 0.4) * s);
  ctx.moveTo((wx - facing * 0.02) * s, (hy + 0.11) * s);
  ctx.quadraticCurveTo((wx + facing * 0.06) * s, (hy + 0.1) * s, (wx + facing * 0.13) * s, (hy + 0.09 + whiskerSpread * 0.4) * s);
  ctx.stroke();

  ctx.restore();
}

function drawCat(ctx: Ctx2D, cx: number, cy: number, size: number, rotation: number, variant: number, found: boolean, hasSceneImage: boolean): void {
  if (!catSprites) {
    drawCatFallback(ctx, cx, cy, size, rotation, variant, found);
    return;
  }

  const pose = variant % CAT_POSE_COUNT;
  const spriteX = (pose % CAT_SPRITE_COLUMNS) * CAT_SPRITE_SIZE;
  const spriteY = Math.floor(pose / CAT_SPRITE_COLUMNS) * CAT_SPRITE_SIZE;
  const half = size * 0.64;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  if (found) {
    ctx.fillStyle = "rgba(255, 152, 56, 0.38)";
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = Math.max(2.2, size * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, half, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    /* 细密插画需要保留适度底色，才能分辨猫咪轮廓。 */
    ctx.globalCompositeOperation = hasSceneImage ? "source-over" : "multiply";
    ctx.globalAlpha = 0.8;
  }
  ctx.drawImage(catSprites, spriteX, spriteY, CAT_SPRITE_SIZE, CAT_SPRITE_SIZE, -half, -half, half * 2, half * 2);
  ctx.restore();
}

/* ===== 引擎可变状态（canvas 直读，不走 React 状态） ===== */

interface HiddenCatsEngine {
  level: number;
  size: number;
  levelSeed: number;
  sceneTemplate: string;
  difficulty: DifficultyTier;
  sceneSeed: number;
  hintSeed: number;
  cats: CatPoint[];
  obstacles: Obstacle[];
  totalCats: number;
  foundCount: number;
  steps: number;
  hints: number;
  startTime: number | null;
  elapsed: number;
  won: boolean;
  scale: number;
  minScale: number;
  offsetX: number;
  offsetY: number;
  dpr: number;
  backgroundCanvas: HTMLCanvasElement | null;
  hintRandom: () => number;
  lastFoundAt: number;
  comboCount: number;
  maxCombo: number;
  ready: boolean;
}

/* HUD 快照：从引擎同步到 React 状态的数值 */
export interface HiddenCatsHud {
  level: number;
  sceneTemplate: string;
  steps: number;
  hints: number;
  foundCount: number;
  totalCats: number;
  won: boolean;
  maxCombo: number;
}

/* 结算弹窗数据（winOpen 时有效） */
export interface WinResultData {
  stars: number;
  bestLevel: number;
  levelBest: LevelRecord | null;
  maxCombo: number;
}

/* 屏幕坐标系的瞬时特效元素 */
export interface ScreenMarker {
  id: number;
  kind: "hit" | "miss" | "particle";
  left: number;
  top: number;
  size: number;
  dx?: number;
  dy?: number;
  delay?: number;
}

/* 通关彩带粒子 */
export interface ConfettiItem {
  id: number;
  color: string;
  dx: number;
  dy: number;
  delay: number;
}

/* 提示脉冲圈：id 用于超时清理时避免误清新标记 */
export interface HintMarkerState {
  id: number;
  left: number;
  top: number;
  size: number;
}

export interface HiddenCatsToast {
  text: string;
  show: boolean;
}

/* 关卡选择器打开瞬间的进度快照（与静态线 openLevelPicker 读取时机一致） */
export interface PickerSnapshot {
  best: number;
  records: Record<string, LevelRecord>;
}

/* ===== 存档读写 ===== */

function getBestLevel(): number {
  return parseBestLevel(safeGet(BEST_LEVEL_KEY));
}

function saveBestLevel(level: number): void {
  safeSet(BEST_LEVEL_KEY, String(level));
}

function getLevelRecords(): Record<string, LevelRecord> {
  return parseLevelRecords(safeGet(LEVEL_RECORDS_KEY));
}

function saveLevelRecords(records: Record<string, LevelRecord>): void {
  safeSet(LEVEL_RECORDS_KEY, JSON.stringify(records));
}

function hasSeenIntro(): boolean {
  return safeGet(INTRO_SEEN_KEY) === "1";
}

function markIntroSeen(): void {
  safeSet(INTRO_SEEN_KEY, "1");
}

/* ===== dpr 与画布配置 ===== */

function canvasDpr(size: number): number {
  const raw = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
  if (!size || size <= 0) return raw;
  return Math.max(1, Math.min(raw, MAX_CANVAS_EDGE / size));
}

function configureCanvasForDpr(targetCanvas: HTMLCanvasElement, targetCtx: Ctx2D, size: number, dpr: number): number {
  targetCanvas.width = Math.round(size * dpr);
  targetCanvas.height = Math.round(size * dpr);
  if (targetCanvas.style) {
    targetCanvas.style.width = `${size}px`;
    targetCanvas.style.height = `${size}px`;
  }
  if (targetCtx.setTransform) {
    targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  } else {
    targetCtx.scale(dpr, dpr);
  }
  return dpr;
}

/* ===== Hook ===== */

export interface UseHiddenCatsParams {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  wrapRef: RefObject<HTMLDivElement | null>;
  gridRef: RefObject<HTMLDivElement | null>;
}

export function useHiddenCats({ canvasRef, wrapRef, gridRef }: UseHiddenCatsParams) {
  /* 首局数据：惰性初始化，避免首帧渲染前无引擎可用 */
  const engineRef = useRef<HiddenCatsEngine | null>(null);
  if (engineRef.current === null) {
    const data = generateLevelData(1);
    engineRef.current = {
      level: data.level,
      size: data.size,
      levelSeed: data.levelSeed,
      sceneTemplate: data.sceneTemplate,
      difficulty: data.difficulty,
      sceneSeed: data.sceneSeed,
      hintSeed: data.hintSeed,
      cats: data.cats,
      obstacles: data.obstacles,
      totalCats: data.totalCats,
      foundCount: 0,
      steps: 0,
      hints: data.hints,
      startTime: null,
      elapsed: 0,
      won: false,
      scale: 1,
      minScale: MIN_SCALE,
      offsetX: 0,
      offsetY: 0,
      dpr: 1,
      backgroundCanvas: null,
      hintRandom: seededRandom(data.hintSeed),
      lastFoundAt: 0,
      comboCount: 0,
      maxCombo: 0,
      ready: false,
    };
  }

  const [hud, setHud] = useState<HiddenCatsHud>(() => {
    const e = engineRef.current!;
    return {
      level: e.level,
      sceneTemplate: e.sceneTemplate,
      steps: e.steps,
      hints: e.hints,
      foundCount: e.foundCount,
      totalCats: e.totalCats,
      won: e.won,
      maxCombo: e.maxCombo,
    };
  });
  const [elapsed, setElapsed] = useState(0);
  const [winOpen, setWinOpen] = useState(false);
  const [levelsOpen, setLevelsOpen] = useState(false);
  const [introOpen, setIntroOpen] = useState(() => !hasSeenIntro());
  const [winResult, setWinResult] = useState<WinResultData | null>(null);
  const [picker, setPicker] = useState<PickerSnapshot>({ best: 1, records: {} });
  const [hasScroll, setHasScroll] = useState(false);
  const [comboToast, setComboToast] = useState<HiddenCatsToast>({ text: "", show: false });
  const [proximityToast, setProximityToast] = useState<HiddenCatsToast>({ text: "", show: false });
  const [shareToast, setShareToast] = useState<HiddenCatsToast>({ text: "", show: false });
  const [markers, setMarkers] = useState<ScreenMarker[]>([]);
  const [confetti, setConfetti] = useState<ConfettiItem[]>([]);
  const [hintMarker, setHintMarker] = useState<HintMarkerState | null>(null);
  /* 每局序号：重开同 seed 关卡时也要触发画布重建 effect */
  const [session, setSession] = useState(0);

  /* 指针 / 触摸交互的瞬时闭包量（与静态线模块级变量一一对应） */
  const gestureRef = useRef({
    pinchDist: 0,
    pinchX: 0,
    pinchY: 0,
    panStartX: 0,
    panStartY: 0,
    panStartOffX: 0,
    panStartOffY: 0,
    touchStartTime: 0,
    touchMoved: true,
    lastTouchTapAt: 0,
    mousePan: null as { x: number; y: number; offsetX: number; offsetY: number } | null,
    mouseDragged: false,
  });
  const viewFrameRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const comboTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const proximityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confettiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const markerIdRef = useRef(0);
  const hintMarkerIdRef = useRef(0);

  /* ===== HUD 同步 ===== */
  const syncHud = useCallback(() => {
    const e = engineRef.current!;
    setHud({
      level: e.level,
      sceneTemplate: e.sceneTemplate,
      steps: e.steps,
      hints: e.hints,
      foundCount: e.foundCount,
      totalCats: e.totalCats,
      won: e.won,
      maxCombo: e.maxCombo,
    });
  }, []);

  /* ===== 视口变换 ===== */
  const applyTransform = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const e = engineRef.current!;
    if (!canvas || !wrap) return;
    /* 视口钳制：画布小于视口时居中，大于视口时限制拖拽范围（与静态线 clampView 一致） */
    const vw = wrap.clientWidth;
    const vh = wrap.clientHeight;
    const scaled = e.size * e.scale;
    const margin = 16;

    if (scaled <= vw) {
      e.offsetX = (vw - scaled) / 2;
    } else {
      const minX = vw - scaled - margin;
      const maxX = margin;
      e.offsetX = Math.min(maxX, Math.max(minX, e.offsetX));
    }

    if (scaled <= vh) {
      e.offsetY = (vh - scaled) / 2;
    } else {
      const minY = vh - scaled - margin;
      const maxY = margin;
      e.offsetY = Math.min(maxY, Math.max(minY, e.offsetY));
    }

    canvas.style.transform = `translate(${e.offsetX}px, ${e.offsetY}px) scale(${e.scale})`;
    canvas.style.transformOrigin = "0 0";
  }, [canvasRef, wrapRef]);

  const clampScale = useCallback((scale: number): number => {
    const e = engineRef.current!;
    return Math.max(e.minScale, Math.min(MAX_SCALE, scale));
  }, []);

  /* 取消视图动画与提示标记（与静态线 cancelHintView 一致） */
  const cancelHintView = useCallback(() => {
    if (viewFrameRef.current !== null) cancelAnimationFrame(viewFrameRef.current);
    viewFrameRef.current = null;
    setHintMarker(null);
  }, []);

  /* 视图补间动画：easeOutCubic 插值缩放与平移（静态线 2 处 rAF 之一） */
  const animateViewTo = useCallback(
    (targetScale: number, targetOffsetX: number, targetOffsetY: number, duration = 520, onComplete?: () => void) => {
      cancelHintView();
      const e = engineRef.current!;
      const startScale = e.scale;
      const startOffsetX = e.offsetX;
      const startOffsetY = e.offsetY;
      const startAt = performance.now();
      const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

      const step = (now: number): void => {
        const pct = Math.min(1, (now - startAt) / duration);
        const eased = easeOutCubic(pct);
        e.scale = startScale + (targetScale - startScale) * eased;
        e.offsetX = startOffsetX + (targetOffsetX - startOffsetX) * eased;
        e.offsetY = startOffsetY + (targetOffsetY - startOffsetY) * eased;
        applyTransform();

        if (pct < 1) {
          viewFrameRef.current = requestAnimationFrame(step);
        } else {
          viewFrameRef.current = null;
          onComplete?.();
        }
      };

      viewFrameRef.current = requestAnimationFrame(step);
    },
    [applyTransform, cancelHintView],
  );

  const fitCanvasToView = useCallback(() => {
    const wrap = wrapRef.current;
    const e = engineRef.current!;
    if (!wrap) return;
    cancelHintView();
    const vw = wrap.clientWidth;
    const vh = wrap.clientHeight;
    const fitScale = Math.min(vw / e.size, vh / e.size);
    e.scale = Math.min(MAX_SCALE, fitScale * 0.9);
    e.minScale = Math.min(MIN_SCALE, e.scale);
    e.offsetX = (vw - e.size * e.scale) / 2;
    e.offsetY = (vh - e.size * e.scale) / 2;
    applyTransform();
  }, [applyTransform, cancelHintView, wrapRef]);

  /* ===== 场景渲染 ===== */
  const buildBackgroundCache = useCallback((): void => {
    const e = engineRef.current!;
    const cache = document.createElement("canvas");
    const cacheCtx = cache.getContext("2d");
    if (!cacheCtx) {
      e.backgroundCanvas = null;
      return;
    }

    configureCanvasForDpr(cache, cacheCtx, e.size, e.dpr);
    const image = sceneImages[e.sceneTemplate];
    if (image && image.complete && image.naturalWidth) {
      cacheCtx.drawImage(image, 0, 0, e.size, e.size);
    } else {
      drawSceneBackground(cacheCtx, e.sceneTemplate, e.difficulty, e.size, seededRandom(e.sceneSeed));
      e.obstacles.forEach((o) => drawObstacle(cacheCtx, o));
    }
    e.backgroundCanvas = cache;
  }, []);

  const renderScene = useCallback((): void => {
    const canvas = canvasRef.current;
    const e = engineRef.current!;
    if (!canvas || !e.ready) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = e.size;
    ctx.clearRect(0, 0, size, size);

    if (e.backgroundCanvas) {
      ctx.drawImage(e.backgroundCanvas, 0, 0, size, size);
    } else {
      drawSceneBackground(ctx, e.sceneTemplate, e.difficulty, size, seededRandom(e.sceneSeed));
      e.obstacles.forEach((o) => drawObstacle(ctx, o));
    }

    /* 小猫轮廓藏在线稿细节里 */
    const hasSceneImage = Boolean(sceneImages[e.sceneTemplate]?.complete && sceneImages[e.sceneTemplate]?.naturalWidth);
    e.cats.forEach((c) => {
      drawCat(ctx, c.x, c.y, c.r, c.rotation, c.variant, c.found, hasSceneImage);
    });
  }, [canvasRef]);

  /* 场景图按需加载：完成后若仍是当前场景则重建背板并重绘（与静态线 loadSceneImage 一致） */
  const loadSceneImage = useCallback(
    (template: string): void => {
      if (sceneImages[template]) return;
      const image = new Image();
      sceneImages[template] = image;
      image.addEventListener("load", () => {
        if (engineRef.current!.sceneTemplate !== template) return;
        buildBackgroundCache();
        renderScene();
      });
      image.src = `${ASSET_BASE}scene-${template}.webp`;
    },
    [buildBackgroundCache, renderScene],
  );

  /* ===== 计时器 ===== */
  const stopTimer = useCallback((): void => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback((): void => {
    const e = engineRef.current!;
    if (timerRef.current) return;
    e.startTime = Date.now() - e.elapsed * 1000;
    timerRef.current = setInterval(() => {
      const engine = engineRef.current!;
      engine.elapsed = Math.floor((Date.now() - (engine.startTime ?? Date.now())) / 1000);
      setElapsed(engine.elapsed);
    }, 250);
  }, []);

  /* ===== 瞬时特效 ===== */
  const pushMarker = useCallback((marker: Omit<ScreenMarker, "id">, ttl: number): void => {
    markerIdRef.current += 1;
    const item: ScreenMarker = { id: markerIdRef.current, ...marker };
    setMarkers((prev) => [...prev, item]);
    setTimeout(() => {
      setMarkers((prev) => prev.filter((m) => m.id !== item.id));
    }, ttl);
  }, []);

  const showHitMarker = useCallback(
    (sx: number, sy: number): void => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      const size = 40;
      pushMarker({ kind: "hit", left: sx - rect.left - size / 2, top: sy - rect.top - size / 2, size }, 600);
    },
    [pushMarker, wrapRef],
  );

  const showHitParticles = useCallback(
    (sx: number, sy: number): void => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.28;
        const distance = 22 + Math.random() * 18;
        pushMarker(
          {
            kind: "particle",
            left: sx - rect.left,
            top: sy - rect.top,
            size: 7,
            dx: Math.cos(angle) * distance,
            dy: Math.sin(angle) * distance,
            delay: i * 12,
          },
          760,
        );
      }
    },
    [pushMarker, wrapRef],
  );

  const showMissMarker = useCallback(
    (sx: number, sy: number): void => {
      const wrap = wrapRef.current;
      if (!wrap) return;
      const rect = wrap.getBoundingClientRect();
      pushMarker({ kind: "miss", left: sx - rect.left - 10, top: sy - rect.top - 10, size: 20 }, 700);
    },
    [pushMarker, wrapRef],
  );

  const showHintMarker = useCallback(
    (target: CatPoint): void => {
      const e = engineRef.current!;
      const size = Math.max(46, target.r * e.scale * 3.2);
      const left = target.x * e.scale + e.offsetX - size / 2;
      const top = target.y * e.scale + e.offsetY - size / 2;
      hintMarkerIdRef.current += 1;
      const id = hintMarkerIdRef.current;
      setHintMarker({ id, left, top, size });
      setTimeout(() => {
        setHintMarker((current) => (current && current.id === id ? null : current));
      }, 1250);
    },
    [],
  );

  const showComboToast = useCallback((combo: number): void => {
    setComboToast({ text: `${combo} 连击`, show: true });
    if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
    comboTimerRef.current = setTimeout(() => {
      comboTimerRef.current = null;
      setComboToast({ text: "", show: false });
    }, 900);
  }, []);

  const showProximityFeedback = useCallback(
    (x: number, y: number): void => {
      const e = engineRef.current!;
      let nearest: { dist: number; r: number } | null = null;
      for (const cat of e.cats) {
        if (cat.found) continue;
        const dist = Math.hypot(cat.x - x, cat.y - y);
        if (!nearest || dist < nearest.dist) nearest = { dist, r: cat.r };
      }
      if (!nearest) return;
      setProximityToast({ text: proximityMessage(nearest.dist, nearest.r), show: true });
      if (proximityTimerRef.current) clearTimeout(proximityTimerRef.current);
      proximityTimerRef.current = setTimeout(() => {
        proximityTimerRef.current = null;
        setProximityToast((current) => ({ ...current, show: false }));
      }, 1100);
    },
    [],
  );

  const hideProximityToast = useCallback((): void => {
    if (proximityTimerRef.current) {
      clearTimeout(proximityTimerRef.current);
      proximityTimerRef.current = null;
    }
    setProximityToast((current) => ({ ...current, show: false }));
  }, []);

  /* ===== 通关结算 ===== */
  const finishLevel = useCallback((): void => {
    const e = engineRef.current!;
    const best = getBestLevel();
    if (e.level > best) {
      saveBestLevel(e.level);
    }
    const stars = calculateStars(e.level, e.totalCats, e.steps, e.elapsed, e.maxCombo);
    const record: LevelRecord = {
      stars,
      steps: e.steps,
      elapsed: e.elapsed,
      scene: e.sceneTemplate,
      cats: e.totalCats,
      maxCombo: e.maxCombo,
      updatedAt: new Date().toISOString(),
    };
    /* 只在更优时覆盖写入；levelBest 取写入后的该关记录（与静态线 saveLevelRecord 一致） */
    const records = getLevelRecords();
    const nextRecords = upsertLevelRecord(records, e.level, record);
    if (nextRecords !== records) {
      saveLevelRecords(nextRecords);
    }
    const levelBest = nextRecords[String(e.level)] ?? null;

    setWinResult({
      stars,
      bestLevel: Math.max(e.level, best),
      levelBest,
      maxCombo: e.maxCombo,
    });

    winTimerRef.current = setTimeout(() => {
      winTimerRef.current = null;
      setWinOpen(true);
      /* 彩带：22 粒双色系粒子（与静态线 showWinConfetti 一致） */
      const colors = ["#ff8a3d", "#10b981", "#f59e0b", "#ef4444"];
      const items: ConfettiItem[] = [];
      for (let i = 0; i < 22; i++) {
        const angle = (i / 22) * Math.PI * 2;
        const distance = 64 + Math.random() * 54;
        items.push({
          id: i,
          color: colors[i % colors.length],
          dx: Math.cos(angle) * distance,
          dy: Math.sin(angle) * distance - 42,
          delay: (i % 6) * 18,
        });
      }
      setConfetti(items);
      if (confettiTimerRef.current) clearTimeout(confettiTimerRef.current);
      confettiTimerRef.current = setTimeout(() => {
        confettiTimerRef.current = null;
        setConfetti([]);
      }, 980);
    }, 400);
  }, []);

  /* ===== 点击判定主流程（与静态线 handleTap 一致） ===== */
  const screenToCanvas = useCallback((sx: number, sy: number): { x: number; y: number } => {
    const wrap = wrapRef.current;
    const e = engineRef.current!;
    if (!wrap) return { x: 0, y: 0 };
    const rect = wrap.getBoundingClientRect();
    return {
      x: (sx - rect.left - e.offsetX) / e.scale,
      y: (sy - rect.top - e.offsetY) / e.scale,
    };
  }, [wrapRef]);

  const handleTap = useCallback(
    (sx: number, sy: number): void => {
      const e = engineRef.current!;
      cancelHintView();
      const { x, y } = screenToCanvas(sx, sy);
      e.steps += 1;

      const hit = hitTest(e.cats, x, y);
      if (hit) {
        hit.found = true;
        e.foundCount += 1;
        e.comboCount = nextCombo(e.lastFoundAt, e.comboCount, Date.now());
        e.lastFoundAt = Date.now();
        e.maxCombo = Math.max(e.maxCombo, e.comboCount);
        hideProximityToast();
        if (e.comboCount >= 2) showComboToast(e.comboCount);
        showHitMarker(sx, sy);
        showHitParticles(sx, sy);
        renderScene();
        syncHud();

        if (e.foundCount >= e.totalCats) {
          e.won = true;
          stopTimer();
          syncHud();
          finishLevel();
        }
      } else {
        e.comboCount = 0;
        e.lastFoundAt = 0;
        showMissMarker(sx, sy);
        showProximityFeedback(x, y);
        syncHud();
      }
    },
    [cancelHintView, finishLevel, hideProximityToast, renderScene, screenToCanvas, showComboToast, showHitMarker, showHitParticles, showMissMarker, showProximityFeedback, stopTimer, syncHud],
  );

  /* ===== 开局 ===== */
  const startLevel = useCallback(
    (level: number, levelSeed?: number) => {
      const data = generateLevelData(level, levelSeed);
      const e = engineRef.current!;
      e.level = data.level;
      e.size = data.size;
      e.levelSeed = data.levelSeed;
      e.sceneTemplate = data.sceneTemplate;
      e.difficulty = data.difficulty;
      e.sceneSeed = data.sceneSeed;
      e.hintSeed = data.hintSeed;
      e.cats = data.cats;
      e.obstacles = data.obstacles;
      e.totalCats = data.totalCats;
      e.foundCount = 0;
      e.steps = 0;
      e.hints = data.hints;
      e.elapsed = 0;
      e.startTime = null;
      e.won = false;
      e.backgroundCanvas = null;
      e.hintRandom = seededRandom(data.hintSeed);
      e.lastFoundAt = 0;
      e.comboCount = 0;
      e.maxCombo = 0;
      e.ready = false;
      /* 新局开局禁止残留手势误判为点击（与静态线 generateLevel 的 touchMoved = true 一致） */
      gestureRef.current.touchMoved = true;
      setElapsed(0);
      setHintMarker(null);
      setMarkers([]);
      setConfetti([]);
      setWinOpen(false);
      setLevelsOpen(false);
      setWinResult(null);
      setComboToast({ text: "", show: false });
      setProximityToast({ text: "", show: false });
      loadSceneImage(data.sceneTemplate);
      syncHud();
      /* 触发画布重建 effect：配置 dpr、建背板、适配视口、重绘并起表 */
      setSession((s) => s + 1);
    },
    [loadSceneImage, syncHud],
  );

  /* 每局挂载 effect：配置画布 → 背板缓存 → 适配视口 → 渲染 → 起表（对应静态线 generateLevel 尾段） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    stopTimer();
    cancelHintView();
    const e = engineRef.current!;
    e.dpr = configureCanvasForDpr(canvas, canvas.getContext("2d")!, e.size, canvasDpr(e.size));
    buildBackgroundCache();
    fitCanvasToView();
    e.ready = true;
    renderScene();
    startTimer();
    return () => {
      stopTimer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  /* 精灵图加载：完成后重绘当前场景（与静态线启动尾段一致） */
  useEffect(() => {
    if (catSprites && catSprites.complete) {
      renderScene();
      return;
    }
    const spriteSheet = new Image();
    spriteSheet.addEventListener("load", () => {
      catSprites = spriteSheet;
      renderScene();
    });
    spriteSheet.src = `${ASSET_BASE}cats.webp`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ===== 交互事件：触摸（需 preventDefault，React 合成事件为 passive，改为手动绑定） ===== */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const g = gestureRef.current;

    const startPan = (touch: Touch): void => {
      g.panStartX = touch.clientX;
      g.panStartY = touch.clientY;
      g.panStartOffX = engineRef.current!.offsetX;
      g.panStartOffY = engineRef.current!.offsetY;
    };

    const trackPinch = (touches: TouchList): void => {
      const a = touches[0];
      const b = touches[1];
      const rect = wrap.getBoundingClientRect();
      const x = (a.clientX + b.clientX) / 2 - rect.left;
      const y = (a.clientY + b.clientY) / 2 - rect.top;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const e = engineRef.current!;
      if (g.pinchDist > 0 && dist > 0) {
        const scale = clampScale((e.scale * dist) / g.pinchDist);
        const ratio = scale / e.scale;
        e.offsetX = x - ratio * (g.pinchX - e.offsetX);
        e.offsetY = y - ratio * (g.pinchY - e.offsetY);
        e.scale = scale;
        applyTransform();
      }
      g.pinchDist = dist;
      g.pinchX = x;
      g.pinchY = y;
    };

    const onTouchStart = (event: TouchEvent): void => {
      if (engineRef.current!.won) return;
      event.preventDefault();
      cancelHintView();
      g.pinchDist = 0;

      if (event.touches.length === 1) {
        g.touchStartTime = Date.now();
        g.touchMoved = false;
        startPan(event.touches[0]);
      } else {
        g.touchMoved = true;
        if (event.touches.length === 2) trackPinch(event.touches);
      }
    };

    const onTouchMove = (event: TouchEvent): void => {
      if (engineRef.current!.won) return;
      event.preventDefault();

      if (event.touches.length === 1) {
        const dx = event.touches[0].clientX - g.panStartX;
        const dy = event.touches[0].clientY - g.panStartY;
        if (!g.touchMoved && Math.hypot(dx, dy) <= 5) return;
        g.touchMoved = true;
        const e = engineRef.current!;
        e.offsetX = g.panStartOffX + dx;
        e.offsetY = g.panStartOffY + dy;
        applyTransform();
      } else if (event.touches.length === 2) {
        trackPinch(event.touches);
      }
    };

    const endTouch = (event: TouchEvent): void => {
      if (engineRef.current!.won) return;
      g.pinchDist = 0;
      if (event.touches.length === 1) startPan(event.touches[0]);
      if (event.touches.length === 2) trackPinch(event.touches);

      /* 判断点击（非滑动、短按） */
      const elapsedMs = Date.now() - g.touchStartTime;
      if (!g.touchMoved && event.touches.length === 0 && event.changedTouches.length === 1 && elapsedMs < 300) {
        const t = event.changedTouches[0];
        handleTap(t.clientX, t.clientY);
        g.lastTouchTapAt = Date.now();
      }
    };

    const onTouchCancel = (event: TouchEvent): void => {
      g.touchMoved = true;
      endTouch(event);
    };

    const onPointerDown = (event: PointerEvent): void => {
      if (engineRef.current!.won || event.pointerType !== "mouse" || event.button !== 0) return;
      cancelHintView();
      g.mouseDragged = false;
      const e = engineRef.current!;
      g.mousePan = { x: event.clientX, y: event.clientY, offsetX: e.offsetX, offsetY: e.offsetY };
      wrap.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!g.mousePan || event.pointerType !== "mouse") return;
      const dx = event.clientX - g.mousePan.x;
      const dy = event.clientY - g.mousePan.y;
      if (!g.mouseDragged && Math.hypot(dx, dy) <= 5) return;
      g.mouseDragged = true;
      const e = engineRef.current!;
      e.offsetX = g.mousePan.offsetX + dx;
      e.offsetY = g.mousePan.offsetY + dy;
      applyTransform();
    };

    const onPointerUp = (): void => {
      g.mousePan = null;
    };

    const onPointerCancel = (): void => {
      g.mousePan = null;
      g.mouseDragged = false;
    };

    const onClick = (event: MouseEvent): void => {
      if (g.mouseDragged) {
        g.mouseDragged = false;
        return;
      }
      if (engineRef.current!.won || Date.now() - g.lastTouchTapAt < 500) return;
      handleTap(event.clientX, event.clientY);
    };

    const onWheel = (event: WheelEvent): void => {
      if (engineRef.current!.won) return;
      event.preventDefault();
      if (event.deltaY === 0) return;
      cancelHintView();
      const rect = wrap.getBoundingClientRect();
      const cx = event.clientX - rect.left;
      const cy = event.clientY - rect.top;
      const direction = event.deltaY > 0 ? -1 : 1;
      const factor = direction > 0 ? 1.12 : 0.9;
      const e = engineRef.current!;
      const newScale = clampScale(e.scale * factor);
      const ratio = newScale / e.scale;
      e.offsetX = cx - ratio * (cx - e.offsetX);
      e.offsetY = cy - ratio * (cy - e.offsetY);
      e.scale = newScale;
      applyTransform();
    };

    wrap.addEventListener("touchstart", onTouchStart, { passive: false });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", endTouch);
    wrap.addEventListener("touchcancel", onTouchCancel);
    wrap.addEventListener("pointerdown", onPointerDown);
    wrap.addEventListener("pointermove", onPointerMove);
    wrap.addEventListener("pointerup", onPointerUp);
    wrap.addEventListener("pointercancel", onPointerCancel);
    wrap.addEventListener("click", onClick);
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("touchstart", onTouchStart);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", endTouch);
      wrap.removeEventListener("touchcancel", onTouchCancel);
      wrap.removeEventListener("pointerdown", onPointerDown);
      wrap.removeEventListener("pointermove", onPointerMove);
      wrap.removeEventListener("pointerup", onPointerUp);
      wrap.removeEventListener("pointercancel", onPointerCancel);
      wrap.removeEventListener("click", onClick);
      wrap.removeEventListener("wheel", onWheel);
    };
  }, [applyTransform, cancelHintView, clampScale, handleTap, wrapRef]);

  /* ===== 窗口大小变化：dpr 变化时重建背板，随后重适配视口 ===== */
  useEffect(() => {
    const onResize = (): void => {
      if (resizeTimerRef.current) clearTimeout(resizeTimerRef.current);
      resizeTimerRef.current = setTimeout(() => {
        resizeTimerRef.current = null;
        const canvas = canvasRef.current;
        const e = engineRef.current!;
        if (!canvas) return;
        const nextDpr = canvasDpr(e.size);
        if (Math.abs(nextDpr - e.dpr) > 0.01) {
          e.dpr = configureCanvasForDpr(canvas, canvas.getContext("2d")!, e.size, nextDpr);
          buildBackgroundCache();
          renderScene();
        }
        fitCanvasToView();
      }, 120);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (resizeTimerRef.current) {
        clearTimeout(resizeTimerRef.current);
        resizeTimerRef.current = null;
      }
    };
  }, [buildBackgroundCache, canvasRef, fitCanvasToView, renderScene]);

  /* ===== 卸载兜底：清掉全部未决定时器 ===== */
  useEffect(() => {
    return () => {
      if (winTimerRef.current) clearTimeout(winTimerRef.current);
      if (comboTimerRef.current) clearTimeout(comboTimerRef.current);
      if (proximityTimerRef.current) clearTimeout(proximityTimerRef.current);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
      if (confettiTimerRef.current) clearTimeout(confettiTimerRef.current);
      stopTimer();
    };
  }, [stopTimer]);

  /* ===== 操作入口 ===== */
  const hint = useCallback((): void => {
    const e = engineRef.current!;
    const wrap = wrapRef.current;
    if (e.hints <= 0 || e.won || !wrap) return;
    const unfound = e.cats.filter((c) => !c.found);
    if (unfound.length === 0) return;

    e.hints -= 1;
    syncHud();

    const target = unfound[Math.floor(e.hintRandom() * unfound.length)];

    /* 平滑移动到目标附近，保留玩家当前空间感。 */
    const vw = wrap.clientWidth;
    const vh = wrap.clientHeight;
    const targetScale = Math.max(e.scale, Math.min(MAX_SCALE, Math.max(1.45, e.scale * 1.18)));
    const driftX = (e.hintRandom() - 0.5) * vw * 0.18;
    const driftY = (e.hintRandom() - 0.5) * vh * 0.18;
    const targetOffsetX = vw / 2 - target.x * targetScale + driftX;
    const targetOffsetY = vh / 2 - target.y * targetScale + driftY;
    animateViewTo(targetScale, targetOffsetX, targetOffsetY, 560, () => showHintMarker(target));
  }, [animateViewTo, showHintMarker, syncHud, wrapRef]);

  const resetView = useCallback((): void => {
    fitCanvasToView();
  }, [fitCanvasToView]);

  const restart = useCallback((): void => {
    const e = engineRef.current!;
    startLevel(e.level, e.levelSeed);
  }, [startLevel]);

  const nextLevel = useCallback((): void => {
    const e = engineRef.current!;
    startLevel(e.level + 1);
  }, [startLevel]);

  const selectLevel = useCallback(
    (level: number): void => {
      if (level > Math.max(getBestLevel(), engineRef.current!.level) + 1) return;
      startLevel(level);
    },
    [startLevel],
  );

  /* 关卡选择面板滚动提示测量（静态线第 3 处 rAF：下一帧量高度） */
  const updateLevelScrollHint = useCallback((): void => {
    const grid = gridRef.current;
    if (!grid) return;
    const more = grid.scrollHeight - grid.scrollTop > grid.clientHeight + 8;
    setHasScroll(more);
  }, [gridRef]);

  const openLevels = useCallback((): void => {
    const e = engineRef.current!;
    setPicker({ best: Math.max(getBestLevel(), e.level), records: getLevelRecords() });
    setLevelsOpen(true);
  }, []);

  /* 面板挂载后的下一帧测量滚动提示（对应静态线 openLevelPicker 的 rAF；等 DOM 提交后再量） */
  useEffect(() => {
    if (!levelsOpen) return;
    const frame = requestAnimationFrame(updateLevelScrollHint);
    return () => cancelAnimationFrame(frame);
  }, [levelsOpen, updateLevelScrollHint]);

  const closeLevels = useCallback((): void => {
    setLevelsOpen(false);
  }, []);

  const closeIntro = useCallback((): void => {
    markIntroSeen();
    setIntroOpen(false);
  }, []);

  const shareResult = useCallback((): void => {
    const e = engineRef.current!;
    const stars = winResult?.stars || 1;
    const text = `我在找猫咪第 ${e.level} 关拿到 ${starText(stars)}，用时 ${formatTime(e.elapsed)}，点击 ${e.steps} 次。`;
    if (navigator.share) {
      navigator.share({ title: "找猫咪", text }).catch(() => {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        setShareToast({ text: "成绩已复制", show: true });
        shareTimerRef.current = setTimeout(() => {
          shareTimerRef.current = null;
          setShareToast({ text: "", show: false });
        }, 1400);
      });
      return;
    }
    setShareToast({ text, show: true });
    shareTimerRef.current = setTimeout(() => {
      shareTimerRef.current = null;
      setShareToast({ text: "", show: false });
    }, 1400);
  }, [winResult]);

  return {
    hud,
    elapsed,
    winOpen,
    levelsOpen,
    introOpen,
    winResult,
    picker,
    hasScroll,
    comboToast,
    proximityToast,
    shareToast,
    markers,
    confetti,
    hintMarker,
    hint,
    resetView,
    restart,
    nextLevel,
    selectLevel,
    openLevels,
    closeLevels,
    closeIntro,
    shareResult,
    updateLevelScrollHint,
  };
}
