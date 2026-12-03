/*
 * 飞机大战状态 Hook：三态状态机（待机 / 对局 / 结束）+ Web Audio 音效 + 键盘与触屏输入。
 * 存档键沿用静态线裸键 plane-battle-best（双线互通，十进制字符串直存，只增不减，坏值兜底 0）。
 * 分层与 breakout / snake 同构：逐帧模拟量（敌机 / 子弹 / 粒子 / 星空）放 ref 原地推进，
 * canvas 每帧直读；UI 可见状态（分数 / 命 / 等级 / 阶段）在关键节点镜像进 React state，
 * 避免每帧重渲染。帧推进 stepFrame 与静态线 update() 逐分支对齐，rAF 循环由页面持有
 * （待机 / 结束态星空与结算文案仍在绘制，循环全生命周期存在，卸载时 cancel）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import {
  BEST_KEY,
  GAME_HEIGHT,
  GAME_WIDTH,
  HIT_INVINCIBLE_FRAMES,
  INITIAL_LIVES,
  MAX_FIELD_POWERUPS,
  POWERUP_SPAWN_INTERVAL,
  POWERUP_TYPE_POOL,
  SHIELD_INVINCIBLE_FRAMES,
  START_INVINCIBLE_FRAMES,
  STAR_COUNT,
  type BulletState,
  type EnemyState,
  type ParticleState,
  type Phase,
  type PlayerState,
  type PowerUpState,
  type StarState,
  applyHeal,
  bulletBounds,
  createEnemy,
  createParticle,
  createPlayer,
  createPowerUp,
  createStars,
  enemyBounds,
  levelForScore,
  movePlayer,
  nextBest,
  parseBestScore,
  pickEnemyType,
  playerBounds,
  playerFire,
  playerWantsFire,
  powerUpBounds,
  randomSpawnX,
  rectsCollide,
  rollPowerUp,
  spawnInterval,
  sumEnemyScores,
  takeDamage,
  updateBullet,
  updateEnemy,
  updateParticle,
  updatePowerUp,
  type Random,
} from "./logic";

export interface PlaneBattleUiState {
  phase: Phase;
  score: number;
  lives: number;
  level: number;
  best: number;
}

/* 模拟核心：rAF 每帧原地推进，canvas 绘制直读，对象身份全程不变（页面绘制直读此结构） */
export interface SimCore {
  phase: Phase;
  score: number;
  lives: number;
  level: number;
  best: number;
  frameCount: number;
  enemySpawnTimer: number;
  powerUpSpawnTimer: number;
  shakeTimer: number;
  shakeIntensity: number;
  invincibleTimer: number;
  player: PlayerState;
  bullets: BulletState[];
  enemyBullets: BulletState[];
  enemies: EnemyState[];
  powerUps: PowerUpState[];
  particles: ParticleState[];
  stars: StarState[];
  keys: Record<string, boolean>;
}

/* ---------- 音效：Web Audio 合成，无素材文件（对齐静态 SoundEngine） ---------- */
class SoundEngine {
  private ctx: AudioContext | null = null;
  enabled = true;

  init() {
    if (this.ctx) return;
    try {
      /* 老版本 Safari 走 webkitAudioContext 前缀（DOM Window 类型未声明 AudioContext 属性，显式取形状） */
      const scope = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AudioCtor = scope.AudioContext ?? scope.webkitAudioContext;
      if (!AudioCtor) {
        this.enabled = false;
        return;
      }
      this.ctx = new AudioCtor();
    } catch {
      this.enabled = false;
    }
  }

  play(freq: number, type: OscillatorType, duration: number, vol: number) {
    if (!this.enabled || !this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = vol;
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  shoot() {
    this.play(800, "square", 0.1, 0.05);
  }
  hit() {
    this.play(120, "sawtooth", 0.3, 0.1);
  }
  explode() {
    this.play(60, "square", 0.4, 0.08);
  }
  powerUp() {
    this.play(1200, "sine", 0.15, 0.1);
  }
  gameOver() {
    this.play(40, "sawtooth", 0.8, 0.2);
  }
}

/* 历史最高分：无存档或坏数据兜底 0（静态 readBest） */
function readBest(): number {
  return parseBestScore(safeGet(BEST_KEY));
}

/* 写入最高分：只增不减，仅在新分更高时落盘（静态 writeBest） */
function writeBest(score: number): number {
  const current = readBest();
  const next = nextBest(current, score);
  if (next > current) {
    safeSet(BEST_KEY, String(next));
  }
  return next;
}

/* 初始模拟核心：与静态线 state 初值一致（待机、3 命、1 级、无无敌帧） */
function createCore(): SimCore {
  return {
    phase: "waiting",
    score: 0,
    lives: INITIAL_LIVES,
    level: 1,
    best: readBest(),
    frameCount: 0,
    enemySpawnTimer: 0,
    powerUpSpawnTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    invincibleTimer: 0,
    player: createPlayer(),
    bullets: [],
    enemyBullets: [],
    enemies: [],
    powerUps: [],
    particles: [],
    stars: createStars(STAR_COUNT),
    keys: {},
  };
}

/* 从模拟核心裁出 UI 可见状态 */
function toUi(core: SimCore): PlaneBattleUiState {
  return {
    phase: core.phase,
    score: core.score,
    lives: core.lives,
    level: core.level,
    best: core.best,
  };
}

export function usePlaneBattle() {
  /* 模拟核心容器：惰性初始化，避免每次渲染重复读存档；对象身份全程不变 */
  const coreRef = useRef<SimCore | null>(null);
  if (coreRef.current === null) coreRef.current = createCore();
  const core = coreRef.current;
  const [ui, setUi] = useState<PlaneBattleUiState>(() => toUi(core));
  const soundRef = useRef<SoundEngine | null>(null);
  if (soundRef.current === null) soundRef.current = new SoundEngine();

  /* 关键节点同步 UI 状态（逐帧模拟不调用，仅击落 / 受击 / 升级 / 开局等节点调用） */
  const syncUi = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    setUi(toUi(core));
  }, []);

  /* 爆炸粒子：数量与参数与静态 spawnExplosion 一致 */
  const spawnExplosion = useCallback((x: number, y: number, color: string, count: number) => {
    const core = coreRef.current;
    if (core === null) return;
    for (let i = 0; i < count; i += 1) {
      core.particles.push(createParticle(x, y, color, Math.random() * 4 + 1, Math.random() * 30 + 10));
    }
  }, []);

  /* 敌机生成：按当前等级权重随机类型，顶边外入场 */
  const spawnEnemy = useCallback((random: Random = Math.random) => {
    const core = coreRef.current;
    if (core === null) return;
    const type = pickEnemyType(core.level, random);
    const x = randomSpawnX(random);
    core.enemies.push(createEnemy(x, -40, type, core.level));
  }, []);

  /* 命尽结算：最高分落盘后进入结束态（对齐静态 gameOver） */
  const gameOver = useCallback(() => {
    const core = coreRef.current;
    const sound = soundRef.current;
    if (core === null || sound === null) return;
    core.phase = "gameover";
    sound.gameOver();
    spawnExplosion(core.player.x, core.player.y, "#ff4444", 40);
    core.shakeTimer = 30;
    core.shakeIntensity = 10;
    core.best = writeBest(core.score);
    syncUi();
  }, [spawnExplosion, syncUi]);

  /* 玩家受击：扣 1 命 + 1.5 秒无敌帧；命尽进入结算（对齐静态 hitPlayer） */
  const hitPlayer = useCallback(() => {
    const core = coreRef.current;
    const sound = soundRef.current;
    if (core === null || sound === null) return;
    if (core.invincibleTimer > 0) return;

    core.lives -= 1;
    core.invincibleTimer = HIT_INVINCIBLE_FRAMES;
    core.shakeTimer = 10;
    core.shakeIntensity = 6;
    spawnExplosion(core.player.x, core.player.y, "#00ffff", 20);
    sound.hit();
    syncUi();

    if (core.lives <= 0) {
      gameOver();
    }
  }, [gameOver, spawnExplosion, syncUi]);

  /* 道具生效：回血 / 全屏炸弹清场结算 / 护盾无敌帧（对齐静态 applyPowerUp） */
  const applyPowerUp = useCallback(
    (powerUp: PowerUpState) => {
      const core = coreRef.current;
      const sound = soundRef.current;
      if (core === null || sound === null) return;
      switch (powerUp.type) {
        case "heal":
          core.lives = applyHeal(core.lives);
          break;
        case "bomb":
          /* 全屏炸弹：清空所有敌机并结算分数 */
          core.score += sumEnemyScores(core.enemies);
          for (const enemy of core.enemies) {
            spawnExplosion(enemy.x, enemy.y, enemy.color, 12);
          }
          core.enemies = [];
          core.shakeTimer = 15;
          core.shakeIntensity = 8;
          break;
        case "shield":
          core.invincibleTimer = SHIELD_INVINCIBLE_FRAMES;
          break;
      }
      sound.powerUp();
      syncUi();
    },
    [spawnExplosion, syncUi],
  );

  /* 开局：重置分数 / 命 / 等级与全部实体，给 1 秒开局护体无敌帧（对齐静态 startGame） */
  const startGame = useCallback(() => {
    const core = coreRef.current;
    const sound = soundRef.current;
    if (core === null || sound === null) return;
    sound.init();
    core.phase = "playing";
    core.score = 0;
    core.lives = INITIAL_LIVES;
    core.level = 1;
    core.bullets = [];
    core.enemyBullets = [];
    core.enemies = [];
    core.powerUps = [];
    core.particles = [];
    core.enemySpawnTimer = 0;
    core.powerUpSpawnTimer = 0;
    core.invincibleTimer = START_INVINCIBLE_FRAMES;
    core.player.x = GAME_WIDTH / 2;
    core.player.y = GAME_HEIGHT - 100;
    syncUi();
  }, [syncUi]);

  /* 单帧推进：与静态线 update() 逐分支对齐（仅对局态推进，帧计数不跨态累加） */
  const stepFrame = useCallback(() => {
    const core = coreRef.current;
    const sound = soundRef.current;
    if (core === null || sound === null || core.phase !== "playing") return;

    core.frameCount += 1;

    if (core.invincibleTimer > 0) core.invincibleTimer -= 1;
    if (core.shakeTimer > 0) core.shakeTimer -= 1;

    /* 升级检测：每 1000 分一级，升级时玩家位置爆一圈黄色粒子 */
    const newLevel = levelForScore(core.score);
    if (newLevel > core.level) {
      core.level = newLevel;
      spawnExplosion(core.player.x, core.player.y, "#ffff00", 25);
      syncUi();
    }

    /* 玩家移动与开火 */
    movePlayer(core.player, core.keys);
    if (playerWantsFire(core.keys) && core.player.shootCooldown <= 0) {
      core.bullets = core.bullets.concat(playerFire(core.player, core.level));
      sound.shoot();
    }

    /* 敌机生成 */
    core.enemySpawnTimer += 1;
    if (core.enemySpawnTimer >= spawnInterval(core.level)) {
      core.enemySpawnTimer = 0;
      spawnEnemy();
    }

    /* 道具定时生成（场上最多 3 个），类型池 heal 双份 */
    core.powerUpSpawnTimer += 1;
    if (core.powerUpSpawnTimer >= POWERUP_SPAWN_INTERVAL) {
      core.powerUpSpawnTimer = 0;
      if (core.powerUps.length < MAX_FIELD_POWERUPS) {
        const x = randomSpawnX(Math.random);
        const type = POWERUP_TYPE_POOL[Math.floor(Math.random() * POWERUP_TYPE_POOL.length)];
        core.powerUps.push(createPowerUp(x, -20, type));
      }
    }

    /* 实体更新：射击机瞄准射击的子弹并入敌弹列表 */
    for (const bullet of core.bullets) updateBullet(bullet);
    for (const bullet of core.enemyBullets) updateBullet(bullet);
    for (const enemy of core.enemies) {
      const fired = updateEnemy(enemy, core.player.x, core.player.y);
      if (fired !== null) core.enemyBullets.push(fired);
    }
    for (const powerUp of core.powerUps) updatePowerUp(powerUp, core.frameCount);
    for (const particle of core.particles) updateParticle(particle);

    /* 玩家子弹 vs 敌机：一发只结算一架（对齐静态双重循环 break） */
    for (const bullet of core.bullets) {
      if (!bullet.alive) continue;
      for (const enemy of core.enemies) {
        if (!enemy.alive) continue;
        if (rectsCollide(bulletBounds(bullet), enemyBounds(enemy))) {
          bullet.alive = false;
          const destroyed = takeDamage(enemy, bullet.damage);
          if (destroyed) {
            spawnExplosion(enemy.x, enemy.y, enemy.color, 12);
            core.score += enemy.score;
            const powerUpType = rollPowerUp(Math.random);
            if (powerUpType !== null) core.powerUps.push(createPowerUp(enemy.x, enemy.y, powerUpType));
            sound.explode();
            syncUi();
          } else {
            spawnExplosion(bullet.x, bullet.y, "#ffffff", 3);
          }
          break;
        }
      }
    }

    /* 敌机子弹 vs 玩家（无敌帧内跳过） */
    if (core.invincibleTimer <= 0) {
      for (const bullet of core.enemyBullets) {
        if (!bullet.alive) continue;
        if (rectsCollide(bulletBounds(bullet), playerBounds(core.player))) {
          bullet.alive = false;
          hitPlayer();
          break;
        }
      }
    }

    /* 敌机 vs 玩家（撞击，无敌帧内跳过） */
    if (core.invincibleTimer <= 0) {
      for (const enemy of core.enemies) {
        if (!enemy.alive) continue;
        if (rectsCollide(enemyBounds(enemy), playerBounds(core.player))) {
          enemy.alive = false;
          spawnExplosion(enemy.x, enemy.y, enemy.color, 12);
          hitPlayer();
          break;
        }
      }
    }

    /* 玩家 vs 道具：一帧只拾取一个 */
    for (const powerUp of core.powerUps) {
      if (!powerUp.alive) continue;
      if (rectsCollide(powerUpBounds(powerUp), playerBounds(core.player))) {
        powerUp.alive = false;
        applyPowerUp(powerUp);
        break;
      }
    }

    /* 清理死亡实体 */
    core.bullets = core.bullets.filter((bullet) => bullet.alive);
    core.enemyBullets = core.enemyBullets.filter((bullet) => bullet.alive);
    core.enemies = core.enemies.filter((enemy) => enemy.alive);
    core.powerUps = core.powerUps.filter((powerUp) => powerUp.alive);
    core.particles = core.particles.filter((particle) => particle.alive);
  }, [applyPowerUp, hitPlayer, spawnEnemy, spawnExplosion, syncUi]);

  /* 触屏拖动：显示坐标按画布实际显示尺寸等比映射逻辑坐标（对齐静态 touchmove） */
  const handleTouchMove = useCallback((clientX: number, clientY: number, rect: DOMRect) => {
    const core = coreRef.current;
    if (core === null) return;
    const scaleX = GAME_WIDTH / rect.width;
    const scaleY = GAME_HEIGHT / rect.height;
    core.player.x = (clientX - rect.left) * scaleX;
    core.player.y = (clientY - rect.top) * scaleY;
  }, []);

  /* 触屏点按：待机 / 结束态开局或重开（对齐静态 touchstart） */
  const handleTouchStart = useCallback(() => {
    const core = coreRef.current;
    if (core === null) return;
    if (core.phase === "waiting" || core.phase === "gameover") startGame();
  }, [startGame]);

  /* 键盘输入：按住表驱动移动 / 开火；空格 / Enter 开局重开；M 开关音效（对齐静态 keydown/keyup） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const core = coreRef.current;
      const sound = soundRef.current;
      if (core === null || sound === null) return;
      core.keys[event.code] = true;
      if (event.code === "Space") event.preventDefault();

      if ((core.phase === "waiting" || core.phase === "gameover") && (event.code === "Space" || event.code === "Enter")) {
        startGame();
      }

      /* M 键开关音效 */
      if (event.code === "KeyM") {
        sound.enabled = !sound.enabled;
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const core = coreRef.current;
      if (core === null) return;
      core.keys[event.code] = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [startGame]);

  return {
    ui,
    coreRef,
    stepFrame,
    startGame,
    handleTouchStart,
    handleTouchMove,
  };
}
