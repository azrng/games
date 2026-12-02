// @ts-check
/* 飞机大战：HTML5 Canvas 纵版射击游戏（原生 JavaScript，无任何依赖）。
 *
 * 玩法：
 *   - WASD / 方向键移动，空格 / J / F 发射子弹（3 级起三连发）；
 *   - 敌机分四类：普通机、快速机、坦克机（厚血）、射击机（瞄准射击）；
 *   - 每 1000 分升一级，敌机更密更快；道具 ❤️ 回血 / 💥 清屏 / 🛡️ 护盾；
 *   - 历史最高分通过 localStorage 持久化（存储键 plane-battle-best）。
 */
(function setupPlaneBattle(windowObject, documentObject) {
    'use strict';

    /* ---------- 常量配置 ---------- */
    const SLUG = 'plane-battle';
    const BEST_KEY = 'plane-battle-best';
    const WIDTH = 480;
    const HEIGHT = 720;
    const STATE = Object.freeze({
        WAITING: 'waiting',
        PLAYING: 'playing',
        GAMEOVER: 'gameover'
    });

    /* ---------- 纯函数（导出供 smoke 测试验证） ---------- */

    /* 矩形碰撞判定：任一轴分离即不相交 */
    function rectsCollide(a, b) {
        return (
            a.x < b.x + b.w &&
            a.x + a.w > b.x &&
            a.y < b.y + b.h &&
            a.y + a.h > b.y
        );
    }

    /* 圆形子弹的包围盒（碰撞统一走矩形判定） */
    function bulletBounds(bullet) {
        return {
            x: bullet.x - bullet.radius,
            y: bullet.y - bullet.radius,
            w: bullet.radius * 2,
            h: bullet.radius * 2
        };
    }

    /* 敌机属性表：按类型给尺寸、基础速度、血量、分值与配色 */
    const ENEMY_TYPES = {
        normal: { width: 34, height: 36, speed: 2.5, hp: 1, score: 100, color: '#ffcc00' },
        fast: { width: 30, height: 30, speed: 4, hp: 1, score: 150, color: '#ff4444' },
        tank: { width: 45, height: 45, speed: 1.5, hp: 3, score: 300, color: '#ff8800' },
        shooter: { width: 36, height: 40, speed: 2, hp: 2, score: 250, color: '#ff00ff' }
    };

    /* 敌机属性随等级成长：速度加成、坦克血量每 3 级 +1 */
    function enemyStats(type, level) {
        const base = ENEMY_TYPES[type];
        const speed = base.speed + level * (type === 'fast' ? 0.5 : type === 'tank' ? 0.2 : 0.3);
        const hp = type === 'tank' ? base.hp + Math.floor(level / 3) : base.hp;
        return {
            width: base.width,
            height: base.height,
            speed: speed,
            hp: hp,
            score: base.score,
            color: base.color
        };
    }

    /* 敌机生成权重：等级 2 解锁快速机，4 级解锁坦克机与射击机 */
    function pickEnemyType(level, random) {
        const types = ['normal', 'normal', 'normal', 'fast', 'fast', 'tank', 'shooter'];
        const available = level >= 4 ? types : (level >= 2 ? types.slice(0, 5) : types.slice(0, 3));
        return available[Math.floor(random() * available.length)];
    }

    /* 敌机生成间隔：随等级缩短，下限 20 帧 */
    function spawnInterval(level) {
        return Math.max(20, 50 - level * 3);
    }

    /* 等级由分数决定：每 1000 分一级 */
    function levelForScore(score) {
        return Math.floor(score / 1000) + 1;
    }

    /* 击落敌机后的道具掉落判定：15% 概率，heal 权重更高 */
    function rollPowerUp(random) {
        if (random() >= 0.15) {
            return null;
        }
        const types = ['heal', 'heal', 'bomb', 'shield'];
        return types[Math.floor(random() * types.length)];
    }

    /* 命中玩家后的无敌帧数：受击 1.5 秒（90 帧） */
    const HIT_INVINCIBLE_FRAMES = 90;
    /* 开局护体无敌：1 秒（60 帧） */
    const START_INVINCIBLE_FRAMES = 60;
    /* 护盾道具无敌：2 秒（120 帧） */
    const SHIELD_INVINCIBLE_FRAMES = 120;

    /* ---------- 音效：Web Audio 合成，无素材文件 ---------- */
    class SoundEngine {
        constructor() {
            this.ctx = null;
            this.enabled = true;
        }

        init() {
            if (this.ctx) return;
            try {
                const AudioCtor = windowObject.AudioContext || windowObject.webkitAudioContext;
                if (!AudioCtor) {
                    this.enabled = false;
                    return;
                }
                this.ctx = new AudioCtor();
            } catch (error) {
                this.enabled = false;
            }
        }

        play(freq, type, duration, vol) {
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

        shoot() { this.play(800, 'square', 0.1, 0.05); }
        hit() { this.play(120, 'sawtooth', 0.3, 0.1); }
        explode() { this.play(60, 'square', 0.4, 0.08); }
        powerUp() { this.play(1200, 'sine', 0.15, 0.1); }
        gameOver() { this.play(40, 'sawtooth', 0.8, 0.2); }
    }

    /* ---------- 存档：历史最高分 ---------- */
    const memoryFallback = {};
    function storageGet(key) {
        try {
            return windowObject.localStorage.getItem(key);
        } catch (error) {
            return Object.prototype.hasOwnProperty.call(memoryFallback, key) ? memoryFallback[key] : null;
        }
    }
    function storageSet(key, value) {
        try {
            windowObject.localStorage.setItem(key, value);
        } catch (error) {
            memoryFallback[key] = value;
        }
    }
    function readBest() {
        const saved = parseInt(storageGet(BEST_KEY) || '', 10);
        return Number.isFinite(saved) ? saved : 0;
    }
    function writeBest(value) {
        if (value > readBest()) {
            storageSet(BEST_KEY, String(value));
            return true;
        }
        return false;
    }

    /* ---------- 游戏实体 ---------- */
    class Player {
        constructor() {
            this.width = 40;
            this.height = 48;
            this.x = WIDTH / 2;
            this.y = HEIGHT - 100;
            this.speed = 6;
            this.shootCooldown = 0;
            this.shootDelay = 12;
            this.engineFlame = 0;
        }

        update(keys) {
            /* 键盘移动 */
            if (keys['ArrowLeft'] || keys['KeyA']) this.x -= this.speed;
            if (keys['ArrowRight'] || keys['KeyD']) this.x += this.speed;
            if (keys['ArrowUp'] || keys['KeyW']) this.y -= this.speed;
            if (keys['ArrowDown'] || keys['KeyS']) this.y += this.speed;

            /* 画布内钳制 */
            this.x = Math.max(this.width / 2, Math.min(WIDTH - this.width / 2, this.x));
            this.y = Math.max(this.height / 2, Math.min(HEIGHT - this.height / 2, this.y));

            if (this.shootCooldown > 0) this.shootCooldown--;
            this.engineFlame = (this.engineFlame + 0.2) % (Math.PI * 2);
        }

        /* 返回本帧新发射的子弹；3 级起额外两翼各一发 */
        shoot(level) {
            const bulletSpeed = -10;
            const fired = [new Bullet(this.x, this.y - this.height / 2, 0, bulletSpeed, '#00ffff', 4, 10)];
            if (level >= 3) {
                fired.push(new Bullet(this.x - 10, this.y - this.height / 2 + 5, 0, bulletSpeed, '#00ffff', 4, 10));
                fired.push(new Bullet(this.x + 10, this.y - this.height / 2 + 5, 0, bulletSpeed, '#00ffff', 4, 10));
            }
            this.shootCooldown = this.shootDelay;
            return fired;
        }

        wantsToFire(keys) {
            return Boolean(keys['Space'] || keys['KeyJ'] || keys['KeyF']);
        }

        getBounds() {
            return {
                x: this.x - 12,
                y: this.y - this.height / 2,
                w: 24,
                h: this.height - 10
            };
        }
    }

    class Bullet {
        constructor(x, y, vx, vy, color, radius, damage) {
            this.x = x;
            this.y = y;
            this.vx = vx;
            this.vy = vy;
            this.color = color;
            this.radius = radius;
            this.damage = damage === undefined ? 10 : damage;
            this.alive = true;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;
            if (this.y < -20 || this.y > HEIGHT + 20 || this.x < -20 || this.x > WIDTH + 20) {
                this.alive = false;
            }
        }
    }

    class Enemy {
        constructor(x, y, type, level) {
            const stats = enemyStats(type, level);
            this.x = x;
            this.y = y;
            this.type = type;
            this.alive = true;
            this.width = stats.width;
            this.height = stats.height;
            this.speed = stats.speed;
            this.hp = stats.hp;
            this.maxHp = stats.hp;
            this.score = stats.score;
            this.color = stats.color;
            /* 射击机专用的瞄准射击计时 */
            this.shootTimer = 0;
            this.shootInterval = 80;
        }

        /* 返回本帧新发射的敌机子弹（仅射击机） */
        update(player) {
            this.y += this.speed;

            if (this.type === 'shooter') {
                this.shootTimer++;
                if (this.shootTimer >= this.shootInterval && this.y > 0 && this.y < HEIGHT) {
                    this.shootTimer = 0;
                    const dx = player.x - this.x;
                    const dy = player.y - this.y;
                    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
                    const speed = 4;
                    return new Bullet(
                        this.x, this.y + this.height / 2,
                        (dx / dist) * speed, (dy / dist) * speed,
                        '#ff00ff', 5, 10
                    );
                }
            }

            if (this.y > HEIGHT + 50) {
                this.alive = false;
            }
            return null;
        }

        getBounds() {
            return {
                x: this.x - this.width / 2,
                y: this.y - this.height / 2,
                w: this.width,
                h: this.height
            };
        }

        /* 返回是否被击毁 */
        takeDamage(dmg) {
            this.hp -= dmg;
            if (this.hp <= 0) {
                this.alive = false;
                return true;
            }
            return false;
        }
    }

    class PowerUp {
        constructor(x, y, type) {
            this.x = x;
            this.y = y;
            this.type = type; /* 道具类型：治疗 heal、清屏炸弹 bomb、护盾 shield */
            this.radius = 16;
            this.speed = 2;
            this.alive = true;
            this.bobOffset = 0;
            switch (type) {
                case 'heal':
                    this.color = '#00ff88';
                    this.symbol = '❤️';
                    break;
                case 'bomb':
                    this.color = '#ffaa00';
                    this.symbol = '💥';
                    break;
                case 'shield':
                    this.color = '#4488ff';
                    this.symbol = '🛡️';
                    break;
            }
        }

        update(frameCount) {
            this.y += this.speed;
            this.bobOffset = Math.sin(frameCount * 0.08) * 5;
            if (this.y > HEIGHT + 30) this.alive = false;
        }

        getBounds() {
            return {
                x: this.x - this.radius,
                y: this.y + this.bobOffset - this.radius,
                w: this.radius * 2,
                h: this.radius * 2
            };
        }
    }

    class Particle {
        constructor(x, y, color, size, life) {
            this.x = x;
            this.y = y;
            this.color = color;
            this.size = size;
            this.life = life;
            this.maxLife = life;
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 4 + 1;
            this.vx = Math.cos(angle) * speed;
            this.vy = Math.sin(angle) * speed;
            this.alive = true;
        }

        update() {
            this.x += this.vx;
            this.y += this.vy;
            this.vy += 0.05; /* 粒子受重力 */
            this.life--;
            if (this.life <= 0) this.alive = false;
        }
    }

    class Star {
        constructor() {
            this.reset(true);
        }

        reset(init) {
            this.x = Math.random() * WIDTH;
            this.y = init ? Math.random() * HEIGHT : -5;
            this.size = Math.random() * 2 + 0.5;
            this.speed = this.size * 1.2;
            this.brightness = Math.random();
            this.twinkleSpeed = Math.random() * 0.05 + 0.01;
        }

        update() {
            this.y += this.speed;
            this.brightness += this.twinkleSpeed;
            if (this.brightness > 1 || this.brightness < 0.3) this.twinkleSpeed *= -1;
            if (this.y > HEIGHT + 5) this.reset(false);
        }
    }

    /* ---------- 主游戏对象 ---------- */
    const canvas = documentObject.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const scoreEl = documentObject.getElementById('score');
    const livesEl = documentObject.getElementById('lives');
    const levelEl = documentObject.getElementById('level');
    const bestPillEl = documentObject.getElementById('best-pill-text');

    const sound = new SoundEngine();

    let gameState = STATE.WAITING;
    let score = 0;
    let lives = 3;
    let level = 1;
    let frameCount = 0;
    let enemySpawnTimer = 0;
    let powerUpSpawnTimer = 0;
    let shakeTimer = 0;
    let shakeIntensity = 0;
    let invincibleTimer = 0;
    let bestScore = readBest();

    const player = new Player();
    let bullets = [];
    let enemyBullets = [];
    let enemies = [];
    let powerUps = [];
    let particles = [];
    let stars = [];
    for (let i = 0; i < 100; i++) {
        stars.push(new Star());
    }

    const keys = {};

    function refreshBestPill() {
        if (bestPillEl) bestPillEl.textContent = '最佳 ' + bestScore;
    }

    function spawnExplosion(x, y, color, count) {
        for (let i = 0; i < count; i++) {
            particles.push(new Particle(x, y, color, Math.random() * 4 + 1, Math.random() * 30 + 10));
        }
    }

    function spawnEnemy() {
        const type = pickEnemyType(level, Math.random);
        const x = Math.random() * (WIDTH - 60) + 30;
        const y = -40;
        enemies.push(new Enemy(x, y, type, level));
    }

    function applyPowerUp(powerUp) {
        switch (powerUp.type) {
            case 'heal':
                lives = Math.min(lives + 1, 5);
                livesEl.textContent = lives;
                break;
            case 'bomb':
                /* 全屏炸弹：清空所有敌机并结算分数 */
                enemies.forEach((e) => {
                    spawnExplosion(e.x, e.y, e.color, 12);
                    score += e.score;
                });
                enemies = [];
                scoreEl.textContent = score;
                shakeTimer = 15;
                shakeIntensity = 8;
                break;
            case 'shield':
                invincibleTimer = SHIELD_INVINCIBLE_FRAMES;
                break;
        }
        sound.powerUp();
    }

    function hitPlayer() {
        if (invincibleTimer > 0) return;

        lives--;
        livesEl.textContent = lives;
        invincibleTimer = HIT_INVINCIBLE_FRAMES;
        shakeTimer = 10;
        shakeIntensity = 6;
        spawnExplosion(player.x, player.y, '#00ffff', 20);
        sound.hit();

        if (lives <= 0) {
            gameOver();
        }
    }

    function gameOver() {
        gameState = STATE.GAMEOVER;
        sound.gameOver();
        spawnExplosion(player.x, player.y, '#ff4444', 40);
        shakeTimer = 30;
        shakeIntensity = 10;
        if (writeBest(score)) {
            bestScore = score;
            refreshBestPill();
        }
    }

    function startGame() {
        sound.init();
        gameState = STATE.PLAYING;
        score = 0;
        lives = 3;
        level = 1;
        bullets = [];
        enemyBullets = [];
        enemies = [];
        powerUps = [];
        particles = [];
        enemySpawnTimer = 0;
        powerUpSpawnTimer = 0;
        invincibleTimer = START_INVINCIBLE_FRAMES;
        player.x = WIDTH / 2;
        player.y = HEIGHT - 100;
        scoreEl.textContent = '0';
        livesEl.textContent = '3';
        levelEl.textContent = '1';
    }

    /* ---------- 主循环 ---------- */
    function update() {
        if (gameState !== STATE.PLAYING) return;

        frameCount++;

        if (invincibleTimer > 0) invincibleTimer--;
        if (shakeTimer > 0) shakeTimer--;

        /* 升级检测 */
        const newLevel = levelForScore(score);
        if (newLevel > level) {
            level = newLevel;
            levelEl.textContent = level;
            spawnExplosion(player.x, player.y, '#ffff00', 25);
        }

        /* 玩家移动与开火 */
        player.update(keys);
        if (player.wantsToFire(keys) && player.shootCooldown <= 0) {
            bullets = bullets.concat(player.shoot(level));
            sound.shoot();
        }

        /* 敌机生成 */
        enemySpawnTimer++;
        if (enemySpawnTimer >= spawnInterval(level)) {
            enemySpawnTimer = 0;
            spawnEnemy();
        }

        /* 道具生成（场上最多 3 个） */
        powerUpSpawnTimer++;
        if (powerUpSpawnTimer >= 300) {
            powerUpSpawnTimer = 0;
            if (powerUps.length < 3) {
                const px = Math.random() * (WIDTH - 60) + 30;
                const types = ['heal', 'heal', 'bomb', 'shield'];
                const type = types[Math.floor(Math.random() * types.length)];
                powerUps.push(new PowerUp(px, -20, type));
            }
        }

        /* 实体更新 */
        bullets.forEach((b) => b.update());
        enemyBullets.forEach((b) => b.update());
        enemies.forEach((e) => {
            const fired = e.update(player);
            if (fired) enemyBullets.push(fired);
        });
        powerUps.forEach((p) => p.update(frameCount));
        particles.forEach((p) => p.update());

        /* 玩家子弹 vs 敌机 */
        for (const b of bullets) {
            if (!b.alive) continue;
            for (const e of enemies) {
                if (!e.alive) continue;
                if (rectsCollide(bulletBounds(b), e.getBounds())) {
                    b.alive = false;
                    const destroyed = e.takeDamage(b.damage);
                    if (destroyed) {
                        spawnExplosion(e.x, e.y, e.color, 12);
                        score += e.score;
                        scoreEl.textContent = score;
                        const type = rollPowerUp(Math.random);
                        if (type) powerUps.push(new PowerUp(e.x, e.y, type));
                        sound.explode();
                    } else {
                        spawnExplosion(b.x, b.y, '#ffffff', 3);
                    }
                    break;
                }
            }
        }

        /* 敌机子弹 vs 玩家（无敌帧内跳过） */
        if (invincibleTimer <= 0) {
            for (const b of enemyBullets) {
                if (!b.alive) continue;
                if (rectsCollide(bulletBounds(b), player.getBounds())) {
                    b.alive = false;
                    hitPlayer();
                    break;
                }
            }
        }

        /* 敌机 vs 玩家（撞击） */
        if (invincibleTimer <= 0) {
            for (const e of enemies) {
                if (!e.alive) continue;
                if (rectsCollide(e.getBounds(), player.getBounds())) {
                    e.alive = false;
                    spawnExplosion(e.x, e.y, e.color, 12);
                    hitPlayer();
                    break;
                }
            }
        }

        /* 玩家 vs 道具 */
        for (const p of powerUps) {
            if (!p.alive) continue;
            if (rectsCollide(p.getBounds(), player.getBounds())) {
                p.alive = false;
                applyPowerUp(p);
                break;
            }
        }

        /* 清理死亡实体 */
        bullets = bullets.filter((b) => b.alive);
        enemyBullets = enemyBullets.filter((b) => b.alive);
        enemies = enemies.filter((e) => e.alive);
        powerUps = powerUps.filter((p) => p.alive);
        particles = particles.filter((p) => p.alive);
    }

    function drawBackground() {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        bgGrad.addColorStop(0, '#020210');
        bgGrad.addColorStop(0.5, '#0a0a2e');
        bgGrad.addColorStop(1, '#0a0a1a');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        stars.forEach((s) => {
            s.update();
            ctx.fillStyle = 'rgba(255, 255, 255, ' + s.brightness + ')';
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
            ctx.fill();
        });
    }

    function drawPlayer() {
        if (invincibleTimer > 0 && Math.floor(invincibleTimer / 3) % 2 === 0) return;

        ctx.save();
        ctx.translate(player.x, player.y);

        /* 引擎尾焰 */
        const flameLen = 8 + Math.sin(player.engineFlame * 3) * 4;
        const gradient = ctx.createLinearGradient(0, player.height / 2, 0, player.height / 2 + flameLen);
        gradient.addColorStop(0, '#00ffff');
        gradient.addColorStop(0.5, '#0088ff');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(-10, player.height / 2);
        ctx.lineTo(10, player.height / 2);
        ctx.lineTo(0, player.height / 2 + flameLen);
        ctx.closePath();
        ctx.fill();

        /* 机身 */
        const bodyGrad = ctx.createLinearGradient(0, -player.height / 2, 0, player.height / 2);
        bodyGrad.addColorStop(0, '#00ffff');
        bodyGrad.addColorStop(0.4, '#00aaff');
        bodyGrad.addColorStop(1, '#004488');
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
        cockpitGrad.addColorStop(0, '#ffffff');
        cockpitGrad.addColorStop(0.5, '#88eeff');
        cockpitGrad.addColorStop(1, '#006688');
        ctx.fillStyle = cockpitGrad;
        ctx.beginPath();
        ctx.ellipse(0, -4, 7, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    function drawEnemy(e) {
        ctx.save();
        ctx.translate(e.x, e.y);

        /* 坦克机血条 */
        if (e.type === 'tank' && e.hp < e.maxHp) {
            const barW = e.width;
            const barH = 4;
            const yOff = -e.height / 2 - 8;
            ctx.fillStyle = '#333';
            ctx.fillRect(-barW / 2, yOff, barW, barH);
            ctx.fillStyle = '#ff4444';
            ctx.fillRect(-barW / 2, yOff, barW * (e.hp / e.maxHp), barH);
        }

        ctx.fillStyle = e.color;
        if (e.type === 'fast') {
            /* 快速机：箭头造型 */
            ctx.beginPath();
            ctx.moveTo(0, e.height / 2);
            ctx.lineTo(-e.width / 2, -e.height / 3);
            ctx.lineTo(-5, -e.height / 2);
            ctx.lineTo(5, -e.height / 2);
            ctx.lineTo(e.width / 2, -e.height / 3);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -e.height / 4, 5, 0, Math.PI * 2);
            ctx.fill();
        } else if (e.type === 'tank') {
            /* 坦克机：装甲方块 */
            const grad = ctx.createLinearGradient(0, -e.height / 2, 0, e.height / 2);
            grad.addColorStop(0, '#ff8800');
            grad.addColorStop(1, '#884400');
            ctx.fillStyle = grad;
            ctx.fillRect(-e.width / 2, -e.height / 2, e.width, e.height);
            ctx.strokeStyle = '#aa5500';
            ctx.lineWidth = 2;
            ctx.strokeRect(-e.width / 2 + 4, -e.height / 2 + 4, e.width - 8, e.height - 8);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -5, 6, 0, Math.PI * 2);
            ctx.fill();
        } else {
            /* 普通机 / 射击机 */
            const bodyGrad = ctx.createLinearGradient(0, -e.height / 2, 0, e.height / 2);
            bodyGrad.addColorStop(0, e.color);
            bodyGrad.addColorStop(1, '#663300');
            ctx.fillStyle = bodyGrad;
            ctx.beginPath();
            ctx.moveTo(0, e.height / 2);
            ctx.lineTo(-e.width / 2, e.height / 4);
            ctx.lineTo(-e.width / 2 + 4, -e.height / 4);
            ctx.lineTo(-6, -e.height / 2 + 4);
            ctx.lineTo(6, -e.height / 2 + 4);
            ctx.lineTo(e.width / 2 - 4, -e.height / 4);
            ctx.lineTo(e.width / 2, e.height / 4);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(0, -2, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#000';
            ctx.beginPath();
            ctx.arc(0, -3, 2.5, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();
    }

    function drawPowerUp(p) {
        ctx.save();
        ctx.translate(p.x, p.y + p.bobOffset);

        /* 光晕 */
        const glow = ctx.createRadialGradient(0, 0, p.radius * 0.5, 0, 0, p.radius * 1.5);
        glow.addColorStop(0, p.color);
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 1.5, 0, Math.PI * 2);
        ctx.fill();

        /* 深色核心 + 描边 + 符号 */
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '16px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.symbol, 0, 0);

        ctx.restore();
    }

    function drawBullet(b) {
        ctx.save();
        const gradient = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.radius);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.3, b.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius * 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawParticle(p) {
        const alpha = p.life / p.maxLife;
        const size = p.size * alpha;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    function drawWaitingScreen() {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        ctx.fillStyle = '#00ffff';
        ctx.font = 'bold 42px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#00ffff';
        ctx.shadowBlur = 20;
        ctx.fillText('✈ 飞机大战 ✈', WIDTH / 2, HEIGHT / 2 - 80);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#88ccff';
        ctx.font = '16px "Courier New", monospace';
        ctx.fillText('PLANE BATTLE', WIDTH / 2, HEIGHT / 2 - 40);

        ctx.fillStyle = '#aaccff';
        ctx.font = '14px "Courier New", monospace';
        const controls = [
            '🎮 操作说明',
            '',
            'WASD / 方向键  移动飞机',
            '空格 / J / F     发射子弹',
            'M 键            开关音效'
        ];
        controls.forEach((line, i) => {
            ctx.fillText(line, WIDTH / 2, HEIGHT / 2 + 10 + i * 28);
        });

        const alpha = 0.5 + Math.sin(frameCount * 0.05) * 0.5;
        ctx.fillStyle = 'rgba(0, 255, 255, ' + alpha + ')';
        ctx.font = 'bold 20px "Courier New", monospace';
        ctx.fillText('按 空格键 开始游戏', WIDTH / 2, HEIGHT / 2 + 200);
    }

    function drawGameOverScreen() {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        ctx.fillStyle = '#ff4444';
        ctx.font = 'bold 48px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#ff0000';
        ctx.shadowBlur = 20;
        ctx.fillText('GAME OVER', WIDTH / 2, HEIGHT / 2 - 50);
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#ffffff';
        ctx.font = '24px "Courier New", monospace';
        ctx.fillText('最终得分: ' + score, WIDTH / 2, HEIGHT / 2 + 10);

        ctx.fillStyle = '#aaccff';
        ctx.font = '16px "Courier New", monospace';
        ctx.fillText('到达等级: ' + level, WIDTH / 2, HEIGHT / 2 + 45);

        const alpha = 0.5 + Math.sin(frameCount * 0.05) * 0.5;
        ctx.fillStyle = 'rgba(0, 255, 255, ' + alpha + ')';
        ctx.font = 'bold 20px "Courier New", monospace';
        ctx.fillText('按 空格键 重新开始', WIDTH / 2, HEIGHT / 2 + 100);
    }

    function draw() {
        ctx.clearRect(0, 0, WIDTH, HEIGHT);

        ctx.save();
        if (shakeTimer > 0) {
            const intensity = shakeIntensity * (shakeTimer / 30);
            const dx = (Math.random() - 0.5) * intensity * 2;
            const dy = (Math.random() - 0.5) * intensity * 2;
            ctx.translate(dx, dy);
        }

        drawBackground();

        if (gameState === STATE.PLAYING || gameState === STATE.GAMEOVER) {
            powerUps.forEach(drawPowerUp);
            enemies.forEach(drawEnemy);
            if (gameState === STATE.PLAYING) {
                drawPlayer();
            }
            bullets.forEach(drawBullet);
            enemyBullets.forEach(drawBullet);
            particles.forEach(drawParticle);
        }

        ctx.restore();

        if (gameState === STATE.WAITING) {
            drawWaitingScreen();
        } else if (gameState === STATE.GAMEOVER) {
            drawGameOverScreen();
        }
    }

    function gameLoop() {
        update();
        draw();
        windowObject.requestAnimationFrame(gameLoop);
    }

    /* ---------- 输入 ---------- */
    windowObject.addEventListener('keydown', (e) => {
        keys[e.code] = true;
        if (e.code === 'Space') e.preventDefault();

        if (gameState === STATE.WAITING && (e.code === 'Space' || e.code === 'Enter')) {
            startGame();
        } else if (gameState === STATE.GAMEOVER && (e.code === 'Space' || e.code === 'Enter')) {
            startGame();
        }

        /* M 键开关音效 */
        if (e.code === 'KeyM') {
            sound.enabled = !sound.enabled;
        }
    });

    windowObject.addEventListener('keyup', (e) => {
        keys[e.code] = false;
    });

    /* 触屏：点按开始/重开，拖动直接操控飞机 */
    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (gameState === STATE.WAITING || gameState === STATE.GAMEOVER) startGame();
    });

    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        const scaleX = WIDTH / rect.width;
        const scaleY = HEIGHT / rect.height;
        player.x = (touch.clientX - rect.left) * scaleX;
        player.y = (touch.clientY - rect.top) * scaleY;
    });

    refreshBestPill();
    gameLoop();

    /* 导出：smoke 测试验证纯逻辑与存档，不依赖浏览器 */
    windowObject.PlaneBattle = {
        SLUG: SLUG,
        BEST_KEY: BEST_KEY,
        STATE: STATE,
        rectsCollide: rectsCollide,
        bulletBounds: bulletBounds,
        enemyStats: enemyStats,
        pickEnemyType: pickEnemyType,
        spawnInterval: spawnInterval,
        levelForScore: levelForScore,
        rollPowerUp: rollPowerUp,
        HIT_INVINCIBLE_FRAMES: HIT_INVINCIBLE_FRAMES,
        readBest: readBest,
        writeBest: writeBest
    };
})(window, document);
