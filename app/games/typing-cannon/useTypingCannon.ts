/*
 * 单词大炮 状态 Hook：menu/playing/paused/over 四态状态机 + 33ms interval 主循环
 * （dt 取真实间隔、上限 0.05s，与静态线 rAF 钳制一致）+ WebAudio 合成音效 +
 * Web Speech 朗读管线 + 六键存档（裸键直存，双线互通，结算前重读合并）。
 * 存档键与静态线 src/typing-cannon/script.js 逐字一致：
 *   typcannonLevelsV1   闯关星星（按词包分命名空间 stars[包id][关卡序]）
 *   typcannon_best      无尽最高分（十进制字符串）
 *   typcannon_prac_best 字母练习纪录（十进制字符串）
 *   typcannon_review_v1 错词本（SM-2 简化版调度字段）
 *   typcannon_top3      无尽荣耀榜（前 3 名数组）
 *   typcannon_voice     朗读音色名（utterance.voice.name）
 * 朗读时机对齐 T073 精调：出词/进视野不自动朗读（听写卡除外）、
 * 打完最后一个字母立即朗读、speakWord 只在 speaking/pending 时 cancel。
 * 暂停恢复对齐：F1 暂停、P 键恢复（playing 态字母键不进恢复分支）、失焦自动暂停。
 * 背景云朵为纯装饰，改由 CSS 动画漂移（见 TypingCannonPage），不进入本状态机。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeGetJSON, safeRemove, safeSet, safeSetJSON } from "@/lib/storage";
import {
  BEST_KEY,
  DICTATION_TAKE,
  EN_SAVE_KEY,
  LETTER_POOL,
  PRAC_KEY,
  REVIEW_EASE_INIT,
  REVIEW_KEY,
  REVIEW_PACK,
  REVIEW_TAKE,
  TOP_KEY,
  VOICE_KEY,
  type EnSave,
  type ItemRef,
  type Mode,
  type PackDef,
  type ReviewBook,
  type RunEntry,
  type TopEntry,
  type WordDir,
  type WordEntry,
  applyScore,
  chooseTypingTarget,
  collectWords,
  dictationClearGreet,
  endlessGreet,
  fallSpeed,
  isLevelRunMode,
  isRecallLikeEntry,
  kidLevels,
  killGain,
  levelClearGreet,
  levelFailedGreet,
  normalizeEnSave,
  normalizeReviewBook,
  normalizeTopList,
  packById,
  pickDictationWords,
  pickWord,
  practiceGreet,
  reviewClearGreet,
  reviewCount,
  reviewTakeDue,
  scheduleReview,
  spawnInterval,
  spawnX,
  unlockTier,
  wordSpeedScale,
} from "./logic";
import { WORD_PACKS } from "./wordpacksData";

/* 无尽模式词表来源（模块加载时构建一次） */
const KID_LEVELS = kidLevels(WORD_PACKS);

/* —— 渲染层实体 —— */

export interface TcItem extends ItemRef {
  emoji: string | null;
  ipa: string | null;
  zh: string | null;
  /* 掉落速度 px/s（出生时按当时难度定格） */
  vy: number;
  /* 打错的红色闪烁（衰减 dt） */
  flash: number;
  /* 命中白闪（衰减 dt*5） */
  hitFlash: number;
  /* 摇摆相位 */
  wobble: number;
  /* 进入视野（y>70）后置位；recall/听写卡随后进入 1.5s 预展示期 */
  seen: boolean;
  introT: number;
}

export interface TcBullet {
  id: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  itemId: number;
  speed: number;
  trail: Array<{ x: number; y: number }>;
}

export interface TcParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  color: string;
}

export interface TcFloat {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
}

export interface TcToast {
  text: string;
  sub: string;
  t: number;
}

/* 一局完整状态：字段与静态线 G 对象一一对应 */
export interface RunState {
  phase: "menu" | "playing" | "paused" | "over";
  mode: Mode;
  pack: PackDef | null;
  entry: RunEntry | null;
  levelIdx: number;
  rounds: number;
  items: TcItem[];
  bullets: TcBullet[];
  parts: TcParticle[];
  floats: TcFloat[];
  score: number;
  lives: number;
  level: number;
  kills: number;
  killsNeeded: number;
  combo: number;
  bestCombo: number;
  typedOk: number;
  mistakes: number;
  /* 本局生词与击碎记录（静态线 Set，这里以去重数组承载） */
  wrongWords: string[];
  missedWords: string[];
  killedWords: string[];
  /* 听写局「一次拼对」的词数 */
  cleanKills: number;
  spawnTimer: number;
  playTime: number;
  lockId: number | null;
  cannon: { x: number; y: number; angle: number; recoil: number; flash: number };
  shake: number;
  toast: TcToast | null;
}

/* 结算面板数据（与静态线 openEnOver 入参一致；rank 为无尽入榜名次，供荣耀榜高亮） */
export interface OverData {
  greet: string;
  stars: number | null;
  showBoard: boolean;
  showNext: boolean;
  retryText: string;
  showNew: boolean;
  words: WordEntry[] | null;
  rank: number;
}

/* 菜单即时统计（打开菜单时从存储刷新，与静态线 renderEnHome 一致） */
export interface MenuStats {
  best: number;
  pracBest: number;
}

/* 菜单初始局：字段与静态线 G 初始值一致（spawnTimer 0，开局后由 prepareRun 置 0.5） */
function freshRun(w: number, h: number): RunState {
  return {
    phase: "menu",
    mode: "endless",
    pack: null,
    entry: null,
    levelIdx: 0,
    rounds: 0,
    items: [],
    bullets: [],
    parts: [],
    floats: [],
    score: 0,
    lives: 5,
    level: 1,
    kills: 0,
    killsNeeded: 8,
    combo: 0,
    bestCombo: 0,
    typedOk: 0,
    mistakes: 0,
    wrongWords: [],
    missedWords: [],
    killedWords: [],
    cleanKills: 0,
    spawnTimer: 0,
    playTime: 0,
    lockId: null,
    cannon: { x: w / 2, y: h - 64, angle: -Math.PI / 2, recoil: 0, flash: 0 },
    shake: 0,
    toast: null,
  };
}

/* 深拷贝一局状态：数组元素浅拷贝，供事件/循环里按静态线习惯就地改草稿 */
function cloneRun(s: RunState): RunState {
  return {
    ...s,
    items: s.items.map((i) => ({ ...i })),
    bullets: s.bullets.map((b) => ({ ...b, trail: b.trail.slice() })),
    parts: s.parts.slice(),
    floats: s.floats.slice(),
    wrongWords: s.wrongWords.slice(),
    missedWords: s.missedWords.slice(),
    killedWords: s.killedWords.slice(),
    cannon: { ...s.cannon },
    toast: s.toast ? { ...s.toast } : null,
  };
}

/* 草稿数组去重追加（对齐静态线 Set.add 语义） */
function setPush(arr: string[], word: string): void {
  if (!arr.includes(word)) arr.push(word);
}

/* 语音能力探测（与静态线 dictationAvailable 一致） */
export function ttsAvailable(): boolean {
  return typeof window.speechSynthesis !== "undefined";
}

/* —— Web Audio 合成音效：与静态线 beep / sfx 逐值一致（受静音开关约束） —— */

interface Sfx {
  init: () => void;
  correct: (combo: number) => void;
  wrong: () => void;
  destroy: () => void;
  levelup: () => void;
  hurt: () => void;
  over: () => void;
  shot: () => void;
}

function createSfx(mutedRef: { current: boolean }): Sfx {
  let ac: AudioContext | null = null;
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
    if (mutedRef.current || !ac) return;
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
    correct: (combo) => beep(420 * Math.pow(2, (combo % 10) / 12), 0.07, "square", 0.1),
    wrong: () => beep(110, 0.18, "sawtooth", 0.14),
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
    shot: () => beep(880, 0.045, "square", 0.05),
  };
}

/* 数字键读取（静态线 +(localStorage.getItem(k) || 0) 口径：空串 0、坏值 NaN 同态） */
function readNumberKey(key: string): number {
  const raw = safeGet(key);
  return raw === null ? 0 : Number(raw);
}

export function useTypingCannon() {
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [run, setRun] = useState<RunState>(() => freshRun(window.innerWidth, window.innerHeight));
  const [over, setOver] = useState<OverData | null>(null);
  const [enSave, setEnSave] = useState<EnSave>(() => normalizeEnSave(safeGetJSON<unknown>(EN_SAVE_KEY)));
  const [reviewBook, setReviewBook] = useState<ReviewBook>(() => normalizeReviewBook(safeGetJSON<unknown>(REVIEW_KEY)));
  const [topList, setTopList] = useState<TopEntry[]>(() => normalizeTopList(safeGetJSON<unknown>(TOP_KEY)));
  const [menuStats, setMenuStats] = useState<MenuStats>(() => ({
    best: readNumberKey(BEST_KEY),
    pracBest: readNumberKey(PRAC_KEY),
  }));
  /* 系统英语音色列表（异步就绪，voiceschanged 后重刷） */
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState(() => safeGet(VOICE_KEY) ?? "");

  /* ref 保存最新状态，供定时器与事件回调读取（防过时闭包，与模板一致） */
  const stateRef = useRef(run);
  stateRef.current = run;
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const reviewBookRef = useRef(reviewBook);
  reviewBookRef.current = reviewBook;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;
  const mutedRef = useRef(false);
  const usingTouchRef = useRef(false);
  const lastTypingKeyAtRef = useRef(-10000);
  const lastTickRef = useRef(performance.now());
  const idRef = useRef(0);
  const sfxRef = useRef<Sfx | null>(null);
  if (!sfxRef.current) sfxRef.current = createSfx(mutedRef);
  const sfx = sfxRef.current;
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const commit = useCallback((next: RunState) => {
    stateRef.current = next;
    setRun(next);
  }, []);

  const allocId = useCallback(() => {
    idRef.current += 1;
    return idRef.current;
  }, []);

  /* —— 朗读管线（浏览器原生语音合成；打完即时读 / 听写重听 / 结算点读共用） —— */

  const speakWord = useCallback((text: string) => {
    if (mutedRef.current || !text || typeof window.speechSynthesis === "undefined") return;
    try {
      const synth = window.speechSynthesis;
      /* 只在确有播报在队时才 cancel——空队列 cancel 在部分平台会造成可感知的启动延迟 */
      if (synth.speaking || synth.pending) synth.cancel();
      const Ctor = window.SpeechSynthesisUtterance;
      if (!Ctor) return;
      const u = new Ctor(text);
      u.lang = "en-US";
      u.rate = 0.9;
      const remembered = safeGet(VOICE_KEY);
      const v = voicesRef.current.find((item) => item.name === remembered) ?? null;
      if (v) u.voice = v;
      synth.speak(u);
    } catch {
      /* 语音不可用时静默跳过 */
    }
  }, []);

  /* F2 静音：掐掉正在读的词，进行中给提示条 */
  const toggleMute = useCallback(() => {
    mutedRef.current = !mutedRef.current;
    if (mutedRef.current && typeof window.speechSynthesis !== "undefined") {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* 静默跳过 */
      }
    }
    const s = stateRef.current;
    if (s.phase === "playing" || s.phase === "paused") {
      const d = cloneRun(s);
      d.toast = {
        text: mutedRef.current ? "🔇 已静音" : "🔊 声音打开",
        sub: mutedRef.current ? "朗读与音效已关闭" : "单词出现时会自动朗读",
        t: 1.6,
      };
      commit(d);
    }
  }, [commit]);

  /* 音色下拉 change：记忆选择并试读一个词 */
  const changeVoice = useCallback(
    (name: string) => {
      if (name) safeSet(VOICE_KEY, name);
      else safeRemove(VOICE_KEY);
      setVoiceName(name);
      speakWord("hello");
    },
    [speakWord],
  );

  const refreshVoices = useCallback(() => {
    if (typeof window.speechSynthesis === "undefined") return;
    try {
      setVoices(window.speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith("en")));
    } catch {
      setVoices([]);
    }
  }, []);

  /* 音色列表在部分浏览器是异步就绪的，就绪后重刷（与静态线 voiceschanged 一致） */
  useEffect(() => {
    refreshVoices();
    if (typeof window.speechSynthesis === "undefined") return;
    const synth = window.speechSynthesis;
    const onVoices = () => refreshVoices();
    synth.addEventListener?.("voiceschanged", onVoices);
    return () => synth.removeEventListener?.("voiceschanged", onVoices);
  }, [refreshVoices]);

  /* —— 通用小件 —— */

  /* 粒子爆散（与静态线 burst 一致），写入草稿 */
  const burst = useCallback(
    (d: RunState, x: number, y: number, colors: string[], n = 22, power = 200) => {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = power * (0.3 + Math.random() * 0.7);
        d.parts.push({
          id: allocId(),
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 60,
          life: 0.5 + Math.random() * 0.5,
          size: 2 + Math.random() * 4,
          color: colors[Math.floor(Math.random() * colors.length)],
        });
      }
    },
    [allocId],
  );

  /* 飘字（与静态线 floatText 一致），写入草稿 */
  const floatAt = useCallback(
    (d: RunState, x: number, y: number, text: string, color: string, size = 22) => {
      d.floats.push({ id: allocId(), x, y, text, color, size, life: 1 });
    },
    [allocId],
  );

  /* 粒子 + 飘字推进（与静态线 updateParticles 一致） */
  const stepEffects = useCallback((d: RunState, dt: number) => {
    for (let i = d.parts.length - 1; i >= 0; i -= 1) {
      const p = d.parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      p.life -= dt;
      if (p.life <= 0) d.parts.splice(i, 1);
    }
    for (let i = d.floats.length - 1; i >= 0; i -= 1) {
      const f = d.floats[i];
      f.y -= 46 * dt;
      f.life -= dt * 0.9;
      if (f.life <= 0) d.floats.splice(i, 1);
    }
  }, []);

  /* —— 错词本结算回写（结算前重读存储合并，双线互通不丢记录） —— */

  const applyReview = useCallback((missed: string[], wrong: string[], killed: string[]) => {
    const now = Date.now();
    const book = normalizeReviewBook(safeGetJSON<unknown>(REVIEW_KEY));
    const s = stateRef.current;
    const meta = new Map((s.entry?.words ?? []).map((x) => [x.w, x]));
    const packId = s.pack?.id ?? "";
    for (const word of new Set([...missed, ...wrong, ...killed])) {
      let e = book[word];
      if (!e) {
        /* 干净击杀且不在本：不采集 */
        if (!missed.includes(word) && !wrong.includes(word)) continue;
        const m = meta.get(word);
        e = {
          w: word,
          packId,
          ipa: m?.ipa ?? null,
          zh: m?.zh ?? null,
          right: 0,
          ts: 0,
          ease: REVIEW_EASE_INIT,
          interval: 0,
          due: now,
          reps: 0,
          lapses: 0,
        };
      }
      book[word] = scheduleReview(e, !(missed.includes(word) || wrong.includes(word)), now);
    }
    safeSetJSON(REVIEW_KEY, book);
    reviewBookRef.current = book;
    setReviewBook(book);
  }, []);

  /* —— 闯关星星落盘（重读合并后取历史最高，双线互通） —— */

  const saveLevelStars = useCallback((packId: string, levelIdx: number, stars: number) => {
    const save = normalizeEnSave(safeGetJSON<unknown>(EN_SAVE_KEY));
    if (!save.stars[packId]) save.stars[packId] = {};
    const prev = save.stars[packId][String(levelIdx)] ?? 0;
    save.stars[packId][String(levelIdx)] = Math.max(prev, stars);
    safeSetJSON(EN_SAVE_KEY, save);
    setEnSave(save);
  }, []);

  /* —— 结算链（与静态线 levelClear / levelFailed / practiceOver / gameOver 一致） —— */

  const levelClear = useCallback(
    (d: RunState) => {
      d.phase = "over";
      sfx.levelup();
      const { w, h } = viewportRef.current;
      burst(d, w / 2, h / 2 - 60, ["#38bdf8", "#818cf8", "#f472b6", "#facc15", "#4ade80"], 60, 420);
      const collectible = isRecallLikeEntry(d.entry);
      if (collectible) applyReview(d.missedWords, d.wrongWords, d.killedWords);
      const words = collectible && d.entry ? collectWords(d.entry.words, d.missedWords, d.wrongWords) : null;
      if (d.mode === "review") {
        setOver({
          greet: reviewClearGreet(reviewCount(reviewBookRef.current)),
          stars: null,
          showBoard: false,
          showNext: false,
          retryText: "再复习一轮",
          showNew: false,
          words,
          rank: -1,
        });
        return;
      }
      if (d.mode === "dictation") {
        setOver({
          greet: dictationClearGreet(d.cleanKills, d.killsNeeded),
          stars: null,
          showBoard: false,
          showNext: false,
          retryText: "再来一轮",
          showNew: false,
          words,
          rank: -1,
        });
        return;
      }
      const pack = d.pack;
      if (!pack) return;
      const stars = d.lives; // 过关时至少剩 1 颗心
      saveLevelStars(pack.id, d.levelIdx, stars);
      const last = d.levelIdx === pack.levels.length - 1;
      setOver({
        greet: levelClearGreet(pack.tone, last, stars),
        stars,
        showBoard: false,
        showNext: !last,
        retryText: "再玩一次",
        showNew: false,
        words,
        rank: -1,
      });
    },
    [applyReview, burst, saveLevelStars, sfx],
  );

  const levelFailed = useCallback(
    (d: RunState) => {
      d.phase = "over";
      sfx.over();
      const collectible = isRecallLikeEntry(d.entry);
      if (collectible) applyReview(d.missedWords, d.wrongWords, d.killedWords);
      const words = collectible && d.entry ? collectWords(d.entry.words, d.missedWords, d.wrongWords) : null;
      setOver({
        greet: levelFailedGreet(d.mode, d.pack?.tone ?? "kid"),
        stars: 0,
        showBoard: false,
        showNext: false,
        retryText: d.mode === "review" || d.mode === "dictation" ? "再来一轮" : "再玩一次",
        showNew: false,
        words,
        rank: -1,
      });
    },
    [applyReview, sfx],
  );

  const practiceOver = useCallback(
    (d: RunState) => {
      d.phase = "over";
      sfx.over();
      const best = readNumberKey(PRAC_KEY);
      const isNew = d.kills > best && d.kills > 0;
      if (isNew) safeSet(PRAC_KEY, String(d.kills));
      setOver({
        greet: practiceGreet(isNew, d.kills, d.rounds),
        stars: null,
        showBoard: false,
        showNext: false,
        retryText: "再练一次",
        showNew: isNew,
        words: null,
        rank: -1,
      });
    },
    [sfx],
  );

  const gameOver = useCallback(
    (d: RunState) => {
      d.phase = "over";
      if (isLevelRunMode(d.mode)) {
        levelFailed(d);
        return;
      }
      if (d.mode === "practice") {
        practiceOver(d);
        return;
      }
      sfx.over();
      const { list, rank } = applyScore(normalizeTopList(safeGetJSON<unknown>(TOP_KEY)), d.score, d.level, new Date().toLocaleDateString("zh-CN"));
      safeSetJSON(TOP_KEY, list);
      setTopList(list);
      const best = readNumberKey(BEST_KEY);
      const isNew = d.score > best;
      if (isNew) safeSet(BEST_KEY, String(d.score));
      setOver({
        greet: endlessGreet(rank, d.level),
        stars: null,
        showBoard: true,
        showNext: false,
        retryText: "再来一局 ↻",
        showNew: isNew,
        words: null,
        rank,
      });
    },
    [levelFailed, practiceOver, sfx],
  );

  const levelUp = useCallback(
    (d: RunState) => {
      d.level += 1;
      d.kills = 0;
      d.killsNeeded = 8 + (d.level - 1) * 2;
      d.toast = { text: "第 " + d.level + " 关！", sub: "速度提升，小心！", t: 2 };
      const { w, h } = viewportRef.current;
      burst(d, w / 2, h / 2 - 60, ["#38bdf8", "#818cf8", "#f472b6", "#facc15"], 40, 320);
      sfx.levelup();
    },
    [burst, sfx],
  );

  const loseLife = useCallback(
    (d: RunState, it: TcItem) => {
      const i = d.items.indexOf(it);
      if (i >= 0) d.items.splice(i, 1);
      if (d.lockId === it.id) d.lockId = null;
      /* 词义关：漏接的词记为生词 */
      if (it.dir === "recall" || it.dir === "dictation") setPush(d.missedWords, it.word);
      d.lives -= 1;
      d.combo = 0;
      d.shake = 12;
      const groundY = viewportRef.current.h - 64;
      burst(d, it.x, groundY, ["#ef4444", "#f97316", "#94a3b8"], 30, 220);
      floatAt(d, it.x, groundY - 40, "💥", "#ef4444", 30);
      sfx.hurt();
      if (d.lives <= 0) gameOver(d);
    },
    [burst, floatAt, gameOver, sfx],
  );

  const destroyItem = useCallback(
    (d: RunState, it: TcItem) => {
      const i = d.items.indexOf(it);
      if (i >= 0) d.items.splice(i, 1);
      if (d.lockId === it.id) d.lockId = null;
      d.kills += 1;
      setPush(d.killedWords, it.word);
      const gain = killGain(it.word.length, d.combo);
      d.score += gain;
      floatAt(d, it.x, it.y - 10, "+" + gain, "#f59e0b", 24);
      /* 听写卡击碎时揭示「单词 + 释义」，即时反馈刚才听到的是什么 */
      if (it.dir === "dictation") {
        floatAt(d, it.x, it.y - 44, it.word + (it.zh ? " " + it.zh : ""), "#38bdf8", 15);
        /* 「一次拼对」要求从头到尾没出过岔子：打错或漏接过的词不计入 */
        if (!d.wrongWords.includes(it.word) && !d.missedWords.includes(it.word)) d.cleanKills += 1;
      }
      burst(d, it.x, it.y, ["#fbbf24", "#f97316", "#ef4444", "#fff"], 26, 240);
      sfx.destroy();
      /* 打完一个词的瞬间把单词读一遍：形成「看到→打对→听到」闭环（字母练习无单词不读） */
      if (d.mode !== "practice") speakWord(it.word);
      if (d.mode === "practice") {
        if (d.kills % 26 === 0) {
          /* 每打掉 26 个字母 = 一轮字母表 */
          d.rounds += 1;
          d.toast = { text: "🎉 打完第 " + d.rounds + " 轮字母表！", sub: "再快一点，冲向下一轮！", t: 2.2 };
          burst(d, it.x, it.y - 60, ["#f472b6", "#a78bfa", "#38bdf8", "#facc15"], 36, 300);
          sfx.levelup();
        }
        return;
      }
      if (d.kills >= d.killsNeeded) {
        if (d.mode === "endless") levelUp(d);
        else levelClear(d);
      }
    },
    [burst, floatAt, levelClear, levelUp, sfx, speakWord],
  );

  const shootAt = useCallback(
    (d: RunState, it: TcItem) => {
      d.cannon.recoil = 1;
      d.cannon.flash = 1;
      sfx.shot();
      d.bullets.push({
        id: allocId(),
        x: d.cannon.x + Math.cos(d.cannon.angle) * 46,
        y: d.cannon.y + Math.sin(d.cannon.angle) * 46,
        tx: it.x,
        ty: it.y,
        itemId: it.id,
        speed: 760,
        trail: [],
      });
    },
    [allocId, sfx],
  );

  /* —— 出词（与静态线 spawnItem 一致） —— */

  const spawnItemInto = useCallback(
    (d: RunState) => {
      const entry = d.entry;
      let poolAll: WordEntry[];
      if (isLevelRunMode(d.mode)) {
        poolAll = entry?.words ?? [];
      } else if (d.mode === "practice") {
        poolAll = LETTER_POOL;
      } else {
        poolAll = KID_LEVELS.slice(0, unlockTier(d.level, KID_LEVELS.length) + 1).flatMap((l) => l.words);
      }
      const p = pickWord(poolAll, d.items.map((i) => i.word));
      /* 词义回忆（recall）与听写（dictation）：气泡不显示原词；其余（copy/字母）维持原样 */
      const dir: WordDir =
        isLevelRunMode(d.mode) && entry?.direction === "recall"
          ? "recall"
          : isLevelRunMode(d.mode) && entry?.direction === "dictation"
            ? "dictation"
            : d.mode === "practice"
              ? "letter"
              : "copy";
      const x = spawnX(
        d.items.map((i) => i.x),
        viewportRef.current.w,
      );
      d.items.push({
        id: allocId(),
        word: p.w,
        emoji: p.emoji,
        ipa: p.ipa,
        zh: p.zh,
        dir,
        x,
        y: -50,
        vy: fallSpeed(d.mode, entry, d.level, d.playTime) * wordSpeedScale(d.mode),
        typed: 0,
        flash: 0,
        hitFlash: 0,
        wobble: Math.random() * Math.PI * 2,
        seen: false,
        introT: 0,
      });
    },
    [allocId],
  );

  /* —— 打字主判定（与静态线 handleChar 一致） —— */

  const handleChar = useCallback(
    (ch: string) => {
      const s = stateRef.current;
      if (s.phase !== "playing") return;
      if (!/^[a-z]$/.test(ch)) return;
      sfx.init();
      const recallLike = isLevelRunMode(s.mode) && isRecallLikeEntry(s.entry);
      const lock = s.lockId !== null ? (s.items.find((i) => i.id === s.lockId) ?? null) : null;
      const best = chooseTypingTarget(s.items, lock, ch, recallLike);
      const d = cloneRun(s);
      if (!best) {
        d.combo = 0;
        d.mistakes += 1;
        if (lock) {
          const lockIt = d.items.find((i) => i.id === lock.id);
          if (lockIt) {
            lockIt.flash = 0.6; // 打错时当前词闪红提示
            /* 词义关/听写关：打错过字母的词记为生词；无锁定误按视为手误不记录 */
            if (recallLike) {
              setPush(d.wrongWords, lockIt.word);
              /* 词义关打错零惩罚会鼓励逐字母试错：清空已打进度，让暴力枚举从头再来 */
              lockIt.typed = 0;
              floatAt(d, lockIt.x, lockIt.y - 14, "拼错啦，从头拼！", "#ef4444", 16);
            }
          }
        }
        d.cannon.flash = 1;
        sfx.wrong();
        commit(d);
        return;
      }
      d.lockId = best.id;
      const target = d.items.find((i) => i.id === best.id);
      if (!target) return;
      target.typed += 1;
      target.hitFlash = 1;
      d.typedOk += 1;
      d.combo += 1;
      d.bestCombo = Math.max(d.bestCombo, d.combo);
      shootAt(d, target);
      sfx.correct(d.combo);
      if (target.typed >= target.word.length) destroyItem(d, target);
      commit(d);
    },
    [commit, destroyItem, floatAt, shootAt, sfx],
  );

  /* —— 主循环步进（与静态线 update 一致；云朵走 CSS，不在此推进） —— */

  const tick = useCallback(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTickRef.current) / 1000);
    lastTickRef.current = now;
    const s = stateRef.current;
    if (s.phase !== "playing") {
      /* 菜单/结算/暂停：只推进残留的粒子与飘字；无残留时不触发重渲染 */
      if (s.parts.length === 0 && s.floats.length === 0) return;
      const d = cloneRun(s);
      stepEffects(d, dt);
      commit(d);
      return;
    }
    const d = cloneRun(s);
    d.playTime += dt;
    if (d.shake > 0) d.shake = Math.max(0, d.shake - dt * 30);
    if (d.cannon.recoil > 0) d.cannon.recoil = Math.max(0, d.cannon.recoil - dt * 6);
    if (d.cannon.flash > 0) d.cannon.flash = Math.max(0, d.cannon.flash - dt * 6);
    if (d.toast) {
      d.toast.t -= dt;
      if (d.toast.t <= 0) d.toast = null;
    }

    d.spawnTimer -= dt;
    if (d.spawnTimer <= 0) {
      spawnItemInto(d);
      d.spawnTimer = spawnInterval(d.mode, d.entry, d.level, d.playTime) * (0.85 + Math.random() * 0.3);
    }

    const groundY = viewportRef.current.h - 64;
    /* 倒序遍历与静态线一致：漏接在循环内 splice，新出生的词同帧即参与推进 */
    for (let i = d.items.length - 1; i >= 0; i -= 1) {
      const it = d.items[i];
      /* 词条进入视野后：recall/听写卡给 1.5 秒预展示期（半速下坠）；听写卡自动朗读（先听后拼是玩法本身） */
      if (!it.seen && it.y > 70) {
        it.seen = true;
        if (it.dir === "recall" || it.dir === "dictation") it.introT = 1.5;
        if (it.dir === "dictation") speakWord(it.word);
      }
      const fall = it.introT > 0 ? it.vy * 0.45 : it.vy;
      it.y += fall * dt;
      if (it.introT > 0) it.introT -= dt;
      it.wobble += dt * 3;
      if (it.flash > 0) it.flash = Math.max(0, it.flash - dt);
      if (it.hitFlash > 0) it.hitFlash = Math.max(0, it.hitFlash - dt * 5);
      if (it.y > groundY - 26) loseLife(d, it);
    }

    /* 炮口缓动：无锁定时随时间轻摆，锁定后指向当前词 */
    const c = d.cannon;
    let targetAngle = -Math.PI / 2 + Math.sin(d.playTime * 1.2) * 0.08;
    const lock = d.lockId !== null ? d.items.find((i) => i.id === d.lockId) : undefined;
    if (lock) targetAngle = Math.atan2(lock.y - c.y, lock.x - c.x);
    let diff = targetAngle - c.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.angle += diff * Math.min(1, dt * 14);

    for (let i = d.bullets.length - 1; i >= 0; i -= 1) {
      const b = d.bullets[i];
      const tgt = d.items.find((x) => x.id === b.itemId);
      if (tgt) {
        b.tx = tgt.x;
        b.ty = tgt.y;
      }
      const dx = b.tx - b.x;
      const dy = b.ty - b.y;
      const dist = Math.hypot(dx, dy);
      const step = b.speed * dt;
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 6) b.trail.shift();
      if (dist <= step + 8) {
        if (tgt) tgt.hitFlash = 1;
        burst(d, b.tx, b.ty, ["#fde68a", "#fbbf24"], 6, 90);
        d.bullets.splice(i, 1);
      } else {
        b.x += (dx / dist) * step;
        b.y += (dy / dist) * step;
      }
    }

    stepEffects(d, dt);
    commit(d);
  }, [burst, commit, loseLife, spawnItemInto, speakWord, stepEffects]);

  /* interval 驱动主循环（卸载时清理） */
  useEffect(() => {
    const id = setInterval(tick, 33);
    return () => clearInterval(id);
  }, [tick]);

  /* —— 键盘总调度（与静态线 typingKey / blur 一致） —— */

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = stateRef.current;
      /* Esc / Backspace：放弃当前正在打的单词（preventDefault 与静态线一致，不区分界面态） */
      if (e.key === "Escape" || e.key === "Backspace") {
        if (s.phase === "playing" && s.lockId !== null) {
          const d = cloneRun(s);
          const it = d.items.find((i) => i.id === s.lockId);
          if (it) it.typed = 0;
          d.lockId = null;
          commit(d);
        }
        e.preventDefault();
        return;
      }
      /* F1 暂停 / F2 静音（不能用字母键当功能键，否则 p/m 开头的单词永远打不出） */
      if (e.key === "F1") {
        e.preventDefault();
        if (s.phase === "playing" || s.phase === "paused") {
          const d = cloneRun(s);
          d.phase = s.phase === "playing" ? "paused" : "playing";
          commit(d);
        }
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        toggleMute();
        return;
      }
      /* 暂停界面提示「按 P 继续」：恢复播放（playing 态字母键不进这里，不与打字冲突） */
      if (e.key === "p" || e.key === "P") {
        if (s.phase === "paused") {
          e.preventDefault();
          const d = cloneRun(s);
          d.phase = "playing";
          commit(d);
          return;
        }
      }
      /* 只处理字母；忽略按住不放的重复按键 */
      if (s.phase === "playing" && /^[a-zA-Z]$/.test(e.key) && !e.repeat) {
        handleChar(e.key.toLowerCase());
        lastTypingKeyAtRef.current = performance.now();
        e.preventDefault();
      }
    };
    const onBlur = () => {
      const s = stateRef.current;
      if (s.phase === "playing") {
        const d = cloneRun(s);
        d.phase = "paused";
        commit(d);
      }
    };
    const onTouchStart = () => {
      usingTouchRef.current = true;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onBlur);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("touchstart", onTouchStart);
    };
  }, [commit, handleChar, toggleMute]);

  /* —— 视口尺寸：窗口变窄时把场上词拉回可视区（与静态线 resize 一致） —— */

  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      viewportRef.current = { w, h };
      setViewport({ w, h });
      const d = cloneRun(stateRef.current);
      d.cannon.x = w / 2;
      d.cannon.y = h - 64;
      for (const it of d.items) it.x = Math.min(Math.max(it.x, 60), w - 60);
      commit(d);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [commit]);

  /* —— 开局（与静态线 prepareRun / 各 start 一致） —— */

  const beginRun = useCallback(
    (mode: Mode, pack: PackDef | null, entry: RunEntry | null, levelIdx: number, level: number, lives: number, killsNeeded: number, toast: TcToast) => {
      sfx.init();
      commit({
        ...freshRun(viewportRef.current.w, viewportRef.current.h),
        phase: "playing",
        mode,
        pack,
        entry,
        levelIdx,
        level,
        lives,
        killsNeeded,
        /* 首词 0.5 秒后出现（静态线 prepareRun 同值） */
        spawnTimer: 0.5,
        toast,
      });
    },
    [commit, sfx],
  );

  /* 打开选关菜单：即时统计从存储刷新（与静态线 renderEnHome 一致） */
  const showMenu = useCallback(() => {
    setTopList(normalizeTopList(safeGetJSON<unknown>(TOP_KEY)));
    setMenuStats({ best: readNumberKey(BEST_KEY), pracBest: readNumberKey(PRAC_KEY) });
    const book = normalizeReviewBook(safeGetJSON<unknown>(REVIEW_KEY));
    reviewBookRef.current = book;
    setReviewBook(book);
    const d = cloneRun(stateRef.current);
    d.phase = "menu";
    commit(d);
  }, [commit]);

  /* 🌪️ 无尽模式 */
  const startGame = useCallback(() => {
    beginRun("endless", null, null, 0, 1, 5, 8, { text: "🌪️ 无尽模式", sub: "没有终点，越打越快，冲鸭！", t: 2.4 });
  }, [beginRun]);

  /* 🅰️ 字母练习 */
  const startPractice = useCallback(() => {
    beginRun("practice", null, null, 0, 1, 5, 26, { text: "🅰️ 字母练习", sub: "掉下来是哪个字母，就按哪个键！", t: 2.6 });
  }, [beginRun]);

  /* 📖 闯关模式（按词包 + 关卡序） */
  const startLevel = useCallback(
    (packId: string, idx: number) => {
      const pack = packById(WORD_PACKS, packId);
      if (!pack || !pack.levels[idx]) return;
      const entry = pack.levels[idx];
      const recall = entry.direction === "recall";
      beginRun("level", pack, entry, idx, 1, 3, entry.goal, {
        text: (entry.icon || pack.icon) + " " + entry.name,
        sub: recall ? "看中文释义，凭回忆拼出单词！" : "消灭 " + entry.goal + " 个单词就过关！",
        t: 2.6,
      });
    },
    [beginRun],
  );

  /* 📖 错词复习 */
  const startReview = useCallback(() => {
    const words = reviewTakeDue(reviewBookRef.current, REVIEW_TAKE, Date.now());
    if (!words.length) return;
    beginRun("review", REVIEW_PACK, { name: "错词复习", icon: "📖", fall: 44, spawn: 2.4, goal: words.length, direction: "recall", words }, 0, 1, 3, words.length, {
      text: "📖 错词复习",
      sub: "到期词优先出场，答对的词隔更久再见！",
      t: 2.6,
    });
  }, [beginRun]);

  /* 🎧 听写挑战（TTS 念词，凭发音拼写） */
  const startDictation = useCallback(
    (packId: string) => {
      if (!ttsAvailable()) return;
      const pack = packById(WORD_PACKS, packId);
      if (!pack) return;
      const words = pickDictationWords(
        pack.levels.flatMap((l) => l.words),
        DICTATION_TAKE,
      );
      if (!words.length) return;
      beginRun("dictation", pack, { name: "听写挑战", icon: "🎧", fall: 46, spawn: 2.4, goal: words.length, direction: "dictation", words }, 0, 1, 3, words.length, {
        text: "🎧 听写挑战",
        sub: "听发音拼单词，点击气泡可以重听！",
        t: 2.6,
      });
    },
    [beginRun],
  );

  /* 结算「下一关」 */
  const nextLevel = useCallback(() => {
    const s = stateRef.current;
    if (s.pack && s.levelIdx < s.pack.levels.length - 1) startLevel(s.pack.id, s.levelIdx + 1);
  }, [startLevel]);

  /* 结算「再来一局」：按模式重开；复习词本清空时回菜单（避免点击无反应） */
  const retry = useCallback(() => {
    const s = stateRef.current;
    if (s.mode === "review") {
      if (reviewCount(reviewBookRef.current) > 0) startReview();
      else showMenu();
    } else if (s.mode === "dictation") {
      startDictation(s.pack?.id ?? "");
    } else if (s.mode === "level" && s.pack) {
      startLevel(s.pack.id, s.levelIdx);
    } else if (s.mode === "practice") {
      startPractice();
    } else {
      startGame();
    }
  }, [showMenu, startDictation, startGame, startLevel, startPractice, startReview]);

  /* —— 场上点击：锁定切换 / 听写重听 / 触屏软键盘 —— */

  /* 点击气泡手动切换锁定目标（保留已打进度）；听写卡点击重听 */
  const tapItem = useCallback(
    (id: number) => {
      const s = stateRef.current;
      if (s.phase !== "playing") return;
      const hit = s.items.find((i) => i.id === id);
      if (!hit) return;
      if (hit.id !== s.lockId) {
        const d = cloneRun(s);
        d.lockId = id;
        const it = d.items.find((i) => i.id === id);
        if (it) it.hitFlash = 0.6;
        commit(d);
      }
      if (hit.dir === "dictation") speakWord(hit.word);
    },
    [commit, speakWord],
  );

  /* 场景按下：鼠标复位触屏标记（二合一设备防误弹软键盘），触屏聚焦隐藏输入框 */
  const onScenePointerDown = useCallback((pointerType: string) => {
    if (pointerType === "mouse") usingTouchRef.current = false;
    if (usingTouchRef.current) mobileInputRef.current?.focus();
  }, []);

  /* 触屏软键盘输入（与物理键盘重复触发时按 80ms 去重，静态线同口径） */
  const onMobileInput = useCallback(
    (value: string) => {
      const s = stateRef.current;
      if (s.phase !== "playing") return;
      if (value.length && performance.now() - lastTypingKeyAtRef.current > 80) {
        handleChar(value[value.length - 1].toLowerCase());
      }
    },
    [handleChar],
  );

  return {
    run,
    over,
    enSave,
    reviewBook,
    topList,
    menuStats,
    voices,
    voiceName,
    viewport,
    mobileInputRef,
    ttsAvailable,
    speakWord,
    startGame,
    startPractice,
    startLevel,
    startReview,
    startDictation,
    showMenu,
    nextLevel,
    retry,
    changeVoice,
    tapItem,
    onScenePointerDown,
    onMobileInput,
  };
}
