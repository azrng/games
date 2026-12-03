/*
 * 飞机大战（React 线重写）：玩法与视觉对齐静态线 src/plane-battle/。
 * 深空霓虹主题为该游戏自身视觉（design-system.yaml 允许的游戏内容配色）；
 * canvas 命令式渲染面：React 管状态与 UI 壳，战场（敌机 / 子弹 / 粒子 / 星空）
 * 逐帧按模拟核心重绘，待机与结束文案与静态线一致画在画布内。
 * 画布显示尺寸沿用静态线 T075 拍板的等比缩放约束（min(100vw, calc((100dvh - 24px) * 2 / 3))），
 * 触屏坐标按显示尺寸等比映射逻辑坐标；专属样式放页内 <style>，不改共享样式文件。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import { GameTipBar, gameTipHelpClass, useGameTip } from "@/components/common/GameTipBar";
import { cn } from "cn";
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  updateStar,
  type BulletState,
  type EnemyState,
  type ParticleState,
  type PowerUpState,
  type StarState,
} from "./logic";
import { usePlaneBattle, type SimCore } from "./usePlaneBattle";

/* 页面专属样式（类名 pb 前缀避免与共享样式冲突）：布局与配色逐条对齐静态线 style.css */
const PLANE_PAGE_STYLE = `
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
.pbShell {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: #0a0a1a;
  font-family: 'Courier New', monospace;
  user-select: none;
  -webkit-user-select: none;
}
.pbWrapper {
  position: relative;
  border: 2px solid #00ffff;
  box-shadow: 0 0 30px rgba(0, 255, 255, 0.3), 0 0 60px rgba(0, 255, 255, 0.1);
  border-radius: 8px;
  overflow: hidden;
}
.pbCanvas {
  display: block;
  background: #0a0a2e;
  /* 画布等比缩放（T075 拍板）：宽不超过视口宽，高按 2:3 比例不超过视口高（预留 24px 给霓虹描边外发光），
     矮窗口 / 窄屏手机不裁切；触屏拖动控制飞机时不触发页面滚动，坐标换算按显示尺寸等比映射 */
  width: min(100vw, calc((100dvh - 24px) * 2 / 3));
  height: auto;
  touch-action: none;
}
.pbInfoBar {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  padding: 10px 20px;
  pointer-events: none;
  z-index: 5;
  color: #00ffff;
  font-size: 16px;
  font-weight: bold;
  text-shadow: 0 0 8px rgba(0, 255, 255, 0.6);
}
.pbBestPill {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 6;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(0, 255, 255, 0.12);
  border: 1px solid rgba(0, 255, 255, 0.45);
  color: #7df9ff;
  font-size: 12px;
  font-weight: bold;
  pointer-events: none;
}
/* 窄视口下画布左缘贴近页面左侧，给固定定位的「返回」按钮让位，避免盖住分数 */
@media (max-width: 560px) {
  .pbInfoBar { padding-left: 64px; }
}
`;

/* 待机屏操作说明（与静态线逐行一致） */
const CONTROLS_LINES = [
  "🎮 操作说明",
  "",
  "WASD / 方向键  移动飞机",
  "空格 / J / F     发射子弹",
  "M 键            开关音效",
];

/* ---------- 绘制函数：逐条对齐静态线 draw* ---------- */

/* 星空背景：渐变夜空 + 星星下落闪烁（星星更新在绘制侧推进，与静态线一致） */
function drawBackground(ctx: CanvasRenderingContext2D, stars: StarState[]) {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, GAME_HEIGHT);
  bgGrad.addColorStop(0, "#020210");
  bgGrad.addColorStop(0.5, "#0a0a2e");
  bgGrad.addColorStop(1, "#0a0a1a");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  for (const star of stars) {
    updateStar(star);
    ctx.fillStyle = `rgba(255, 255, 255, ${star.brightness})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* 玩家机：受击无敌帧内闪烁隐现；引擎尾焰 + 渐变机身 + 座舱 */
function drawPlayer(ctx: CanvasRenderingContext2D, core: SimCore) {
  const player = core.player;
  if (core.invincibleTimer > 0 && Math.floor(core.invincibleTimer / 3) % 2 === 0) return;

  ctx.save();
  ctx.translate(player.x, player.y);

  /* 引擎尾焰 */
  const flameLen = 8 + Math.sin(player.engineFlame * 3) * 4;
  const gradient = ctx.createLinearGradient(0, player.height / 2, 0, player.height / 2 + flameLen);
  gradient.addColorStop(0, "#00ffff");
  gradient.addColorStop(0.5, "#0088ff");
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-10, player.height / 2);
  ctx.lineTo(10, player.height / 2);
  ctx.lineTo(0, player.height / 2 + flameLen);
  ctx.closePath();
  ctx.fill();

  /* 机身 */
  const bodyGrad = ctx.createLinearGradient(0, -player.height / 2, 0, player.height / 2);
  bodyGrad.addColorStop(0, "#00ffff");
  bodyGrad.addColorStop(0.4, "#00aaff");
  bodyGrad.addColorStop(1, "#004488");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -player.height / 2);
  ctx.lineTo(-10, -player.height / 4);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-16, player.height / 4);
  ctx.lineTo(-12, player.height / 2 - 5);
  ctx.lineTo(-6, player.height / 2);
  ctx.lineTo(6, player.height / 2);
  ctx.lineTo(12, player.height / 2 - 5);
  ctx.lineTo(16, player.height / 4);
  ctx.lineTo(14, 0);
  ctx.lineTo(10, -player.height / 4);
  ctx.closePath();
  ctx.fill();

  /* 座舱 */
  const cockpitGrad = ctx.createRadialGradient(0, -4, 2, 0, -4, 8);
  cockpitGrad.addColorStop(0, "#ffffff");
  cockpitGrad.addColorStop(0.5, "#88eeff");
  cockpitGrad.addColorStop(1, "#006688");
  ctx.fillStyle = cockpitGrad;
  ctx.beginPath();
  ctx.ellipse(0, -4, 7, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/* 敌机：快速机箭头 / 坦克机装甲方块带血条 / 普通机与射击机梯形机身 */
function drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyState) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);

  /* 坦克机血条 */
  if (enemy.type === "tank" && enemy.hp < enemy.maxHp) {
    const barW = enemy.width;
    const barH = 4;
    const yOff = -enemy.height / 2 - 8;
    ctx.fillStyle = "#333";
    ctx.fillRect(-barW / 2, yOff, barW, barH);
    ctx.fillStyle = "#ff4444";
    ctx.fillRect(-barW / 2, yOff, barW * (enemy.hp / enemy.maxHp), barH);
  }

  ctx.fillStyle = enemy.color;
  if (enemy.type === "fast") {
    /* 快速机：箭头造型 */
    ctx.beginPath();
    ctx.moveTo(0, enemy.height / 2);
    ctx.lineTo(-enemy.width / 2, -enemy.height / 3);
    ctx.lineTo(-5, -enemy.height / 2);
    ctx.lineTo(5, -enemy.height / 2);
    ctx.lineTo(enemy.width / 2, -enemy.height / 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -enemy.height / 4, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (enemy.type === "tank") {
    /* 坦克机：装甲方块 */
    const grad = ctx.createLinearGradient(0, -enemy.height / 2, 0, enemy.height / 2);
    grad.addColorStop(0, "#ff8800");
    grad.addColorStop(1, "#884400");
    ctx.fillStyle = grad;
    ctx.fillRect(-enemy.width / 2, -enemy.height / 2, enemy.width, enemy.height);
    ctx.strokeStyle = "#aa5500";
    ctx.lineWidth = 2;
    ctx.strokeRect(-enemy.width / 2 + 4, -enemy.height / 2 + 4, enemy.width - 8, enemy.height - 8);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -5, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    /* 普通机 / 射击机 */
    const bodyGrad = ctx.createLinearGradient(0, -enemy.height / 2, 0, enemy.height / 2);
    bodyGrad.addColorStop(0, enemy.color);
    bodyGrad.addColorStop(1, "#663300");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, enemy.height / 2);
    ctx.lineTo(-enemy.width / 2, enemy.height / 4);
    ctx.lineTo(-enemy.width / 2 + 4, -enemy.height / 4);
    ctx.lineTo(-6, -enemy.height / 2 + 4);
    ctx.lineTo(6, -enemy.height / 2 + 4);
    ctx.lineTo(enemy.width / 2 - 4, -enemy.height / 4);
    ctx.lineTo(enemy.width / 2, enemy.height / 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -2, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(0, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/* 道具：外圈光晕 + 深色核心 + 描边 + 类型符号 */
function drawPowerUp(ctx: CanvasRenderingContext2D, powerUp: PowerUpState) {
  ctx.save();
  ctx.translate(powerUp.x, powerUp.y + powerUp.bobOffset);

  const glow = ctx.createRadialGradient(0, 0, powerUp.radius * 0.5, 0, 0, powerUp.radius * 1.5);
  glow.addColorStop(0, powerUp.color);
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, powerUp.radius * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.beginPath();
  ctx.arc(0, 0, powerUp.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = powerUp.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, powerUp.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = "16px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(powerUp.symbol, 0, 0);

  ctx.restore();
}

/* 子弹：径向渐变光晕 + 实心弹核 */
function drawBullet(ctx: CanvasRenderingContext2D, bullet: BulletState) {
  ctx.save();
  const gradient = ctx.createRadialGradient(bullet.x, bullet.y, 0, bullet.x, bullet.y, bullet.radius);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.3, bullet.color);
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, bullet.radius * 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = bullet.color;
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* 爆炸粒子：随寿命淡出缩小 */
function drawParticle(ctx: CanvasRenderingContext2D, particle: ParticleState) {
  const alpha = particle.life / particle.maxLife;
  const size = particle.size * alpha;
  ctx.fillStyle = particle.color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(particle.x, particle.y, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/* 待机屏：半透明遮罩 + 标题与操作说明 + 呼吸提示（与静态线逐行一致） */
function drawWaitingScreen(ctx: CanvasRenderingContext2D, core: SimCore) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#00ffff";
  ctx.font = 'bold 42px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.shadowColor = "#00ffff";
  ctx.shadowBlur = 20;
  ctx.fillText("✈ 飞机大战 ✈", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 80);
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#88ccff";
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText("PLANE BATTLE", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 40);

  ctx.fillStyle = "#aaccff";
  ctx.font = '14px "Courier New", monospace';
  CONTROLS_LINES.forEach((line, i) => {
    ctx.fillText(line, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 10 + i * 28);
  });

  const alpha = 0.5 + Math.sin(core.frameCount * 0.05) * 0.5;
  ctx.fillStyle = `rgba(0, 255, 255, ${alpha})`;
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText("按 空格键 开始游戏", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 200);
}

/* 结束屏：遮罩 + GAME OVER + 最终得分与到达等级 + 呼吸提示 */
function drawGameOverScreen(ctx: CanvasRenderingContext2D, core: SimCore) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.fillStyle = "#ff4444";
  ctx.font = 'bold 48px "Courier New", monospace';
  ctx.textAlign = "center";
  ctx.shadowColor = "#ff0000";
  ctx.shadowBlur = 20;
  ctx.fillText("GAME OVER", GAME_WIDTH / 2, GAME_HEIGHT / 2 - 50);
  ctx.shadowBlur = 0;

  ctx.fillStyle = "#ffffff";
  ctx.font = '24px "Courier New", monospace';
  ctx.fillText(`最终得分: ${core.score}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 10);

  ctx.fillStyle = "#aaccff";
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText(`到达等级: ${core.level}`, GAME_WIDTH / 2, GAME_HEIGHT / 2 + 45);

  const alpha = 0.5 + Math.sin(core.frameCount * 0.05) * 0.5;
  ctx.fillStyle = `rgba(0, 255, 255, ${alpha})`;
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.fillText("按 空格键 重新开始", GAME_WIDTH / 2, GAME_HEIGHT / 2 + 100);
}

/* 按状态快照绘制整帧：震屏偏移 → 星空 → 实体 → 遮罩文案（与静态线 draw 一致） */
function drawFrame(ctx: CanvasRenderingContext2D, core: SimCore, renderScale: number) {
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  ctx.save();
  if (core.shakeTimer > 0) {
    const intensity = core.shakeIntensity * (core.shakeTimer / 30);
    const dx = (Math.random() - 0.5) * intensity * 2;
    const dy = (Math.random() - 0.5) * intensity * 2;
    ctx.translate(dx, dy);
  }

  drawBackground(ctx, core.stars);

  if (core.phase === "playing" || core.phase === "gameover") {
    for (const powerUp of core.powerUps) drawPowerUp(ctx, powerUp);
    for (const enemy of core.enemies) drawEnemy(ctx, enemy);
    if (core.phase === "playing") {
      drawPlayer(ctx, core);
    }
    for (const bullet of core.bullets) drawBullet(ctx, bullet);
    for (const bullet of core.enemyBullets) drawBullet(ctx, bullet);
    for (const particle of core.particles) drawParticle(ctx, particle);
  }

  ctx.restore();

  if (core.phase === "waiting") {
    drawWaitingScreen(ctx, core);
  } else if (core.phase === "gameover") {
    drawGameOverScreen(ctx, core);
  }
}

export default function PlaneBattlePage() {
  const { ui, coreRef, stepFrame, handleTouchStart, handleTouchMove } = usePlaneBattle();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderScaleRef = useRef(1);
  /* 玩法提示条：同键 app_game_plane-battle_howto_seen，文案逐字对齐静态 game-tip 挂载 */
  const tip = useGameTip("plane-battle");

  /* 单一 rAF 循环全生命周期存在：先推进模拟（仅对局态有效），再整帧重绘
     （待机 / 结束态星空与遮罩文案仍在动，与静态线 gameLoop 一致）；卸载时 cancel */
  const stepRef = useRef(stepFrame);
  stepRef.current = stepFrame;
  const drawRef = useRef<() => void>(() => {});
  drawRef.current = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const core = coreRef.current;
    if (ctx === null || ctx === undefined || core === null) return;
    drawFrame(ctx, core, renderScaleRef.current);
  };

  useEffect(() => {
    let frameId = 0;
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      stepRef.current();
      drawRef.current();
    };
    frameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameId);
  }, []);

  /* 渲染缩放：canvas 物理像素 = 逻辑尺寸 × 显示宽缩放比 × dpr（显示尺寸仍由 CSS min() 约束） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const resize = () => {
      const clientWidth = canvas.clientWidth;
      const fitScale = clientWidth > 0 ? clientWidth / GAME_WIDTH : 1;
      const dpr = window.devicePixelRatio || 1;
      renderScaleRef.current = fitScale * dpr;
      canvas.width = Math.round(GAME_WIDTH * renderScaleRef.current);
      canvas.height = Math.round(GAME_HEIGHT * renderScaleRef.current);
      drawRef.current();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  /* 触屏：点按开局 / 重开，拖动直接操控飞机。React 合成 touch 事件为被动监听，
     preventDefault 需挂原生非被动监听（与静态线 canvas touchstart/touchmove 一致） */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onTouchStart = (event: TouchEvent) => {
      event.preventDefault();
      handleTouchStart();
    };
    const onTouchMove = (event: TouchEvent) => {
      event.preventDefault();
      const touch = event.touches[0];
      handleTouchMove(touch.clientX, touch.clientY, canvas.getBoundingClientRect());
    };
    canvas.addEventListener("touchstart", onTouchStart, { passive: false });
    canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      canvas.removeEventListener("touchstart", onTouchStart);
      canvas.removeEventListener("touchmove", onTouchMove);
    };
  }, [handleTouchStart, handleTouchMove]);

  return (
    <GameShell title="飞机大战 - 游戏平台">
      <style>{PLANE_PAGE_STYLE}</style>
      <div className="pbShell">
        {/* 玩法提示条（首次进入自动展开，关闭一次不再出现；「?」可重开） */}
        {tip.tipVisible && (
          <GameTipBar
            text="WASD 或方向键移动，空格 / J / F 发射子弹；小心红色快速机、厚血坦克机与紫色射击机，收集 ❤️ 回血、💥 清屏、🛡️ 护盾。"
            onDismiss={tip.dismissTip}
          />
        )}
        {/* 静态线 main.game-shell > .game-wrapper：霓虹描边画布 + 悬浮信息栏 */}
        <main className="pbWrapper" aria-label="飞机大战">
          <canvas
            ref={canvasRef}
            width={GAME_WIDTH}
            height={GAME_HEIGHT}
            className="pbCanvas"
            aria-label="飞机大战画布"
          />
          <div className="pbInfoBar">
            <span>💎 {ui.score}</span>
            <span>❤️ {ui.lives}</span>
            <span>🎯 Lv.{ui.level}</span>
          </div>
          <div className="pbBestPill" aria-label="历史最高分">
            最佳 {ui.best}
          </div>
        </main>
        {/* 「?」帮助按钮：右上角浮层（画布页无独立页头，同静态线浮层形态） */}
        <button
          type="button"
          aria-label="查看玩法说明"
          aria-expanded={tip.tipVisible}
          className={cn(gameTipHelpClass, "fixed top-[max(12px,env(safe-area-inset-top))] right-[max(12px,env(safe-area-inset-right))] z-[15] border-0 bg-[rgba(17,24,39,0.72)] text-white shadow-[0_4px_16px_rgba(0,0,0,0.2)] backdrop-blur-[8px]")}
          onClick={tip.showTip}
        >
          ?
        </button>
      </div>
    </GameShell>
  );
}
