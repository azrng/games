/*
 * 单词大炮（React 线重写）：玩法与视觉逐值对齐静态线 src/typing-cannon/。
 * 静态线整页 canvas 命令式绘制，此处等效为 React DOM：天空 / 太阳 / 云朵 / 草地 /
 * 掉落词卡（词义卡·听写卡·emoji 气泡·字母牌）/ 炮台 / 炮弹 / 粒子 / 飘字 / HUD
 * 全部按静态线绘制取值还原；词卡为真实按钮（pointerdown 点选切换锁定 / 听写重听）。
 * 云朵为纯装饰，改用 CSS 漂移动画（视觉等效，见汇报偏差说明）；
 * 画面抖动沿用静态线口径：只抖游戏层，HUD 在抖动层外不参与抖动。
 * 天空蓝 / 草地绿 / 大炮深灰为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 本游戏专属 @keyframes（tcStarPop / tcCloudDrift）由页面自带 <style> 承载，不改共享样式文件。
 */
import { Fragment } from "react";
import { useNavigate } from "react-router-dom";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  KID_GROUP_LABELS,
  KID_PACK_ID,
  type ItemRef,
  type TopEntry,
  type WordEntry,
  computeAcc,
  computeWpm,
  enLevelTotal,
  enStarsFor,
  enStarTotal,
  enUnlocked,
  isLevelRunMode,
  reviewCount,
  reviewStatusText,
} from "./logic";
import { WORD_PACKS } from "./wordpacksData";
import { useTypingCannon } from "./useTypingCannon";

/* 静态线 starPop / 云朵漂移的逐值重写：仅本游戏使用 */
const TC_KEYFRAMES = `
@keyframes tcStarPop {
  0% { transform: scale(0) rotate(-40deg); }
  60% { transform: scale(1.35); }
  100% { transform: scale(1); }
}
@keyframes tcCloudDrift {
  from { transform: translateX(-160px); }
  to { transform: translateX(calc(100vw + 160px)); }
}
`;

/* 字体与静态线一致：页面整体 / 等宽单词 / 中文释义 / emoji 气泡 */
const FONT_UI = '"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
const FONT_MONO = 'Consolas,"Courier New",monospace';
const FONT_CN = '"Microsoft YaHei","PingFang SC",sans-serif';
const FONT_EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Segoe UI Symbol",sans-serif';

/* 云朵初始参数：静态线为随机生成（x0 0-1600 / y 40-200 / s 0.6-1.5 / v 8-22px/s），
 * React 线取固定一组同分布值保证稳定渲染；漂移时长按 (视宽+320)/v 换算，负延时等效初始相位 */
const CLOUD_DEFS = [
  { x0: 130, y: 64, s: 1.1, v: 12 },
  { x0: 640, y: 180, s: 0.7, v: 9 },
  { x0: 1050, y: 90, s: 1.4, v: 18 },
  { x0: 300, y: 140, s: 0.9, v: 15 },
  { x0: 1450, y: 55, s: 0.8, v: 10 },
  { x0: 880, y: 190, s: 1.2, v: 20 },
];

/* 弹层 / 面板 / 按钮：逐值对齐静态线 style.css */
const OVERLAY_CLASS = "fixed inset-0 z-40 flex items-center justify-center bg-[rgba(15,30,60,0.45)] backdrop-blur-[4px]";
const PANEL_CLASS =
  "max-h-[94vh] w-[min(100%,560px)] overflow-y-auto rounded-[20px] bg-white px-[40px] py-[32px] text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)]";
const HUB_PANEL_CLASS = "w-[min(100%,800px)]";
const PANEL_TITLE_CLASS = "m-0 mb-[6px] text-[34px] font-bold leading-[1.3] text-[#1e3a5f]";
const PANEL_SUB_CLASS = "m-0 mb-[16px] text-[14px] text-[#64748b]";
const STATS_CLASS = "mt-[14px] mb-[18px] flex justify-center gap-[22px]";
const BTN_ROW_CLASS = "mt-[4px] flex flex-wrap justify-center gap-[10px]";
const BTN_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[38px] py-[12px] text-[19px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#38bdf8,#0284c7)] shadow-[0_6px_0_#075985] active:translate-y-[4px] active:shadow-[0_2px_0_#075985] disabled:pointer-events-none disabled:opacity-50 disabled:grayscale-[0.9] disabled:transform-none";
const BTN_GREEN_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[38px] py-[12px] text-[19px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#4ade80,#16a34a)] shadow-[0_6px_0_#15803d] active:translate-y-[4px] active:shadow-[0_2px_0_#15803d] disabled:pointer-events-none disabled:opacity-50 disabled:grayscale-[0.9] disabled:transform-none";
const BTN_PINK_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[38px] py-[12px] text-[19px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#f472b6,#db2777)] shadow-[0_6px_0_#9d174d] active:translate-y-[4px] active:shadow-[0_2px_0_#9d174d]";
const BTN_ALT_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[20px] py-[9px] text-[14px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#94a3b8,#64748b)] shadow-[0_6px_0_#334155] active:translate-y-[4px] active:shadow-[0_2px_0_#334155]";
const BOARD_CLASS = "mb-[16px] mt-[10px] rounded-[12px] border-2 border-[#e2e8f0] bg-[#f8fafc] px-[14px] pb-[10px] pt-[8px]";
const BOARD_TITLE_CLASS = "m-0 mb-[6px] text-[15px] font-bold text-[#1e3a5f]";
const GROUP_LABEL_CLASS = "mb-[6px] mt-[10px] flex items-center justify-between gap-[8px] px-[4px] text-[14px] font-bold text-[#56719c]";
const DICTATION_BTN_CLASS =
  "cursor-pointer whitespace-nowrap rounded-full border-0 bg-[#e0f2fe] px-[12px] py-[4px] text-[12px] font-bold text-[#0369a1] shadow-[0_2px_0_rgba(3,105,161,0.35)] transition-transform active:scale-[0.94]";
const LEVEL_CARD_CLASS =
  "flex cursor-pointer flex-col items-center gap-[3px] rounded-[16px] border-0 bg-white px-[3px] pb-[9px] pt-[10px] font-[inherit] shadow-[0_4px_0_rgba(0,0,0,0.15)] transition-[transform,box-shadow] active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,0.15)] disabled:pointer-events-none disabled:opacity-[0.55] disabled:grayscale disabled:transform-none";
const SAY_BTN_CLASS =
  "cursor-pointer whitespace-nowrap rounded-full border-0 bg-[#e0f2fe] px-[9px] py-[3px] text-[13px] leading-[1.4] transition-transform active:scale-[0.92]";

/* 结算 / 菜单面板通用统计项 */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <div className="text-[26px] font-bold leading-none text-[#0284c7]">{value}</div>
      <div className="mt-[2px] text-[12px] text-[#94a3b8]">{label}</div>
    </div>
  );
}

/* 荣耀榜名次图标（与静态线 medal 一致） */
function medal(i: number): string {
  return ["🥇", "🥈", "🥉"][i] ?? i + 1 + ".";
}

/* 荣耀榜行（与静态线 renderBoard 一致；highlight 为高亮名次，-1 不高亮） */
function BoardRows({ list, highlight }: { list: TopEntry[]; highlight: number }) {
  if (!list.length) {
    return <div className="py-[4px] text-center text-[13px] text-[#94a3b8]">虚位以待，快去创造第一个纪录吧！</div>;
  }
  return (
    <>
      {list.map((e, i) => (
        <div
          key={`${e.score}-${e.level}-${e.date}-${i}`}
          className={cn("flex items-center gap-[10px] px-[8px] py-[4px] text-[14px] text-[#334155]", i === highlight && "rounded-[8px] bg-[#fef3c7]")}
        >
          <span className="w-[26px] text-center">{medal(i)}</span>
          <span className="flex-1 text-left font-bold text-[#0284c7]">{e.score} 分</span>
          <span className="text-[12px] text-[#94a3b8]">第 {e.level} 关</span>
          <span className="text-[12px] text-[#94a3b8]">{e.date}</span>
        </div>
      ))}
    </>
  );
}

/* 音色是否本地（离线合成、零延迟）：Online/云端音色天然有 1~2 秒合成延迟 */
function isLocalVoice(v: SpeechSynthesisVoice): boolean {
  return !/online|natural/i.test(v.name) || v.localService === true;
}

/* 掉落词卡：词义卡 / 听写卡 / emoji 气泡 / 字母牌（与静态线 drawItem / drawRecallCard 取值一致） */
function ItemView({ it, locked, onTap }: { it: ItemRef & { emoji: string | null; zh: string | null; ipa: string | null; typed: number; flash: number; hitFlash: number; wobble: number; introT: number; seen: boolean; dir: string }; locked: boolean; onTap: (id: number) => void }) {
  const wob = Math.sin(it.wobble) * 3;
  const intro = it.introT > 0;
  const cardLike = it.dir === "recall" || it.dir === "dictation";

  return (
    <button
      type="button"
      aria-label={`单词 ${it.word}`}
      onPointerDown={() => onTap(it.id)}
      className="absolute block h-0 w-0 cursor-pointer border-0 bg-transparent p-0"
      style={{ left: it.x + wob, top: it.y }}
    >
      {/* 命中区：与静态线 pickTargetAt 同尺寸（宽卡 144×96 / 圆形 92×92） */}
      <span
        aria-hidden
        className={cn("absolute", cardLike ? "left-[-72px] top-[-61px] h-[96px] w-[144px] rounded-[12px]" : "left-[-46px] top-[-62px] h-[92px] w-[92px] rounded-full")}
      />
      {/* 命中白闪：圆心 (0,-14) 半径 44 */}
      {it.hitFlash > 0 && (
        <span
          aria-hidden
          className="absolute left-[-44px] top-[-58px] h-[88px] w-[88px] rounded-full bg-white"
          style={{ opacity: it.hitFlash * 0.6 }}
        />
      )}
      {/* 锁定蓝圈：圆心 (0,-14) 半径 42（静态线对全部卡型统一绘制） */}
      {locked && <span aria-hidden className="absolute left-[-42px] top-[-56px] h-[84px] w-[84px] rounded-full border-[3px] border-[rgba(56,189,248,0.7)]" />}

      {cardLike ? (
        /* 词义卡 / 听写卡 */
        <span
          className={cn("absolute left-0 top-[-46px] block -translate-x-1/2 rounded-[12px] border-2", intro ? "h-[96px]" : "h-[66px]")}
          style={{
            minWidth: it.dir === "dictation" ? 132 : 118,
            width: "max-content",
            maxWidth: 320,
            background: locked ? "rgba(255,255,255,0.96)" : "rgba(255,255,255,0.85)",
            borderColor: locked ? "#0ea5e9" : "rgba(148,163,184,0.65)",
            padding: "0 14px",
          }}
        >
          {/* 打错闪红 */}
          {it.flash > 0 && (
            <span aria-hidden className="absolute inset-0 rounded-[10px] bg-[#ef4444]" style={{ opacity: it.flash * 0.35 }} />
          )}
          {/* 卡体范围圈：锁定时套住卡片（静态线为外接圆，DOM 线以内扩 10px 圆角框等效） */}
          {locked && <span aria-hidden className="absolute -inset-[10px] rounded-[22px] border-[3px] border-[rgba(56,189,248,0.7)]" />}
          {it.dir === "dictation" ? (
            intro ? (
              <>
                <span aria-hidden className="absolute inset-x-0 top-[8px] text-center text-[44px] leading-none text-[#0284c7]" style={{ fontFamily: FONT_EMOJI }}>
                  🔊
                </span>
                <span className="absolute inset-x-0 top-[62px] text-center text-[12px] leading-none text-[#94a3b8]" style={{ fontFamily: FONT_CN }}>
                  正在朗读，请听…
                </span>
              </>
            ) : (
              <span className="absolute inset-x-0 top-[2px] flex h-[26px] items-baseline justify-center gap-[6px]">
                <span aria-hidden className="text-[26px] leading-none text-[#0284c7]" style={{ fontFamily: FONT_EMOJI }}>
                  🔊
                </span>
                <span className="text-[12px] leading-none text-[#94a3b8]" style={{ fontFamily: FONT_CN }}>
                  点击气泡重听
                </span>
              </span>
            )
          ) : intro ? (
            <>
              <span className="absolute inset-x-0 top-[4px] text-center text-[19px] font-bold leading-[1.2] text-[#0f172a]" style={{ fontFamily: FONT_MONO }}>
                {it.word}
              </span>
              {it.ipa && (
                <span className="absolute inset-x-0 top-[30px] text-center text-[13px] leading-[1.2] text-[#64748b]" style={{ fontFamily: FONT_MONO }}>
                  {it.ipa}
                </span>
              )}
              {it.zh && (
                <span className="absolute inset-x-0 top-[56px] overflow-hidden text-ellipsis whitespace-nowrap text-center text-[15px] leading-[1.2] text-[#334155]" style={{ fontFamily: FONT_CN }}>
                  {it.zh}
                </span>
              )}
            </>
          ) : (
            <>
              {it.zh && (
                <span className="absolute inset-x-0 top-[6px] overflow-hidden text-ellipsis whitespace-nowrap text-center text-[15px] leading-[1.2] text-[#334155]" style={{ fontFamily: FONT_CN }}>
                  {it.zh}
                </span>
              )}
              {/* 字母进度槽：已打绿色、待打灰色下划线、当前锁定字母黄色高亮 */}
              <span className="absolute inset-x-0 top-[36px] flex h-[20px] items-center justify-center" style={{ fontFamily: FONT_MONO }}>
                {it.word.split("").map((ch, i) => (
                  <span
                    key={i}
                    className={cn(
                      "flex h-[20px] w-[14px] items-center justify-center text-[17px] font-bold leading-none",
                      i < it.typed ? "text-[#16a34a]" : i === it.typed && locked ? "bg-[#fde047] text-[#1e293b]" : "text-[#94a3b8]",
                    )}
                  >
                    {i < it.typed ? ch : i === it.typed && locked ? ch : "_"}
                  </span>
                ))}
              </span>
            </>
          )}
        </span>
      ) : it.emoji ? (
        /* emoji 气泡 + 单词板 */
        <>
          {(() => {
            const pop = 1 + it.hitFlash * 0.25;
            const r = 33 * pop;
            return (
              <span
                aria-hidden
                className={cn("absolute rounded-full", locked && "border-[3px] border-[#0ea5e9]")}
                style={{
                  left: -r,
                  top: -16 - r,
                  width: r * 2,
                  height: r * 2,
                  background: locked ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.78)",
                }}
              >
                <span
                  className="absolute inset-0 flex items-center justify-center text-[40px] leading-none"
                  style={{ fontFamily: FONT_EMOJI, fontSize: Math.round(40 * pop) }}
                >
                  {it.emoji}
                </span>
              </span>
            );
          })()}
          <span
            className={cn("absolute left-0 top-[8px] flex h-[32px] -translate-x-1/2 items-center justify-center gap-0 rounded-[10px] px-[13px]")}
            style={{
              minWidth: 80,
              width: "max-content",
              background: it.flash > 0 ? "rgba(239,68,68,0.92)" : locked ? "rgba(15,30,60,0.88)" : "rgba(15,30,60,0.62)",
              fontFamily: FONT_MONO,
            }}
          >
            {it.word.split("").map((ch, i) => (
              <span
                key={i}
                className={cn(
                  "text-[21px] font-bold leading-[24px]",
                  i < it.typed ? (it.flash > 0 ? "text-[#fecaca]" : "text-[#4ade80]") : i === it.typed && locked ? "bg-[#fde047] px-[1px] text-[#1e293b]" : "text-[#f1f5f9]",
                )}
              >
                {ch}
              </span>
            ))}
          </span>
        </>
      ) : (
        /* 字母练习：彩色大字母牌，打错时牌面闪红 */
        (() => {
          const hue = (it.word.charCodeAt(0) - 97) * 360 / 26;
          const pop = 1 + it.hitFlash * 0.2;
          const wrong = it.flash > 0;
          const r = 32 * pop;
          return (
            <span
              aria-hidden
              className="absolute flex items-center justify-center rounded-full"
              style={{
                left: -r,
                top: -16 - r,
                width: r * 2,
                height: r * 2,
                background: locked ? "#ffffff" : `hsla(${hue},82%,92%,0.95)`,
                border: `3.5px solid ${wrong ? "#ef4444" : locked ? `hsl(${hue},75%,50%)` : `hsla(${hue},62%,66%,0.95)`}`,
                color: wrong ? "#dc2626" : `hsl(${hue},62%,33%)`,
                fontSize: Math.round(34 * pop),
                fontWeight: 700,
                fontFamily: '"Segoe UI", Arial, sans-serif',
              }}
            >
              {it.word.toUpperCase()}
            </span>
          );
        })()
      )}
    </button>
  );
}

/* 炮台：底座 + 轮子 + 旋转炮管（后坐/炮口焰）+ 顶盖（与静态线 drawCannon 一致） */
function CannonView({ cannon }: { cannon: { x: number; y: number; angle: number; recoil: number; flash: number } }) {
  const recoil = cannon.recoil * 8;
  const flashR = cannon.flash > 0 ? 12 * cannon.flash + 4 : 0;
  return (
    <div aria-hidden className="absolute h-0 w-0" style={{ left: cannon.x, top: cannon.y }}>
      {/* 底座 */}
      <div className="absolute left-[-34px] top-[-16px] h-[24px] w-[68px] rounded-[10px] bg-[#334155]" />
      {/* 轮子 ×5（-24~24 步长 12） */}
      {[-24, -12, 0, 12, 24].map((wx) => (
        <div key={wx} className="absolute top-[-10px] h-[12px] w-[12px] rounded-full bg-[#1e293b]" style={{ left: wx - 6 }} />
      ))}
      {/* 炮管（随角度旋转，origin 在枢轴点） */}
      <div className="absolute left-0 top-0 h-0 w-0" style={{ transform: `rotate(${cannon.angle}rad)` }}>
        <div className="absolute top-[-9px] h-[18px] w-[52px] rounded-[8px] bg-[#475569]" style={{ left: 6 - recoil }} />
        <div className="absolute top-[-11px] h-[22px] w-[14px] rounded-[5px] bg-[#64748b]" style={{ left: 44 - recoil }} />
        {cannon.flash > 0 && (
          <div
            className="absolute rounded-full bg-[#fde047]"
            style={{ left: 62 - recoil - flashR, top: -flashR, width: flashR * 2, height: flashR * 2, opacity: cannon.flash }}
          />
        )}
      </div>
      {/* 顶盖 */}
      <div className="absolute left-[-20px] top-[-34px] h-[20px] w-[40px] rounded-t-full bg-[#64748b]" />
      <div className="absolute left-[-12px] top-[-26px] h-[12px] w-[24px] rounded-t-full bg-[#94a3b8]" />
    </div>
  );
}

export default function TypingCannonPage() {
  const tc = useTypingCannon();
  const navigate = useNavigate();
  const { run, over, enSave, reviewBook, topList, menuStats, voices, voiceName, viewport } = tc;

  /* 「主菜单」按钮：行为对齐 GameShell 返回逻辑（历史回退优先，直达时兜底大厅） */
  const goHub = () => {
    if (window.history.length > 1) navigate(-1);
    else window.location.href = `${import.meta.env.BASE_URL}`;
  };

  const { w, h } = viewport;
  const groundY = h - 64;
  const playing = run.phase === "playing";
  const paused = run.phase === "paused";
  const levelRun = isLevelRunMode(run.mode);
  const entry = run.entry;
  const shakeStyle =
    run.shake > 0
      ? { transform: `translate(${(Math.random() - 0.5) * run.shake}px, ${(Math.random() - 0.5) * run.shake}px)` }
      : undefined;

  /* 音色下拉：本地音色排前；记忆的选择不在列表时回退默认项（与静态线 fillVoiceSelect 一致） */
  const sortedVoices = [...voices].sort((a, b) => (isLocalVoice(b) ? 1 : 0) - (isLocalVoice(a) ? 1 : 0));
  const effectiveVoice = voices.some((v) => v.name === voiceName) ? voiceName : "";

  /* HUD 派生值（与静态线 drawHUD 一致） */
  const hudTitle = levelRun && entry
    ? (entry.direction === "recall" ? "🧠 " : entry.icon + " ") + entry.name
    : run.mode === "practice"
      ? "🅰️ 字母练习 · 第 " + Math.max(1, run.rounds + 1) + " 轮"
      : "第 " + run.level + " 关";
  const prog = run.mode === "practice" ? (run.kills % 26) / 26 : Math.min(1, run.kills / run.killsNeeded);
  const hSlots = levelRun ? 3 : 5;
  const comboScale = Math.min(1.3, 1 + run.combo * 0.015);

  /* 结算面板统计（与静态线 fillOverStats 一致） */
  const overLevelValue =
    run.mode === "review" || run.mode === "dictation" ? run.kills : run.mode === "level" ? run.levelIdx + 1 : run.mode === "practice" ? run.rounds : run.level;
  const overLevelKey = run.mode === "review" ? "复习词数" : run.mode === "dictation" ? "听写词数" : run.mode === "practice" ? "完成轮数" : "关卡";

  /* 错词本特训队列词数（已毕业词条不计入，与静态线 reviewCount 一致） */
  const reviewLeft = reviewCount(reviewBook);

  /* 草地格纹：静态线按 46px 步长错位铺 20×6 小块 */
  const groundDots: number[] = [];
  for (let x = 0; x < w; x += 46) groundDots.push(x + (x % 92));

  return (
    <GameShell title="单词大炮 - 游戏平台">
      <style>{TC_KEYFRAMES}</style>
      {/* 页面底色：静态线 body #7fc4ef */}
      <main
        className="fixed inset-0 z-[1] select-none overflow-hidden overscroll-none bg-[#7fc4ef] touch-manipulation [-webkit-tap-highlight-color:transparent]"
        style={{ fontFamily: FONT_UI }}
      >
        {/* 可抖动游戏层：等效静态线 canvas 内容 */}
        <div className="absolute inset-0" style={shakeStyle} onPointerDown={(e) => tc.onScenePointerDown(e.pointerType)}>
          {/* 天空三段渐变 */}
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,#7dd3fc_0%,#bae6fd_70%,#e0f2fe_100%)]" />
          {/* 太阳 + 光晕（圆心 W-110,100，半径 46/66） */}
          <div aria-hidden className="absolute h-[132px] w-[132px] rounded-full bg-[rgba(253,224,71,0.25)]" style={{ left: w - 176, top: 34 }}>
            <div className="absolute left-[20px] top-[20px] h-[92px] w-[92px] rounded-full bg-[#fde047]" />
          </div>
          {/* 淡云（装饰：CSS 漂移动画等效静态线逐帧推进） */}
          {CLOUD_DEFS.map((c, i) => (
            <div
              key={i}
              aria-hidden
              className="absolute left-0 will-change-transform [animation:tcCloudDrift_linear_infinite]"
              style={{ top: c.y, animationDuration: `${(w + 320) / c.v}s`, animationDelay: `${-(c.x0 + 160) / c.v}s` }}
            >
              <div
                className="absolute rounded-full bg-[rgba(255,255,255,0.85)]"
                style={{
                  left: -22 * c.s,
                  top: -22 * c.s,
                  width: 44 * c.s,
                  height: 44 * c.s,
                  boxShadow: `${26 * c.s}px ${-10 * c.s}px 0 ${-4 * c.s}px rgba(255,255,255,0.85), ${52 * c.s}px 0 0 ${-2 * c.s}px rgba(255,255,255,0.85), ${26 * c.s}px ${10 * c.s}px 0 0 rgba(255,255,255,0.85)`,
                }}
              />
            </div>
          ))}
          {/* 草地 + 亮边 + 格纹 */}
          <div aria-hidden className="absolute left-0 w-full bg-[#4ade80]" style={{ top: groundY, bottom: 0 }}>
            <div className="h-[10px] w-full bg-[#22c55e]" />
            {groundDots.map((dx, i) => (
              <div key={i} className="absolute h-[6px] w-[20px] bg-[rgba(0,0,0,0.08)]" style={{ left: dx, top: 22 }} />
            ))}
          </div>

          {/* 掉落词卡（绘制顺序与静态线一致：先出现的在下层） */}
          {run.items.map((it) => (
            <ItemView key={it.id} it={it} locked={run.lockId === it.id} onTap={tc.tapItem} />
          ))}

          {/* 炮弹 + 拖尾 */}
          {run.bullets.map((b) => (
            <div key={b.id}>
              {b.trail.map((p, i) => (
                <span
                  key={i}
                  aria-hidden
                  className="absolute rounded-full bg-[rgba(251,191,36,1)]"
                  style={{
                    left: p.x - (3 + i),
                    top: p.y - (3 + i),
                    width: (3 + i) * 2,
                    height: (3 + i) * 2,
                    opacity: ((i + 1) / b.trail.length) * 0.5,
                  }}
                />
              ))}
              <span aria-hidden className="absolute h-[14px] w-[14px] rounded-full bg-[#f59e0b]" style={{ left: b.x - 7, top: b.y - 7 }} />
              <span aria-hidden className="absolute h-[5px] w-[5px] rounded-full bg-[#fff7ed]" style={{ left: b.x - 4.5, top: b.y - 4.5 }} />
            </div>
          ))}

          <CannonView cannon={run.cannon} />

          {/* 粒子爆散 */}
          {run.parts.map((p) => (
            <span
              key={p.id}
              aria-hidden
              className="absolute rounded-full"
              style={{
                left: p.x - p.size,
                top: p.y - p.size,
                width: p.size * 2,
                height: p.size * 2,
                background: p.color,
                opacity: Math.max(0, Math.min(1, p.life)),
              }}
            />
          ))}

          {/* 飘字（加分 / 拼错提示 / 听写揭示）：白描边 + 原色填充 */}
          {run.floats.map((f) => (
            <span
              key={f.id}
              aria-hidden
              className="absolute -translate-x-1/2 -translate-y-1/2 font-bold leading-none"
              style={{
                left: f.x,
                top: f.y,
                color: f.color,
                fontSize: f.size,
                opacity: Math.max(0, Math.min(1, f.life)),
                WebkitTextStroke: "4px rgba(255,255,255,0.9)",
                paintOrder: "stroke",
                fontFamily: FONT_UI,
              }}
            >
              {f.text}
            </span>
          ))}
        </div>

        {/* HUD：静态线在 restore 之后绘制，不随画面抖动 */}
        {(playing || paused) && (
          <div className="pointer-events-none absolute inset-0 z-20">
            <div className="absolute left-[104px] top-[14px] text-[26px] font-bold leading-none text-[rgba(15,30,60,0.85)]">🏆 {run.score}</div>
            <div className="absolute inset-x-0 top-[16px] text-center text-[22px] font-bold leading-none text-[rgba(15,30,60,0.85)]">{hudTitle}</div>
            {/* 过关进度条 */}
            <div className="absolute left-1/2 top-[46px] h-[8px] w-[150px] -translate-x-1/2 rounded-[4px] bg-[rgba(15,30,60,0.25)]">
              <div className="h-full rounded-[4px] bg-[#0ea5e9]" style={{ width: `${prog * 100}%` }} />
            </div>
            {/* 生命：闯关/复习/听写 3 心，无尽/练习 5 心 */}
            <div aria-label={`剩余生命 ${run.lives} 颗心`} className="absolute right-[128px] top-[14px] text-[22px] leading-none">
              {"❤️".repeat(Math.max(0, Math.min(hSlots, run.lives)))}
              {"🖤".repeat(Math.max(0, hSlots - Math.max(0, Math.min(hSlots, run.lives))))}
            </div>
            {run.combo >= 3 && (
              <div
                className="absolute inset-x-0 top-[70px] text-center font-bold leading-none"
                style={{ fontSize: Math.round(20 * comboScale), color: run.combo >= 10 ? "#f59e0b" : "#0284c7" }}
              >
                {run.combo} 连击!
              </div>
            )}
            {/* 开场 / 过关提示条：alpha 随剩余时间淡出 */}
            {run.toast && (
              <div aria-live="polite" className="absolute inset-x-0 text-center" style={{ top: h / 2 - 110, opacity: Math.min(1, run.toast.t * 2) }}>
                <p
                  className="m-0 text-[44px] font-bold leading-none text-[#f59e0b]"
                  style={{ WebkitTextStroke: "6px #ffffff", paintOrder: "stroke", fontFamily: FONT_UI }}
                >
                  {run.toast.text}
                </p>
                <p className="absolute inset-x-0 top-[44px] m-0 text-[20px] leading-none text-[#334155]">{run.toast.sub}</p>
              </div>
            )}
          </div>
        )}

        {/* 暂停遮罩（静态线在 canvas 内绘制） */}
        {paused && (
          <div className="absolute inset-0 z-20 bg-[rgba(15,30,60,0.55)]">
            <p className="absolute inset-x-0 m-0 -translate-y-1/2 text-center text-[46px] font-bold leading-none text-white" style={{ top: h / 2 - 10 }}>
              ⏸ 已暂停
            </p>
            <p className="absolute inset-x-0 m-0 text-center text-[20px] leading-none text-[#cbd5e1]" style={{ top: h / 2 + 32 }}>
              按 P 继续
            </p>
          </div>
        )}

        {/* 悬浮回菜单按钮：仅进行中显示（与静态线 enTopBtn 一致） */}
        {(playing || paused) && (
          <button
            type="button"
            onClick={tc.showMenu}
            className="fixed right-[14px] top-[12px] z-30 cursor-pointer rounded-full border-0 bg-[rgba(255,255,255,0.88)] px-[14px] py-[8px] text-[13px] font-bold text-[#0f1e3c] shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition-transform active:scale-[0.94]"
          >
            🏠 回菜单
          </button>
        )}

        {/* 触屏软键盘隐藏输入框（物理键盘重复触发时由 hook 按 80ms 去重） */}
        <input
          ref={tc.mobileInputRef}
          className="fixed left-[-9999px] top-0 opacity-0"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-hidden="true"
          onInput={(e) => {
            const el = e.currentTarget;
            tc.onMobileInput(el.value);
            el.value = "";
          }}
        />

        {/* ==================== 选关菜单 ==================== */}
        {run.phase === "menu" && (
          <div className={OVERLAY_CLASS}>
            <div className={cn(PANEL_CLASS, HUB_PANEL_CLASS)}>
              <h1 className={PANEL_TITLE_CLASS}>
                单词大炮 <span className="text-[#f59e0b]">Typing Cannon</span>
              </h1>
              <p className={PANEL_SUB_CLASS}>🎁 用键盘打字，把掉下来的单词一个个击碎！</p>
              <div className={STATS_CLASS}>
                <Stat value={`⭐ ${enStarTotal(enSave, WORD_PACKS)}/${enLevelTotal(WORD_PACKS) * 3}`} label="闯关星星" />
                <Stat value={menuStats.best > 0 ? String(menuStats.best) : "—"} label="无尽最高分" />
                <Stat value={menuStats.pracBest > 0 ? `${menuStats.pracBest} 个` : "—"} label="字母练习纪录" />
              </div>
              <div className="rounded-[12px] bg-[#f1f5f9] px-[16px] py-[13px] text-left text-[14px] leading-[1.9] text-[#334155]" style={{ marginBottom: 12, padding: "11px 14px" }}>
                📖 <b className="text-[#0ea5e9]">闯关模式</b>：点下面的关卡开始！消灭关卡里的<b className="text-[#0ea5e9]">全部单词</b>就过关，
                剩的 ❤️ 越多星星越多，过关解锁<b className="text-[#0ea5e9]">下一关</b>。
                <br />
                🎓 <b className="text-[#0ea5e9]">四六级·日常高频</b>（🧠 词义回忆）：选自四六级词表里日常真正用得上的词，
                覆盖社交、居家、购物、天气、网络等场景。
                <br />
                🎯 <b className="text-[#0ea5e9]">日常高频核心</b>（🧠 词义回忆）：气泡显示<b className="text-[#0ea5e9]">中文释义</b>，凭回忆拼出单词；
                词出现时会先展示单词和音标，结算页还能复习本局生词。
                <br />
                📖 <b className="text-[#0ea5e9]">错词复习</b>：词义关里漏接 / 打错的词会自动进错词本，按记忆间隔排期复习——答对拉长间隔、答错重新排队，间隔拉到 21 天以上即毕业。
                <br />
                🔊 <b className="text-[#0ea5e9]">单词朗读</b>：单词掉下来时会自动读出发音，边听边打记得更牢；F2 一键静音，
                菜单下方可选<b className="text-[#0ea5e9]">朗读音色</b>（列出系统里已装的英语语音）。
                <br />
                🎧 <b className="text-[#0ea5e9]">听写挑战</b>（点成人词包分组上的"🎧 听写"）：听发音拼单词，点击气泡可重听。
                <br />
                🌪️ <b className="text-[#0ea5e9]">无尽模式</b>：没有终点，掉落越来越快，挑战最高分！
                <br />
                🅰️ <b className="text-[#0ea5e9]">字母练习</b>：掉下来的是<b className="text-[#0ea5e9]">单个字母</b>，看到哪个字母就按哪个键——把 A 到 Z 都打熟！
                <span className="text-[12.5px] text-[#94a3b8]">
                  <br />
                  玩法：看到单词直接打字，大炮自动打最危险的 · 点气泡可换目标 · Esc 放弃 · F1 暂停 · F2 静音
                </span>
              </div>

              {/* 选关网格：儿童包 4 段分组，成人包整包一组 + 听写入口 */}
              <div>
                {WORD_PACKS.map((pack) => {
                  const groups =
                    pack.id === KID_PACK_ID
                      ? KID_GROUP_LABELS
                      : [{ start: 0, label: pack.icon + " " + pack.name + (pack.tone === "adult" ? " · 🧠 词义回忆" : "") }];
                  return (
                    <Fragment key={pack.id}>
                      {groups.map((g) => {
                        const end = pack.id === KID_PACK_ID ? Math.min(g.start + 3, pack.levels.length) : pack.levels.length;
                        return (
                          <div key={pack.id + "-" + g.start}>
                            <div className={GROUP_LABEL_CLASS}>
                              <span>{g.label}</span>
                              {pack.tone === "adult" && tc.ttsAvailable() && (
                                <button type="button" onClick={() => tc.startDictation(pack.id)} className={DICTATION_BTN_CLASS}>
                                  🎧 听写
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-3 gap-[9px]">
                              {Array.from({ length: end - g.start }, (_, k) => g.start + k).map((i) => {
                                const lv = pack.levels[i];
                                const st = enStarsFor(enSave, pack.id, i);
                                const lock = !enUnlocked(enSave, pack.id, i);
                                return (
                                  <button
                                    key={i}
                                    type="button"
                                    disabled={lock}
                                    onClick={() => tc.startLevel(pack.id, i)}
                                    aria-label={`${i + 1}.${lv.name}${lock ? "，未解锁" : ""}`}
                                    className={LEVEL_CARD_CLASS}
                                  >
                                    <span className="text-[26px] leading-[1.2]">{lock ? "🔒" : lv.icon}</span>
                                    <span className="text-center text-[12px] font-bold text-[#334155]">
                                      {i + 1}.{lv.name}
                                    </span>
                                    <span className="text-[11px] tracking-[1px]">
                                      {[0, 1, 2].map((k) => (
                                        <i key={k} className={cn("not-italic", k < st ? "opacity-100" : "opacity-30 grayscale")}>
                                          ⭐
                                        </i>
                                      ))}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </Fragment>
                  );
                })}
              </div>

              {/* 音色下拉：无语音能力时整个区块隐藏 */}
              {tc.ttsAvailable() && (
                <div className="mb-[4px] mt-[10px] flex items-center justify-center gap-[8px] text-[14px] text-[#334155]">
                  <label htmlFor="typing-cannon-voice-select">🗣️ 单词朗读音色：</label>
                  <select
                    id="typing-cannon-voice-select"
                    value={effectiveVoice}
                    onChange={(e) => tc.changeVoice(e.target.value)}
                    className="max-w-[280px] cursor-pointer rounded-[10px] border-2 border-[#cbd5e1] bg-[#f8fafc] px-[10px] py-[6px] text-[13.5px] text-[#0f172a] outline-none focus:border-[#38bdf8]"
                  >
                    <option value="">🔊 系统默认音色</option>
                    {sortedVoices.map((v) => {
                      const local = isLocalVoice(v);
                      return (
                        <option key={v.name} value={v.name}>
                          {(local ? "⚡" : "☁️") + v.name + "（" + v.lang + (local ? " · 本地" : "") + "）"}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div className={BTN_ROW_CLASS}>
                <button type="button" onClick={tc.startGame} className={BTN_CLASS}>
                  🌪️ 无尽模式 ▶
                </button>
                <button type="button" onClick={tc.startPractice} className={BTN_PINK_CLASS}>
                  🅰️ 字母练习
                </button>
                <button type="button" onClick={tc.startReview} disabled={reviewLeft === 0} className={BTN_GREEN_CLASS}>
                  📖 错词复习（{reviewLeft}）
                </button>
              </div>
              <div className={cn(BTN_ROW_CLASS, "mt-[8px]")}>
                <button type="button" onClick={goHub} className={BTN_ALT_CLASS}>
                  🏠 主菜单
                </button>
              </div>
              <div className={BOARD_CLASS}>
                <h3 className={BOARD_TITLE_CLASS}>🏅 无尽模式 · 荣耀榜</h3>
                <BoardRows list={topList} highlight={-1} />
              </div>
            </div>
          </div>
        )}

        {/* ==================== 结算面板 ==================== */}
        {run.phase === "over" && over && (
          <div className={OVERLAY_CLASS}>
            <div className={PANEL_CLASS}>
              <h1 className={PANEL_TITLE_CLASS}>
                游戏结束 <span className="text-[#f59e0b]">Game Over</span>
              </h1>
              <p className={PANEL_SUB_CLASS}>{over.greet}</p>
              {over.showNew && <div className="mb-[8px] text-[15px] font-bold text-[#f59e0b]">🎉 新纪录！</div>}
              {/* 过关星星：逐个弹入（延迟 0.2s + i*0.25s） */}
              {over.stars !== null && (
                <div className="mb-[6px] mt-[2px] text-[44px] leading-[1.15] tracking-[5px]">
                  {[0, 1, 2].map((i) =>
                    i < over.stars! ? (
                      <i key={i} className="inline-block not-italic [animation:tcStarPop_0.55s_both]" style={{ animationDelay: `${(0.2 + i * 0.25).toFixed(2)}s` }}>
                        ⭐
                      </i>
                    ) : (
                      <i key={i} className="inline-block not-italic opacity-30 grayscale">
                        ☆
                      </i>
                    ),
                  )}
                </div>
              )}
              <div className={STATS_CLASS}>
                <Stat value={String(run.score)} label="得分" />
                <Stat value={String(overLevelValue)} label={overLevelKey} />
                <Stat value={`${computeAcc(run.typedOk, run.mistakes)}%`} label="准确率" />
                <Stat value={String(run.bestCombo)} label="最高连击" />
                <Stat value={String(computeWpm(run.typedOk, run.playTime))} label="WPM" />
              </div>

              {/* 本局生词：词义关 / 听写关展示，可点击发音 */}
              {over.words !== null && (
                <div className={BOARD_CLASS}>
                  <h3 className={BOARD_TITLE_CLASS}>{over.words.length > 0 ? `📖 本局生词（${over.words.length}）` : "📖 本局生词"}</h3>
                  {over.words.length === 0 ? (
                    <div className="py-[4px] text-center text-[13px] text-[#94a3b8]">本局零生词，漂亮！</div>
                  ) : (
                    /* 行容器：隔行底色按行序数（静态线 #enWords 内 nth-child 口径） */
                    <div>
                      {over.words.map((word) => (
                        <WordRow key={word.w} word={word} statusText={reviewStatusText(reviewBook[word.w])} canSpeak={tc.ttsAvailable()} onSay={tc.speakWord} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {over.showBoard && (
                <div className={BOARD_CLASS}>
                  <h3 className={BOARD_TITLE_CLASS}>🏅 无尽模式 · 荣耀榜</h3>
                  <BoardRows list={topList} highlight={over.rank} />
                </div>
              )}

              <div className={BTN_ROW_CLASS}>
                {over.showNext && (
                  <button type="button" onClick={tc.nextLevel} className={BTN_GREEN_CLASS}>
                    下一关 ▶
                  </button>
                )}
                <button type="button" onClick={tc.retry} className={BTN_CLASS}>
                  {over.retryText}
                </button>
                <button type="button" onClick={tc.showMenu} className={BTN_ALT_CLASS}>
                  🗂️ 关卡选择
                </button>
                <button type="button" onClick={goHub} className={BTN_ALT_CLASS}>
                  🏠 主菜单
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </GameShell>
  );
}

/* 结算生词行：单词 / 音标 / 释义 / 记忆状态徽标 / 点读按钮（与静态线 renderOverWords 一致） */
function WordRow({
  word,
  statusText,
  canSpeak,
  onSay,
}: {
  word: WordEntry;
  statusText: string;
  canSpeak: boolean;
  onSay: (text: string) => void;
}) {
  return (
    <div className="flex items-center gap-[8px] rounded-[8px] px-[8px] py-[5px] text-[14px] text-[#475569] odd:bg-[#f1f5f9]">
      <span className="min-w-[84px] text-left font-bold text-[#0f172a]" style={{ fontFamily: FONT_MONO }}>
        {word.w}
      </span>
      {word.ipa && (
        <span className="whitespace-nowrap text-[12px] text-[#64748b]" style={{ fontFamily: FONT_MONO }}>
          {word.ipa}
        </span>
      )}
      {word.zh && <span className="flex-1 text-left">{word.zh}</span>}
      {statusText && (
        <span className="flex-none whitespace-nowrap rounded-full bg-[#e0f2fe] px-[8px] py-[2px] text-[11px] leading-[1.6] text-[#0369a1]">{statusText}</span>
      )}
      {canSpeak && (
        <button type="button" title="朗读" onClick={() => onSay(word.w)} className={SAY_BTN_CLASS} aria-label={`朗读 ${word.w}`}>
          🔊
        </button>
      )}
    </div>
  );
}
