/*
 * 点字成诗 状态 Hook：menu / playing / over 三态状态机 + interval 驱动
 * 掉落 / 飞字 / 粒子 / 飘字 + WebAudio 合成音效 + yuwenSaveV1 存档（双线互通）。
 * 静态线用 rAF 逐帧驱动，React 线以 33ms interval 等效（dt 取真实间隔、上限 0.05s，
 * 与静态线 rAF 钳制一致）；失焦冻结玩法推进（只更新粒子与飘字），对齐静态线 blur/focus 行为。
 * 存档仅结算时落盘（bestScore / bestGroups / bestRounds 三路只增不减），结算前重读存储再合并，
 * 保证与静态线互写不丢纪录（静态线用启动时快照，此处按 React 线 idiom 先例收紧）。
 * 背景云朵为纯装饰，改由 CSS 动画漂移（见 ZhPoemPage），不进入本状态机。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGetJSON, safeSetJSON } from "@/lib/storage";
import { ZH_POEM_BANK } from "./poemsData";
import {
  type TileSpec,
  type ZhQuestion,
  type ZhSave,
  ZH_SAVE_KEY,
  ZH_WORDS,
  accuracy,
  applyRunToSave,
  blankCellCenter,
  buildAllChars,
  comboGain,
  endGreeting,
  isRapidMiss,
  makeTile,
  mergePoemBank,
  newQuestion,
  normalizeSave,
  planRespawn,
  planSpawn,
  tileGone,
} from "./logic";

/* —— Web Audio 合成音效：与静态线 beep / sfx 逐值一致 —— */

interface Sfx {
  init: () => void;
  destroy: () => void;
  levelup: () => void;
  hurt: () => void;
  over: () => void;
}

function createSfx(): Sfx {
  let ac: AudioContext | null = null;
  /* 首次交互时创建 / 唤醒音频上下文（与静态线 ensureAudio 一致） */
  const init = () => {
    if (!ac) {
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        ac = Ctor ? new Ctor() : null;
      } catch {
        ac = null;
      }
    }
    if (ac && ac.state === "suspended") {
      void ac.resume().catch(() => undefined);
    }
  };
  const beep = (freq: number, dur = 0.08, type: OscillatorType = "square", vol = 0.12, when = 0) => {
    if (!ac) return;
    try {
      const t = ac.currentTime + when;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      /* 音频上下文异常时静默跳过 */
    }
  };
  return {
    init,
    /* 答对音效（静态线 sfx.destroy）；遗留未调用的 correct / wrong / shot 不再搬运 */
    destroy: () => {
      beep(523, 0.09, "square", 0.12);
      beep(659, 0.09, "square", 0.12, 0.07);
      beep(784, 0.14, "square", 0.12, 0.14);
    },
    levelup: () => {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.12, "triangle", 0.16, i * 0.09));
    },
    hurt: () => {
      beep(220, 0.2, "sawtooth", 0.16);
      beep(160, 0.25, "sawtooth", 0.14, 0.12);
    },
    over: () => {
      [440, 349, 294, 220].forEach((f, i) => beep(f, 0.22, "triangle", 0.16, i * 0.16));
    },
  };
}

/* —— 渲染层实体：logic 数据 + 自增 id —— */

export interface ZhTile extends TileSpec {
  id: number;
}

export interface ZhParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

export interface ZhFloatText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

export interface ZhFly {
  ch: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
}

export interface ZhToast {
  text: string;
  sub: string;
  t: number;
}

export type ZhPhase = "menu" | "playing" | "over";

/* 一局完整状态：字段与静态线 ZH 对象一一对应 */
interface ZhRunState {
  phase: ZhPhase;
  q: ZhQuestion | null;
  /* 0 出题掉落 | 1 答对飞字 | 2 展示完整诗句 */
  stage: 0 | 1 | 2;
  stageT: number;
  tiles: ZhTile[];
  spawnT: number;
  respawnT: number;
  parts: ZhParticle[];
  floats: ZhFloatText[];
  fly: ZhFly | null;
  score: number;
  groups: number;
  rounds: number;
  hearts: number;
  combo: number;
  bestCombo: number;
  wrong: number;
  lastWrongAt: number;
  playT: number;
  shake: number;
  toast: ZhToast | null;
  lastPhrase: string;
}

/* 结算面板派生数据（greeting / acc 与静态线 zhEnd 填充的 DOM 一致） */
export interface ZhResult {
  isNew: boolean;
  greeting: string;
  acc: number;
}

/* 菜单初始局：字段与静态线 ZH 初始值一致（respawnT 初始 0，开局后由掉落循环接管） */
function freshRun(): ZhRunState {
  return {
    phase: "menu",
    q: null,
    stage: 0,
    stageT: 0,
    tiles: [],
    spawnT: 0,
    respawnT: 0,
    parts: [],
    floats: [],
    fly: null,
    score: 0,
    groups: 0,
    rounds: 0,
    hearts: 3,
    combo: 0,
    bestCombo: 0,
    wrong: 0,
    lastWrongAt: -9,
    playT: 0,
    shake: 0,
    toast: null,
    lastPhrase: "",
  };
}

/* 题库合成：内置 14 首 + poems.js 扩充库（模块加载时构建一次，与静态线启动口径一致） */
const POEM_SET = mergePoemBank(ZH_POEM_BANK);
const WORDS: string[] = ZH_WORDS;
const POEMS: string[][] = POEM_SET.poems;
const METAS: string[] = POEM_SET.metas;
const ALL_CHARS: string[] = buildAllChars(WORDS, POEMS);

/* 粒子推进：重力 + 生命周期（与静态线 updatePartsZH 一致） */
function stepParts(parts: ZhParticle[], dt: number): ZhParticle[] {
  const out: ZhParticle[] = [];
  for (const p of parts) {
    const life = p.life - dt;
    if (life <= 0) continue;
    out.push({ ...p, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vy: p.vy + 520 * dt, life });
  }
  return out;
}

/* 飘字推进：上浮 + 淡出（与静态线 updatePartsZH 一致） */
function stepFloats(floats: ZhFloatText[], dt: number): ZhFloatText[] {
  const out: ZhFloatText[] = [];
  for (const f of floats) {
    const life = f.life - dt * 0.9;
    if (life <= 0) continue;
    out.push({ ...f, y: f.y - 44 * dt, life });
  }
  return out;
}

/* 粒子爆散（与静态线 burstZH 一致），返回新数组 */
function makeBurst(allocId: () => number, parts: ZhParticle[], x: number, y: number, colors: string[], n: number, power: number): ZhParticle[] {
  const out = parts.slice();
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = power * (0.3 + Math.random() * 0.7);
    out.push({
      id: allocId(),
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 50,
      life: 0.5 + Math.random() * 0.5,
      size: 2 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return out;
}

/* 追加飘字（与静态线 zhFloat 一致），返回新数组 */
function pushFloat(allocId: () => number, floats: ZhFloatText[], x: number, y: number, text: string, color: string, size: number): ZhFloatText[] {
  return [...floats, { id: allocId(), x, y, text, color, size, life: 1 }];
}

/* 掉落字牌入列（与静态线 zhDrop 一致），返回新数组 */
function pushTile(allocId: () => number, tiles: ZhTile[], ch: string, right: boolean, playT: number, width: number): ZhTile[] {
  return [...tiles, { ...makeTile(ch, right, playT, width), id: allocId() }];
}

export function useZhPoem() {
  const [save, setSave] = useState<ZhSave>(() => normalizeSave(safeGetJSON<unknown>(ZH_SAVE_KEY)));
  const [state, setState] = useState<ZhRunState>(freshRun);
  const [result, setResult] = useState<ZhResult | null>(null);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));

  /* ref 保存最新状态，供定时器与事件回调读取（防过时闭包，与 water-pour 模板一致） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const blurredRef = useRef(false);
  const lastTickRef = useRef(performance.now());
  const idRef = useRef(0);
  const sfxRef = useRef<Sfx | null>(null);
  if (!sfxRef.current) sfxRef.current = createSfx();
  const sfx = sfxRef.current;

  const commit = useCallback((next: ZhRunState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const allocId = useCallback(() => {
    idRef.current += 1;
    return idRef.current;
  }, []);

  /* 掉一张字牌入当前局 */
  const drop = useCallback(
    (s: ZhRunState, ch: string, right: boolean): ZhRunState => ({
      ...s,
      tiles: pushTile(allocId, s.tiles, ch, right, s.playT, viewportRef.current.w),
    }),
    [allocId],
  );

  /* 完成一组进入下一组（与静态线 zhFinishGroup 一致；每 5 组算一轮并庆祝） */
  const finishGroup = useCallback(
    (s: ZhRunState): ZhRunState => {
      let next: ZhRunState = { ...s, groups: s.groups + 1 };
      if (next.groups % 5 === 0) {
        next = {
          ...next,
          rounds: next.rounds + 1,
          toast: { text: "🎉 打完第 " + next.rounds + " 轮！", sub: "再点几组，挑战新纪录！", t: 2.2 },
        };
        const { w, h } = viewportRef.current;
        next.parts = makeBurst(allocId, next.parts, w / 2, h / 2 - 80, ["#fde047", "#f59e0b", "#c2410c", "#fda4af"], 40, 330);
        sfx.levelup();
      }
      const q = newQuestion({ words: WORDS, poems: POEMS, metas: METAS, allChars: ALL_CHARS, lastPhrase: next.lastPhrase });
      return { ...next, q: q.question, lastPhrase: q.lastPhrase, stage: 0, stageT: 0, tiles: [], spawnT: 0.7 };
    },
    [allocId, sfx],
  );

  /* 结算（与静态线 zhEnd 一致）：清场 → 重读存档合并落盘 → 生成结算面板数据 */
  const endRun = useCallback(() => {
    const s = stateRef.current;
    sfx.over();
    const { save: nextSave, newBestScore } = applyRunToSave(normalizeSave(safeGetJSON<unknown>(ZH_SAVE_KEY)), {
      score: s.score,
      groups: s.groups,
      rounds: s.rounds,
    });
    setSave(nextSave);
    safeSetJSON(ZH_SAVE_KEY, nextSave);
    commit({ ...s, phase: "over", tiles: [], floats: [], parts: [] });
    setResult({
      isNew: newBestScore,
      greeting: endGreeting(newBestScore, s.groups),
      acc: accuracy(s.groups, s.wrong),
    });
  }, [commit, sfx]);

  /* 主循环步进：playing 且未失焦时推进玩法，否则只推进粒子 / 飘字（对齐静态线 zhUpdate / zhDeco） */
  const tick = useCallback(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTickRef.current) / 1000);
    lastTickRef.current = now;
    const s = stateRef.current;
    if (s.phase !== "playing" || blurredRef.current) {
      // 菜单 / 结算 / 失焦：云朵走 CSS 动画，这里只更新残留的粒子与飘字；无残留时不触发重渲染
      if (s.parts.length === 0 && s.floats.length === 0) return;
      commit({ ...s, parts: stepParts(s.parts, dt), floats: stepFloats(s.floats, dt) });
      return;
    }

    let n: ZhRunState = { ...s };
    n.playT = s.playT + dt;
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 30);
    if (n.toast) {
      const t = n.toast.t - dt;
      n.toast = t <= 0 ? null : { ...n.toast, t };
    }

    if (n.stage === 1) {
      // 答对飞字：加速推进，1s 后亮出完整诗句
      const st = n.stageT + dt * 1.55;
      if (st >= 1) {
        n.stage = 2;
        n.stageT = 0;
      } else {
        n.stageT = st;
      }
    } else if (n.stage === 2) {
      // 展示完整诗句：0.95s 后进入下一组
      const st = n.stageT + dt;
      if (st >= 0.95) {
        n = finishGroup(n);
      } else {
        n.stageT = st;
      }
    } else {
      // 出题掉落：字牌下落、落到诗句上方算没接到
      const { h } = viewportRef.current;
      const tiles: ZhTile[] = [];
      for (const o of n.tiles) {
        const y = o.y + o.vy * dt;
        if (!tileGone(y, h)) tiles.push({ ...o, y });
      }
      n.tiles = tiles;
      // 对字没接到也会再掉（respawn 快速补投），错字按节奏补齐
      const respawn = planRespawn(n.tiles, n.respawnT, dt);
      if (respawn.dropRight && n.q) {
        n = drop(n, n.q.answer, true);
      }
      n.respawnT = respawn.respawnT;
      if (n.q) {
        const plan = planSpawn(n.tiles, n.q, n.spawnT, dt);
        n.spawnT = plan.spawnT;
        if (plan.rightChar) {
          n = drop(n, plan.rightChar, true);
        } else if (plan.wrongChar) {
          n = drop(n, plan.wrongChar, false);
        }
      }
    }
    n.parts = stepParts(n.parts, dt);
    n.floats = stepFloats(n.floats, dt);
    commit(n);
  }, [commit, drop, finishGroup]);

  /* interval 驱动主循环（卸载时清理） */
  useEffect(() => {
    const id = setInterval(tick, 33);
    return () => clearInterval(id);
  }, [tick]);

  /* 失焦冻结掉落（与静态线一致），回到视口自动恢复 */
  useEffect(() => {
    const onBlur = () => {
      blurredRef.current = true;
    };
    const onFocus = () => {
      blurredRef.current = false;
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  /* 视口尺寸：窗口变窄时把场上字牌拉回可视区（与静态线 zhResize 一致） */
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      viewportRef.current = { w, h };
      setViewport({ w, h });
      const s = stateRef.current;
      if (s.tiles.length === 0) return;
      const clamped = s.tiles.map((o) => ({ ...o, x: Math.min(Math.max(o.x, 70), w - 70) }));
      commit({ ...stateRef.current, tiles: clamped });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [commit]);

  /* 开新局（与静态线 zhStartRun 一致：成绩清零、误触时间戳重置、开场提示） */
  const startRun = useCallback(() => {
    const q = newQuestion({ words: WORDS, poems: POEMS, metas: METAS, allChars: ALL_CHARS, lastPhrase: stateRef.current.lastPhrase });
    commit({
      ...stateRef.current,
      phase: "playing",
      q: q.question,
      lastPhrase: q.lastPhrase,
      stage: 0,
      stageT: 0,
      tiles: [],
      parts: [],
      floats: [],
      spawnT: 0.7,
      score: 0,
      groups: 0,
      rounds: 0,
      hearts: 3,
      combo: 0,
      bestCombo: 0,
      wrong: 0,
      // lastWrongAt 必须随新局重置：否则上一局残留值会让新局首次错点落入误触豁免分支被静默免扣
      lastWrongAt: -9,
      playT: 0,
      shake: 0,
      toast: { text: "📜 点字成诗", sub: "先读题，再点天上掉下来的正确字！", t: 2.6 },
    });
    setResult(null);
    sfx.init();
  }, [commit, sfx]);

  /* 点字牌判定（与静态线 pointerdown 分发 + zhHitRight / zhHitWrong 一致） */
  const hitTile = useCallback(
    (id: number) => {
      const s = stateRef.current;
      if (s.phase !== "playing" || s.stage !== 0 || !s.q) return;
      const tile = s.tiles.find((o) => o.id === id);
      if (!tile) return;
      if (tile.right) {
        // 答对：字牌飞进空格，连击加分，粒子庆祝
        const { w, h } = viewportRef.current;
        const cell = blankCellCenter(s.q.phrase.length, s.q.blank, w, h);
        const combo = s.combo + 1;
        const gain = comboGain(combo);
        let floats = pushFloat(allocId, s.floats, tile.x, tile.y - 30, "+" + gain, "#d97706", 24);
        if (combo >= 3) floats = pushFloat(allocId, floats, w / 2, h / 2 - 150, combo + " 连击！", "#c2410c", 30);
        commit({
          ...s,
          stage: 1,
          stageT: 0,
          tiles: [],
          fly: { ch: tile.ch, x: tile.x, y: tile.y, tx: cell.x, ty: cell.y },
          combo,
          bestCombo: Math.max(s.bestCombo, combo),
          score: s.score + gain,
          parts: makeBurst(allocId, s.parts, tile.x, tile.y, ["#fde047", "#f59e0b", "#f97316", "#fff7ed"], 26, 240),
          floats,
        });
        sfx.init();
        sfx.destroy();
        return;
      }
      // 点错：移除字牌、清连击；0.9 秒内连续错点视为手滑误触，不重复扣心
      let n: ZhRunState = { ...s, tiles: s.tiles.filter((o) => o.id !== id), combo: 0, wrong: s.wrong + 1 };
      if (isRapidMiss(n.playT, n.lastWrongAt)) {
        commit({ ...n, floats: pushFloat(allocId, n.floats, tile.x, tile.y - 24, "别急，看清楚再点～", "#c2410c", 20) });
        return;
      }
      n.lastWrongAt = n.playT;
      n.hearts -= 1;
      n.shake = 10;
      n.parts = makeBurst(allocId, n.parts, tile.x, tile.y, ["#ef4444", "#f97316", "#fecaca"], 16, 170);
      n.floats = pushFloat(allocId, n.floats, tile.x, tile.y - 24, "💔", "#dc2626", 26);
      commit(n);
      sfx.init();
      sfx.hurt();
      if (n.hearts <= 0) endRun();
    },
    [allocId, commit, endRun, sfx],
  );

  /* 回开始页（与静态线 showZhMenu 一致：不结算直接放弃本局，纪录只在结算时更新） */
  const backToMenu = useCallback(() => {
    commit({ ...stateRef.current, phase: "menu" });
  }, [commit]);

  return { state, save, result, viewport, startRun, hitTile, backToMenu };
}
