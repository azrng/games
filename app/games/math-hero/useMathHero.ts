/*
 * 数学小勇士状态 Hook：选关 / 战斗 / 结算三屏状态机 + requestAnimationFrame 主循环
 * （怪兽下落与火球追踪逐帧推进）+ 存档持久化 + Web Audio 合成音效 + 语音读题。
 * 行为对齐静态线 src/math-hero/script.js：每题一次作答机会、答对火球出击、
 * 答错或怪兽撞墙扣一颗心、连对加速、错题间隔复习、过关星级 = 剩余心数。
 * 存档键与静态线完全一致（mathHeroSaveV1，JSON 对象整体读写，双线互通）。
 * 逐帧位置更新走实体 ref 直接写 DOM style（避免 60fps setState），实体增删与
 * HUD / 答题 / 弹窗等离散状态全部由 React state 驱动。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSetJSON } from "@/lib/storage";
import {
  LEVELS,
  LEVEL_COUNT,
  MATH_HERO_SAVE_KEY,
  type LevelConfig,
  type MathHeroSave,
  type Question,
  clamp,
  comboPoints,
  dailyBest,
  dateStr,
  isAnswerCorrect,
  loadMathHeroSave,
  makeDailyConfig,
  makeSpawnPlan,
  nextQuestion,
  nextSpeedFactor,
  rememberWrong,
  starsFromHearts,
  pick,
  withDailyBest,
  withLevelStars,
  withResetProgress,
} from "./logic";

export type MathHeroScreen = "home" | "game" | "result";
export type MathHeroPhase = "idle" | "playing" | "paused" | "ending" | "over";
export type GameMode = "level" | "daily";
export type ModalKind = "tip" | "reset" | null;

/* 怪兽视图模型：id 关联物理实体；status 驱动 CSS 过渡（dead 缩没 / breach 撞墙） */
export interface MonsterView {
  id: number;
  text: string;
  emoji: string;
  leftPct: number;
  startY: number;
  status: "falling" | "dead" | "breach";
}

/* 火球视图模型：left / top 为出生坐标（px），此后逐帧直写 DOM，不再经过 state */
export interface FireballView {
  id: number;
  x: number;
  y: number;
}

/* 爆炸 / 得分飘字等一次性特效 */
export interface EffectView {
  id: number;
  kind: "explosion" | "float";
  x: number;
  y: number;
  text?: string;
  color?: string;
}

/* 答案显示：cls 为 ok / no 高亮态；nonce 变化时重挂载以重放动画 */
export interface AnswerDisplay {
  text: string;
  cls: "" | "ok" | "no";
  nonce: number;
}

/* 结算数据 */
export interface MathHeroResult {
  kind: "level" | "daily";
  win: boolean;
  emoji: string;
  title: string;
  /* 星级（仅普通关结算展示） */
  stars: number;
  /* 是否展示「下一关」按钮 */
  showNext: boolean;
  solved: number;
  bestCombo: number;
  score: number;
  /* 每日挑战的今日最佳题数 */
  dailyBest: number;
}

interface MathHeroState {
  screen: MathHeroScreen;
  phase: MathHeroPhase;
  mode: GameMode;
  levelIdx: number;
  /* 过关目标题数（每日挑战为 Infinity，HUD 只显示答对数） */
  goal: number;
  hearts: number;
  score: number;
  solved: number;
  input: string;
  /* 本题已提交，等待下一只怪兽发波时复位 */
  locked: boolean;
  /* 当前是否有怪兽举题来袭 */
  waveActive: boolean;
  answer: AnswerDisplay;
  comboPop: { text: string; nonce: number } | null;
  monsters: MonsterView[];
  fireballs: FireballView[];
  effects: EffectView[];
  shakeOn: boolean;
  heartsPulseOn: boolean;
  /* 英雄投掷动画计数：变化时重挂载重放（与静态线 class 重加等价） */
  throwNonce: number;
  modal: ModalKind;
  result: MathHeroResult | null;
}

/* 战场上的怪兽物理实体（不进 React state，逐帧改写） */
interface MonsterEntity {
  id: number;
  /* 像素横坐标（等价 offsetLeft） */
  mx: number;
  /* 纵向位置（占战场高度百分比） */
  y: number;
  jitter: number;
  alive: boolean;
  defeated: boolean;
  h: number;
  el: HTMLDivElement | null;
}

/* 火球物理实体 */
interface FireballEntity {
  id: number;
  x: number;
  y: number;
  spin: number;
  speed: number;
  targetId: number;
  el: HTMLDivElement | null;
}

function createInitialState(): MathHeroState {
  return {
    screen: "home",
    phase: "idle",
    mode: "level",
    levelIdx: 0,
    goal: 0,
    hearts: 3,
    score: 0,
    solved: 0,
    input: "",
    locked: false,
    waveActive: false,
    answer: { text: "？", cls: "", nonce: 0 },
    comboPop: null,
    monsters: [],
    fireballs: [],
    effects: [],
    shakeOn: false,
    heartsPulseOn: false,
    throwNonce: 0,
    modal: null,
    result: null,
  };
}

/* —— Web Audio 合成音效：与静态线 tone / SFX 逐值一致 —— */

interface ToneOptions {
  type?: OscillatorType;
  delay?: number;
  vol?: number;
  slide?: number | null;
}

function createSfx(getSoundOn: () => boolean) {
  let ac: AudioContext | null = null;
  /* 首次指针交互时创建 / 唤醒音频上下文（与静态线 initAudio 一致） */
  const init = () => {
    if (!ac) {
      try {
        const Ctor =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        ac = Ctor ? new Ctor() : null;
      } catch {
        ac = null;
      }
    }
    if (ac && ac.state === "suspended") {
      void ac.resume().catch(() => undefined);
    }
  };
  const tone = (freq: number, dur: number, opt: ToneOptions = {}) => {
    if (!getSoundOn() || !ac) return;
    const { type = "sine", delay = 0, vol = 0.22, slide = null } = opt;
    try {
      const t0 = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide !== null) osc.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      /* 音频上下文异常时静默跳过 */
    }
  };
  return {
    init,
    click: () => tone(520, 0.06, { type: "triangle", vol: 0.12 }),
    correct: () => {
      tone(660, 0.12);
      tone(880, 0.16, { delay: 0.09 });
    },
    combo: () => {
      tone(784, 0.1);
      tone(988, 0.1, { delay: 0.08 });
      tone(1319, 0.18, { delay: 0.16 });
    },
    wrong: () => tone(160, 0.2, { type: "square", vol: 0.13 }),
    fire: () => tone(900, 0.16, { type: "sawtooth", vol: 0.1, slide: 220 }),
    boom: () => {
      tone(120, 0.3, { type: "sawtooth", vol: 0.28, slide: 40 });
      tone(60, 0.35, { type: "square", vol: 0.18, slide: 30, delay: 0.02 });
    },
    heart: () => {
      tone(392, 0.15, { type: "triangle", vol: 0.25 });
      tone(262, 0.3, { type: "triangle", vol: 0.25, delay: 0.13 });
    },
    win: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { delay: i * 0.13 }));
    },
    lose: () => {
      tone(392, 0.2);
      tone(330, 0.2, { delay: 0.18 });
      tone(262, 0.38, { delay: 0.36 });
    },
  };
}

type Sfx = ReturnType<typeof createSfx>;

/* 语音读题：算式转口语（× 乘 / ÷ 除以 / + 加 / − 减），中文语音 */
function speakQuestion(text: string, enabled: boolean): void {
  if (!enabled || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const spoken =
      text.replace(/×/g, " 乘 ").replace(/÷/g, " 除以 ").replace(/\+/g, " 加 ").replace(/−/g, " 减 ") + " 等于几？";
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = "zh-CN";
    utterance.rate = 0.95;
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("zh"));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  } catch {
    /* 语音不可用时静默跳过 */
  }
}

export function useMathHero() {
  /* 存档：整体 JSON 读写，结构见 logic.loadMathHeroSave */
  const [save, setSave] = useState<MathHeroSave>(() => loadMathHeroSave(safeGet(MATH_HERO_SAVE_KEY)));
  const [state, setState] = useState<MathHeroState>(createInitialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const saveRef = useRef(save);
  saveRef.current = save;

  const commit = useCallback((next: MathHeroState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const commitSave = useCallback(
    (recipe: (prev: MathHeroSave) => MathHeroSave) => {
      const next = recipe(saveRef.current);
      saveRef.current = next;
      setSave(next);
      safeSetJSON(MATH_HERO_SAVE_KEY, next);
    },
    [],
  );

  /* —— 定时器统一登记，卸载时全部清理（对齐静态线 clearTimeout 纪律） —— */
  const timersRef = useRef(new Set<number>());
  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);
  const cancelTimer = useCallback((id: number | null) => {
    if (id === null) return;
    window.clearTimeout(id);
    timersRef.current.delete(id);
  }, []);

  /* 音效引擎只创建一次，音效开关经闭包实时读取 */
  const sfxRef = useRef<Sfx | null>(null);
  if (!sfxRef.current) sfxRef.current = createSfx(() => saveRef.current.sound);
  const sfx = sfxRef.current;

  /* —— 战场几何缓存：主循环与火球追踪只读缓存值（对齐静态线 geo） —— */
  const areaRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLSpanElement | null>(null);
  const geoRef = useRef({ w: 0, h: 0, wallTop: 0 });
  const refreshGeo = useCallback(() => {
    const area = areaRef.current;
    const wall = wallRef.current;
    if (!area || !wall) return;
    geoRef.current = { w: area.clientWidth, h: area.clientHeight, wallTop: wall.offsetTop };
  }, []);

  /* —— 本局运行时数据（不直接进 React state） —— */
  const cfgRef = useRef<LevelConfig>({ ...LEVELS[0] });
  const qRef = useRef<Question | null>(null);
  const lastTextsRef = useRef<string[]>([]);
  const wrongQueueRef = useRef<Question[]>([]);
  const comboRef = useRef(0);
  const bestComboRef = useRef(0);
  const askedRef = useRef(0);
  const speedFactorRef = useRef(1);
  const idSeqRef = useRef(0);
  const nonceRef = useRef(0);
  const entitiesRef = useRef(new Map<number, MonsterEntity>());
  const fireballsRef = useRef(new Map<number, FireballEntity>());
  const waveTimerRef = useRef<number | null>(null);
  const resultTimerRef = useRef<number | null>(null);

  /* 怪兽 / 火球 DOM 挂载登记：物理实体在此拿到元素并量取高度 */
  const registerMonsterEl = useCallback((id: number, el: HTMLDivElement | null) => {
    const entity = entitiesRef.current.get(id);
    if (!entity) return;
    entity.el = el;
    if (el && entity.h === 0) entity.h = el.offsetHeight;
  }, []);
  const registerFireballEl = useCallback((id: number, el: HTMLDivElement | null) => {
    const entity = fireballsRef.current.get(id);
    if (!entity) return;
    entity.el = el;
  }, []);

  /* 显示答案判定结果（✔ / ✗ 答案 N），重挂载重放动画 */
  const revealAnswer = useCallback(
    (ok: boolean) => {
      const q = qRef.current;
      if (!q) return;
      commit({
        ...stateRef.current,
        answer: { text: (ok ? "✔ " : "✗ 答案 ") + q.ans, cls: ok ? "ok" : "no", nonce: ++nonceRef.current },
      });
    },
    [commit],
  );

  /* 追加一次性特效，ttl 毫秒后移除（对齐静态线 setTimeout(el.remove)） */
  const pushEffect = useCallback(
    (effect: EffectView, ttl: number) => {
      commit({ ...stateRef.current, effects: [...stateRef.current.effects, effect] });
      later(() => {
        commit({ ...stateRef.current, effects: stateRef.current.effects.filter((e) => e.id !== effect.id) });
      }, ttl);
    },
    [commit, later],
  );

  /* 怪兽尸体（dead / breach 过渡播完）从战场与实体表移除 */
  const removeMonsterLater = useCallback(
    (id: number, ttl: number) => {
      later(() => {
        entitiesRef.current.delete(id);
        commit({ ...stateRef.current, monsters: stateRef.current.monsters.filter((vm) => vm.id !== id) });
      }, ttl);
    },
    [commit, later],
  );

  const removeFireball = useCallback(
    (id: number) => {
      const fireball = fireballsRef.current.get(id);
      fireball?.el?.remove();
      fireballsRef.current.delete(id);
      commit({ ...stateRef.current, fireballs: stateRef.current.fireballs.filter((fb) => fb.id !== id) });
    },
    [commit],
  );

  const clearFireballs = useCallback(() => {
    for (const fireball of fireballsRef.current.values()) fireball.el?.remove();
    fireballsRef.current.clear();
    if (stateRef.current.fireballs.length > 0) {
      commit({ ...stateRef.current, fireballs: [] });
    }
  }, [commit]);

  /* —— 出波：一只怪兽举着算式从天而降 —— */
  const spawnWave = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing" || current.waveActive) return;
    if (!geoRef.current.h) {
      refreshGeo();
      if (!geoRef.current.h) {
        /* 布局尚未量到尺寸：稍后重试（React 切屏提交晚于静态线的同步量取） */
        cancelTimer(waveTimerRef.current);
        waveTimerRef.current = later(() => spawnWave(), 100);
        return;
      }
    }
    const result = nextQuestion(cfgRef.current, lastTextsRef.current, wrongQueueRef.current);
    lastTextsRef.current = result.lastTexts;
    qRef.current = result.q;
    askedRef.current += 1;
    const plan = makeSpawnPlan();
    const id = ++idSeqRef.current;
    entitiesRef.current.set(id, {
      id,
      mx: (plan.leftPct / 100) * geoRef.current.w,
      y: plan.startY,
      jitter: plan.jitter,
      alive: true,
      defeated: false,
      h: 0,
      el: null,
    });
    speakQuestion(result.q.text, saveRef.current.speech);
    commit({
      ...current,
      waveActive: true,
      input: "",
      locked: false,
      answer: { text: "？", cls: "", nonce: ++nonceRef.current },
      monsters: [
        ...current.monsters,
        { id, text: result.q.text, emoji: plan.emoji, leftPct: plan.leftPct, startY: plan.startY, status: "falling" },
      ],
    });
  }, [cancelTimer, commit, later, refreshGeo]);

  /* 定时发波：到点时仍需处于对局中才真正出题（与静态线守卫一致） */
  const scheduleWave = useCallback(
    (ms: number) => {
      cancelTimer(waveTimerRef.current);
      waveTimerRef.current = later(() => {
        waveTimerRef.current = null;
        if (stateRef.current.phase === "playing" && !stateRef.current.waveActive) spawnWave();
      }, ms);
    },
    [cancelTimer, later, spawnWave],
  );

  /* —— 结算：先落盘再切屏（与静态线 showResult 顺序一致） —— */
  const showResult = useCallback(
    (win: boolean) => {
      resultTimerRef.current = null;
      const current = stateRef.current;
      const daily = current.mode === "daily";
      let result: MathHeroResult;
      if (daily) {
        const key = dateStr();
        commitSave((prev) => withDailyBest(prev, key, current.solved));
        result = {
          kind: "daily",
          win: false,
          emoji: "🎁",
          title: "挑战结束！",
          stars: 0,
          showNext: false,
          solved: current.solved,
          bestCombo: bestComboRef.current,
          score: current.score,
          dailyBest: dailyBest(saveRef.current, key),
        };
      } else if (win) {
        const stars = starsFromHearts(current.hearts);
        commitSave((prev) => withLevelStars(prev, current.levelIdx, stars));
        const last = current.levelIdx === LEVEL_COUNT - 1;
        result = {
          kind: "level",
          win: true,
          stars,
          emoji: last ? "👑" : "🏆",
          title: last ? "全部通关！你是数学大英雄！" : pick(["太棒了！", "你真厉害！", "无敌小勇士！"]),
          showNext: !last,
          solved: current.solved,
          bestCombo: bestComboRef.current,
          score: current.score,
          dailyBest: 0,
        };
      } else {
        result = {
          kind: "level",
          win: false,
          stars: 0,
          emoji: "💪",
          title: "怪兽进城啦，别灰心！",
          showNext: false,
          solved: current.solved,
          bestCombo: bestComboRef.current,
          score: current.score,
          dailyBest: 0,
        };
      }
      if (win || (daily && current.solved > 0)) sfx.win();
      else sfx.lose();
      commit({ ...current, phase: "over", screen: "result", modal: null, result });
    },
    [commit, commitSave, sfx],
  );

  /* —— 击败怪兽：爆炸、连对计分、加速、安排下一波 —— */
  const defeat = useCallback(
    (monster: MonsterEntity) => {
      if (monster.defeated) return;
      monster.defeated = true;
      monster.alive = false;
      const q = qRef.current;
      if (!q) return;
      const current = stateRef.current;
      const boomY = (monster.y / 100) * geoRef.current.h + monster.h / 2;
      pushEffect({ id: ++idSeqRef.current, kind: "explosion", x: monster.mx, y: boomY }, 520);
      sfx.boom();
      revealAnswer(true);
      commit({
        ...stateRef.current,
        monsters: stateRef.current.monsters.map((vm) => (vm.id === monster.id ? { ...vm, status: "dead" } : vm)),
      });
      comboRef.current += 1;
      bestComboRef.current = Math.max(bestComboRef.current, comboRef.current);
      const pts = comboPoints(comboRef.current);
      const score = current.score + pts;
      /* 连对 → 逐渐加速 */
      speedFactorRef.current = nextSpeedFactor(speedFactorRef.current, 0.05);
      pushEffect(
        { id: ++idSeqRef.current, kind: "float", x: monster.mx, y: (monster.y / 100) * geoRef.current.h - 6, text: `+${pts}`, color: "#2a9d8f" },
        980,
      );
      /* 复习题答对就彻底移出错题本（对象同一性，与静态线一致） */
      const wrongIndex = wrongQueueRef.current.indexOf(q);
      if (wrongIndex >= 0) {
        const nextQueue = wrongQueueRef.current.slice();
        nextQueue.splice(wrongIndex, 1);
        wrongQueueRef.current = nextQueue;
      }
      const solved = current.solved + 1;
      const done = current.mode === "level" && solved >= cfgRef.current.goal;
      commit({
        ...stateRef.current,
        score,
        solved,
        locked: true,
        waveActive: false,
        phase: done ? "ending" : stateRef.current.phase,
        comboPop:
          comboRef.current >= 2
            ? { text: `${comboRef.current} 连对！`, nonce: ++nonceRef.current }
            : stateRef.current.comboPop,
      });
      if (comboRef.current % 5 === 0) sfx.combo();
      removeMonsterLater(monster.id, 300);
      if (done) {
        resultTimerRef.current = later(() => showResult(true), 1000);
      } else {
        scheduleWave(850);
      }
    },
    [commit, later, pushEffect, removeMonsterLater, revealAnswer, scheduleWave, sfx, showResult],
  );

  /* —— 破防：怪兽撞进城堡，扣一颗心 —— */
  const breach = useCallback(
    (monster: MonsterEntity) => {
      monster.alive = false;
      const q = qRef.current;
      if (!q) return;
      const current = stateRef.current;
      const hearts = current.hearts - 1;
      comboRef.current = 0;
      speedFactorRef.current = nextSpeedFactor(speedFactorRef.current, -0.2);
      wrongQueueRef.current = rememberWrong(wrongQueueRef.current, q);
      sfx.wrong();
      sfx.heart();
      revealAnswer(false);
      commit({
        ...stateRef.current,
        hearts,
        locked: true,
        waveActive: false,
        shakeOn: true,
        heartsPulseOn: true,
        phase: hearts <= 0 ? "ending" : stateRef.current.phase,
        monsters: stateRef.current.monsters.map((vm) => (vm.id === monster.id ? { ...vm, status: "breach" } : vm)),
      });
      clearFireballs();
      removeMonsterLater(monster.id, 420);
      later(() => commit({ ...stateRef.current, shakeOn: false }), 450);
      later(() => commit({ ...stateRef.current, heartsPulseOn: false }), 400);
      if (hearts <= 0) {
        resultTimerRef.current = later(() => showResult(false), 1000);
      } else {
        scheduleWave(950);
      }
    },
    [clearFireballs, commit, later, removeMonsterLater, revealAnswer, scheduleWave, sfx, showResult],
  );

  /* —— 开炮：从英雄位置发射追踪火球 —— */
  const shoot = useCallback(
    (target: MonsterEntity) => {
      const area = areaRef.current;
      const hero = heroRef.current;
      if (!area || !hero) return;
      const areaRect = area.getBoundingClientRect();
      const heroRect = hero.getBoundingClientRect();
      const x = heroRect.left - areaRect.left + heroRect.width / 2;
      const y = heroRect.top - areaRect.top + 4;
      const id = ++idSeqRef.current;
      fireballsRef.current.set(id, { id, x, y, spin: 0, speed: 1000, targetId: target.id, el: null });
      commit({
        ...stateRef.current,
        fireballs: [...stateRef.current.fireballs, { id, x, y }],
        throwNonce: stateRef.current.throwNonce + 1,
      });
      sfx.fire();
    },
    [commit, sfx],
  );

  /* 火球逐帧追踪：命中即移除并触发击败（与静态线 mUpdateFireballs 一致） */
  const updateFireballs = useCallback(
    (dt: number) => {
      const geo = geoRef.current;
      for (const fireball of [...fireballsRef.current.values()]) {
        const target = entitiesRef.current.get(fireball.targetId);
        if (!target || !target.el || !target.el.isConnected) {
          removeFireball(fireball.id);
          continue;
        }
        const tx = target.mx;
        const ty = (target.y / 100) * geo.h + target.h * 0.35;
        const dx = tx - fireball.x;
        const dy = ty - fireball.y;
        const distance = Math.hypot(dx, dy) || 1;
        const step = fireball.speed * dt;
        if (distance <= step + 16) {
          removeFireball(fireball.id);
          defeat(target);
          continue;
        }
        fireball.x += (dx / distance) * step;
        fireball.y += (dy / distance) * step;
        fireball.spin += 700 * dt;
        if (fireball.el) {
          fireball.el.style.left = fireball.x + "px";
          fireball.el.style.top = fireball.y + "px";
          fireball.el.style.transform = `translate(-50%,-50%) rotate(${fireball.spin}deg)`;
        }
      }
    },
    [defeat, removeFireball],
  );

  /* —— 答题交互 —— */
  const pressDigit = useCallback(
    (digit: string) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || !current.waveActive || current.locked) return;
      if (current.input.length >= 3) return;
      const input = current.input + digit;
      commit({ ...current, input, answer: { text: input, cls: "", nonce: current.answer.nonce } });
    },
    [commit],
  );

  const pressBackspace = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing" || !current.waveActive || current.locked) return;
    const input = current.input.slice(0, -1);
    commit({ ...current, input, answer: { text: input === "" ? "？" : input, cls: "", nonce: current.answer.nonce } });
  }, [commit]);

  const submit = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing" || !current.waveActive || current.locked) return;
    if (current.input === "") {
      /* 空输入：只抖动提示，不消耗作答机会 */
      commit({ ...current, answer: { ...current.answer, cls: "no", nonce: ++nonceRef.current } });
      sfx.wrong();
      return;
    }
    let target: MonsterEntity | undefined;
    for (const entity of entitiesRef.current.values()) {
      if (entity.alive) {
        target = entity;
        break;
      }
    }
    const q = qRef.current;
    if (!target || !q) return;
    commit({ ...stateRef.current, locked: true });
    if (isAnswerCorrect(current.input, q.ans)) {
      /* 打对了：火球出击 */
      target.alive = false;
      shoot(target);
    } else {
      /* 每题只有一次机会：按错即失败 */
      breach(target);
    }
  }, [breach, commit, shoot, sfx]);

  /* —— 开始一局（普通关 / 每日挑战），等价静态线 mStart —— */
  const start = useCallback(
    (mode: GameMode, idx = 0) => {
      cancelTimer(waveTimerRef.current);
      waveTimerRef.current = null;
      cancelTimer(resultTimerRef.current);
      resultTimerRef.current = null;
      entitiesRef.current.clear();
      fireballsRef.current.clear();
      cfgRef.current = mode === "level" ? { ...LEVELS[idx] } : makeDailyConfig(saveRef.current);
      qRef.current = null;
      lastTextsRef.current = [];
      wrongQueueRef.current = [];
      comboRef.current = 0;
      bestComboRef.current = 0;
      askedRef.current = 0;
      speedFactorRef.current = 1;
      commit({
        ...stateRef.current,
        screen: "game",
        phase: "playing",
        mode,
        levelIdx: idx,
        goal: cfgRef.current.goal,
        hearts: 3,
        score: 0,
        solved: 0,
        input: "",
        locked: false,
        waveActive: false,
        answer: { text: "？", cls: "", nonce: ++nonceRef.current },
        comboPop: null,
        monsters: [],
        fireballs: [],
        effects: [],
        shakeOn: false,
        heartsPulseOn: false,
        modal: null,
        result: null,
      });
      if (!saveRef.current.seenTip && mode === "level" && idx === 0) {
        /* 首次进入第 1 关：先展示玩法提示，确认后开波 */
        commitSave((prev) => ({ ...prev, seenTip: true }));
        commit({ ...stateRef.current, phase: "paused", modal: "tip" });
      } else {
        scheduleWave(600);
      }
    },
    [cancelTimer, commit, commitSave, scheduleWave],
  );

  const pauseGame = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing") return;
    commit({ ...current, phase: "paused" });
  }, [commit]);

  const resumeGame = useCallback(() => {
    commit({ ...stateRef.current, phase: "playing", modal: null });
    if (!stateRef.current.waveActive) scheduleWave(300);
  }, [commit, scheduleWave]);

  const quitToHome = useCallback(() => {
    cancelTimer(waveTimerRef.current);
    waveTimerRef.current = null;
    cancelTimer(resultTimerRef.current);
    resultTimerRef.current = null;
    entitiesRef.current.clear();
    fireballsRef.current.clear();
    commit({
      ...stateRef.current,
      screen: "home",
      phase: "idle",
      monsters: [],
      fireballs: [],
      effects: [],
      waveActive: false,
      shakeOn: false,
      heartsPulseOn: false,
      modal: null,
    });
  }, [cancelTimer, commit]);

  const startLevel = useCallback(
    (idx: number) => {
      sfx.click();
      start("level", idx);
    },
    [sfx, start],
  );
  const startDaily = useCallback(
    () => {
      sfx.click();
      start("daily");
    },
    [sfx, start],
  );
  const nextLevel = useCallback(() => {
    sfx.click();
    start("level", stateRef.current.levelIdx + 1);
  }, [sfx, start]);
  const retry = useCallback(() => {
    sfx.click();
    start(stateRef.current.mode, stateRef.current.levelIdx);
  }, [sfx, start]);

  /* —— 首页开关与重置 —— */
  const toggleSound = useCallback(() => {
    commitSave((prev) => ({ ...prev, sound: !prev.sound }));
  }, [commitSave]);
  const toggleSpeech = useCallback(() => {
    commitSave((prev) => ({ ...prev, speech: !prev.speech }));
  }, [commitSave]);
  const openResetModal = useCallback(() => {
    commit({ ...stateRef.current, modal: "reset" });
  }, [commit]);
  const closeModal = useCallback(() => {
    commit({ ...stateRef.current, modal: null });
  }, [commit]);
  const confirmReset = useCallback(() => {
    commitSave(withResetProgress);
    commit({ ...stateRef.current, modal: null });
  }, [commit, commitSave]);

  /* —— 主循环：怪兽下落 + 火球追踪（对齐静态线 loop） —— */
  useEffect(() => {
    let frameId = 0;
    let lastTs = 0;
    const frame = (ts: number) => {
      frameId = requestAnimationFrame(frame);
      if (stateRef.current.phase !== "playing") {
        lastTs = ts;
        return;
      }
      const dt = clamp((ts - lastTs) / 1000, 0, 0.05);
      lastTs = ts;
      if (!geoRef.current.h) refreshGeo();
      if (!geoRef.current.h) return;
      for (const monster of [...entitiesRef.current.values()]) {
        if (!monster.alive || !monster.el) continue;
        /* 每秒下落高度（占战场百分比）；开读题时整体减速 15% 补偿听题时间 */
        const speed =
          cfgRef.current.speed * speedFactorRef.current * (1 + monster.jitter) * (saveRef.current.speech ? 0.85 : 1);
        monster.y += speed * dt;
        const trigger = ((geoRef.current.wallTop - monster.h) / geoRef.current.h) * 100;
        if (monster.y >= trigger) {
          let targeted = false;
          for (const fireball of fireballsRef.current.values()) {
            if (fireball.targetId === monster.id) {
              targeted = true;
              break;
            }
          }
          if (targeted) {
            /* 已答对、火球在飞：贴墙等待命中 */
            monster.y = trigger;
          } else {
            breach(monster);
            continue;
          }
        }
        monster.el.style.top = monster.y + "%";
      }
      updateFireballs(dt);
    };
    frameId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(frameId);
  }, [breach, refreshGeo, updateFireballs]);

  /* 切到游戏屏后布局才稳定，此时缓存战场几何（对齐静态线 mStart 内 refreshGeo 时机） */
  useEffect(() => {
    if (state.screen === "game") refreshGeo();
  }, [refreshGeo, state.screen]);

  useEffect(() => {
    window.addEventListener("resize", refreshGeo);
    return () => window.removeEventListener("resize", refreshGeo);
  }, [refreshGeo]);

  /* 首次指针交互创建 / 唤醒音频上下文 */
  useEffect(() => {
    const onPointerDown = () => sfx.init();
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [sfx]);

  /* 物理键盘：数字 / 退格 / 回车（守卫与静态线 mathKey 一致） */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (stateRef.current.phase !== "playing" || !stateRef.current.waveActive) return;
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        pressDigit(event.key);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        pressBackspace();
      } else if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pressBackspace, pressDigit, submit]);

  /* 切后台自动暂停 */
  useEffect(() => {
    const onBlur = () => {
      if (stateRef.current.phase === "playing") pauseGame();
    };
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [pauseGame]);

  /* 卸载时清空全部未决定时器，避免越权 setState */
  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
    },
    [],
  );

  return {
    save,
    state,
    areaRef,
    wallRef,
    heroRef,
    registerMonsterEl,
    registerFireballEl,
    startLevel,
    startDaily,
    nextLevel,
    retry,
    quitToHome,
    pauseGame,
    resumeGame,
    pressDigit,
    pressBackspace,
    submit,
    toggleSound,
    toggleSpeech,
    openResetModal,
    closeModal,
    confirmReset,
  };
}
