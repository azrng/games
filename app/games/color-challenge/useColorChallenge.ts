/*
 * 色觉挑战状态 Hook：回合状态机 + 存活计时 + 纪录持久化。
 * 存档键与静态线完全一致（裸键、十进制字符串，双线互通）：
 *   color-challenge-high-score、color-challenge-best-rounds；结束时取 max 落盘，重开时重读。
 * 节奏口径同静态线：答对立即加分进位并高亮色块，140ms 后生成下一轮；
 * 答错立即锁定输入，180ms 后弹出结算弹窗。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { safeGet, safeSet } from "@/lib/storage";
import { createRound, mergeRecords, parseRecordValue, roundsSurvived, type Round, type RoundResult } from "./logic";

export type Phase = "playing" | "over";

const HIGH_SCORE_KEY = "color-challenge-high-score";
const BEST_ROUNDS_KEY = "color-challenge-best-rounds";
const ADVANCE_MS = 140;
const MODAL_DELAY_MS = 180;

interface GameState {
  phase: Phase;
  round: number;
  score: number;
  elapsedSeconds: number;
  /* 是否接受点块输入（过渡与结算期间锁定，口径同静态线 acceptingInput） */
  acceptingInput: boolean;
  /* 刚答对的色块下标（高亮至下一轮渲染，null 表示无） */
  correctIndex: number | null;
  /* 结算弹窗是否已展示（答错后延迟 180ms） */
  modalVisible: boolean;
  highScore: number;
  bestRounds: number;
  /* 当前轮渲染数据 */
  current: Round;
  /* 轮次序号：每次换轮递增，供页面作为色块 key 强制整批重挂（对齐静态线每轮重建节点、无背景过渡残影） */
  roundSerial: number;
  /* 结算弹窗数据（phase=over 时有效） */
  result: RoundResult | null;
}

function readRecords(): { highScore: number; bestRounds: number } {
  return {
    highScore: parseRecordValue(safeGet(HIGH_SCORE_KEY)),
    bestRounds: parseRecordValue(safeGet(BEST_ROUNDS_KEY)),
  };
}

function createInitialState(): GameState {
  const records = readRecords();
  return {
    phase: "playing",
    round: 1,
    score: 0,
    elapsedSeconds: 0,
    acceptingInput: true,
    correctIndex: null,
    modalVisible: false,
    highScore: records.highScore,
    bestRounds: records.bestRounds,
    current: createRound(1),
    roundSerial: 1,
    result: null,
  };
}

export function useColorChallenge() {
  const [state, setState] = useState<GameState>(createInitialState);
  /* ref 保存最新状态，供定时器与事件回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  const startedAtRef = useRef(0);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setPartial = useCallback((partial: Partial<GameState>) => {
    const next = { ...stateRef.current, ...partial };
    stateRef.current = next;
    setState(next);
  }, []);

  /* 卸载时清理进行中的过渡定时器 */
  useEffect(() => {
    return () => {
      if (advanceTimerRef.current !== null) clearTimeout(advanceTimerRef.current);
      if (modalTimerRef.current !== null) clearTimeout(modalTimerRef.current);
    };
  }, []);

  /* 存活计时：进入 playing（挂载 / 重开）时重置起点，每秒刷新；over 后随 effect 清理停止 */
  useEffect(() => {
    if (state.phase !== "playing") return;
    startedAtRef.current = Date.now();
    const timerId = setInterval(() => {
      setPartial({ elapsedSeconds: Math.floor((Date.now() - startedAtRef.current) / 1000) });
    }, 1000);
    return () => clearInterval(timerId);
  }, [state.phase, setPartial]);

  const startGame = useCallback(() => {
    /* 丢弃进行中的过渡 / 弹窗定时器，立即开新局（口径同静态线 startGame） */
    if (advanceTimerRef.current !== null) {
      clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    if (modalTimerRef.current !== null) {
      clearTimeout(modalTimerRef.current);
      modalTimerRef.current = null;
    }
    const records = readRecords();
    const next: GameState = {
      phase: "playing",
      round: 1,
      score: 0,
      elapsedSeconds: 0,
      acceptingInput: true,
      correctIndex: null,
      modalVisible: false,
      highScore: records.highScore,
      bestRounds: records.bestRounds,
      current: createRound(1),
      roundSerial: stateRef.current.roundSerial + 1,
      result: null,
    };
    stateRef.current = next;
    setState(next);
  }, []);

  const endGame = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "playing") return;
    const result: RoundResult = { score: current.score, rounds: roundsSurvived(current.round) };
    const merged = mergeRecords({ highScore: current.highScore, bestRounds: current.bestRounds }, result);
    safeSet(HIGH_SCORE_KEY, String(merged.highScore));
    safeSet(BEST_ROUNDS_KEY, String(merged.bestRounds));
    setPartial({
      phase: "over",
      acceptingInput: false,
      modalVisible: false,
      highScore: merged.highScore,
      bestRounds: merged.bestRounds,
      result,
    });
    modalTimerRef.current = setTimeout(() => {
      modalTimerRef.current = null;
      setPartial({ modalVisible: true });
    }, MODAL_DELAY_MS);
  }, [setPartial]);

  const handleTileClick = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.phase !== "playing" || !current.acceptingInput) return;

      if (index !== current.current.answerIndex) {
        endGame();
        return;
      }

      /* 答对：立即加分进位并高亮，140ms 后按新轮次生成下一轮（口径同静态线 advanceRound） */
      setPartial({
        acceptingInput: false,
        correctIndex: index,
        score: current.score + 1,
        round: current.round + 1,
      });
      if (advanceTimerRef.current !== null) clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = setTimeout(() => {
        advanceTimerRef.current = null;
        setPartial({
          current: createRound(stateRef.current.round),
          acceptingInput: true,
          correctIndex: null,
          roundSerial: stateRef.current.roundSerial + 1,
        });
      }, ADVANCE_MS);
    },
    [endGame, setPartial],
  );

  return { state, handleTileClick, startGame };
}
