const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = __dirname;

function read(file) {
    return fs.readFileSync(path.join(root, file), 'utf8');
}

/* 任意属性可取、任意方法可调的自动桩：覆盖 canvas 2D 上下文等重绘制依赖 */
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
        }
    };
    const documentObject = {
        createElement(tag) {
            return createElement(`${tag}-${elements.size}`);
        },
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, createElement(id));
            return elements.get(id);
        },
        addEventListener() {}
    };

    /* requestAnimationFrame 桩不执行回调，游戏循环不被驱动，纯函数由断言直接验证 */
    const context = {
        window: {
            localStorage: localStorageStub,
            addEventListener() {},
            requestAnimationFrame() {
                return 1;
            },
            cancelAnimationFrame() {}
        },
        document: documentObject,
        Math,
        console
    };
    context.window.window = context.window;
    context.window.document = documentObject;

    vm.runInNewContext(read('script.js'), context);
    return { api: context.window.PlaneBattle, storage };
}

/* 测试用线性同余随机数：可复现且分布均匀 */
function createTestRandom(seed) {
    let a = seed >>> 0;
    return function random() {
        a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
        return a / 4294967296;
    };
}

function testFilesAndCatalogExist() {
    const html = read('index.html');
    assert(html.includes("../js/game-back.js"), 'page should mount the shared back button script');
    assert(html.includes('viewport-fit=cover'), 'mobile page should use viewport-fit=cover');
    assert(html.includes('user-scalable=no'), 'mobile page should disable viewport scaling');
    assert(html.includes('charset="UTF-8"'), 'page should declare UTF-8');
    assert(html.includes('<canvas id="gameCanvas"'), 'page should host the game canvas');

    const css = read('style.css');
    assert(css.includes('touch-action'), 'stylesheet should tune touch behaviour');
    assert(css.includes('#gameCanvas') || css.includes('canvas'), 'stylesheet should style the canvas');

    const script = read('script.js');
    assert(script.includes('plane-battle-best'), 'script should use the plane-battle-best save key');
    assert(script.includes('windowObject.PlaneBattle'), 'script should export the PlaneBattle api');

    const catalog = fs.readFileSync(path.join(root, '..', 'data', 'games.js'), 'utf8');
    assert(catalog.includes('slug: "plane-battle"'), 'catalog should register plane-battle');
    const homeApp = fs.readFileSync(path.join(root, '..', 'js', 'app.js'), 'utf8');
    assert(homeApp.includes('"plane-battle"'), 'home page should give plane-battle an icon and tag');
}

function testRectsCollide() {
    const { api } = runScriptWithContext();

    /* 重叠相交 */
    assert.strictEqual(api.rectsCollide(
        { x: 0, y: 0, w: 10, h: 10 },
        { x: 5, y: 5, w: 10, h: 10 }
    ), true);

    /* 任一轴分离即不相交 */
    assert.strictEqual(api.rectsCollide(
        { x: 0, y: 0, w: 10, h: 10 },
        { x: 11, y: 0, w: 10, h: 10 }
    ), false);
    assert.strictEqual(api.rectsCollide(
        { x: 0, y: 0, w: 10, h: 10 },
        { x: 0, y: 11, w: 10, h: 10 }
    ), false);

    /* 仅边缘相接不算碰撞 */
    assert.strictEqual(api.rectsCollide(
        { x: 0, y: 0, w: 10, h: 10 },
        { x: 10, y: 0, w: 10, h: 10 }
    ), false);

    /* 包含关系算碰撞 */
    assert.strictEqual(api.rectsCollide(
        { x: 2, y: 2, w: 4, h: 4 },
        { x: 0, y: 0, w: 10, h: 10 }
    ), true);
}

function testBulletBounds() {
    const { api } = runScriptWithContext();


    const bounds = api.bulletBounds({ x: 100, y: 200, radius: 5 });
    assert.strictEqual(bounds.x, 95, 'bullet bounds x should center on the bullet');
    assert.strictEqual(bounds.y, 195, 'bullet bounds y should center on the bullet');
    assert.strictEqual(bounds.w, 10, 'bullet bounds width should be the diameter');
    assert.strictEqual(bounds.h, 10, 'bullet bounds height should be the diameter');
}

function testEnemyStats() {
    const { api } = runScriptWithContext();

    /* 1 级基础属性与原版一致 */
    const normal = api.enemyStats('normal', 1);
    assert.strictEqual(normal.hp, 1);
    assert.strictEqual(normal.score, 100);
    assert.ok(Math.abs(normal.speed - 2.8) < 1e-9, 'normal speed should grow 0.3 per level');

    /* 坦克机血量每 3 级 +1 */
    assert.strictEqual(api.enemyStats('tank', 1).hp, 3);
    assert.strictEqual(api.enemyStats('tank', 3).hp, 4);
    assert.strictEqual(api.enemyStats('tank', 6).hp, 5);
    assert.strictEqual(api.enemyStats('tank', 9).hp, 5 + 1, 'tank hp keeps growing every 3 levels');

    /* 快速机速度成长最快（0.5/级） */
    assert.ok(api.enemyStats('fast', 10).speed > api.enemyStats('normal', 10).speed);

    /* 各类型必备字段完整 */
    for (const type of ['normal', 'fast', 'tank', 'shooter']) {
        const stats = api.enemyStats(type, 5);
        assert.ok(stats.width > 0 && stats.height > 0, `${type} should have a size`);
        assert.ok(stats.score > 0, `${type} should have a score value`);
        assert.ok(stats.color, `${type} should have a color`);
    }
}

function testPickEnemyType() {
    const { api } = runScriptWithContext();

    /* 1 级只出普通机 */
    for (let round = 0; round < 100; round += 1) {
        assert.strictEqual(api.pickEnemyType(1, createTestRandom(round + 1)), 'normal',
            'level 1 should only spawn normal enemies');
    }

    /* 2 级解锁快速机（权重表前 5 项），不会出现坦克/射击机 */
    const level2Types = new Set();
    for (let round = 0; round < 200; round += 1) {
        level2Types.add(api.pickEnemyType(2, createTestRandom(round * 7919 + 1)));
    }
    assert.ok(level2Types.has('normal') && level2Types.has('fast'), 'level 2 should mix normal and fast');
    assert.ok(!level2Types.has('tank') && !level2Types.has('shooter'), 'level 2 should not unlock tank or shooter');

    /* 4 级解锁全部类型 */
    const level4Types = new Set();
    for (let round = 0; round < 2000; round += 1) {
        level4Types.add(api.pickEnemyType(4, createTestRandom(round * 104729 + 7)));
    }
    for (const expected of ['normal', 'fast', 'tank', 'shooter']) {
        assert.ok(level4Types.has(expected), `level 4 should be able to spawn ${expected}`);
    }
}

function testSpawnIntervalAndLevel() {
    const { api } = runScriptWithContext();

    /* 生成间隔随等级缩短并钳制下限 */
    assert.strictEqual(api.spawnInterval(1), 47);
    assert.strictEqual(api.spawnInterval(5), 35);
    assert.strictEqual(api.spawnInterval(10), 20, 'spawn interval should clamp at 20');
    assert.strictEqual(api.spawnInterval(50), 20);

    /* 等级由分数决定：每 1000 分一级 */
    assert.strictEqual(api.levelForScore(0), 1);
    assert.strictEqual(api.levelForScore(999), 1);
    assert.strictEqual(api.levelForScore(1000), 2);
    assert.strictEqual(api.levelForScore(2500), 3);
}

function testRollPowerUp() {
    const { api } = runScriptWithContext();

    /* 随机值 >= 0.15 时不掉落 */
    assert.strictEqual(api.rollPowerUp(function high() { return 0.9; }), null);
    assert.strictEqual(api.rollPowerUp(function high() { return 0.15; }), null);

    /* 命中概率后按权重表返回类型 */
    const type = api.rollPowerUp(function low() { return 0.1; });
    assert.ok(['heal', 'bomb', 'shield'].includes(type), 'power-up type should be one of the catalog');

    /* 大样本下不掉落比例符合 85% 设定（允许 ±3%） */
    let drops = 0;
    const random = createTestRandom(20261014);
    for (let round = 0; round < 10000; round += 1) {
        if (api.rollPowerUp(random)) drops += 1;
    }
    assert.ok(Math.abs(drops / 10000 - 0.15) < 0.03, 'drop rate should stay near 15%');
}

function testBestScorePersistence() {
    /* 无存档时读 0，写入后 storage 值正确 */
    const fresh = runScriptWithContext();
    assert.strictEqual(fresh.api.readBest(), 0, 'readBest should fall back to 0 without save');
    fresh.api.writeBest(1500);
    assert.strictEqual(fresh.storage.get('plane-battle-best'), '1500', 'writeBest should persist the score');
    assert.strictEqual(fresh.api.readBest(), 1500);

    /* 更低分不覆盖历史最高 */
    fresh.api.writeBest(700);
    assert.strictEqual(fresh.storage.get('plane-battle-best'), '1500', 'writeBest should keep the maximum');

    /* 坏数据兜底为 0 */
    const broken = runScriptWithContext({ seedStorage: [['plane-battle-best', 'oops']] });
    assert.strictEqual(broken.api.readBest(), 0, 'readBest should fall back to 0 on corrupt save');

    /* 本地存储不可用时退化为内存兜底，本会话内读写一致 */
    const isolated = runScriptWithContext({ brokenStorage: true });
    isolated.api.writeBest(900);
    assert.strictEqual(isolated.api.readBest(), 900, 'readBest should use the in-memory fallback when storage throws');
    assert.strictEqual(isolated.storage.size, 0, 'broken storage should not record anything');
}

/* 回归：画布宽度必须受视口约束——固定 480×720 在矮窗口/窄屏会被裁切（用户实测的界面不美观根因） */
function testCanvasViewportScaling() {
    const css = read('style.css');
    assert.ok(
        /canvas\s*\{[^}]*width:\s*min\(100vw,/s.test(css),
        'canvas 宽度应使用 min(100vw, …) 随视口等比缩放'
    );
}

/* 回归：首次提示条必须覆盖为浮层——流内插入会在横向 flex 壳里挤偏并裁切画布（首访必现） */
function testFirstTipOverlay() {
    const css = read('style.css');
    assert.ok(
        /main \.game-first-tip\s*\{[^}]*position:\s*absolute/s.test(css),
        'main .game-first-tip 应覆盖为 position: absolute 浮层，避免参与 flex 布局'
    );
}

testFilesAndCatalogExist();
testRectsCollide();
testBulletBounds();
testEnemyStats();
testPickEnemyType();
testSpawnIntervalAndLevel();
testRollPowerUp();
testBestScorePersistence();
testCanvasViewportScaling();
testFirstTipOverlay();

console.log('plane-battle smoke test passed');
