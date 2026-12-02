import { createBrowserRouter, Navigate } from "react-router-dom";
import LobbyPage from "@/pages/LobbyPage";
import PlayPage from "@/pages/play/PlayPage";

/* basename 取构建 base（GitHub Pages 项目子路径 /games/），本地与线上路径一致 */
export const router = createBrowserRouter(
  [
    { path: "/", element: <LobbyPage /> },
    { path: "/play/:slug", element: <PlayPage /> },
    { path: "*", element: <Navigate to="/" replace /> },
  ],
  { basename: import.meta.env.BASE_URL },
);
