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
import MinesweeperPage from "@/games/minesweeper/MinesweeperPage";
import NonogramPage from "@/games/nonogram/NonogramPage";
import PatternQuestPage from "@/games/pattern-quest/PatternQuestPage";
import CodeRobotPage from "@/games/code-robot/CodeRobotPage";
import SlidingPuzzlePage from "@/games/sliding-puzzle/SlidingPuzzlePage";
import MathHeroPage from "@/games/math-hero/MathHeroPage";
import TetrisPage from "@/games/tetris/TetrisPage";
import BreakoutPage from "@/games/breakout/BreakoutPage";
import MazePage from "@/games/maze/MazePage";
import ZhPoemPage from "@/games/zh-poem/ZhPoemPage";
import ShoppingCashierPage from "@/games/shopping-cashier/ShoppingCashierPage";
import PipesPage from "@/games/pipes/PipesPage";
import SokobanPage from "@/games/sokoban/SokobanPage";
import PinyinTypingPage from "@/games/pinyin-typing/PinyinTypingPage";
import TypingCannonPage from "@/games/typing-cannon/TypingCannonPage";
import TangramPage from "@/games/tangram/TangramPage";
import GomokuPage from "@/games/gomoku-advanced/GomokuPage";
import AnimalFlipChessPage from "@/games/animal-flip-chess/AnimalFlipChessPage";
import HiddenCatsPage from "@/games/hidden-cats/HiddenCatsPage";
import FlappyBirdPage from "@/games/flappy-bird/FlappyBirdPage";
import PlaneBattlePage from "@/games/plane-battle/PlaneBattlePage";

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
  minesweeper: MinesweeperPage,
  nonogram: NonogramPage,
  "pattern-quest": PatternQuestPage,
  "code-robot": CodeRobotPage,
  "sliding-puzzle": SlidingPuzzlePage,
  "math-hero": MathHeroPage,
  tetris: TetrisPage,
  breakout: BreakoutPage,
  maze: MazePage,
  "zh-poem": ZhPoemPage,
  "shopping-cashier": ShoppingCashierPage,
  pipes: PipesPage,
  sokoban: SokobanPage,
  "pinyin-typing": PinyinTypingPage,
  "typing-cannon": TypingCannonPage,
  tangram: TangramPage,
  "gomoku-advanced": GomokuPage,
  "animal-flip-chess": AnimalFlipChessPage,
  "hidden-cats": HiddenCatsPage,
  "flappy-bird": FlappyBirdPage,
  "plane-battle": PlaneBattlePage,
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
