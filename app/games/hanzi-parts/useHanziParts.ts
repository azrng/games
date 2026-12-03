/*
 * 汉字拼字状态 Hook：关卡状态机 + 选件拼字时序（飞入动画延时结算 / 拼错抖动延时恢复 / 过关延时弹窗，
 * 定时器统一可清理）+ 存档持久化。
 * 存档键与静态线 src/hanzi-parts/script.js 完全一致（双线互通，裸键直存）：
 * - hanzi-parts-unlocked-level：已解锁到第几关，纯数字字符串（缺省 1，只增不减）
 * - hanzi-parts-stars-<关卡号>：各关历史最高星级，1-3 纯数字字符串（缺失 = 尚无记录，保留最大值）
 * 另复刻静态线 game-tip.js 注入的玩法提示条：键 app_game_hanzi-parts_howto_seen（'1' = 已关闭），
 * 走 @/lib/storage 的 getGameValue/setGameValue（buildGameKey 命名约定）。
 * 时序沿用静态线口径：选定两个部件后锁定 340ms 播放飞入动画再结算；拼错锁定 480ms 抖动后清空选择；
 * 全部拼中后保持锁定 650ms 再弹结算（弹窗弹出时才落盘星级并解锁下一关，星级保留历史最好成绩）。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getGameValue, safeGet, safeSet, setGameValue } from "@/lib/storage";
import { HANZI_PARTS_DATA } from "./data";
import {
  FLY_DURATION_MS,
  LEVEL_TOTAL,
  SHAKE_DURATION_MS,
  SLUG,
  WIN_MODAL_DELAY_MS,
  clampLevel,
  generateLevel,
  levelSeed,
  parseStars,
  parseUnlockedLevel,
  starRating,
  tryCombine,
  type HanziEntry,
} from "./logic";

const UNLOCK_KEY = "hanzi-parts-unlocked-level";
const STARS_KEY_PREFIX = "hanzi-parts-stars-";
/* 玩法提示条的存档字段：完整键 = app_game_hanzi-parts_howto_seen */
const TIP_FIELD = "howto_seen";
const TIP_SEEN_VALUE = "1";

/* 合成台提示文案（与静态线逐字一致） */
const MSG_IDLE = "点两个部件，拼出目标清单里的字";
const MSG_ONE_MORE = "再点一个部件试试";
const MSG_SELECTED = "看看能拼出什么字？";

export type BenchMode = "slots" | "result";

interface HanziPartsState {
  level: number;
  targets: HanziEntry[];
  /* 与 targets 同长：对应目标被拼出后点亮目标卡 */
  foundFlags: boolean[];
  pool: string[];
  /* 与 pool 同长：拼中目标后对应两张部件卡禁用 */
  used: boolean[];
  /* 已选部件卡下标（0..2 个）；选定第二张后进入锁定，飞行动画结束才结算 */
  selected: number[];
  foundCount: number;
  mistakes: number;
  /* 飞行动画 / 抖动恢复 / 过关结算等待期间锁定点击 */
  locked: boolean;
  /* 合成台内容：slots 槽位视图（占位或已选部件），result 拼中结果字卡 */
  benchMode: BenchMode;
  /* 槽位视图当前展示的部件（0-2 个；与 selected 解耦，选第二张时不刷新，对齐静态线） */
  benchParts: string[];
  benchResult: HanziEntry | null;
  /* 拼错时合成台红色错误态（提示文案同步变红） */
  benchError: boolean;
  /* 拼错时正在抖动的部件卡下标（480ms 后清空） */
  shakeIndexes: number[];
  benchMessage: string;
  showWin: boolean;
  /* 过关结算保存后的星级（可能与本局星级不同：保留历史最好成绩），用于「N 星」无障碍标签 */
  savedStars: number;
}

/* 由关卡号生成一局全新状态（与静态线 startLevel 语义一致：同种子同关卡，进度清零、双弹窗关闭） */
function createLevelState(level: number): HanziPartsState {
  const safe = clampLevel(level);
  const generated = generateLevel(HANZI_PARTS_DATA, safe, levelSeed(safe));
  return {
    level: safe,
    targets: generated.targets,
    foundFlags: new Array<boolean>(generated.targets.length).fill(false),
    pool: generated.pool,
    used: new Array<boolean>(generated.pool.length).fill(false),
    selected: [],
    foundCount: 0,
    mistakes: 0,
    locked: false,
    benchMode: "slots",
    benchParts: [],
    benchResult: null,
    benchError: false,
    shakeIndexes: [],
    benchMessage: MSG_IDLE,
    showWin: false,
    savedStars: 0,
  };
}

/* 进入游戏：直接落到最新解锁的关卡（与静态线启动逻辑一致） */
function createInitialState(): HanziPartsState {
  return createLevelState(Math.min(parseUnlockedLevel(safeGet(UNLOCK_KEY)), LEVEL_TOTAL));
}

function loadUnlockedLevel(): number {
  return parseUnlockedLevel(safeGet(UNLOCK_KEY));
}

/* 解锁只增不减 */
function saveUnlockedLevel(level: number): void {
  if (level > loadUnlockedLevel()) {
    safeSet(UNLOCK_KEY, String(level));
  }
}

function loadStars(level: number): number {
  return parseStars(safeGet(STARS_KEY_PREFIX + level));
}

/* 星级保留历史最好成绩，返回写入后的值（与静态线 saveStars 一致：始终回写） */
function saveStars(level: number, stars: number): number {
  const next = Math.max(loadStars(level), stars);
  safeSet(STARS_KEY_PREFIX + level, String(next));
  return next;
}

/* 选择中合成台文案：1 个已选提示再点一个，其余（含清空）提示看结果（与静态线 refreshBenchSelection 一致） */
function refreshBenchMessage(selectedCount: number): string {
  return selectedCount === 1 ? MSG_ONE_MORE : MSG_SELECTED;
}

export function useHanziParts() {
  const [state, setState] = useState<HanziPartsState>(createInitialState);
  /* 玩法提示条：首次进入（无关闭记录）展示，关闭一次后不再出现，「?」可重新展开 */
  const [tipVisible, setTipVisible] = useState(
    () => getGameValue(SLUG, TIP_FIELD, "") !== TIP_SEEN_VALUE,
  );
  /* 关卡选择弹窗：打开瞬间快照解锁进度与各关星级（与静态线 renderLevelPicker 打开时读取一致） */
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerUnlocked, setPickerUnlocked] = useState(1);
  const [pickerStars, setPickerStars] = useState<number[]>([]);

  /* ref 保存最新状态，供定时器回调读取（避免过时闭包） */
  const stateRef = useRef(state);
  stateRef.current = state;
  /* 飞入动画延时结算 / 拼错抖动恢复 / 过关弹窗三个定时器槽（三者互斥推进，与静态线时序一致） */
  const resolveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const winTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (resolveTimerRef.current !== null) {
      clearTimeout(resolveTimerRef.current);
      resolveTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    if (winTimerRef.current !== null) {
      clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
  }, []);

  /* 卸载时清理未触发的时序，避免定时器泄漏后越权 setState */
  useEffect(() => clearTimers, [clearTimers]);

  const commit = useCallback((next: HanziPartsState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  /* 进入某一关：重建状态并关闭双弹窗；同时取消未决的结算/恢复定时器 */
  const startLevel = useCallback(
    (level: number) => {
      clearTimers();
      const next = createLevelState(level);
      stateRef.current = next;
      setState(next);
      setPickerOpen(false);
    },
    [clearTimers],
  );

  /* 拼中结算：点亮目标、禁用两张部件卡、合成台展示结果字；全部拼中则保持锁定并延时弹结算 */
  const handleCombineSuccess = useCallback(
    (current: HanziPartsState, entry: HanziEntry, firstIndex: number, secondIndex: number) => {
      const used = current.used.slice();
      used[firstIndex] = true;
      used[secondIndex] = true;
      /* tryCombine 返回的是目标数组原条目，可直接按引用比对点亮对应目标卡 */
      const foundFlags = current.foundFlags.slice();
      for (let index = 0; index < current.targets.length; index += 1) {
        if (current.targets[index] === entry) foundFlags[index] = true;
      }
      const foundCount = current.foundCount + 1;
      const complete = foundCount === current.targets.length;
      commit({
        ...current,
        used,
        foundFlags,
        selected: [],
        foundCount,
        benchMode: "result",
        benchResult: entry,
        benchError: false,
        shakeIndexes: [],
        benchMessage: `拼出了「${entry.char}」，真棒！`,
        locked: complete,
      });
      if (complete) {
        /* 与静态线一致：弹窗弹出时才落盘星级并解锁下一关 */
        winTimerRef.current = setTimeout(() => {
          winTimerRef.current = null;
          const won = stateRef.current;
          const saved = saveStars(won.level, starRating(won.mistakes));
          saveUnlockedLevel(won.level + 1);
          commit({ ...won, showWin: true, savedStars: saved });
        }, WIN_MODAL_DELAY_MS);
      }
    },
    [commit],
  );

  /* 拼错结算：计一次失误、两张部件卡抖动、合成台红色错误态；480ms 后清空选择回到待机 */
  const handleCombineMiss = useCallback(
    (current: HanziPartsState, firstPart: string, secondPart: string, firstIndex: number, secondIndex: number) => {
      /* 命中题库但不是本关目标时给出更具体的提示，星级扣减规则不变 */
      const bankHit = tryCombine(HANZI_PARTS_DATA, firstPart, secondPart);
      commit({
        ...current,
        mistakes: current.mistakes + 1,
        shakeIndexes: [firstIndex, secondIndex],
        benchError: true,
        benchMessage: bankHit
          ? `「${bankHit.char}」拼得出来，但不是本关目标，看看清单再试！`
          : "这两个部件拼不出字，换一对试试！",
      });
      shakeTimerRef.current = setTimeout(() => {
        shakeTimerRef.current = null;
        const before = stateRef.current;
        commit({
          ...before,
          selected: [],
          shakeIndexes: [],
          benchMode: "slots",
          benchParts: [],
          benchError: false,
          benchMessage: MSG_IDLE,
          locked: false,
        });
      }, SHAKE_DURATION_MS);
    },
    [commit],
  );

  /*
   * 点选部件主流程：锁定中 / 已用掉 / 越界一律忽略；
   * 再次点击已选中卡表示取消选择；选定第二张后锁定 340ms（飞入动画）再结算。
   */
  const tapPart = useCallback(
    (index: number) => {
      const current = stateRef.current;
      if (current.locked) return;
      /* 坏输入兜底：静态线靠事件绑定保证下标合法，React 线在此显式校验 */
      if (!Number.isInteger(index) || index < 0 || index >= current.pool.length) return;
      if (current.used[index]) return;

      const position = current.selected.indexOf(index);
      if (position >= 0) {
        /* 取消选择：刷新合成台槽位与提示文案（与静态线 refreshBenchSelection 一致） */
        const selected = current.selected.filter((value) => value !== index);
        commit({
          ...current,
          selected,
          benchMode: "slots",
          benchParts: selected.map((value) => current.pool[value]),
          benchError: false,
          benchMessage: refreshBenchMessage(selected.length),
        });
        return;
      }
      if (current.selected.length >= 2) return;

      if (current.selected.length < 1) {
        /* 选第一张：展示单芯片槽位并提示再点一个 */
        const selected = [...current.selected, index];
        commit({
          ...current,
          selected,
          benchMode: "slots",
          benchParts: selected.map((value) => current.pool[value]),
          benchError: false,
          benchMessage: refreshBenchMessage(selected.length),
        });
        return;
      }

      /* 选第二张：锁定等待飞入动画结束再结算（槽位视图不刷新，与静态线一致） */
      const selected = [...current.selected, index];
      commit({ ...current, selected, locked: true });
      if (resolveTimerRef.current !== null) clearTimeout(resolveTimerRef.current);
      resolveTimerRef.current = setTimeout(() => {
        resolveTimerRef.current = null;
        const resolving = stateRef.current;
        const [firstIndex, secondIndex] = selected;
        const firstPart = resolving.pool[firstIndex];
        const secondPart = resolving.pool[secondIndex];
        const hit = tryCombine(resolving.targets, firstPart, secondPart);
        if (hit) {
          handleCombineSuccess(resolving, hit, firstIndex, secondIndex);
        } else {
          handleCombineMiss(resolving, firstPart, secondPart, firstIndex, secondIndex);
        }
      }, FLY_DURATION_MS);
    },
    [commit, handleCombineSuccess, handleCombineMiss],
  );

  const restart = useCallback(() => {
    startLevel(stateRef.current.level);
  }, [startLevel]);

  const nextLevel = useCallback(() => {
    startLevel(stateRef.current.level + 1);
  }, [startLevel]);

  /* 打开关卡选择：快照最新解锁进度与各关星级 */
  const openLevels = useCallback(() => {
    const unlocked = loadUnlockedLevel();
    const stars: number[] = [];
    for (let level = 1; level <= LEVEL_TOTAL; level += 1) {
      stars.push(loadStars(level));
    }
    setPickerUnlocked(unlocked);
    setPickerStars(stars);
    setPickerOpen(true);
  }, []);

  const closeLevels = useCallback(() => {
    setPickerOpen(false);
  }, []);

  const selectLevel = useCallback(
    (level: number) => {
      startLevel(level);
    },
    [startLevel],
  );

  /* 玩法提示条：关闭一次记入存档，之后不再自动出现 */
  const dismissTip = useCallback(() => {
    setGameValue(SLUG, TIP_FIELD, TIP_SEEN_VALUE);
    setTipVisible(false);
  }, []);

  /* 「?」按钮重新展开提示条（不清除已关闭记录，与静态线 game-tip.js 一致） */
  const reopenTip = useCallback(() => {
    setTipVisible(true);
  }, []);

  return {
    state,
    tipVisible,
    pickerOpen,
    pickerUnlocked,
    pickerStars,
    tapPart,
    restart,
    nextLevel,
    openLevels,
    closeLevels,
    selectLevel,
    dismissTip,
    reopenTip,
  };
}
