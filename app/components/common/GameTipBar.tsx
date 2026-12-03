import { useState } from "react";
import { getGameValue, setGameValue } from "@/lib/storage";

/*
 * 首次进入玩法提示（React 版共享组件，语义与静态线 src/js/game-tip.js 对齐）：
 *   - 首次进入（无关闭记录）在调用方提示区展示玩法提示条；
 *   - 点「知道了」记入 localStorage（键 app_game_<slug>_howto_seen，
 *     与静态线 game-tip.js / store.js 的 buildGameKey 命名约定一致），之后不再自动展示；
 *   - 右上角「?」按钮（gameTipHelpClass）随时可重新展开提示条，错过首次提示也能找回。
 * 用法：
 *   const tip = useGameTip("nonogram");
 *   {tip.tipVisible && <GameTipBar text="……" onDismiss={tip.dismissTip} />}
 *   <button type="button" className={gameTipHelpClass} aria-label="查看玩法说明" onClick={tip.showTip}>?</button>
 */

/* 「?」帮助按钮样式常量（视觉对齐静态线 .game-tip-help，供各游戏页头行尾复用） */
export const gameTipHelpClass =
  "flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#e8a33d] bg-[#fff7e6] text-lg font-extrabold leading-none text-[#b07a1e] transition-transform duration-150 active:scale-[0.92]";

interface GameTipBarProps {
  text: string;
  onDismiss: () => void;
}

/* 提示条本体（视觉对齐静态线 .game-first-tip；插入位置由调用方决定，一般放页头之后） */
export function GameTipBar({ text, onDismiss }: GameTipBarProps) {
  return (
    <section
      role="note"
      aria-label="玩法说明"
      className="animate-[gameTipFadeIn_240ms_ease] mb-3.5 flex items-center gap-3 rounded-[14px] border-2 border-dashed border-[#e8a33d] bg-[#fff7e6] px-3.5 py-3"
    >
      <p className="m-0 flex-1 text-[13.5px] leading-[1.7] font-semibold text-[#6b4e16]">{text}</p>
      <button
        type="button"
        onClick={onDismiss}
        className="min-h-11 shrink-0 cursor-pointer rounded-full bg-[#e8a33d] px-4 text-sm font-extrabold text-[#5c4300] transition-transform duration-[120ms] active:scale-[0.95]"
      >
        知道了
      </button>
    </section>
  );
}

/* 提示可见性 hook：同键读写 app_game_<slug>_howto_seen（'1' = 已关闭） */
export function useGameTip(slug: string) {
  const [tipVisible, setTipVisible] = useState(() => getGameValue(slug, "howto_seen", "") !== "1");

  const dismissTip = () => {
    setTipVisible(false);
    setGameValue(slug, "howto_seen", "1");
  };

  const showTip = () => setTipVisible(true);

  return { tipVisible, dismissTip, showTip };
}
