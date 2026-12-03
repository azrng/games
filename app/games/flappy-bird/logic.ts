/*
 * 像素鸟纯逻辑层：物理步进、俯仰角、碰撞盒、死亡/计分判定与奖牌档位。
 * 移植自静态线 src/flappy-bird/script.js——该版本是 MIT 协议开源项目
 * nebez/floppybird（https://github.com/nebez/floppybird）的原生化移植，
 * 物理参数、碰撞盒与计分规则逐值保持与上游一致。
 * 本层与 React / DOM / 音效解耦，便于 Node 直接断言。
 */

/* ---------- 存档键：与静态线逐字一致（静态预置的最高分 React 页直接可读） ---------- */
export const BEST_KEY = "flappy-bird-best";

/* ---------- 物理常量：逐值照抄静态线 ---------- */
export const GRAVITY = 0.25; // 每步重力加速度
export const JUMP = -4.6; // 拍翅瞬时速度
export const PIPE_HEIGHT = 90; // 管道缺口高度
export const PIPE_WIDTH = 52; // 管道宽度
export const ORIG_WIDTH = 34.0; // 鸟素材宽
export const ORIG_HEIGHT = 24.0; // 鸟素材高
export const FLY_AREA_HEIGHT = 420; // 飞行区高度（静态 CSS 固定 420px，触地判定线）
export const BIRD_LEFT = 60; // 鸟的横坐标（静态 CSS 固定 60px）
export const SPLASH_POSITION = 180; // 开始画面鸟的初始纵坐标

/* ---------- 帧节拍：静态线 setInterval(gameloop, 1000/60) 的固定步长等价 ---------- */
export const TICK_MS = 1000 / 60;
export const MAX_CATCH_UP = 5; // 单帧最多补走步数，防长时间掉帧后追帧卡死
export const MAX_FRAME_MS = 50; // 单帧增量封顶：切后台回来不瞬移判死（直接暂停掉帧期间的对局）

/* ---------- 管道运动：静态线 CSS animPipe 7500ms 线性从 900px 到 -100px ---------- */
export const PIPE_SPAWN_X = 900;
export const PIPE_EXIT_X = -100;
export const PIPE_ANIMATION_MS = 7500;
export const PIPE_SPEED_PER_TICK = ((PIPE_SPAWN_X - PIPE_EXIT_X) / PIPE_ANIMATION_MS) * TICK_MS;
export const PIPE_SPAWN_INTERVAL_TICKS = 84; // 静态线 setInterval(updatePipes, 1400) 换算：1400ms ÷ TICK_MS
export const PIPE_REMOVE_X = -52; // 管道右缘（x + PIPE_WIDTH）滑出左边界（x ≤ -52）时移除
export const PIPE_BOX_LEFT_OFFSET = -2; // 静态线碰撞盒左缘相对管道元素的 -2px 修正
export const PIPE_GAP_PADDING = 80; // 缺口上下各留的缓冲

/* ---------- 动画时长（毫秒）：与静态线一致 ---------- */
export const SPLASH_IN_DURATION = 2000; // 开始画面淡入
export const SPLASH_OUT_DURATION = 500; // 开始画面淡出
export const SCORE_IN_DURATION = 600; // 结算面板淡入
export const SCORE_OUT_DURATION = 1000; // 结算面板淡出（重开）
export const DEAD_DROP_DURATION = 1000; // 鸟坠落到地面
export const SCORE_FALLBACK_MS = 3000; // React 线兜底：音效链被打断（如音频上下文被挂起）时也保证结算面板出现

/* ---------- 类型 ---------- */

export interface StepResult {
  velocity: number;
  position: number;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface HitBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/* 管道模拟态：spawnTick 用于按对局步数反推横向位置（避免每步累加产生浮点漂移） */
export interface PipeState {
  id: number;
  spawnTick: number;
  topheight: number;
  bottomheight: number;
}

export interface PipeHeights {
  topheight: number;
  bottomheight: number;
}

/* ---------- 纯函数（断言语义对齐静态线 smoke.test.js） ---------- */

/* 鸟的下一步物理：返回新速度与位置，位置最小值受天花板钳制（钳制时速度清零） */
export function stepPhysics(velocityInput: number, positionInput: number): StepResult {
  const nextVelocity = velocityInput + GRAVITY;
  let nextPosition = positionInput + nextVelocity;
  let finalVelocity = nextVelocity;
  if (nextPosition < 0) {
    nextPosition = 0;
    finalVelocity = 0;
  }
  return { velocity: finalVelocity, position: nextPosition };
}

/* 由当前速度计算俯仰角，速度越快低头越狠（上限 90 度，上仰为负角） */
export function rotationFromVelocity(velocityInput: number): number {
  return Math.min((velocityInput / 10) * 90, 90);
}

/* 鸟的碰撞盒：随俯仰角收缩宽度（上游用旋转后的投影近似） */
export function birdBox(box: Box, rotationInput: number): HitBox {
  const boxwidth = ORIG_WIDTH - Math.sin(Math.abs(rotationInput) / 90) * 8;
  const boxheight = (ORIG_HEIGHT + box.height) / 2;
  const boxleft = (box.width - boxwidth) / 2 + box.left;
  const boxtop = (box.height - boxheight) / 2 + box.top;
  return {
    left: boxleft,
    top: boxtop,
    right: boxleft + boxwidth,
    bottom: boxtop + boxheight,
  };
}

/* 鸟在 flyarea 内的碰撞盒：位置由状态直接给出（静态线取自元素 getBoundingClientRect） */
export function birdHitBox(position: number, rotation: number): HitBox {
  return birdBox({ left: BIRD_LEFT, top: position, width: ORIG_WIDTH, height: ORIG_HEIGHT }, rotation);
}

/* 判定死亡：鸟盒触地，或进入管道横向范围后未从缺口穿过 */
export function isDead(bird: HitBox, groundY: number, pipe: HitBox | null): boolean {
  if (bird.bottom >= groundY) {
    return true;
  }
  if (!pipe) {
    return false;
  }
  if (bird.right > pipe.left && (bird.top <= pipe.top || bird.bottom >= pipe.bottom)) {
    return true;
  }
  return false;
}

/* 鸟的左缘越过管道右缘即得分 */
export function passedPipe(bird: HitBox, pipe: HitBox | null): boolean {
  return pipe !== null && bird.left > pipe.right;
}

/* 管道缺口参数：上下各留 PIPE_GAP_PADDING 缓冲，上下管高度之和恒为飞行区减缺口 */
export function nextPipeHeights(flyAreaHeight: number, pipeheight: number, random: () => number): PipeHeights {
  const constraint = flyAreaHeight - pipeheight - PIPE_GAP_PADDING * 2;
  const topheight = Math.floor(random() * constraint + PIPE_GAP_PADDING);
  const bottomheight = flyAreaHeight - pipeheight - topheight;
  return { topheight, bottomheight };
}

/* 奖牌档次：10 分铜、20 分银、30 分金、40 分铂 */
export function medalForScore(scoreInput: number): string {
  if (scoreInput < 10) return "";
  if (scoreInput >= 40) return "platinum";
  if (scoreInput >= 30) return "gold";
  if (scoreInput >= 20) return "silver";
  return "bronze";
}

/* 管道横向位置：生成后在 flyarea 内从 900px 匀速移到 -100px（对齐静态 CSS 动画速度） */
export function pipeX(pipe: PipeState, tick: number): number {
  return PIPE_SPAWN_X - (tick - pipe.spawnTick) * PIPE_SPEED_PER_TICK;
}

/* 管道碰撞盒：缺口上沿 topheight、下沿 topheight + 缺口高度；
   左缘带静态线的 -2px 修正（右缘 = 左缘 + 管宽） */
export function pipeBox(pipe: PipeState, tick: number): HitBox {
  const left = pipeX(pipe, tick) + PIPE_BOX_LEFT_OFFSET;
  return {
    left,
    top: pipe.topheight,
    bottom: pipe.topheight + PIPE_HEIGHT,
    right: left + PIPE_WIDTH,
  };
}

/* 死亡坠落距离：鸟旋转 90 度坠落到地面的位移；
   坠落底部按「纵坐标 + 鸟宽」口径计算（上游原版即用 width 而非 height，逐值保持） */
export function dropDistance(position: number): number {
  return Math.max(0, FLY_AREA_HEIGHT - (position + ORIG_WIDTH));
}

/* ---------- 存档数值规则（与静态线 readBest/writeBest 语义一致） ---------- */

/* 最高分解析：无存档或坏数据兜底 0（parseInt 口径与静态线一致） */
export function parseBestScore(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/* 是否应持久化：静态线 writeBest 只在超过历史最高时写入（只增不减） */
export function shouldPersistBest(currentBest: number, score: number): boolean {
  return score > currentBest;
}
