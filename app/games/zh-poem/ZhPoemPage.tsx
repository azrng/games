/*
 * 点字成诗（React 线重写）：玩法与视觉逐值对齐静态线 src/zh-poem/。
 * 静态线整页 canvas 命令式绘制，此处等效为 React DOM：天空 / 朱砂太阳 / 云朵 / 书案诗句条 /
 * 掉落字牌 / 飞字 / 粒子 / 飘字 / HUD 全部按静态线取值还原；字牌为真实按钮（pointerdown 低延迟点选）。
 * 云朵为纯装饰，改用 CSS 漂移动画（视觉等效，见汇报偏差说明）；
 * 画面抖动沿用静态线口径：只抖游戏层（canvas 内容），HUD 在 restore 之后绘制、不参与抖动。
 * 宣纸米色天空与朱砂暖色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）。
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { CHAR_CELL, flyPosition, swayOffset } from "./logic";
import { useZhPoem } from "./useZhPoem";

/* 云朵漂移关键帧：左界 -180px 出画，右界出画后循环（对应静态线 wrap 到 -180） */
const ZH_KEYFRAMES = `
@keyframes zhCloudDrift {
  from { transform: translateX(-180px); }
  to { transform: translateX(calc(100vw + 180px)); }
}
`;

/* 字体与静态线一致：页面整体 / 米字格字体 */
const FONT_UI = '"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif';
const FONT_HEI = '"Microsoft YaHei","PingFang SC",sans-serif';

/* 诗句字符格间距（格宽 52 + 间距 6 = 58，与静态线绘制一致） */
const CELL_PITCH = CHAR_CELL.width + CHAR_CELL.gap;

/* 云朵初始参数：静态线为随机生成（x0 0-2000 / y 30-230 / s 0.5-1.3 / v 5-15px/s），
 * React 线取固定一组同分布值保证稳定渲染；漂移时长按 (视宽+360)/v 换算，负延时等效初始相位 */
const CLOUD_DEFS = [
  { x0: 140, y: 52, s: 0.9, v: 8 },
  { x0: 620, y: 168, s: 0.6, v: 13 },
  { x0: 1100, y: 96, s: 1.2, v: 6 },
  { x0: 1700, y: 210, s: 0.7, v: 11 },
  { x0: 380, y: 232, s: 1.05, v: 7 },
  { x0: 1450, y: 40, s: 0.5, v: 15 },
  { x0: 860, y: 188, s: 0.8, v: 10 },
];

/* 弹层 / 面板 / 按钮：逐值对齐静态线 style.css */
const OVERLAY_CLASS =
  "fixed inset-0 z-40 flex items-center justify-center bg-[rgba(15,30,60,0.45)] p-4 backdrop-blur-[4px]";
const PANEL_CLASS =
  "max-h-[94vh] w-[min(100%,560px)] overflow-y-auto rounded-[20px] bg-white px-[40px] py-[32px] text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)] max-[600px]:px-5";
const PANEL_TITLE_CLASS = "m-0 mb-[6px] text-[34px] font-bold leading-[1.3] text-[#1e3a5f]";
const PANEL_SUB_CLASS = "m-0 mb-[16px] text-[14px] text-[#64748b]";
const STATS_CLASS = "mt-[14px] mb-[18px] flex justify-center gap-[22px]";
const BTN_ROW_CLASS = "mt-[4px] flex flex-wrap justify-center gap-[10px]";
/* 开始 / 重开按钮：静态线在默认蓝按钮上以内联紫色渐变覆盖，React 线直接内化该终态 */
const BTN_PURPLE_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[38px] py-[12px] text-[19px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#a78bfa,#7c3aed)] shadow-[0_6px_0_#4c1d95] active:translate-y-[4px] active:shadow-[0_2px_0_#4c1d95]";
const BTN_ALT_CLASS =
  "inline-block cursor-pointer rounded-full border-0 px-[20px] py-[9px] text-[14px] font-bold text-white transition-transform duration-[80ms] bg-[linear-gradient(180deg,#94a3b8,#64748b)] shadow-[0_6px_0_#334155] active:translate-y-[4px] active:shadow-[0_2px_0_#334155]";

/* 结算 / 开始页通用统计项 */
function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="text-center">
      <div className="text-[26px] font-bold leading-none text-[#0284c7]">{value}</div>
      <div className="mt-[2px] text-[12px] text-[#94a3b8]">{label}</div>
    </div>
  );
}

export default function ZhPoemPage() {
  const { state, save, result, viewport, startRun, hitTile, backToMenu } = useZhPoem();
  const navigate = useNavigate();
  /* 云朵漂移时长按初始视宽换算，一次捕获即可（装饰元素无需随窗口精确重排） */
  const [cloudW] = useState(() => window.innerWidth);

  /* 「主菜单」按钮：行为对齐 GameShell 返回逻辑（历史回退优先，直达时兜底大厅） */
  const goHub = () => {
    if (window.history.length > 1) navigate(-1);
    else window.location.href = `${import.meta.env.BASE_URL}`;
  };

  const { h } = viewport;
  const q = state.q;
  /* 静态线诗句条内容在 menu 态回退为通用提示（Z.q && state !== 'menu' 口径） */
  const showPhrase = q !== null && state.phase !== "menu";
  const done = state.stage === 2;
  const flyPos = state.stage === 1 && state.fly ? flyPosition(state.fly, state.stageT) : null;
  const phraseTotal = q
    ? q.phrase.length * CHAR_CELL.width + (q.phrase.length - 1) * CHAR_CELL.gap
    : 0;
  /* 画面抖动（随机抖幅与静态线逐帧一致；shake 为 0 时不位移） */
  const shakeStyle =
    state.shake > 0
      ? { transform: `translate(${(Math.random() - 0.5) * state.shake}px, ${(Math.random() - 0.5) * state.shake}px)` }
      : undefined;
  const hearts = Math.max(0, Math.min(3, state.hearts));

  return (
    <GameShell title="点字成诗 - 游戏平台">
      <style>{ZH_KEYFRAMES}</style>
      {/* 页面底色：静态线 body #7fc4ef（抖动露边时与静态线一致地透出蓝色） */}
      <div
        className="fixed inset-0 z-[1] select-none overflow-hidden overscroll-none bg-[#7fc4ef] touch-manipulation [-webkit-tap-highlight-color:transparent]"
        style={{ fontFamily: FONT_UI }}
      >
        {/* 可抖动游戏层：等效静态线 canvas 内容（天空 / 太阳 / 云 / 诗句条 / 字牌 / 粒子） */}
        <div className="absolute inset-0" style={shakeStyle}>
          {/* 宣纸天空 */}
          <div
            aria-hidden
            className="absolute inset-0 bg-[linear-gradient(180deg,#fdf7e7_0%,#faf0d7_75%,#f3e3bd_100%)]"
          />
          {/* 朱砂太阳 + 光晕 */}
          <div aria-hidden className="absolute" style={{ right: 68, top: 34, width: 124, height: 124 }}>
            <div className="absolute inset-0 rounded-full bg-[rgba(230,120,80,0.18)]" />
            <div className="absolute rounded-full bg-[rgba(230,120,80,0.9)]" style={{ left: 22, top: 22, width: 80, height: 80 }} />
          </div>
          {/* 淡云（装饰：CSS 漂移动画等效静态线逐帧推进） */}
          {CLOUD_DEFS.map((c, i) => (
            <div
              key={i}
              aria-hidden
              className="absolute left-0 will-change-transform [animation:zhCloudDrift_linear_infinite]"
              style={{ top: c.y, animationDuration: `${(cloudW + 360) / c.v}s`, animationDelay: `${-(c.x0 + 180) / c.v}s` }}
            >
              <div
                className="absolute rounded-full bg-[rgba(255,255,255,0.8)]"
                style={{
                  left: -20 * c.s,
                  top: -20 * c.s,
                  width: 40 * c.s,
                  height: 40 * c.s,
                  boxShadow: `${24 * c.s}px ${-9 * c.s}px 0 ${-4 * c.s}px rgba(255,255,255,0.8), ${48 * c.s}px 0 0 ${-2 * c.s}px rgba(255,255,255,0.8), ${24 * c.s}px ${9 * c.s}px 0 0 rgba(255,255,255,0.8)`,
                }}
              />
            </div>
          ))}

          {/* 书案 + 诗句条 */}
          <div aria-hidden className="absolute bottom-0 left-0 h-[26px] w-full bg-[#e2c79b]">
            <div className="h-[5px] w-full bg-[#c9a878]" />
          </div>
          <div className="absolute bottom-[32px] left-[20px] right-[20px] h-[100px] rounded-[20px] border-[3px] border-[#b45309] bg-[rgba(255,255,255,0.96)]">
            <div aria-hidden className="pointer-events-none absolute inset-[7px] rounded-[14px] border-[1.5px] border-[rgba(180,83,9,0.35)]" />
            {/* 缺字提示 / 答对后的诗名出处 / 菜单态通用提示（中心点与静态线一致） */}
            {showPhrase && state.stage === 0 && (
              <p className="absolute left-0 top-[16px] w-full -translate-y-1/2 text-center text-[13px] leading-none text-[#b08a5a]">
                这里缺一个字，天上掉下来的字里点出它！
              </p>
            )}
            {showPhrase && state.stage === 2 && q?.meta && (
              <p className="absolute left-0 top-[14px] w-full -translate-y-1/2 text-center text-[15px] font-bold leading-none text-[#9a6a35]">
                ——《{q.meta}》
              </p>
            )}
            {!showPhrase && (
              <p className="absolute left-0 top-[44px] w-full -translate-y-1/2 text-center text-[15px] leading-none text-[#b39a72]">
                📜 词语或诗句缺了一个字——天上掉下来的字里，点出正确的那个！
              </p>
            )}
            {/* 诗句字符格：空格虚线框，答对后绿框亮字 */}
            {showPhrase && q && (
              <div
                className="absolute left-1/2 top-[33px] h-[50px]"
                style={{ width: phraseTotal, marginLeft: -phraseTotal / 2, fontFamily: FONT_HEI }}
              >
                {q.phrase.split("").map((ch, i) =>
                  i === q.blank ? (
                    <span
                      key={i}
                      className="absolute top-0 flex h-[50px] w-[44px] items-center justify-center rounded-[10px] border-[2.5px]"
                      style={{
                        left: i * CELL_PITCH + 4,
                        borderColor: done ? "#16a34a" : "#d97706",
                        background: done ? "#dcfce7" : "#fef3c7",
                        borderStyle: done ? "solid" : "dashed",
                      }}
                    >
                      <span
                        className="leading-none"
                        style={{ color: done ? "#15803d" : "#d9b98a", fontSize: done ? 42 : 36, fontWeight: done ? 700 : 400 }}
                      >
                        {done ? q.answer : "？"}
                      </span>
                    </span>
                  ) : (
                    <span
                      key={i}
                      className="absolute top-0 flex h-[50px] w-[52px] items-center justify-center text-[42px] font-bold leading-none text-[#4a2f1b]"
                      style={{ left: i * CELL_PITCH }}
                    >
                      {ch}
                    </span>
                  ),
                )}
              </div>
            )}
          </div>

          {/* 掉落的字牌：真实按钮（pointerdown 低延迟对齐静态线），68px 命中区 ≈ 静态半径 34 */}
          {state.tiles.map((o) => {
            const dx = o.x + swayOffset(o.y, o.seed);
            return (
              <button
                key={o.id}
                type="button"
                aria-label={`字牌 ${o.ch}`}
                onPointerDown={() => hitTile(o.id)}
                onClick={() => hitTile(o.id)}
                className="absolute z-10 flex h-[68px] w-[68px] cursor-pointer items-center justify-center border-0 bg-transparent p-0"
                style={{ left: dx - 34, top: o.y - 34 }}
              >
                <span
                  className="flex h-[62px] w-[62px] items-center justify-center rounded-[14px] border-[2.5px] border-[#c9a876] bg-[rgba(255,253,246,0.97)] text-[40px] font-bold leading-none text-[#4a2f1b]"
                  style={{ fontFamily: FONT_HEI }}
                >
                  {o.ch}
                </span>
              </button>
            );
          })}

          {/* 飞字动画（答对）：字牌沿 smoothstep + 弧顶飞进空格 */}
          {flyPos && state.fly && (
            <div
              aria-hidden
              className="pointer-events-none absolute z-10 flex h-[68px] w-[68px] items-center justify-center"
              style={{ left: flyPos.x - 34, top: flyPos.y - 34 }}
            >
              <span
                className="flex h-[62px] w-[62px] items-center justify-center rounded-[14px] border-[3px] border-[#f59e0b] bg-[rgba(255,253,246,0.97)] text-[40px] font-bold leading-none text-[#4a2f1b]"
                style={{ fontFamily: FONT_HEI }}
              >
                {state.fly.ch}
              </span>
            </div>
          )}

          {/* 粒子爆散 */}
          {state.parts.map((p) => (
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

          {/* 飘字（加分 / 连击 / 提示）：白描边 + 原色填充 */}
          {state.floats.map((f) => (
            <span
              key={f.id}
              aria-hidden
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 font-bold leading-none"
              style={{
                left: f.x,
                top: f.y,
                color: f.color,
                fontSize: f.size,
                opacity: Math.max(0, Math.min(1, f.life)),
                WebkitTextStroke: "4px rgba(255,255,255,0.9)",
                paintOrder: "stroke",
                fontFamily: FONT_HEI,
              }}
            >
              {f.text}
            </span>
          ))}
        </div>

        {/* HUD：静态线在 restore 之后绘制，不随画面抖动 */}
        {state.phase === "playing" && (
          <div className="pointer-events-none absolute inset-0 z-20">
            <div className="absolute left-[104px] top-[14px] text-[26px] font-bold leading-none text-[rgba(74,47,27,0.9)]" style={{ fontFamily: FONT_HEI }}>
              🏆 {state.score}
            </div>
            <div className="absolute left-0 top-[16px] w-full text-center text-[22px] font-bold leading-none text-[rgba(74,47,27,0.9)]" style={{ fontFamily: FONT_HEI }}>
              第 {state.rounds + 1} 轮 · 第 {state.groups + 1} 组
            </div>
            {/* 本轮进度：每 5 组算一轮 */}
            <div className="absolute left-1/2 top-[46px] h-[8px] w-[150px] -translate-x-1/2 rounded-[4px] bg-[rgba(74,47,27,0.18)]">
              <div className="h-full rounded-[4px] bg-[#c2410c]" style={{ width: `${((state.groups % 5) / 5) * 100}%` }} />
            </div>
            <div aria-label={`剩余机会 ${state.hearts} 颗心`} className="absolute right-[128px] top-[14px] text-[22px] leading-none">
              {"❤️".repeat(hearts)}
              {"🖤".repeat(3 - hearts)}
            </div>
            {state.combo >= 3 && (
              <div className="absolute left-0 top-[68px] w-full text-center text-[24px] font-bold leading-none text-[#c2410c]" style={{ fontFamily: FONT_HEI }}>
                {state.combo} 连击！
              </div>
            )}
            {/* 开场 / 过轮提示条：alpha 随剩余时间淡出 */}
            {state.toast && (
              <div
                aria-live="polite"
                className="absolute left-0 w-full text-center"
                style={{ top: h / 2 - 130, opacity: Math.min(1, state.toast.t * 2) }}
              >
                <p
                  className="m-0 text-[44px] font-bold leading-none text-[#b45309]"
                  style={{ WebkitTextStroke: "6px rgba(255,255,255,0.92)", paintOrder: "stroke", fontFamily: FONT_HEI }}
                >
                  {state.toast.text}
                </p>
                <p className="m-0 text-[20px] leading-none text-[#8a5a2b]" style={{ fontFamily: FONT_HEI }}>
                  {state.toast.sub}
                </p>
              </div>
            )}
          </div>
        )}

        {/* 悬浮回菜单按钮：仅进行中显示（与静态线 zhTopBtn 一致） */}
        {state.phase === "playing" && (
          <button
            type="button"
            onClick={backToMenu}
            className="fixed right-[14px] top-[12px] z-30 cursor-pointer rounded-full border-0 bg-[rgba(255,255,255,0.88)] px-[14px] py-[8px] text-[13px] font-bold text-[#0f1e3c] shadow-[0_2px_8px_rgba(0,0,0,0.25)] transition-transform active:scale-[0.94]"
          >
            🏠 回菜单
          </button>
        )}

        {/* ==================== 开始页 ==================== */}
        {state.phase === "menu" && (
          <div className={OVERLAY_CLASS}>
            <div className={cn(PANEL_CLASS, "w-[min(100%,800px)]")}>
              <h1 className={PANEL_TITLE_CLASS}>
                <span className="text-[#7c3aed]">点字成诗</span> <span className="text-[#f59e0b]">Zh Zi Bang Bang</span>
              </h1>
              <p className={PANEL_SUB_CLASS}>🎋 读一读下面的词语或诗句，天上掉下来的字里，点出正确的那个！</p>
              <div className={STATS_CLASS}>
                <Stat value={save.bestScore > 0 ? String(save.bestScore) : "—"} label="最高得分" />
                <Stat value={save.bestGroups > 0 ? `${save.bestGroups} 组` : "—"} label="最多组数" />
                <Stat value={save.bestRounds > 0 ? `${save.bestRounds} 轮` : "—"} label="最多轮数" />
              </div>
              <div className="mb-[12px] rounded-[12px] bg-[#f1f5f9] px-[14px] py-[11px] text-left text-[14px] leading-[1.9] text-[#334155]">
                ✏️ <b className="text-[#0ea5e9]">玩法</b>：屏幕下方出现<b className="text-[#0ea5e9]">一个词语</b>或
                <b className="text-[#0ea5e9]">一句古诗</b>，里面缺了一个字。
                <br />
                ☁️ 天上会掉下来几个<b className="text-[#0ea5e9]">字牌</b>，其中只有<b className="text-[#0ea5e9]">一个是对的</b>——
                <br />
                💡 <b className="text-[#0ea5e9]">点对的字</b>：它飞进诗句，开始下一组！　💔{" "}
                <b className="text-[#0ea5e9]">点到错的</b>：扣一颗心。
                <br />
                🧧 每组 +20 分，连点对得分更高！每 5 组算一轮，比比谁认得更多字！
                <span className="text-[12.5px] text-[#94a3b8]">
                  <br />
                  玩法：看到题目先读一读，想好缺的字再点点看 · 掉下来的对字没接到也没关系，还会再掉
                </span>
              </div>
              <div className={BTN_ROW_CLASS}>
                <button type="button" onClick={startRun} className={BTN_PURPLE_CLASS}>
                  📜 开始点字 ▶
                </button>
              </div>
              <div className={cn(BTN_ROW_CLASS, "mt-[8px]")}>
                <button type="button" onClick={goHub} className={BTN_ALT_CLASS}>
                  🏠 主菜单
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 结算页 ==================== */}
        {state.phase === "over" && result && (
          <div className={OVERLAY_CLASS}>
            <div className={PANEL_CLASS}>
              <h1 className={PANEL_TITLE_CLASS}>
                游戏结束 <span className="text-[#f59e0b]">Game Over</span>
              </h1>
              <p className={PANEL_SUB_CLASS}>{result.greeting}</p>
              {result.isNew && <div className="mb-[8px] text-[15px] font-bold text-[#f59e0b]">🎉 新纪录！</div>}
              <div className={STATS_CLASS}>
                <Stat value={String(state.score)} label="得分" />
                <Stat value={String(state.groups)} label="完成组数" />
                <Stat value={String(state.rounds)} label="完成轮数" />
                <Stat value={String(state.bestCombo)} label="最高连击" />
                <Stat value={`${result.acc}%`} label="准确率" />
              </div>
              <div className={BTN_ROW_CLASS}>
                <button type="button" onClick={startRun} className={BTN_PURPLE_CLASS}>
                  再来一局 ↻
                </button>
                <button type="button" onClick={backToMenu} className={BTN_ALT_CLASS}>
                  📜 开始页
                </button>
                <button type="button" onClick={goHub} className={BTN_ALT_CLASS}>
                  🏠 主菜单
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
