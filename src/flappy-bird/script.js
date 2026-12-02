// @ts-check
/* 像素鸟：移植自 MIT 协议开源项目 nebez/floppybird（jQuery + buzz 实现），
 * 本版本移除 jQuery/jquery.transit/buzz 依赖：
 *   - DOM 操作改用原生 API，动画过渡用 CSS transition + transitionend 事件；
 *   - 音效改用 Web Audio API 解码 ogg 后播放；
 *   - 最高分由 cookie 改为 localStorage 存档（存储键 flappy-bird-best）。
 * 物理参数、碰撞判定与计分规则与上游保持一致。
 */
(function setupFlappyBird(windowObject, documentObject) {
    'use strict';

    /* ---------- 常量与状态 ---------- */
    const SLUG = 'flappy-bird';
    const BEST_KEY = 'flappy-bird-best';
    const states = Object.freeze({
        SplashScreen: 0,
        GameScreen: 1,
        ScoreScreen: 2
    });

    const GRAVITY = 0.25;
    const JUMP = -4.6;
    const PIPE_HEIGHT = 90;
    const PIPE_WIDTH = 52;
    const ORIG_WIDTH = 34.0;
    const ORIG_HEIGHT = 24.0;
    /* CSS transition 动画时长，与上游 jquery.transit 的时长一致 */
    const SCORE_IN_DURATION = 600;
    const SCORE_OUT_DURATION = 1000;
    const MEDAL_IN_DURATION = 1200;
    const DEAD_DROP_DURATION = 1000;

    let debugmode = false;
    let currentstate = states.SplashScreen;

    let gravity = GRAVITY;
    let velocity = 0;
    let position = 180;
    let rotation = 0;

    let score = 0;
    let highscore = 0;

    let pipes = [];
    let loopGameloop = null;
    let loopPipeloop = null;
    let replayclickable = false;
    let flyArea = 420;

    /* localStorage 不可用（隐私模式等）时退回内存兜底，仅当次会话生效 */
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
        }
    }

    /* ---------- 纯函数（导出供 smoke 测试验证） ---------- */

    /* 鸟的下一步物理：返回新速度与位置，位置最小值受天花板钳制 */
    function stepPhysics(velocityInput, positionInput) {
        let nextVelocity = velocityInput + gravity;
        let nextPosition = positionInput + nextVelocity;
        if (nextPosition < 0) {
            nextPosition = 0;
            nextVelocity = 0;
        }
        return { velocity: nextVelocity, position: nextPosition };
    }

    /* 由当前速度计算俯仰角，速度越快低头越狠（上限 90 度） */
    function rotationFromVelocity(velocityInput) {
        return Math.min((velocityInput / 10) * 90, 90);
    }

    /* 鸟的碰撞盒：随俯仰角收缩宽度（上游用旋转后的投影近似） */
    function birdBox(box, rotationInput) {
        const boxwidth = ORIG_WIDTH - (Math.sin(Math.abs(rotationInput) / 90) * 8);
        const boxheight = (ORIG_HEIGHT + box.height) / 2;
        const boxleft = ((box.width - boxwidth) / 2) + box.left;
        const boxtop = ((box.height - boxheight) / 2) + box.top;
        return {
            left: boxleft,
            top: boxtop,
            right: boxleft + boxwidth,
            bottom: boxtop + boxheight
        };
    }

    /* 判定死亡：鸟盒触地，或进入管道范围后未从缺口穿过 */
    function isDead(bird, groundY, pipe) {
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

    /* 鸟完全越过管道后得分并移除该管道 */
    function passedPipe(bird, pipe) {
        return Boolean(pipe) && bird.left > pipe.right;
    }

    /* 管道缺口参数：padding 上下各留 80px 缓冲 */
    function nextPipeHeights(flyAreaHeight, pipeheight, random) {
        const padding = 80;
        const constraint = flyAreaHeight - pipeheight - (padding * 2);
        const topheight = Math.floor((random() * constraint) + padding);
        const bottomheight = (flyAreaHeight - pipeheight) - topheight;
        return { topheight: topheight, bottomheight: bottomheight };
    }

    /* 奖牌档次：10 分铜、20 分银、30 分金、40 分铂 */
    function medalForScore(scoreInput) {
        if (scoreInput < 10) return '';
        if (scoreInput >= 40) return 'platinum';
        if (scoreInput >= 30) return 'gold';
        if (scoreInput >= 20) return 'silver';
        return 'bronze';
    }

    /* ---------- 音效：Web Audio 播放 ogg 素材 ---------- */
    const sounds = {};
    let audioContext = null;
    function initAudio() {
        if (audioContext) return;
        try {
            const AudioCtor = windowObject.AudioContext || windowObject.webkitAudioContext;
            if (!AudioCtor) return;
            audioContext = new AudioCtor();
            const manifest = {
                jump: 'assets/sounds/sfx_wing.ogg',
                score: 'assets/sounds/sfx_point.ogg',
                hit: 'assets/sounds/sfx_hit.ogg',
                die: 'assets/sounds/sfx_die.ogg',
                swoosh: 'assets/sounds/sfx_swooshing.ogg'
            };
            Object.keys(manifest).forEach((name) => {
                fetch(manifest[name])
                    .then((response) => response.arrayBuffer())
                    .then((buffer) => audioContext.decodeAudioData(buffer))
                    .then((decoded) => {
                        sounds[name] = decoded;
                    })
                    .catch(() => { /* 音效加载失败不影响游戏 */ });
            });
        } catch (error) {
            audioContext = null;
        }
    }
    function playSound(name, onEnded) {
        if (!audioContext || !sounds[name]) {
            /* 音效未就绪时直接走结束回调，避免卡流程 */
            if (onEnded) onEnded();
            return;
        }
        const source = audioContext.createBufferSource();
        source.buffer = sounds[name];
        if (onEnded) {
            source.onended = onEnded;
        }
        source.connect(audioContext.destination);
        source.start();
    }
    function stopSound() { /* Web Audio 缓冲源无法外部停止，直接丢弃引用即可 */ }

    /* ---------- DOM 引用 ---------- */
    let playerEl = null;
    let splashEl = null;
    let scoreboardEl = null;
    let medalEl = null;
    let currentscoreEl = null;
    let highscoreEl = null;
    let replayEl = null;
    let bigscoreEl = null;
    let landEl = null;
    let ceilingEl = null;
    let flyareaEl = null;

    /* ---------- 渲染辅助 ---------- */
    function getRect(element) {
        return element.getBoundingClientRect();
    }
    function setPlayerStyle() {
        playerEl.style.transform = 'rotate(' + rotation + 'deg)';
        playerEl.style.top = position + 'px';
    }
    function updateAnimatedPlayState(running) {
        const state = running ? 'running' : 'paused';
        documentObject.querySelectorAll('.animated').forEach((el) => {
            el.style.animationPlayState = state;
        });
    }
    function fadeTo(element, opacity, duration, onDone) {
        element.style.transition = 'opacity ' + duration + 'ms ease, transform ' + duration + 'ms ease';
        /* 读取 offsetWidth 强制浏览器先应用起始样式，再切换到目标值 */
        void element.offsetWidth;
        element.style.opacity = String(opacity);
        if (onDone) {
            /* transitionend 在部分内嵌浏览器会被节流丢弃（结算面板已淡入但 replay 按钮不出现），
             * 加超时兜底保证回调必达；事件先到则清理定时器，二者只触发一次 */
            let finished = false;
            const finish = () => {
                if (finished) return;
                finished = true;
                element.removeEventListener('transitionend', handler);
                windowObject.clearTimeout(fallbackTimer);
                onDone();
            };
            const handler = (event) => {
                if (event.target !== element || event.propertyName !== 'opacity') return;
                finish();
            };
            const fallbackTimer = windowObject.setTimeout(finish, duration + 100);
            element.addEventListener('transitionend', handler);
        }
    }
    function showElement(element) {
        element.style.display = 'block';
    }
    function hideElement(element) {
        element.style.display = 'none';
    }

    /* 数字位图字体：逐位替换为对应数字图片 */
    function setBitmapScore(element, value, prefix) {
        element.innerHTML = '';
        const digits = String(value).split('');
        digits.forEach((digit) => {
            const img = documentObject.createElement('img');
            img.src = 'assets/' + prefix + '_' + digit + '.png';
            img.alt = digit;
            element.appendChild(img);
        });
    }

    /* ---------- 游戏流程 ---------- */
    function showSplash() {
        currentstate = states.SplashScreen;

        velocity = 0;
        position = 180;
        rotation = 0;
        score = 0;

        playerEl.style.transform = 'translate(0px, 0px)';
        setPlayerStyle();
        playSound('swoosh');

        pipes.forEach((pipe) => pipe.el.remove());
        pipes = [];

        updateAnimatedPlayState(true);

        fadeTo(splashEl, 1, 2000);
    }

    function startGame() {
        currentstate = states.GameScreen;

        fadeTo(splashEl, 0, 500);

        setBitmapScore(bigscoreEl, score, 'font_big');

        loopGameloop = windowObject.setInterval(gameloop, 1000.0 / 60.0);
        loopPipeloop = windowObject.setInterval(updatePipes, 1400);

        playerJump();
    }

    function updatePipes() {
        /* 移除已滑出左侧的管道 */
        pipes = pipes.filter((pipe) => {
            if (getRect(pipe.upper).right <= 0) {
                pipe.el.remove();
                return false;
            }
            return true;
        });

        const random = Math.random;
        const heights = nextPipeHeights(flyArea, PIPE_HEIGHT, random);
        const pipeEl = documentObject.createElement('div');
        pipeEl.className = 'pipe animated';
        const upper = documentObject.createElement('div');
        upper.className = 'pipe_upper';
        upper.style.height = heights.topheight + 'px';
        const lower = documentObject.createElement('div');
        lower.className = 'pipe_lower';
        lower.style.height = heights.bottomheight + 'px';
        pipeEl.appendChild(upper);
        pipeEl.appendChild(lower);
        flyareaEl.appendChild(pipeEl);
        pipes.push({ el: pipeEl, upper: upper });
    }

    function playerJump() {
        velocity = JUMP;
        playSound('jump');
    }

    function playerScore() {
        score += 1;
        setBitmapScore(bigscoreEl, score, 'font_big');
        playSound('score');
    }

    function playerDead() {
        updateAnimatedPlayState(false);

        /* 鸟旋转 90 度坠落到地面 */
        const playerRect = getRect(playerEl);
        const playerbottom = playerRect.top + playerRect.width;
        const movey = Math.max(0, flyArea - playerbottom);
        playerEl.style.transition = 'transform ' + DEAD_DROP_DURATION + 'ms ease-in-out';
        void playerEl.offsetWidth;
        playerEl.style.transform = 'translateY(' + movey + 'px) rotate(90deg)';

        currentstate = states.ScoreScreen;

        windowObject.clearInterval(loopGameloop);
        windowObject.clearInterval(loopPipeloop);
        loopGameloop = null;
        loopPipeloop = null;

        /* 播放撞击音效后接死亡音效，最后展示结算面板 */
        playSound('hit', () => {
            playSound('die', () => {
                showScore();
            });
        });
    }

    function showScore() {
        showElement(scoreboardEl);

        setBitmapScore(bigscoreEl, '', 'font_big');
        bigscoreEl.innerHTML = '';

        if (score > highscore) {
            highscore = score;
            writeBest(highscore);
        }

        setBitmapScore(currentscoreEl, score, 'font_small');
        setBitmapScore(highscoreEl, highscore, 'font_small');
        const medal = medalForScore(score);
        if (medal) {
            const img = documentObject.createElement('img');
            img.src = 'assets/medal_' + medal + '.png';
            img.alt = medal;
            medalEl.appendChild(img);
        }

        playSound('swoosh');

        scoreboardEl.style.transform = 'translateY(40px)';
        replayEl.style.transform = 'translateY(40px)';
        replayEl.style.opacity = '0';
        fadeTo(scoreboardEl, 1, SCORE_IN_DURATION, () => {
            playSound('swoosh');
            replayEl.style.opacity = '1';
            fadeTo(replayEl, 1, SCORE_IN_DURATION);
            if (medal) {
                medalEl.style.transform = 'scale(2)';
                medalEl.style.opacity = '0';
                void medalEl.offsetWidth;
                medalEl.style.opacity = '1';
                medalEl.style.transform = 'scale(1)';
            }
        });

        replayclickable = true;
    }

    function replay() {
        if (!replayclickable) {
            return;
        }
        replayclickable = false;
        playSound('swoosh');
        fadeTo(scoreboardEl, 0, SCORE_OUT_DURATION, () => {
            hideElement(scoreboardEl);
            showSplash();
        });
    }

    /* ---------- 主循环 ---------- */
    function gameloop() {
        const step = stepPhysics(velocity, position);
        velocity = step.velocity;
        position = step.position;

        rotation = rotationFromVelocity(velocity);
        setPlayerStyle();

        const playerRect = getRect(playerEl);
        const bird = birdBox(playerRect, rotation);

        /* 触地即死 */
        const landTop = getRect(landEl).top;
        if (isDead(bird, landTop, null)) {
            playerDead();
            return;
        }

        /* 顶到天花板时压回顶部 */
        const ceilingRect = getRect(ceilingEl);
        if (bird.top <= ceilingRect.bottom) {
            position = 0;
        }

        if (pipes.length === 0) {
            return;
        }

        const nextPipe = pipes[0];
        const upperRect = getRect(nextPipe.upper);
        const pipe = {
            left: upperRect.left - 2,
            top: upperRect.bottom,
            bottom: upperRect.bottom + PIPE_HEIGHT,
            right: upperRect.left - 2 + PIPE_WIDTH
        };

        if (isDead(bird, landTop, pipe)) {
            playerDead();
            return;
        }

        if (passedPipe(bird, pipe)) {
            pipes.splice(0, 1);
            playerScore();
        }
    }

    /* ---------- 输入 ---------- */
    function screenClick() {
        if (currentstate === states.GameScreen) {
            playerJump();
        } else if (currentstate === states.SplashScreen) {
            startGame();
        }
    }
    function onKeyDown(event) {
        if (event.code === 'Space') {
            event.preventDefault();
            if (currentstate === states.ScoreScreen) {
                replay();
            } else {
                screenClick();
            }
        }
    }
    function bindEvents() {
        documentObject.addEventListener('keydown', onKeyDown);
        documentObject.addEventListener('mousedown', screenClick);
        /* 触屏设备优先用 touchstart，避免 300ms 延迟与合成鼠标事件二次触发 */
        if ('ontouchstart' in windowObject) {
            documentObject.addEventListener('touchstart', function onTouchStart(event) {
                event.preventDefault();
                screenClick();
            });
        }
        replayEl.addEventListener('click', function onReplayClick(event) {
            event.preventDefault();
            event.stopPropagation();
            replay();
        });
    }

    /* ---------- 启动 ---------- */
    function init() {
        if (windowObject.location.search === '?debug') {
            debugmode = true;
        }

        highscore = readBest();

        playerEl = documentObject.getElementById('player');
        splashEl = documentObject.getElementById('splash');
        scoreboardEl = documentObject.getElementById('scoreboard');
        medalEl = documentObject.getElementById('medal');
        currentscoreEl = documentObject.getElementById('currentscore');
        highscoreEl = documentObject.getElementById('highscore');
        replayEl = documentObject.getElementById('replay');
        bigscoreEl = documentObject.getElementById('bigscore');
        landEl = documentObject.getElementById('land');
        ceilingEl = documentObject.getElementById('ceiling');
        flyareaEl = documentObject.getElementById('flyarea');

        flyArea = flyareaEl.getBoundingClientRect().height || 420;

        bindEvents();
        initAudio();
        showSplash();
    }

    if (documentObject.readyState === 'loading') {
        documentObject.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    /* 导出：smoke 测试直接验证纯逻辑，不依赖浏览器 */
    windowObject.FlappyBird = {
        states: states,
        BEST_KEY: BEST_KEY,
        stepPhysics: stepPhysics,
        rotationFromVelocity: rotationFromVelocity,
        birdBox: birdBox,
        isDead: isDead,
        passedPipe: passedPipe,
        nextPipeHeights: nextPipeHeights,
        medalForScore: medalForScore,
        readBest: readBest,
        writeBest: writeBest
    };
})(window, document);
