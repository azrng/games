/*
 * 游戏页路由分发：已转换游戏按注册表挂载 React 页面；
 * 未转换 slug 兜底重定向到原静态页（正常入口由大厅直跳静态页，此路径仅兜底）。
 */
import { useEffect } from "react";
import type { ComponentType } from "react";
import { Navigate, useParams } from "react-router-dom";
import { getCatalog } from "@/lib/catalog";
import Game2048Page from "@/games/game2048/Game2048Page";
import SnakeGamePage from "@/games/snake/SnakeGamePage";
import ColorChallengePage from "@/games/color-challenge/ColorChallengePage";
import IdiomGuessPage from "@/games/idiom-guess/IdiomGuessPage";
import LightsOutPage from "@/games/lights-out/LightsOutPage";
import Math24Page from "@/games/math-24/Math24Page";
import MemoryMatchPage from "@/games/memory-match/MemoryMatchPage";
import MiniSudokuPage from "@/games/mini-sudoku/MiniSudokuPage";
import ClockLearningPage from "@/games/clock-learning/ClockLearningPage";
import HanziPartsPage from "@/games/hanzi-parts/HanziPartsPage";
import WaterPourPage from "@/games/water-pour/WaterPourPage";
import BalanceScalePage from "@/games/balance-scale/BalanceScalePage";
import YibihuaPage from "@/games/yibihua/YibihuaPage";

/* 每转换一款游戏在此登记 slug → 页面组件 */
const GAME_PAGES: Record<string, ComponentType> = {
  "2048": Game2048Page,
  snake: SnakeGamePage,
  "color-challenge": ColorChallengePage,
  "idiom-guess": IdiomGuessPage,
  "lights-out": LightsOutPage,
  "math-24": Math24Page,
  "memory-match": MemoryMatchPage,
  "mini-sudoku": MiniSudokuPage,
  "clock-learning": ClockLearningPage,
  "hanzi-parts": HanziPartsPage,
  "water-pour": WaterPourPage,
  "balance-scale": BalanceScalePage,
  yibihua: YibihuaPage,
};

const BASE_URL = import.meta.env.BASE_URL;

export default function PlayPage() {
  const { slug } = useParams<{ slug: string }>();

  const RegisteredPage = slug ? GAME_PAGES[slug] : undefined;
  const game = RegisteredPage ? undefined : getCatalog().find((entry) => entry.slug === slug);
  const isMobile = typeof window !== "undefined" && window.innerWidth <= 640;
  const staticPath = game ? (isMobile && game.mobilePath ? game.mobilePath : game.path) : null;

  useEffect(() => {
    if (staticPath) window.location.replace(`${BASE_URL}${staticPath}`);
  }, [staticPath]);

  if (RegisteredPage) return <RegisteredPage />;
  /* 目录里也不存在该 slug：回大厅 */
  if (!game) return <Navigate to="/" replace />;
  return null;
}
