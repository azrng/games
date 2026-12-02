const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;

function read(file) {
    return fs.readFileSync(path.join(root, file), 'utf8');
}

/* 任意属性可取、任意方法可调的自动桩：覆盖 getBoundingClientRect 等布局依赖 */
function makeAutoStub() {
    const stub = new Proxy(function () {}, {
        get(target, prop) {
            if (prop === Symbol.toPrimitive) return () => 0;
            if (!(prop in target)) target[prop] = makeAutoStub();
            return target[prop];
        },
        apply() { return makeAutoStub(); },
        construct() { return makeAutoStub(); }
    });
    return stub;
}

function createElement(id) {
    const element = {
        id,
        textContent: '',
        innerHTML: '',
        value: '',
        hidden: false,
        disabled: false,
        width: 0,
        height: 0,
        dataset: {},
        style: {},
        className: '',
        children: [],
        addEventListener() {},
        appendChild(child) {
            this.children.push(child);
            return child;
        },
        remove() {},
        focus() {},
        setAttribute(name, value) {
            this[name] = value;
        },
        getContext() {
            return makeAutoStub();
        },
        getBoundingClientRect() {
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 420 };
        },
        querySelectorAll() {
            return [];
        }
    };
    return element;
}

function runScriptWithContext(options = {}) {
    const storage = new Map(options.seedStorage || []);
    const brokenStorage = Boolean(options.brokenStorage);
    const elements = new Map();

    const localStorageStub = {
        getItem(key) {
            if (brokenStorage) throw new Error('storage unavailable');
            return storage.has(key) ? storage.get(key) : null;
        },
        setItem(key, value) {
            if (brokenStorage) throw new Error('storage unavailable');
            storage.set(key, String(value));
        },
        removeItem(key) {
            if (brokenStorage) throw new Error('storage unavailable');
            storage.delete(key);
        }
    };

    const documentObject = {
        readyState: 'complete',
        createElement(tag) {
            return createElement(`${tag}-${elements.size}`);
        },
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, createElement(id));
            return elements.get(id);
        },
        addEventListener() {},
        querySelectorAll() {
            return [];
        }
    };

    const context = {
        window: {
            localStorage: localStorageStub,
            location: { search: '' },
            setInterval() { return 1; },
            clearInterval() {},
            AudioContext: null,
            requestAnimationFrame() { return 1; }
        },
        document: documentObject,
        fetch() {
            return Promise.reject(new Error('no network in smoke'));
        },
        Math,
        console
    };
    context.window.window = context.window;
    context.window.document = documentObject;

    vm.runInNewContext(read('script.js'), context);
    return { api: context.window.FlappyBird, storage };
}

function testFilesAndCatalogExist() {
    const html = read('index.html');
    assert(html.includes("../js/game-back.js"), 'page should mount the shared back button script');
    assert(html.includes('viewport-fit=cover'), 'mobile page should use viewport-fit=cover');
    assert(html.includes('user-scalable=no'), 'mobile page should disable viewport scaling');
    assert(html.includes('charset="UTF-8"'), 'page should declare UTF-8');
    assert(html.includes('id="player"'), 'page should host the bird player element');
    assert(html.includes('id="scoreboard"'), 'page should include the scoreboard');
    /* MIT 上游署名必须保留 */
    assert(html.includes('nebez/floppybird'), 'page should credit the upstream MIT project');

    const css = read('style.css');
    assert(css.includes('touch-action'), 'stylesheet should tune touch behaviour');
    assert(css.includes('#flyarea'), 'stylesheet should style the fly area');

    const script = read('script.js');
    /* 禁止再引入 jQuery 等框架依赖（注释里的移植说明不算） */
    assert(!/<script[^>]+jquery/i.test(html), 'page should not load jQuery');
    assert(!/src=["'][^"']*jquery/i.test(script), 'script should not load jQuery assets');

    const catalog = fs.readFileSync(path.join(root, '..', 'data', 'games.js'), 'utf8');
    assert(catalog.includes('slug: "flappy-bird"'), 'catalog should register flappy-bird');
    const homeApp = fs.readFileSync(path.join(root, '..', 'js', 'app.js'), 'utf8');
    assert(homeApp.includes('"flappy-bird"'), 'home page should give flappy-bird an icon and tag');
}

function testStepPhysics() {
    const { api } = runScriptWithContext();

    /* 自由落体：速度累加，位置下移 */
    let step = api.stepPhysics(0, 100);
    assert.strictEqual(step.velocity, 0.25, 'gravity should accelerate the bird');
    assert.strictEqual(step.position, 100.25, 'position should follow velocity');

    /* 连续多帧：速度线性增长 */
    step = api.stepPhysics(step.velocity, step.position);
    assert.strictEqual(step.velocity, 0.5);
    assert.ok(step.position > 100.5);

    /* 顶到天花板：位置钳制为 0 且速度清零 */
    step = api.stepPhysics(-10, 5);
    assert.strictEqual(step.position, 0, 'position should clamp to the ceiling');
    assert.strictEqual(step.velocity, 0, 'velocity should reset at the ceiling');

    /* 向上跳后重力逐步拉回 */
    step = api.stepPhysics(-4.6, 200);
    assert.ok(step.velocity > -4.6, 'gravity should weaken upward jumps');
    assert.ok(step.position < 200, 'upward jump should rise the bird');
}

function testRotationFromVelocity() {
    const { api } = runScriptWithContext();

    assert.strictEqual(api.rotationFromVelocity(0), 0, 'no speed means level flight');
    assert.strictEqual(api.rotationFromVelocity(10), 90, 'fast fall pitches 90 degrees');
    assert.strictEqual(api.rotationFromVelocity(20), 90, 'rotation caps at 90 degrees');
    assert.ok(api.rotationFromVelocity(5) > 0 && api.rotationFromVelocity(5) < 90);
    assert.ok(api.rotationFromVelocity(-4.6) < 0, 'upward jump pitches the bird up');
}

function testBirdBox() {
    const { api } = runScriptWithContext();

    /* 平飞时碰撞盒为中心收缩的固定宽度 */
    const level = api.birdBox({ left: 100, top: 200, width: 34, height: 24 }, 0);
    assert.strictEqual(level.left, 100);
    assert.strictEqual(level.right, 134);
    assert.strictEqual(level.top, 200);
    assert.strictEqual(level.bottom, 224);

    /* 俯冲 90 度时宽度收窄：34 - sin(1)*8 ≈ 27.27 */
    const diving = api.birdBox({ left: 100, top: 200, width: 34, height: 24 }, 90);
    assert.ok(Math.abs((diving.right - diving.left) - 27.268) < 0.01, 'diving should narrow the hitbox width');
}

function testIsDeadAndPassedPipe() {
    const { api } = runScriptWithContext();

    /* 触地即死 */
    assert.strictEqual(api.isDead({ bottom: 400, top: 0, left: 0, right: 0 }, 400, null), true);
    assert.strictEqual(api.isDead({ bottom: 399, top: 0, left: 0, right: 0 }, 400, null), false);

    /* 无管道时不因管道死亡 */
    assert.strictEqual(api.isDead({ bottom: 100, top: 50, left: 0, right: 30 }, 400, null), false);

    const pipe = { left: 100, top: 150, bottom: 240, right: 152 };
    /* 进入管道横向范围且撞上管口（鸟底超过缺口上沿） */
    assert.strictEqual(api.isDead({ bottom: 170, top: 140, left: 90, right: 120 }, 400, pipe), true);
    /* 进入管道横向范围且撞上缺口下沿（鸟顶低于缺口下沿） */
    assert.strictEqual(api.isDead({ bottom: 260, top: 245, left: 90, right: 120 }, 400, pipe), true);
    /* 从缺口中间穿过不死 */
    assert.strictEqual(api.isDead({ bottom: 230, top: 200, left: 90, right: 130 }, 400, pipe), false);
    /* 未到管道横向范围不死 */
    assert.strictEqual(api.isDead({ bottom: 300, top: 280, left: 0, right: 30 }, 400, pipe), false);

    /* 鸟的左缘越过管道右缘即得分 */
    assert.strictEqual(api.passedPipe({ left: 153, top: 0, right: 187, bottom: 0 }, pipe), true);
    assert.strictEqual(api.passedPipe({ left: 152, top: 0, right: 186, bottom: 0 }, pipe), false);
    assert.strictEqual(api.passedPipe({ left: 0, top: 0, right: 0, bottom: 0 }, null), false);
}

function testNextPipeHeights() {
    const { api } = runScriptWithContext();

    /* 线性同余随机数：可复现 */
    let a = 42;
    const random = function random() {
        a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
        return a / 4294967296;
    };

    for (let round = 0; round < 200; round += 1) {
        const heights = api.nextPipeHeights(420, 90, random);
        /* 上下管高度之和恒等于飞行区减去缺口 */
        assert.strictEqual(heights.topheight + heights.bottomheight, 420 - 90, 'pipe heights should sum to the fly area minus the gap');
        /* 上下各留 80px 缓冲 */
        assert.ok(heights.topheight >= 80 && heights.topheight <= 420 - 90 - 80, 'top pipe should respect padding');
    }
}

function testMedalForScore() {
    const { api } = runScriptWithContext();

    assert.strictEqual(api.medalForScore(0), '', 'no medal under 10 points');
    assert.strictEqual(api.medalForScore(9), '');
    assert.strictEqual(api.medalForScore(10), 'bronze');
    assert.strictEqual(api.medalForScore(19), 'bronze');
    assert.strictEqual(api.medalForScore(20), 'silver');
    assert.strictEqual(api.medalForScore(30), 'gold');
    assert.strictEqual(api.medalForScore(40), 'platinum');
    assert.strictEqual(api.medalForScore(99), 'platinum');
}

function testBestScorePersistence() {
    /* 无存档时读 0，写入后 storage 值正确 */
    const fresh = runScriptWithContext();
    assert.strictEqual(fresh.api.readBest(), 0, 'readBest should fall back to 0 without save');
    fresh.api.writeBest(12);
    assert.strictEqual(fresh.storage.get('flappy-bird-best'), '12', 'writeBest should persist the score');
    assert.strictEqual(fresh.api.readBest(), 12);

    /* 更低分不覆盖历史最高 */
    fresh.api.writeBest(5);
    assert.strictEqual(fresh.storage.get('flappy-bird-best'), '12', 'writeBest should keep the maximum');

    /* 坏数据兜底为 0 */
    const broken = runScriptWithContext({ seedStorage: [['flappy-bird-best', 'not-a-number']] });
    assert.strictEqual(broken.api.readBest(), 0, 'readBest should fall back to 0 on corrupt save');

    /* 本地存储不可用时退化为内存兜底，本会话内读写一致 */
    const isolated = runScriptWithContext({ brokenStorage: true });
    isolated.api.writeBest(7);
    assert.strictEqual(isolated.api.readBest(), 7, 'readBest should use the in-memory fallback when storage throws');
    assert.strictEqual(isolated.storage.size, 0, 'broken storage should not record anything');
}

/* 回归：style.css 的 url() 素材必须真实存在——曾因路径误写 ../assets/ 导致鸟/管道/开始画面全部隐形 */
function testStylesheetAssetsExist() {
    const css = read('style.css');
    const refs = Array.from(css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)).map((match) => match[2]);
    assert.ok(refs.length >= 8, 'style.css 应引用至少 8 张素材图');
    refs.forEach((ref) => {
        assert.ok(fs.existsSync(path.join(root, ref)), 'style.css 引用的素材不存在：' + ref);
    });
}

testFilesAndCatalogExist();
testStepPhysics();
testRotationFromVelocity();
testBirdBox();
testIsDeadAndPassedPipe();
testNextPipeHeights();
testMedalForScore();
testBestScorePersistence();
testStylesheetAssetsExist();

console.log('flappy-bird smoke test passed');
