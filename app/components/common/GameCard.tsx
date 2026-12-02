/*
 * 游戏卡片：banner 渐变 + emoji、标题、描述、分类标签，视觉对齐静态线。
 * 已转换游戏走 React 路由，未转换游戏整页跳转静态页（含移动端 mobilePath 特例）。
 */
import { Link } from "react-router-dom";
import { cn } from "cn";
import { CONVERTED_GAMES, type GameEntry } from "@/lib/catalog";

const BASE_URL = import.meta.env.BASE_URL;

interface GameCardProps {
  game: GameEntry;
}

export function GameCard({ game }: GameCardProps) {
  const converted = CONVERTED_GAMES.has(game.slug);
  const isMobile = window.innerWidth <= 640;
  const staticPath = isMobile && game.mobilePath ? game.mobilePath : game.path;

  const cardClassName = cn(
    "flex flex-col overflow-hidden rounded-md border border-border/90 bg-card shadow-card-soft no-underline text-inherit",
    "transition-[transform,border-color,box-shadow] duration-(--app-transition)",
    "hover:-translate-y-0.5 hover:border-border-strong hover:shadow-card active:translate-y-0",
  );

  const content = (
    <>
      <div
        className="flex h-[92px] items-center justify-center overflow-hidden text-[40px] leading-none max-[640px]:h-20 max-[640px]:text-4xl"
        style={game.banner ? { background: game.banner } : undefined}
      >
        {game.icon}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="m-0 text-[15px] leading-snug font-bold">{game.title}</p>
        <p className="m-0 flex-1 text-xs leading-normal text-muted-foreground">{game.desc}</p>
        <span
          className="self-start rounded-xs px-2 py-0.5 text-[11px] font-semibold tracking-wide max-[640px]:hidden"
          style={game.tagBg ? { background: game.tagBg, color: game.tagColor ?? undefined } : undefined}
        >
          {game.tag}
        </span>
      </div>
    </>
  );

  if (converted) {
    return (
      <Link to={`/play/${game.slug}`} className={cardClassName} role="listitem">
        {content}
      </Link>
    );
  }

  return (
    <a href={`${BASE_URL}${staticPath}`} className={cardClassName} role="listitem" data-slug={game.slug}>
      {content}
    </a>
  );
}
