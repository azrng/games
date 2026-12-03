/*
 * 拼音打字乐园（React 线重写）：玩法与视觉逐值对齐静态线 src/pinyin-typing/。
 * 「贴纸绘本」玩具风（奶油纸底 + 糖果三色 + 粗描边贴纸卡片 + 硬阴影）为该游戏自身视觉
 * （design-system.yaml 允许的游戏内容配色，允许硬编码）；静态版整份专属样式收敛进页内
 * <style>（视觉 token 挂在 .pt-root 上，不污染全局），五屏样式与 keyframes 全量搬运。
 * 五屏：选档 / 对局 / 结算 / 贴纸册 / 小绊脚石；物理键盘打字 + 屏幕键位高亮；
 * 零失败设计：没有任何失败/终止分支，按错只累计 wrongCount 影响星级与动画。
 */
import type { CSSProperties } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { usePinyinTyping } from "./usePinyinTyping";
import {
  type PtEntry,
  type PtTier,
  PT_KB_ROWS,
  PT_ROUND_SIZE,
  PT_TIERS,
  bestStars,
  cardInfoText,
  hasStar,
  isComboTier,
  isPerfectRound,
  isTierComplete,
  missCount,
  pickMissQueue,
  reviewPinyinText,
  tierStats,
  totalStars,
} from "./logic";
import { PT_WORDBANK } from "./wordbankData";

/*
 * 静态线 style.css 的整份重写（仅本游戏使用）：
 * 与静态线的差异只有三处——:root 视觉 token 改挂在 .pt-root、body 底色纹理并入 .pt-root、
 * 去掉全局 reset 与 .hidden（React 线条件渲染替代隐藏）；其余规则逐值一致。
 * .pt-chip 由静态线的 span 改为真实 button，补 font-family: inherit 保持字体一致。
 */
const PT_STYLE = `
.pt-root {
  --pt-bg: #FFF6E9;
  --pt-ink: #4A3B32;
  --pt-ink-soft: rgba(74, 59, 50, 0.55);
  --pt-line: rgba(74, 59, 50, 0.16);
  --pt-paper: #FFFDF7;
  --pt-sprout: #3EB489;
  --pt-sprout-dark: #2E8C6B;
  --pt-basic: #FFB338;
  --pt-basic-dark: #D98E1B;
  --pt-rocket: #FF7A6B;
  --pt-rocket-dark: #E0584A;
  --pt-advanced: #4FA3E3;
  --pt-advanced-dark: #3A82C0;
  --pt-gold: #FFD24C;
  --pt-gold-dark: #E8B93A;
  --pt-err: #FF6B6B;
  --pt-radius: 24px;
  --pt-pop-shadow: 0 6px 0 rgba(74, 59, 50, 0.14);
  min-height: 100vh;
  font-family: "PingFang SC", "Microsoft YaHei", "Source Han Sans SC", sans-serif;
  color: var(--pt-ink);
  background-color: var(--pt-bg);
  /* 奶油纸上的双色波点纹理 */
  background-image:
    radial-gradient(rgba(255, 178, 56, 0.16) 2.4px, transparent 2.8px),
    radial-gradient(rgba(62, 180, 137, 0.12) 2.4px, transparent 2.8px);
  background-size: 48px 48px;
  background-position: 0 0, 24px 24px;
  overflow-x: hidden;
}

/* 三档主题色挂在档位容器上，内部组件统一引用 --tier */
.pt-screen { --tier: var(--pt-sprout); --tier-dark: var(--pt-sprout-dark); }
.pt-screen[data-tier="basic"] { --tier: var(--pt-basic); --tier-dark: var(--pt-basic-dark); }
.pt-screen[data-tier="rocket"] { --tier: var(--pt-rocket); --tier-dark: var(--pt-rocket-dark); }
.pt-screen[data-tier="advanced"] { --tier: var(--pt-advanced); --tier-dark: var(--pt-advanced-dark); }

.pt-screen {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  padding: 28px 20px 40px;
  position: relative;
  z-index: 1;
}

/* ---------- 背景云朵 ---------- */
.pt-cloud {
  position: fixed;
  font-size: 44px;
  opacity: 0.75;
  pointer-events: none;
  z-index: 0;
  animation: pt-drift 26s ease-in-out infinite alternate;
}
.pt-cloud-1 { top: 8%; left: 4%; }
.pt-cloud-2 { top: 16%; right: 6%; animation-duration: 32s; animation-direction: alternate-reverse; }
.pt-cloud-3 { bottom: 10%; left: 10%; animation-duration: 38s; }

@keyframes pt-drift {
  from { transform: translateX(0); }
  to { transform: translateX(46px); }
}

/* ---------- 选档页 ---------- */
.pt-hero { text-align: center; }

.pt-title {
  margin: 0;
  font-size: clamp(34px, 6vw, 58px);
  font-weight: 900;
  letter-spacing: 0.05em;
  color: var(--pt-ink);
  text-shadow: 0 4px 0 rgba(255, 210, 76, 0.55);
}

.pt-sub {
  margin: 8px 0 0;
  font-size: clamp(15px, 2vw, 20px);
  font-weight: 600;
  color: var(--pt-ink-soft);
  letter-spacing: 0.22em;
}

.pt-tiers {
  display: flex;
  gap: 26px;
  justify-content: center;
  flex-wrap: wrap;
}

.pt-tier {
  width: min(240px, 82vw);
  padding: 24px 18px 20px;
  font-family: inherit;
  color: var(--pt-ink);
  text-align: center;
  background: var(--pt-paper);
  border: 3px solid var(--line, var(--pt-line));
  border-radius: var(--pt-radius);
  box-shadow: var(--pt-pop-shadow);
  cursor: pointer;
  transition: transform 160ms, box-shadow 160ms;
}
.pt-tier[data-tier="sprout"] { --line: var(--pt-sprout); --line-dark: var(--pt-sprout-dark); }
.pt-tier[data-tier="basic"] { --line: var(--pt-basic); --line-dark: var(--pt-basic-dark); }
.pt-tier[data-tier="rocket"] { --line: var(--pt-rocket); --line-dark: var(--pt-rocket-dark); }
.pt-tier[data-tier="advanced"] { --line: var(--pt-advanced); --line-dark: var(--pt-advanced-dark); }

.pt-tier:hover { transform: translateY(-6px) rotate(-1deg); box-shadow: 0 10px 0 rgba(74, 59, 50, 0.14); }
.pt-tier:active { transform: translateY(0) scale(0.98); }

.pt-tier-inner { display: flex; flex-direction: column; align-items: center; gap: 10px; animation: pt-wobble 5s ease-in-out infinite; }
.pt-tier:nth-child(2) .pt-tier-inner { animation-delay: 0.6s; }
.pt-tier:nth-child(3) .pt-tier-inner { animation-delay: 1.2s; }

@keyframes pt-wobble {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(-1.4deg); }
  75% { transform: rotate(1.4deg); }
}

.pt-tier-icon { font-size: 46px; line-height: 1; }
.pt-tier-name { font-size: 24px; font-weight: 900; color: var(--line-dark, var(--pt-ink)); }
.pt-tier-age {
  padding: 3px 14px;
  font-size: 14px;
  font-weight: 700;
  color: #fff;
  background: var(--line, var(--pt-ink-soft));
  border-radius: 999px;
}
.pt-tier-stat { font-size: 16px; font-weight: 600; color: var(--pt-ink-soft); }

.pt-menu-foot { display: flex; flex-direction: column; align-items: center; gap: 12px; }

.pt-menu-extras { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }

.pt-tip {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--pt-ink-soft);
  text-align: center;
}
.pt-warn { color: var(--pt-err); font-weight: 700; }

/* ---------- 按钮 ---------- */
.pt-btn {
  padding: 12px 30px;
  font-family: inherit;
  font-size: 19px;
  font-weight: 800;
  color: var(--pt-ink);
  background: var(--pt-paper);
  border: 3px solid var(--pt-line);
  border-radius: 999px;
  box-shadow: var(--pt-pop-shadow);
  cursor: pointer;
  transition: transform 140ms, box-shadow 140ms;
}
.pt-btn:hover { transform: translateY(-3px); }
.pt-btn:active { transform: translateY(1px); box-shadow: 0 3px 0 rgba(74, 59, 50, 0.14); }

.pt-btn-main {
  color: #fff;
  background: var(--tier, var(--pt-sprout));
  border-color: var(--tier-dark, var(--pt-sprout-dark));
}
.pt-btn-ghost { font-size: 16px; padding: 9px 22px; }

/* ---------- 对局页 HUD ---------- */
.pt-hud {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  justify-content: center;
}

.pt-hud-item {
  padding: 6px 18px;
  font-size: 17px;
  font-weight: 800;
  background: var(--pt-paper);
  border: 2px solid var(--pt-line);
  border-radius: 999px;
  box-shadow: 0 3px 0 rgba(74, 59, 50, 0.1);
}

.pt-combo { color: var(--pt-rocket-dark); }

.pt-hud-btn {
  padding: 6px 13px;
  font-size: 17px;
  background: var(--pt-paper);
  border: 2px solid var(--pt-line);
  border-radius: 999px;
  cursor: pointer;
  box-shadow: 0 3px 0 rgba(74, 59, 50, 0.1);
}

/* ---------- 汉字卡片 ---------- */
.pt-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: min(430px, 88vw);
  padding: 16px 46px 24px;
  font-family: inherit;
  color: var(--pt-ink);
  background: var(--pt-paper);
  border: 5px solid var(--tier, var(--pt-sprout));
  border-radius: 34px;
  box-shadow: 0 12px 0 rgba(74, 59, 50, 0.12);
  cursor: pointer;
}

.pt-card-emoji { font-size: 42px; line-height: 1.2; animation: pt-float 3s ease-in-out infinite; }

@keyframes pt-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-7px); }
}

.pt-card-hanzi {
  font-size: clamp(110px, 24vmin, 190px);
  font-weight: 900;
  line-height: 1.08;
}

.pt-card-info {
  font-size: clamp(19px, 2.6vw, 25px);
  font-weight: 700;
  color: var(--pt-ink-soft);
  letter-spacing: 0.12em;
}

.pt-card.pt-shake { animation: pt-shake 0.4s; }

@keyframes pt-shake {
  10%, 50%, 90% { transform: translateX(-9px) rotate(-1deg); }
  30%, 70% { transform: translateX(9px) rotate(1deg); }
}

.pt-card.pt-win { animation: pt-win 0.8s; }

@keyframes pt-win {
  0% { transform: scale(1); }
  35% { transform: scale(1.07) rotate(-1.5deg); }
  70% { transform: scale(0.99) rotate(1deg); }
  100% { transform: scale(1); }
}

/* ---------- 拼音槽位 ---------- */
.pt-slots { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; min-height: 64px; }

.pt-slot {
  width: 62px;
  height: 62px;
  display: grid;
  place-items: center;
  font-size: 33px;
  font-weight: 800;
  text-transform: lowercase;
  color: rgba(74, 59, 50, 0.26);
  background: rgba(255, 253, 247, 0.72);
  border: 3px solid var(--pt-line);
  border-radius: 18px;
}

.pt-slot.pt-filled {
  color: #fff;
  background: var(--tier, var(--pt-sprout));
  border-color: var(--tier-dark, var(--pt-sprout-dark));
  animation: pt-pop 0.28s;
}

@keyframes pt-pop {
  0% { transform: scale(0.45); }
  60% { transform: scale(1.18); }
  100% { transform: scale(1); }
}

/* ---------- 屏幕键位图 ---------- */
.pt-kb { display: flex; flex-direction: column; gap: 8px; }

.pt-kb-row { display: flex; gap: 8px; justify-content: center; }

.pt-key {
  width: 52px;
  height: 56px;
  display: grid;
  place-items: center;
  font-size: 23px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--pt-ink-soft);
  background: var(--pt-paper);
  border: 2px solid var(--pt-line);
  border-radius: 14px;
  box-shadow: 0 4px 0 rgba(74, 59, 50, 0.16);
  user-select: none;
}

.pt-key.pt-next {
  color: var(--pt-ink);
  background: var(--pt-gold);
  border-color: var(--pt-gold-dark);
  animation: pt-pulse 1s ease-in-out infinite;
}

@keyframes pt-pulse {
  50% { transform: scale(1.13); box-shadow: 0 6px 0 var(--pt-gold-dark); }
}

.pt-key.pt-miss {
  color: #fff;
  background: var(--pt-err);
  border-color: #E0584A;
}

/* ---------- 庆祝彩点 ---------- */
.pt-confetti {
  position: fixed;
  z-index: 60;
  font-size: 27px;
  pointer-events: none;
  animation: pt-fly 1s ease-out forwards;
}

@keyframes pt-fly {
  from { transform: translate(0, 0) rotate(0deg); opacity: 1; }
  to { transform: translate(var(--dx, 0px), var(--dy, -180px)) rotate(260deg); opacity: 0; }
}

/* ---------- 结算页 ---------- */
.pt-result-title {
  margin: 0;
  font-size: clamp(30px, 5vw, 46px);
  font-weight: 900;
  text-shadow: 0 4px 0 rgba(255, 210, 76, 0.55);
}

.pt-result-stars { display: flex; flex-direction: column; gap: 10px; }

.pt-star-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 26px;
  font-size: 24px;
  font-weight: 800;
  background: var(--pt-paper);
  border: 2px solid var(--pt-line);
  border-radius: 18px;
  box-shadow: 0 4px 0 rgba(74, 59, 50, 0.1);
  animation: pt-pop 0.35s backwards;
}

.pt-star-row .pt-star { opacity: 0.22; }
.pt-star-row .pt-star.pt-on { opacity: 1; }

.pt-result-stickers { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

.pt-chip {
  padding: 7px 18px;
  font-family: inherit;
  font-size: 18px;
  font-weight: 800;
  color: var(--tier-dark, var(--pt-sprout-dark));
  background: var(--pt-paper);
  border: 2px solid var(--tier, var(--pt-sprout));
  border-radius: 999px;
  animation: pt-pop 0.35s backwards;
  cursor: pointer;
}

.pt-chip-none { font-size: 15px; font-weight: 600; color: var(--pt-ink-soft); }

.pt-result-combo {
  font-size: 20px;
  font-weight: 800;
  color: var(--pt-rocket-dark);
}

.pt-result-btns { display: flex; gap: 16px; flex-wrap: wrap; justify-content: center; }

/* ---------- 集齐奖杯横幅 ---------- */
.pt-trophy {
  font-size: clamp(22px, 3.4vw, 30px);
  font-weight: 900;
  color: var(--pt-gold-dark);
  text-shadow: 0 3px 0 rgba(255, 210, 76, 0.45);
  animation: pt-pop 0.4s backwards;
}

/* ---------- 贴纸册 / 小绊脚石共用 ---------- */
/* 内容随档位可长可短，改为顶部对齐防 flex 居中裁切 */
.pt-screen-scroll { justify-content: flex-start; }

.pt-page-title {
  margin: 0;
  font-size: clamp(28px, 4.6vw, 42px);
  font-weight: 900;
  text-shadow: 0 4px 0 rgba(255, 210, 76, 0.55);
}

.pt-tabs { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

.pt-tab {
  padding: 8px 20px;
  font-family: inherit;
  font-size: 16px;
  font-weight: 800;
  color: var(--pt-ink);
  background: var(--pt-paper);
  border: 3px solid var(--pt-line);
  border-radius: 999px;
  box-shadow: 0 4px 0 rgba(74, 59, 50, 0.12);
  cursor: pointer;
  transition: transform 140ms;
}
.pt-tab:hover { transform: translateY(-2px); }
.pt-tab[data-tier="sprout"] { --tabc: var(--pt-sprout); --tabc-dark: var(--pt-sprout-dark); }
.pt-tab[data-tier="basic"] { --tabc: var(--pt-basic); --tabc-dark: var(--pt-basic-dark); }
.pt-tab[data-tier="rocket"] { --tabc: var(--pt-rocket); --tabc-dark: var(--pt-rocket-dark); }
.pt-tab[data-tier="advanced"] { --tabc: var(--pt-advanced); --tabc-dark: var(--pt-advanced-dark); }

.pt-tab.pt-tab-on {
  color: #fff;
  background: var(--tabc, var(--pt-sprout));
  border-color: var(--tabc-dark, var(--pt-sprout-dark));
}

.pt-album-stat { margin: 0; font-size: 19px; font-weight: 800; color: var(--pt-ink-soft); }
.pt-album-stat.pt-album-done { color: var(--pt-gold-dark); }

.pt-album-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
  gap: 12px;
  width: min(920px, 94vw);
}

.pt-sticker {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 10px 6px 8px;
  font-family: inherit;
  color: var(--pt-ink);
  background: var(--pt-paper);
  border: 3px solid var(--pt-line);
  border-radius: 16px;
  box-shadow: 0 4px 0 rgba(74, 59, 50, 0.12);
  cursor: pointer;
  transition: transform 140ms;
}
.pt-sticker:hover { transform: translateY(-3px) rotate(-1deg); }

.pt-sticker-emoji { font-size: 30px; line-height: 1.25; }
.pt-sticker-hanzi { font-size: 22px; font-weight: 900; }
.pt-sticker-stars { font-size: 11px; letter-spacing: -2px; }
.pt-sticker-stars .pt-star { opacity: 0.2; }
.pt-sticker-stars .pt-star.pt-on { opacity: 1; }

/* 未收剪影：虚线灰底「？」，不可交互 */
.pt-sticker-off {
  background: rgba(255, 253, 247, 0.5);
  border-style: dashed;
  box-shadow: none;
  cursor: default;
}
.pt-sticker-off:hover { transform: none; }
.pt-sticker-mystery { font-size: 30px; font-weight: 900; color: var(--pt-ink-soft); opacity: 0.45; }

.pt-review-list { display: flex; flex-direction: column; gap: 10px; width: min(560px, 94vw); }

.pt-review-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 22px;
  font-size: 19px;
  font-weight: 700;
  background: var(--pt-paper);
  border: 2px solid var(--pt-line);
  border-radius: 16px;
  box-shadow: 0 4px 0 rgba(74, 59, 50, 0.1);
  animation: pt-pop 0.3s backwards;
}

.pt-review-emoji { font-size: 26px; }
.pt-review-hanzi { font-size: 27px; font-weight: 900; min-width: 38px; }
.pt-review-pinyin { color: var(--pt-ink-soft); letter-spacing: 0.08em; }
.pt-review-count { margin-left: auto; font-size: 15px; font-weight: 800; color: var(--pt-rocket-dark); }

/* ---------- 窄屏降级（基础兜底，本游戏以 PC 为主） ---------- */
@media (max-width: 720px) {
  /* 顶部为悬浮返回按钮预留安全区 */
  .pt-hero { margin-top: 44px; }
  .pt-key { width: 34px; height: 42px; font-size: 17px; border-radius: 10px; }
  .pt-slot { width: 46px; height: 46px; font-size: 24px; }
  .pt-card { min-width: 0; width: 94vw; padding: 12px 18px 18px; }
  .pt-cloud { display: none; }
  .pt-album-grid { grid-template-columns: repeat(auto-fill, minmax(72px, 1fr)); gap: 8px; }
  .pt-sticker-emoji, .pt-sticker-mystery { font-size: 24px; }
  .pt-sticker-hanzi { font-size: 18px; }
  .pt-review-row { padding: 8px 14px; gap: 10px; }
}
`;

/* 档位 tab（贴纸册 / 小绊脚石共用，点击切换本页档位） */
function TierTabs({ activeTier, onSelect }: { activeTier: string; onSelect: (id: PtTier["id"]) => void }) {
  return (
    <div className="pt-tabs" role="tablist" aria-label="选择档位">
      {PT_TIERS.map((tier) => (
        <button
          key={tier.id}
          type="button"
          className={cn("pt-tab", tier.id === activeTier && "pt-tab-on")}
          data-tier={tier.id}
          onClick={() => onSelect(tier.id)}
        >
          {tier.icon} {tier.name}
        </button>
      ))}
    </div>
  );
}

export default function PinyinTypingPage() {
  const pt = usePinyinTyping();
  const { phase, save, run, albumTier, reviewTier, storeWarn, cardAnim, missKey, confetti } = pt;

  /* 对局当前字（进对局页时必有值，兜底 undefined 防越界） */
  const cur: PtEntry | undefined = run.queue[run.qi];
  /* 下一颗待按的键（本字打完或不在对局时无高亮，与静态线 updateKeyHighlight 一致） */
  const nextLetter = cur ? (cur.p[run.slotIdx] ?? "") : "";

  /* 结算页：本局收齐该档最后一张贴纸 → 奖杯横幅（与静态线 renderResult 的 justCompleted 一致） */
  const justCompleted =
    phase === "result" && run.tier !== null && !run.tierWasComplete &&
    isTierComplete(PT_WORDBANK[run.tier], (h) => hasStar(save, run.tier as PtTier["id"], h));

  /* 贴纸册统计（与静态线 renderAlbum 一致） */
  const albumBank = PT_WORDBANK[albumTier];
  const albumGot = albumBank.filter((entry) => hasStar(save, albumTier, entry.h)).length;
  const albumDone = albumBank.length > 0 && albumGot >= albumBank.length;

  /* 小绊脚石列表（与静态线 renderReview 一致：绊过的字按累计次数降序全量列出） */
  const reviewRows = pickMissQueue(PT_WORDBANK[reviewTier], (h) => missCount(save, reviewTier, h), Number.POSITIVE_INFINITY);

  /* 选档页统计（与静态线 renderMenu 一致） */
  let totalGot = 0;
  let totalCount = 0;
  let missChars = 0;
  for (const tier of PT_TIERS) {
    const bank = PT_WORDBANK[tier.id];
    const { got } = tierStats(save, tier.id, bank);
    totalGot += got;
    totalCount += bank.length;
    for (const entry of bank) {
      if (missCount(save, tier.id, entry.h) > 0) missChars += 1;
    }
  }

  return (
    <GameShell title="拼音打字乐园 - 游戏平台">
      <style>{PT_STYLE}</style>
      <main className="pt-root">
        {/* 背景装饰：缓慢漂移的云朵 */}
        <div className="pt-cloud pt-cloud-1" aria-hidden>☁️</div>
        <div className="pt-cloud pt-cloud-2" aria-hidden>🌈</div>
        <div className="pt-cloud pt-cloud-3" aria-hidden>☀️</div>

        {/* ==================== 选档页 ==================== */}
        {phase === "menu" && (
          <div className="pt-screen">
            <header className="pt-hero">
              <h1 className="pt-title">🌸 拼音打字乐园</h1>
              <p className="pt-sub">看汉字 · 打拼音 · 收贴纸</p>
            </header>
            <div className="pt-tiers" role="list" aria-label="选择难度">
              {PT_TIERS.map((tier) => {
                const bank = PT_WORDBANK[tier.id];
                const { got, starSum } = tierStats(save, tier.id, bank);
                return (
                  <button
                    key={tier.id}
                    type="button"
                    className="pt-tier"
                    data-tier={tier.id}
                    role="listitem"
                    onClick={() => pt.startGame(tier.id)}
                  >
                    <span className="pt-tier-inner">
                      <span className="pt-tier-icon">{tier.icon}</span>
                      <span className="pt-tier-name">{tier.name}</span>
                      <span className="pt-tier-age">{tier.age}</span>
                      <span className="pt-tier-stat">{`🧧 贴纸 ${got}/${bank.length}`}</span>
                      <span className="pt-tier-stat">{`⭐ 星星 ${starSum}`}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="pt-menu-extras">
              <button type="button" className="pt-btn pt-btn-ghost" onClick={() => pt.openAlbum()}>
                {`📖 我的贴纸册 ${totalGot}/${totalCount}`}
              </button>
              <button type="button" className="pt-btn pt-btn-ghost" onClick={() => pt.openReview()}>
                {missChars > 0 ? `🎯 小绊脚石 ${missChars}` : "🎯 小绊脚石"}
              </button>
            </div>
            <div className="pt-menu-foot">
              <button type="button" className="pt-btn pt-btn-ghost" onClick={pt.toggleMute}>
                {save.muted ? "🔇 声音：关" : "🔊 声音：开"}
              </button>
              <p className="pt-tip">💡 请把输入法切到英文（ABC）再开玩哦 · 按键盘上的字母键就是打字</p>
              {storeWarn && <p className="pt-tip pt-warn">⚠️ 浏览器无法保存进度，本次练习不会被记住</p>}
            </div>
          </div>
        )}

        {/* ==================== 对局页 ==================== */}
        {phase === "play" && (
          <div className="pt-screen" data-tier={run.tier ?? undefined}>
            <header className="pt-hud">
              <span className="pt-hud-item">{`第 ${Math.min(run.qi + 1, run.queue.length)}/${run.queue.length} 字`}</span>
              <span className="pt-hud-item">{`⭐ ${totalStars(save, PT_WORDBANK)}`}</span>
              {isComboTier(run.tier) && <span className="pt-hud-item pt-combo">{`🔥 连击 ${run.combo}`}</span>}
              <button type="button" className="pt-hud-btn" aria-label="声音开关" onClick={pt.toggleMute}>
                {save.muted ? "🔇" : "🔊"}
              </button>
            </header>

            {/* 大字卡：key 随动画序号重挂载，等效静态线移除类 + reflow + 重加类的动画重放 */}
            <button
              key={cardAnim ? `${cardAnim.kind}-${cardAnim.n}` : "card"}
              type="button"
              className={cn(
                "pt-card",
                cardAnim?.kind === "shake" && "pt-shake",
                cardAnim?.kind === "win" && "pt-win",
              )}
              aria-label="点一下再听一遍"
              onClick={pt.replayCurrent}
            >
              {/* 扩量字库无插图时隐藏图位，保持大字卡居中 */}
              {cur?.e ? <span className="pt-card-emoji">{cur.e}</span> : null}
              <span className="pt-card-hanzi">{cur?.h}</span>
              <span className="pt-card-info">{cur ? cardInfoText(cur) : ""}</span>
            </button>

            <div className="pt-slots" aria-label="拼音字母，照着亮起的键按下去">
              {(cur?.p ?? "").split("").map((letter, i) => (
                <span key={`${i}-${letter}`} className={cn("pt-slot", i < run.slotIdx && "pt-filled")}>
                  {letter}
                </span>
              ))}
            </div>

            <div className="pt-kb" aria-hidden>
              {PT_KB_ROWS.map((row) => (
                <div key={row} className="pt-kb-row">
                  {row.split("").map((letter) => (
                    <span
                      key={letter}
                      className={cn(
                        "pt-key",
                        letter === nextLetter && "pt-next",
                        missKey?.letter === letter && "pt-miss",
                      )}
                    >
                      {letter}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== 结算页 ==================== */}
        {phase === "result" && (
          <div className="pt-screen" data-tier={run.tier ?? undefined}>
            <h1 className="pt-result-title">{isPerfectRound(run.roundStars) ? "🏆 满分！太厉害了！" : "🎉 本局打完啦！"}</h1>
            <div className="pt-result-stars">
              {run.queue.map((entry, i) => {
                const got = run.roundStars[i] || 0;
                return (
                  <div key={`${entry.h}-${i}`} className="pt-star-row" style={{ animationDelay: `${i * 0.08}s` }}>
                    <span className="pt-star-char">{entry.e ? `${entry.e} ${entry.h}` : entry.h}</span>
                    {[1, 2, 3].map((s) => (
                      <span key={s} className={cn("pt-star", s <= got && "pt-on")}>⭐</span>
                    ))}
                  </div>
                );
              })}
            </div>
            <div className="pt-result-stickers">
              {run.newStickers.length === 0 ? (
                <span className="pt-chip-none">本局没有新贴纸，再来一局收新的吧！</span>
              ) : (
                <>
                  <span className="pt-chip-none">🧧 新收贴纸（点一下看贴纸册）：</span>
                  {run.newStickers.map((entry, i) => (
                    <button
                      key={entry.h}
                      type="button"
                      className="pt-chip"
                      style={{ animationDelay: `${0.15 + i * 0.08}s` }}
                      onClick={() => pt.openAlbum(run.tier)}
                    >
                      {entry.h}
                    </button>
                  ))}
                </>
              )}
            </div>
            {justCompleted && (
              <div className="pt-trophy">
                {`🏆 恭喜集齐【${PT_TIERS.find((t) => t.id === run.tier)?.name ?? ""}】全部贴纸！`}
              </div>
            )}
            {isComboTier(run.tier) && (
              <div className="pt-result-combo">{`🔥 本局最高连击 ${run.bestCombo}`}</div>
            )}
            <div className="pt-result-btns">
              <button type="button" className="pt-btn pt-btn-main" onClick={pt.again}>🔁 再来一局</button>
              <button type="button" className="pt-btn pt-btn-ghost" onClick={pt.goMenu}>🏠 回选档</button>
            </div>
          </div>
        )}

        {/* ==================== 贴纸册页 ==================== */}
        {phase === "album" && (
          <div className="pt-screen pt-screen-scroll">
            <h1 className="pt-page-title">📖 我的贴纸册</h1>
            <TierTabs activeTier={albumTier} onSelect={pt.setAlbumTier} />
            <p className={cn("pt-album-stat", albumDone && "pt-album-done")}>
              {albumDone ? `🏆 集齐 ${albumBank.length} 张，太棒啦！` : `🧧 已收 ${albumGot}/${albumBank.length}`}
            </p>
            <div className="pt-album-grid">
              {albumBank.map((entry) => {
                const got = hasStar(save, albumTier, entry.h);
                return got ? (
                  <button
                    key={entry.h}
                    type="button"
                    className="pt-sticker"
                    aria-label={`贴纸 ${entry.h}，点一下听读音`}
                    onClick={() => pt.replayEntry(entry)}
                  >
                    <span className="pt-sticker-emoji">{entry.e || "🧧"}</span>
                    <span className="pt-sticker-hanzi">{entry.h}</span>
                    <span className="pt-sticker-stars">
                      {[0, 1, 2].map((s) => (
                        <span key={s} className={cn("pt-star", s < bestStars(save, albumTier, entry.h) && "pt-on")}>⭐</span>
                      ))}
                    </span>
                  </button>
                ) : (
                  <button
                    key={entry.h}
                    type="button"
                    className="pt-sticker pt-sticker-off"
                    aria-label="还没收到的贴纸"
                    disabled
                  >
                    <span className="pt-sticker-mystery">？</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-result-btns">
              <button type="button" className="pt-btn pt-btn-ghost" onClick={pt.goMenu}>🏠 回选档</button>
            </div>
          </div>
        )}

        {/* ==================== 小绊脚石页（错题本） ==================== */}
        {phase === "review" && (
          <div className="pt-screen pt-screen-scroll">
            <h1 className="pt-page-title">🎯 小绊脚石</h1>
            <p className="pt-tip">这些字绊过你一下，打对一次（3 星）就搬走一块！</p>
            <TierTabs activeTier={reviewTier} onSelect={pt.setReviewTier} />
            <div className="pt-review-list">
              {reviewRows.map((entry) => (
                <div key={entry.h} className="pt-review-row">
                  <span className="pt-review-emoji">{entry.e || "🧧"}</span>
                  <span className="pt-review-hanzi">{entry.h}</span>
                  <span className="pt-review-pinyin">{reviewPinyinText(entry)}</span>
                  <span className="pt-review-count">{`绊了 ${missCount(save, reviewTier, entry.h)} 次`}</span>
                </div>
              ))}
            </div>
            {reviewRows.length === 0 && (
              <p className="pt-tip">🌟 现在还没有绊脚石，太棒啦！继续打字收贴纸吧。</p>
            )}
            <div className="pt-result-btns">
              {reviewRows.length > 0 && (
                <button type="button" className="pt-btn pt-btn-main" onClick={pt.startTraining}>
                  {`🎯 开始特训（${Math.min(reviewRows.length, PT_ROUND_SIZE)} 字短局）`}
                </button>
              )}
              <button type="button" className="pt-btn pt-btn-ghost" onClick={pt.goMenu}>🏠 回选档</button>
            </div>
          </div>
        )}

        {/* 庆祝彩点（庆祝与集齐奖杯时撒出，播完自动移除） */}
        {confetti.map((bit) => (
          <span
            key={bit.id}
            aria-hidden
            className="pt-confetti"
            style={
              {
                left: bit.left,
                top: "40%",
                "--dx": `${bit.dx}px`,
                "--dy": `${bit.dy}px`,
                animationDelay: `${bit.delay}s`,
              } as CSSProperties
            }
          >
            {bit.emoji}
          </span>
        ))}
      </main>
    </GameShell>
  );
}
