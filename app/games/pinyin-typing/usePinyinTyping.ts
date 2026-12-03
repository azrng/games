/*
 * 拼音打字乐园 状态 Hook：menu / play / result / album / review 五屏状态机 +
 * 键盘判键（庆祝间隙锁键，防止连按串字）+ 星级连击结算 + pinyin_typing_save_v1 存档（双线互通，裸键直存）。
 * 时序对齐静态线：单字完成后先庆祝（卡片 win 动画 + 彩点 + 夸奖语音），950ms 后自动进下一字；
 * 取字 / 判键 / 结算等纯逻辑全部下沉 logic.ts，本文件只做状态编排与音效 / 语音副作用。
 * 存档经 storage 封装读写：写后回读校验，失败提示一次（静态线 STORE_WARNED 行为）后照常玩。
 * 与静态线的一处刻意收紧：回选档时清掉庆祝定时器，杜绝静态线中残留 advanceRound 在菜单页
 * 偷偷续局的隐患（对局零损失放弃的语义不变）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeGetJSON, safeSet } from "@/lib/storage";
import { PT_WORDBANK } from "./wordbankData";
import {
  type PtEntry,
  type PtKeyState,
  type PtSave,
  type PtScreen,
  type PtTierId,
  PT_CELEBRATION_EMOJIS,
  PT_PRAISE,
  PT_ROUND_SIZE,
  PT_SAVE_KEY,
  PT_TIERS,
  applyWordResult,
  bumpMiss,
  computeStars,
  hasStar,
  isComboTier,
  isTierComplete,
  missCount,
  normalizeSave,
  pickMissQueue,
  pickQueue,
  speakTextFor,
  stepKey,
} from "./logic";

/* 庆祝彩点渲染实体：logic 常量 + 随机落点（静态线 celebrate 的 confetti 参数） */
export interface PtConfettiBit {
  id: number;
  emoji: string;
  left: string;
  /* 水平 / 垂直飞散距离，喂给 pt-fly 关键帧的 --dx / --dy 变量 */
  dx: number;
  dy: number;
  delay: string;
}

/* 对局进行中的一局状态：字段与静态线 G 对象一一对应 */
export interface PtRunState {
  tier: PtTierId | null;
  queue: PtEntry[];
  qi: number;
  slotIdx: number;
  wrongCount: number;
  combo: number;
  bestCombo: number;
  roundStars: number[];
  newStickers: PtEntry[];
  tierWasComplete: boolean;
  /* 是否判键中（庆祝间隙为 false，按键被忽略） */
  running: boolean;
}

/* 判键状态切片（run 的子集，喂给纯函数 stepKey） */
function keyStateOf(run: PtRunState): PtKeyState {
  return { slotIdx: run.slotIdx, wrongCount: run.wrongCount, combo: run.combo, bestCombo: run.bestCombo };
}

/* 全新对局（与静态线 G 初始值一致） */
function freshRun(): PtRunState {
  return {
    tier: null,
    queue: [],
    qi: 0,
    slotIdx: 0,
    wrongCount: 0,
    combo: 0,
    bestCombo: 0,
    roundStars: [],
    newStickers: [],
    tierWasComplete: false,
    running: false,
  };
}

/* —— 轻量提示音（与静态线 beep 一致；win 分支静态线保留未调用，同样保留） —— */

const BEEP_CONF = {
  hit: [660, 0.08, "sine"],
  miss: [170, 0.13, "sawtooth"],
  win: [880, 0.3, "sine"],
} as const;

type BeepKind = keyof typeof BEEP_CONF;

/* 单字完成后的庆祝停留时长（静态线 setTimeout 950ms） */
const ADVANCE_DELAY_MS = 950;
/* 键帽按错红闪时长（静态线 300ms） */
const MISS_FLASH_MS = 300;
/* 彩点存活时长（静态线 1100ms 后移除） */
const CONFETTI_MS = 1100;

export function usePinyinTyping() {
  const [save, setSave] = useState<PtSave>(() => normalizeSave(safeGetJSON<unknown>(PT_SAVE_KEY)));
  const [phase, setPhase] = useState<PtScreen>("menu");
  const [run, setRun] = useState<PtRunState>(freshRun);
  /* 贴纸册 / 小绊脚石当前查看的档位（静态线 ALBUM_TIER / REVIEW_TIER） */
  const [albumTier, setAlbumTier] = useState<PtTierId>(PT_TIERS[0].id);
  const [reviewTier, setReviewTier] = useState<PtTierId>(PT_TIERS[0].id);
  /* 写档失败提示（只提示一次） */
  const [storeWarn, setStoreWarn] = useState(false);
  /* 大字卡动画触发：shake 按错抖动 / win 过字庆祝，n 为序号驱动 React 重挂载重放动画 */
  const [cardAnim, setCardAnim] = useState<{ kind: "shake" | "win"; n: number } | null>(null);
  /* 键帽按错红闪 */
  const [missKey, setMissKey] = useState<{ letter: string; n: number } | null>(null);
  /* 庆祝彩点（fixed 悬浮层，播完自动移除） */
  const [confetti, setConfetti] = useState<PtConfettiBit[]>([]);

  /* ref 保存最新状态供定时器与事件回调读取（防过时闭包，与 water-pour / zh-poem 模板一致） */
  const runRef = useRef(run);
  runRef.current = run;
  const saveRef = useRef(save);
  saveRef.current = save;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const storeWarnRef = useRef(storeWarn);
  const cardAnimNRef = useRef(0);
  const missKeyNRef = useRef(0);
  const confettiIdRef = useRef(0);
  const audioRef = useRef<AudioContext | null>(null);
  /* 全部待执行定时器（卸载统一清理）与庆祝流转定时器（回选档 / 开新局单独撤销） */
  const timersRef = useRef<number[]>([]);
  const advanceTimerRef = useRef<number | null>(null);

  const commitRun = useCallback((next: PtRunState) => {
    runRef.current = next;
    setRun(next);
  }, []);

  const commitSave = useCallback((next: PtSave) => {
    saveRef.current = next;
    setSave(next);
  }, []);

  /* 写存档（与静态线 persistSave 一致：先盖 updatedAt 时间戳再落盘）；
   * 全部走 storage 封装，写后回读校验，写不进（隐私模式等）提示一次后照常玩 */
  const persist = useCallback(
    (next: PtSave) => {
      const stamped: PtSave = { ...next, updatedAt: new Date().toISOString() };
      const raw = JSON.stringify(stamped);
      safeSet(PT_SAVE_KEY, raw);
      if (!storeWarnRef.current && safeGet(PT_SAVE_KEY) !== raw) {
        storeWarnRef.current = true;
        setStoreWarn(true);
      }
      commitSave(stamped);
    },
    [commitSave],
  );

  /* 挂一个可被卸载清理的定时器 */
  const later = useCallback((fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const clearAdvanceTimer = useCallback((): void => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      timersRef.current = timersRef.current.filter((x) => x !== advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理全部待执行定时器（语音由浏览器随页面生命周期处理，与静态线一致不另作撤销） */
  useEffect(
    () => () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    },
    [],
  );

  /* —— 语音与音效（都做静默降级，不阻塞玩法） —— */

  const speak = useCallback((text: string) => {
    if (saveRef.current.muted || !text) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || !synth.speak) return;
      if (synth.cancel) synth.cancel(); // 打断上一段朗读
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "zh-CN";
      u.rate = 0.85; // 放慢一点，照顾低龄理解
      synth.speak(u);
    } catch {
      /* 无语音环境：静默降级，拼音照常显示 */
    }
  }, []);

  const beep = useCallback((kind: BeepKind) => {
    if (saveRef.current.muted) return;
    try {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      if (!audioRef.current) audioRef.current = new Ctor();
      const ac = audioRef.current;
      const [freq, dur, type] = BEEP_CONF[kind];
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = ac.currentTime;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + dur);
    } catch {
      /* 无音频环境：静默降级 */
    }
  }, []);

  /* —— 庆祝动效副作用 —— */

  const spawnConfetti = useCallback(() => {
    const bits: PtConfettiBit[] = [];
    for (let i = 0; i < 12; i += 1) {
      confettiIdRef.current += 1;
      bits.push({
        id: confettiIdRef.current,
        emoji: PT_CELEBRATION_EMOJIS[Math.floor(Math.random() * PT_CELEBRATION_EMOJIS.length)],
        left: `calc(50% + ${Math.round(Math.random() * 160 - 80)}px)`,
        dx: Math.round(Math.random() * 260 - 130),
        dy: Math.round(-120 - Math.random() * 160),
        delay: (Math.random() * 0.15).toFixed(2),
      });
    }
    setConfetti((prev) => [...prev, ...bits]);
    const ids = bits.map((b) => b.id);
    later(() => setConfetti((prev) => prev.filter((b) => !ids.includes(b.id))), CONFETTI_MS);
  }, [later]);

  const flashMissKey = useCallback(
    (letter: string) => {
      missKeyNRef.current += 1;
      const n = missKeyNRef.current;
      setMissKey({ letter, n });
      later(() => setMissKey((cur) => (cur && cur.n === n ? null : cur)), MISS_FLASH_MS);
    },
    [later],
  );

  /* —— 对局流转 —— */

  /* 庆祝结束后流转（与静态线 advanceRound 一致）：还有字就继续，打满一局进结算；
   * 本局收齐该档最后一张贴纸时再撒一把彩点（静态线 renderResult 的奖杯分支） */
  const advanceRound = useCallback(() => {
    const s = runRef.current;
    const qi = s.qi + 1;
    if (qi >= s.queue.length) {
      commitRun({ ...s, qi, running: false });
      setPhase("result");
      if (s.tier !== null && !s.tierWasComplete) {
        const tier = s.tier;
        if (isTierComplete(PT_WORDBANK[tier], (h) => hasStar(saveRef.current, tier, h))) spawnConfetti();
      }
      return;
    }
    commitRun({ ...s, qi, slotIdx: 0, wrongCount: 0, running: true });
    const next = s.queue[qi];
    if (next) speak(speakTextFor(next));
  }, [commitRun, spawnConfetti, speak]);

  const scheduleAdvance = useCallback(() => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      advanceTimerRef.current = null;
      advanceRound();
    }, ADVANCE_DELAY_MS);
    timersRef.current.push(id);
    advanceTimerRef.current = id;
  }, [advanceRound]);

  /* 单字完成（与静态线 completeWord 一致）：计星 → 写档 → 庆祝 → 停顿后自动进下一字 */
  const finishWord = useCallback(
    (s: PtRunState) => {
      const cur = s.queue[s.qi];
      if (!cur || s.tier === null) return;
      const stars = computeStars(s.wrongCount);
      const { save: nextSave, hadStarBefore } = applyWordResult(
        saveRef.current,
        s.tier,
        cur.h,
        stars,
        isComboTier(s.tier),
        s.bestCombo,
      );
      persist(nextSave);
      commitRun({
        ...s,
        running: false, // 庆祝间隙不判键，防止连按串字
        roundStars: [...s.roundStars, stars],
        newStickers: hadStarBefore ? s.newStickers : [...s.newStickers, cur],
      });
      cardAnimNRef.current += 1;
      setCardAnim({ kind: "win", n: cardAnimNRef.current });
      spawnConfetti();
      speak(PT_PRAISE[Math.floor(Math.random() * PT_PRAISE.length)]);
      scheduleAdvance();
    },
    [commitRun, persist, scheduleAdvance, spawnConfetti, speak],
  );

  /* 判键（与静态线 handleKey 一致；对局中的门槛由 run.running 把守） */
  const handleLetter = useCallback(
    (rawKey: string) => {
      const s = runRef.current;
      if (!s.running) return;
      const cur = s.queue[s.qi];
      if (!cur) return;
      const step = stepKey(cur, rawKey, keyStateOf(s));
      if (step.verdict === "ignored") return; // 非字母键直接忽略
      commitRun({ ...s, ...step.next });
      if (step.verdict === "hit") {
        beep("hit");
        if (step.finished) finishWord({ ...s, ...step.next });
        return;
      }
      // 按错：只累计 wrongCount、清连击；小绊脚石只写内存，完成字时随 persist 一次性落盘
      commitSave(bumpMiss(saveRef.current, s.tier, cur.h));
      cardAnimNRef.current += 1;
      setCardAnim({ kind: "shake", n: cardAnimNRef.current });
      flashMissKey(rawKey);
      beep("miss");
    },
    [beep, commitRun, commitSave, finishWord, flashMissKey],
  );

  /* 开一局（与静态线 startGame 一致）：取字 → 进对局页 → 自动朗读第一个字 */
  const startGame = useCallback(
    (tierId: PtTierId, fixedQueue?: PtEntry[]) => {
      const bank = PT_WORDBANK[tierId];
      if (!bank.length) return; // 空字库不开局（静态线同款护栏）
      clearAdvanceTimer();
      const current = saveRef.current;
      const queue = (
        fixedQueue && fixedQueue.length
          ? fixedQueue
          : pickQueue(bank, (h) => hasStar(current, tierId, h), PT_ROUND_SIZE)
      ).slice(0, PT_ROUND_SIZE);
      commitRun({
        tier: tierId,
        queue,
        qi: 0,
        slotIdx: 0,
        wrongCount: 0,
        combo: 0,
        bestCombo: 0,
        roundStars: [],
        newStickers: [],
        tierWasComplete: isTierComplete(bank, (h) => hasStar(current, tierId, h)),
        running: true,
      });
      setPhase("play");
      const first = queue[0];
      if (first) speak(speakTextFor(first));
    },
    [clearAdvanceTimer, commitRun, speak],
  );

  /* Esc / 回选档（与静态线 goMenu 一致）：对局零损失，直接放弃本局 */
  const goMenu = useCallback(() => {
    clearAdvanceTimer(); // 收紧点：撤销庆祝定时器，防止回选档后残留流转偷偷续局
    commitRun({ ...runRef.current, running: false });
    setPhase("menu");
  }, [clearAdvanceTimer, commitRun]);

  /* 结算页再来一局（与静态线 againBtn 一致：同档重开） */
  const again = useCallback(() => {
    const tier = runRef.current.tier;
    if (tier) startGame(tier);
  }, [startGame]);

  /* 错题特训开局（与静态线 trainBtn 一致：绊过的字按累计次数降序取 ≤8 个开短局） */
  const startTraining = useCallback(() => {
    startGame(
      reviewTier,
      pickMissQueue(PT_WORDBANK[reviewTier], (h) => missCount(saveRef.current, reviewTier, h), PT_ROUND_SIZE),
    );
  }, [reviewTier, startGame]);

  /* —— 屏幕切换与只读视图 —— */

  const openAlbum = useCallback((tierId?: PtTierId | null) => {
    setAlbumTier(tierId || runRef.current.tier || PT_TIERS[0].id);
    setPhase("album");
  }, []);

  const openReview = useCallback((tierId?: PtTierId | null) => {
    setReviewTier(tierId || runRef.current.tier || PT_TIERS[0].id);
    setPhase("review");
  }, []);

  /* 声音开关（与静态线 toggleMute 一致）：写档 + 打开时播报一句 */
  const toggleMute = useCallback(() => {
    const next: PtSave = { ...saveRef.current, muted: !saveRef.current.muted };
    persist(next);
    if (!next.muted) speak("声音打开啦");
  }, [persist, speak]);

  /* 点大字卡重听一遍（与静态线 hanziCard 点击一致：仅判键中可重听） */
  const replayCurrent = useCallback(() => {
    const s = runRef.current;
    const cur = s.queue[s.qi];
    if (cur && s.running) speak(speakTextFor(cur));
  }, [speak]);

  /* 点已收贴纸重听朗读（与静态线 albumGrid 委托一致） */
  const replayEntry = useCallback(
    (entry: PtEntry) => {
      speak(speakTextFor(entry));
    },
    [speak],
  );

  /* 物理键盘输入（与静态线 document keydown 一致）：Esc 回选档，字母统一转小写再判 */
  useEffect(() => {
    const onKeydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // 任意非选档页 Esc 都回选档（对局零损失，册/错题页同理）
        if (phaseRef.current !== "menu") goMenu();
        return;
      }
      // 大写键（CapsLock / 键盘印字习惯）统一转小写再判
      handleLetter(String(e.key || "").toLowerCase());
    };
    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, [goMenu, handleLetter]);

  return {
    phase,
    save,
    run,
    albumTier,
    reviewTier,
    storeWarn,
    cardAnim,
    missKey,
    confetti,
    startGame,
    again,
    goMenu,
    startTraining,
    openAlbum,
    openReview,
    setAlbumTier,
    setReviewTier,
    toggleMute,
    replayCurrent,
    replayEntry,
  };
}
