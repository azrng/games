/*
 * 成语猜猜 状态 Hook：回合状态机 + 统计存档持久化 + 输入处理。
 * 存档键与静态线完全一致：裸键 idiom-stats，值格式 { version, last, best, total }（双线互通），
 * 读写一律走 @/lib/storage 的 safeGetJSON/safeSetJSON；
 * 静态线不持久化进行中的回合（刷新即开新局），此处同样只持久化统计。
 * 结算前重新读取存档再计算（对齐静态线 finish 内 readStats 的口径），保证两线互写不丢数据。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGetJSON, safeSetJSON } from "@/lib/storage";
import {
  type Feedback,
  type GuessAttempt,
  type IdiomEntry,
  type IdiomStats,
  HINTS_PER_ROUND,
  MAX_ATTEMPTS,
  STATS_KEY,
  applyRoundResult,
  buildCharPinyin,
  getBank,
  judge,
  normalizeInput,
  normalizeStats,
  pickAnswer,
  pinyinOfGuess,
  revealHint,
} from "./logic";
import { IDIOM_BANK } from "./data";

/* 题库只在模块加载时校验构建一次（与静态线启动时 getBank/buildCharPinyin 一致） */
const BANK: IdiomEntry[] = getBank(IDIOM_BANK);
const CHAR_PINYIN: Map<string, string> = buildCharPinyin(BANK);

/* 单回合状态：答案、已提交猜测、剩余提示、已揭示位置、结束与胜负标记 */
interface RoundState {
  answer: IdiomEntry;
  attempts: GuessAttempt[];
  hintsLeft: number;
  hintSet: number[];
  finished: boolean;
  won: boolean;
}

function createRound(): RoundState {
  return {
    answer: pickAnswer(BANK),
    attempts: [],
    hintsLeft: HINTS_PER_ROUND,
    hintSet: [],
    finished: false,
    won: false,
  };
}

function loadStats(): IdiomStats {
  return normalizeStats(safeGetJSON<unknown>(STATS_KEY));
}

export function useIdiomGuess() {
  const [stats, setStats] = useState<IdiomStats>(loadStats);
  const [round, setRound] = useState<RoundState>(createRound);
  const [input, setInput] = useState("");
  const [shaking, setShaking] = useState(false);

  /* ref 保存最新状态，供回调与定时器读取（防过时闭包，与 game2048 模板一致） */
  const roundRef = useRef(round);
  roundRef.current = round;
  const inputRef = useRef(input);
  inputRef.current = input;
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const finishRound = useCallback((won: boolean) => {
    /* 与静态线 finish 一致：结算前重新读档，避免多开页面/双线互写时丢连胜 */
    const next = applyRoundResult(normalizeStats(safeGetJSON<unknown>(STATS_KEY)), won);
    setStats(next);
    /* 写入字段与顺序对齐静态线 writeStats：JSON.stringify({ version, last, best, total }) */
    safeSetJSON(STATS_KEY, { version: next.version, last: next.last, best: next.best, total: next.total });
  }, []);

  /** 提交一次猜测：清洗 → 判定 → 写行 → 结算（与静态线 submitGuess 一致） */
  const submitGuess = useCallback(() => {
    const current = roundRef.current;
    if (current.finished) return;
    const normalized = normalizeInput(inputRef.current);
    if (!normalized.ok) {
      /* 输入无效：输入框抖动提示，320ms 后复位（对齐静态线 is-shake） */
      if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
      setShaking(true);
      shakeTimerRef.current = setTimeout(() => {
        shakeTimerRef.current = null;
        setShaking(false);
      }, 320);
      return;
    }
    const feedback: Feedback = judge(normalized.chars, current.answer.w);
    const attempts: GuessAttempt[] = [...current.attempts, { guess: normalized.chars, feedback }];
    const won = feedback.every((tone) => tone === "green");
    const finished = won || attempts.length >= MAX_ATTEMPTS;
    const next: RoundState = { ...current, attempts, finished, won };
    roundRef.current = next;
    setRound(next);
    setInput("");
    if (finished) finishRound(won);
  }, [finishRound]);

  /** 使用一次提示：随机揭示一个未确定字（与静态线 useHint 一致；改名避开 React use* 约定） */
  const takeHint = useCallback(() => {
    const current = roundRef.current;
    if (current.finished || current.hintsLeft <= 0) return;
    /* 以全部历史行中已确定全绿的位置为准，避免重复揭示 */
    const greens: Feedback = [];
    for (let i = 0; i < 4; i += 1) {
      greens.push(current.attempts.some((attempt) => attempt.feedback[i] === "green") ? "green" : "gray");
    }
    const index = revealHint(greens, new Set<number>(current.hintSet));
    if (index === -1) return;
    const next: RoundState = { ...current, hintSet: [...current.hintSet, index], hintsLeft: current.hintsLeft - 1 };
    roundRef.current = next;
    setRound(next);
  }, []);

  /** 看答案：主动认输并结束本局（连胜清零，与静态线 forfeit 一致） */
  const forfeit = useCallback(() => {
    const current = roundRef.current;
    if (current.finished) return;
    const next: RoundState = { ...current, finished: true, won: false };
    roundRef.current = next;
    setRound(next);
    finishRound(false);
  }, [finishRound]);

  /** 开下一局：重抽答案并清空回合状态（与静态线 newRound 一致） */
  const nextRound = useCallback(() => {
    const next = createRound();
    roundRef.current = next;
    setRound(next);
    setInput("");
  }, []);

  /** 猜测行整行拼音（未知字用 ? 占位） */
  const pinyinFor = useCallback((guess: string[]) => pinyinOfGuess(guess, CHAR_PINYIN), []);

  return { stats, round, input, shaking, setInput, submitGuess, takeHint, forfeit, nextRound, pinyinFor };
}
