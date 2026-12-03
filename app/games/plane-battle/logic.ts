/*
 * 飞机大战纯逻辑层：实体定义、敌机成长表、随机判定与移动/碰撞规则。
 * 行为逐值对齐静态线 src/plane-battle/script.js（四类敌机 / 等级成长 / 三道具 / 三档无敌帧），
 * 与 React / DOM / canvas 解耦，便于 Node 断言。
 */

/* ---------- 存档键：与静态线逐字一致，双线互通 ---------- */
export const BEST_KEY = "plane-battle-best";

/* ---------- 常量配置 ---------- */
export const GAME_WIDTH = 480; // 逻辑画布宽（静态 WIDTH）
export const GAME_HEIGHT = 720; // 逻辑画布高（静态 HEIGHT）
export const INITIAL_LIVES = 3;
export const MAX_LIVES = 5; // 回血上限（静态 heal 分支 Math.min(lives + 1, 5)）
export const STAR_COUNT = 100; // 背景星空数量
export const POWERUP_SPAWN_INTERVAL = 300; // 道具定时生成间隔（帧）
export const MAX_FIELD_POWERUPS = 3; // 场上道具数量上限

/* 三档无敌帧：受击 1.5 秒 / 开局护体 1 秒 / 护盾道具 2 秒 */
export const HIT_INVINCIBLE_FRAMES = 90;
export const START_INVINCIBLE_FRAMES = 60;
export const SHIELD_INVINCIBLE_FRAMES = 120;

/* ---------- 类型 ---------- */
export type Phase = "waiting" | "playing" | "gameover";
export type EnemyKind = "normal" | "fast" | "tank" | "shooter";
export type PowerUpKind = "heal" | "bomb" | "shield";

/* 碰撞统一走矩形判定（静态 rectsCollide 的入参形状） */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BulletState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  damage: number;
  alive: boolean;
}

export interface EnemyStats {
  width: number;
  height: number;
  speed: number;
  hp: number;
  score: number;
  color: string;
}

export interface EnemyState extends EnemyStats {
  x: number;
  y: number;
  type: EnemyKind;
  alive: boolean;
  maxHp: number;
  /* 射击机专用的瞄准射击计时 */
  shootTimer: number;
  shootInterval: number;
}

export interface PowerUpState {
  x: number;
  y: number;
  type: PowerUpKind;
  radius: number;
  speed: number;
  alive: boolean;
  bobOffset: number;
  color: string;
  symbol: string;
}

export interface ParticleState {
  x: number;
  y: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  alive: boolean;
}

export interface StarState {
  x: number;
  y: number;
  size: number;
  speed: number;
  brightness: number;
  twinkleSpeed: number;
}

export interface PlayerState {
  width: number;
  height: number;
  x: number;
  y: number;
  speed: number;
  shootCooldown: number;
  shootDelay: number;
  engineFlame: number;
}

/* 随机数注入接口：Math.random 或测试用可复现随机 */
export type Random = () => number;

/* ---------- 判定纯函数（对齐静态线导出，供 smoke 断言） ---------- */

/* 矩形碰撞判定：任一轴分离即不相交，仅边缘相接也不算碰撞 */
export function rectsCollide(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/* 圆形子弹的包围盒（碰撞统一走矩形判定） */
export function bulletBounds(bullet: BulletState): Rect {
  return {
    x: bullet.x - bullet.radius,
    y: bullet.y - bullet.radius,
    w: bullet.radius * 2,
    h: bullet.radius * 2,
  };
}

/* 敌机属性表：按类型给尺寸、基础速度、血量、分值与配色 */
const ENEMY_TYPES: Record<EnemyKind, EnemyStats> = {
  normal: { width: 34, height: 36, speed: 2.5, hp: 1, score: 100, color: "#ffcc00" },
  fast: { width: 30, height: 30, speed: 4, hp: 1, score: 150, color: "#ff4444" },
  tank: { width: 45, height: 45, speed: 1.5, hp: 3, score: 300, color: "#ff8800" },
  shooter: { width: 36, height: 40, speed: 2, hp: 2, score: 250, color: "#ff00ff" },
};

/* 敌机属性随等级成长：快速机提速最快（0.5/级），坦克机血量每 3 级 +1 */
export function enemyStats(type: EnemyKind, level: number): EnemyStats {
  const base = ENEMY_TYPES[type];
  const speedPerLevel = type === "fast" ? 0.5 : type === "tank" ? 0.2 : 0.3;
  return {
    width: base.width,
    height: base.height,
    speed: base.speed + level * speedPerLevel,
    hp: type === "tank" ? base.hp + Math.floor(level / 3) : base.hp,
    score: base.score,
    color: base.color,
  };
}

/* 敌机生成权重表：等级 2 解锁快速机（前 5 项），4 级解锁坦克机与射击机 */
const ENEMY_PICK_TABLE: readonly EnemyKind[] = ["normal", "normal", "normal", "fast", "fast", "tank", "shooter"];

/* 按等级裁剪权重表后随机取敌机类型 */
export function pickEnemyType(level: number, random: Random): EnemyKind {
  const available =
    level >= 4 ? ENEMY_PICK_TABLE : level >= 2 ? ENEMY_PICK_TABLE.slice(0, 5) : ENEMY_PICK_TABLE.slice(0, 3);
  return available[Math.floor(random() * available.length)];
}

/* 敌机生成间隔：随等级缩短（每级 -3 帧），下限 20 帧 */
export function spawnInterval(level: number): number {
  return Math.max(20, 50 - level * 3);
}

/* 等级由分数决定：每 1000 分一级 */
export function levelForScore(score: number): number {
  return Math.floor(score / 1000) + 1;
}

/* 击落敌机后的道具掉落判定：15% 概率，heal 权重更高 */
const POWERUP_DROP_TABLE: readonly PowerUpKind[] = ["heal", "heal", "bomb", "shield"];

export function rollPowerUp(random: Random): PowerUpKind | null {
  if (random() >= 0.15) {
    return null;
  }
  return POWERUP_DROP_TABLE[Math.floor(random() * POWERUP_DROP_TABLE.length)];
}

/* 道具定时生成的类型池（与掉落表同权重：heal 双份） */
export const POWERUP_TYPE_POOL: readonly PowerUpKind[] = POWERUP_DROP_TABLE;

/* ---------- 实体工厂 ---------- */

export function createBullet(
  x: number,
  y: number,
  vx: number,
  vy: number,
  color: string,
  radius: number,
  damage: number = 10,
): BulletState {
  return { x, y, vx, vy, color, radius, damage, alive: true };
}

/* 敌机出厂：属性取当前等级成长表，射击机带 80 帧瞄准射击间隔 */
export function createEnemy(x: number, y: number, type: EnemyKind, level: number): EnemyState {
  const stats = enemyStats(type, level);
  return {
    x,
    y,
    type,
    alive: true,
    width: stats.width,
    height: stats.height,
    speed: stats.speed,
    hp: stats.hp,
    maxHp: stats.hp,
    score: stats.score,
    color: stats.color,
    shootTimer: 0,
    shootInterval: 80,
  };
}

/* 道具出厂：heal 回血 / bomb 清屏炸弹 / shield 护盾 */
export function createPowerUp(x: number, y: number, type: PowerUpKind): PowerUpState {
  const appearance: Record<PowerUpKind, { color: string; symbol: string }> = {
    heal: { color: "#00ff88", symbol: "❤️" },
    bomb: { color: "#ffaa00", symbol: "💥" },
    shield: { color: "#4488ff", symbol: "🛡️" },
  };
  const look = appearance[type];
  return {
    x,
    y,
    type,
    radius: 16,
    speed: 2,
    alive: true,
    bobOffset: 0,
    color: look.color,
    symbol: look.symbol,
  };
}

/* 爆炸粒子出厂：随机方向飞散，带重力（速度分量在 update 中累加） */
export function createParticle(x: number, y: number, color: string, size: number, life: number): ParticleState {
  const angle = Math.random() * Math.PI * 2;
  const speed = Math.random() * 4 + 1;
  return {
    x,
    y,
    color,
    size,
    life,
    maxLife: life,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    alive: true,
  };
}

/* 星星出厂：initial 为真时随机铺满全屏（开局），否则从顶边外进入（循环复用） */
export function createStar(initial: boolean): StarState {
  const size = Math.random() * 2 + 0.5;
  return {
    x: Math.random() * GAME_WIDTH,
    y: initial ? Math.random() * GAME_HEIGHT : -5,
    size,
    speed: size * 1.2,
    brightness: Math.random(),
    twinkleSpeed: Math.random() * 0.05 + 0.01,
  };
}

export function createStars(count: number): StarState[] {
  const stars: StarState[] = [];
  for (let i = 0; i < count; i += 1) {
    stars.push(createStar(true));
  }
  return stars;
}

export function createPlayer(): PlayerState {
  return {
    width: 40,
    height: 48,
    x: GAME_WIDTH / 2,
    y: GAME_HEIGHT - 100,
    speed: 6,
    shootCooldown: 0,
    shootDelay: 12,
    engineFlame: 0,
  };
}

/* ---------- 实体更新（原地推进，与静态线逐帧语义一致） ---------- */

/* 子弹直线飞行：越出画布上下左右 ±20 边界即标记死亡 */
export function updateBullet(bullet: BulletState): void {
  bullet.x += bullet.vx;
  bullet.y += bullet.vy;
  if (
    bullet.y < -20 ||
    bullet.y > GAME_HEIGHT + 20 ||
    bullet.x < -20 ||
    bullet.x > GAME_WIDTH + 20
  ) {
    bullet.alive = false;
  }
}

/* 敌机下压 + 射击机瞄准射击：返回本帧新发射的子弹（仅射击机可能返回） */
export function updateEnemy(enemy: EnemyState, playerX: number, playerY: number): BulletState | null {
  enemy.y += enemy.speed;

  if (enemy.type === "shooter") {
    enemy.shootTimer += 1;
    if (enemy.shootTimer >= enemy.shootInterval && enemy.y > 0 && enemy.y < GAME_HEIGHT) {
      enemy.shootTimer = 0;
      const dx = playerX - enemy.x;
      const dy = playerY - enemy.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const speed = 4;
      return createBullet(
        enemy.x,
        enemy.y + enemy.height / 2,
        (dx / dist) * speed,
        (dy / dist) * speed,
        "#ff00ff",
        5,
        10,
      );
    }
  }

  if (enemy.y > GAME_HEIGHT + 50) {
    enemy.alive = false;
  }
  return null;
}

/* 道具下落 + 悬浮上下摆动（跟随全局帧计数） */
export function updatePowerUp(powerUp: PowerUpState, frameCount: number): void {
  powerUp.y += powerUp.speed;
  powerUp.bobOffset = Math.sin(frameCount * 0.08) * 5;
  if (powerUp.y > GAME_HEIGHT + 30) powerUp.alive = false;
}

/* 粒子飞散：带重力，寿命耗尽即标记死亡 */
export function updateParticle(particle: ParticleState): void {
  particle.x += particle.vx;
  particle.y += particle.vy;
  particle.vy += 0.05;
  particle.life -= 1;
  if (particle.life <= 0) particle.alive = false;
}

/* 星星下落 + 亮度闪烁；落出底边后从顶边外重生（原地复用） */
export function updateStar(star: StarState): void {
  star.y += star.speed;
  star.brightness += star.twinkleSpeed;
  if (star.brightness > 1 || star.brightness < 0.3) star.twinkleSpeed *= -1;
  if (star.y > GAME_HEIGHT + 5) {
    const respawn = createStar(false);
    star.x = respawn.x;
    star.y = respawn.y;
    star.size = respawn.size;
    star.speed = respawn.speed;
    star.brightness = respawn.brightness;
    star.twinkleSpeed = respawn.twinkleSpeed;
  }
}

/* ---------- 玩家移动与射击 ---------- */

/* 键盘移动（WASD / 方向键）+ 画布内钳制 + 射击冷却与尾焰相位推进 */
export function movePlayer(player: PlayerState, keys: Record<string, boolean>): void {
  if (keys["ArrowLeft"] || keys["KeyA"]) player.x -= player.speed;
  if (keys["ArrowRight"] || keys["KeyD"]) player.x += player.speed;
  if (keys["ArrowUp"] || keys["KeyW"]) player.y -= player.speed;
  if (keys["ArrowDown"] || keys["KeyS"]) player.y += player.speed;

  player.x = Math.max(player.width / 2, Math.min(GAME_WIDTH - player.width / 2, player.x));
  player.y = Math.max(player.height / 2, Math.min(GAME_HEIGHT - player.height / 2, player.y));

  if (player.shootCooldown > 0) player.shootCooldown -= 1;
  player.engineFlame = (player.engineFlame + 0.2) % (Math.PI * 2);
}

/* 是否按住开火键（空格 / J / F） */
export function playerWantsFire(keys: Record<string, boolean>): boolean {
  return Boolean(keys["Space"] || keys["KeyJ"] || keys["KeyF"]);
}

/* 玩家开火：返回本帧新发射的子弹；3 级起额外两翼各一发；同时重置射击冷却 */
export function playerFire(player: PlayerState, level: number): BulletState[] {
  const bulletSpeed = -10;
  const fired: BulletState[] = [
    createBullet(player.x, player.y - player.height / 2, 0, bulletSpeed, "#00ffff", 4, 10),
  ];
  if (level >= 3) {
    fired.push(createBullet(player.x - 10, player.y - player.height / 2 + 5, 0, bulletSpeed, "#00ffff", 4, 10));
    fired.push(createBullet(player.x + 10, player.y - player.height / 2 + 5, 0, bulletSpeed, "#00ffff", 4, 10));
  }
  player.shootCooldown = player.shootDelay;
  return fired;
}

/* ---------- 包围盒（碰撞统一走矩形判定） ---------- */

/* 玩家包围盒：机身窄于绘制宽（24 宽 × 高-10），判定更宽松易躲 */
export function playerBounds(player: PlayerState): Rect {
  return {
    x: player.x - 12,
    y: player.y - player.height / 2,
    w: 24,
    h: player.height - 10,
  };
}

export function enemyBounds(enemy: EnemyState): Rect {
  return {
    x: enemy.x - enemy.width / 2,
    y: enemy.y - enemy.height / 2,
    w: enemy.width,
    h: enemy.height,
  };
}

export function powerUpBounds(powerUp: PowerUpState): Rect {
  return {
    x: powerUp.x - powerUp.radius,
    y: powerUp.y + powerUp.bobOffset - powerUp.radius,
    w: powerUp.radius * 2,
    h: powerUp.radius * 2,
  };
}

/* 受击后标记敌机损血；击毁返回真（对齐静态 Enemy.takeDamage） */
export function takeDamage(enemy: EnemyState, damage: number): boolean {
  enemy.hp -= damage;
  if (enemy.hp <= 0) {
    enemy.alive = false;
    return true;
  }
  return false;
}

/* ---------- 结算规则 ---------- */

/* 回血：上限 5 条命 */
export function applyHeal(lives: number): number {
  return Math.min(lives + 1, MAX_LIVES);
}

/* 全屏炸弹结算：清空敌机所得总分（静态 bomb 分支的求和） */
export function sumEnemyScores(enemies: readonly EnemyState[]): number {
  let total = 0;
  for (const enemy of enemies) {
    total += enemy.score;
  }
  return total;
}

/* ---------- 存档数值规则（与静态线 readBest/writeBest 语义一致） ---------- */

/* 历史最高分解析：无存档或坏数据兜底 0 */
export function parseBestScore(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/* 历史最高分只增不减 */
export function nextBest(current: number, score: number): number {
  return Math.max(current, score);
}

/* 敌机出生横坐标：画布左右各留 30px 边距内随机（静态 spawnEnemy） */
export function randomSpawnX(random: Random): number {
  return random() * (GAME_WIDTH - 60) + 30;
}
