/*
 * 游戏页共用外壳：左上角固定返回按钮（行为对齐静态线 game-back.js：优先历史回退，
 * 无历史时兜底回大厅）+ 文档标题随游戏切换，卸载时恢复。
 */
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL;
const LOBBY_TITLE = "游戏平台";

export function GameShell({ title, children }: { title: string; children: React.ReactNode }) {
  const navigate = useNavigate();

  useEffect(() => {
    document.title = title;
    return () => {
      document.title = LOBBY_TITLE;
    };
  }, [title]);

  /* React 线游戏页均由大厅路由进入，历史回退即回大厅；直达链接时兜底跳大厅首页 */
  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else window.location.href = `${BASE_URL}`;
  };

  return (
    <div className="relative min-h-[100dvh]">
      <button
        type="button"
        onClick={goBack}
        aria-label="返回大厅"
        className="fixed top-4 left-4 z-50 flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-card/85 text-foreground shadow-card-soft backdrop-blur transition-[transform,border-color,box-shadow] duration-(--app-transition) hover:-translate-y-0.5 hover:border-border-strong hover:shadow-card"
      >
        <ArrowLeft className="size-5" />
      </button>
      {children}
    </div>
  );
}
