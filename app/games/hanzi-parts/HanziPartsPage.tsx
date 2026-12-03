/*
 * 汉字拼字（React 线重写）：玩法与视觉对齐静态线 src/hanzi-parts/。
 * 暖橙 + 米黄儿童识字风为该游戏自身视觉（游戏内容配色，允许硬编码）；
 * 圆角沿用全局 token（rounded-md=16px、rounded-lg=24px），阴影与配色用 arbitrary value。
 * 游戏专属关键帧（hz-shake / hz-pop / hz-drop / gameTipFadeIn）以组件内 <style> 注入。
 * 交互：点两个部件飞入合成台拼字、拼错抖动提示、目标卡点亮、过关结算与关卡选择，
 * 并复刻静态线 game-tip.js 的玩法提示条（首次展示、知道了关闭、右上角「?」重开）。
 */
import { Fragment, useEffect, useRef, useState } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { LEVEL_TOTAL, starRating } from "./logic";
import { useHanziParts } from "./useHanziParts";

/* 小标签（与静态线 .eyebrow / .label / .section-title 一致） */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#a8845c]";

/* 卡片软阴影（--hz-shadow-soft），多处以 Tailwind arbitrary value 复用 */
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(122,78,30,0.12)]";

/* 幽灵按钮 / 主按钮（与静态线 .ghost-btn / .primary-btn 一致） */
const GHOST_BTN_CLASS = `min-h-12 cursor-pointer rounded-md border-2 border-[#f0dcb8] bg-white font-bold text-[#4b3421] transition-[transform,opacity] duration-120 active:scale-[0.97] ${SOFT_SHADOW_CLASS}`;
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#ff8a3d] text-base font-extrabold text-white shadow-[0_14px_28px_rgba(240,112,24,0.3)] transition-transform duration-120 active:scale-[0.97]";

/* 飞行副本从部件卡原位起飞前的延迟（毫秒），保证过渡动画有起始帧（与静态线 setTimeout 16ms 一致） */
const FLY_START_DELAY_MS = 16;

/* 飞入合成台的浮动部件副本：视口坐标起点 + 飞向合成台中心的位移 */
interface FlyItem {
  part: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /* 是否已进入飞行阶段（延迟一帧设置，保证过渡从起点起飞） */
  flying: boolean;
}

/* 星级行：亮星金色、熄星淡棕（与静态线 renderStars 一致，index >= stars 为熄灭） */
function StarsRow({ value }: { value: number }) {
  return (
    <>
      {Array.from({ length: 3 }, (_, index) => (
        <span key={index} className={index >= value ? "text-[rgba(168,132,92,0.3)]" : undefined}>
          ★
        </span>
      ))}
    </>
  );
}

export default function HanziPartsPage() {
  const {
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
  } = useHanziParts();
  const stars = starRating(state.mistakes);

  /* 部件卡与合成台的 DOM 引用：飞行动画按视口坐标计算起止点 */
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const benchRef = useRef<HTMLDivElement | null>(null);
  const [flyItems, setFlyItems] = useState<FlyItem[]>([]);

  /* 选定两个部件后生成飞行副本，340ms 内飞向合成台（结算由 Hook 定时器驱动） */
  useEffect(() => {
    if (state.selected.length !== 2) {
      setFlyItems((prev) => (prev.length > 0 ? [] : prev));
      return;
    }
    const benchBox = benchRef.current?.getBoundingClientRect();
    if (!benchBox) return;
    const items: FlyItem[] = [];
    for (const index of state.selected) {
      const card = cardRefs.current[index];
      if (!card) return;
      const box = card.getBoundingClientRect();
      items.push({
        part: state.pool[index],
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        dx: 0,
        dy: 0,
        flying: false,
      });
    }
    const targetX = benchBox.left + benchBox.width / 2;
    const targetY = benchBox.top + benchBox.height / 2;
    for (const item of items) {
      item.dx = targetX - item.x;
      item.dy = targetY - item.y;
    }
    setFlyItems(items);
    /* 下一帧再设置目标位移，保证过渡动画从卡片原位起飞 */
    const startTimer = setTimeout(() => {
      setFlyItems((prev) => prev.map((item) => ({ ...item, flying: true })));
    }, FLY_START_DELAY_MS);
    return () => clearTimeout(startTimer);
  }, [state.selected, state.pool]);

  return (
    <GameShell title="汉字拼字 - 游戏平台">
      <style>{`
@keyframes hz-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}
@keyframes hz-pop{0%{transform:scale(0.45);opacity:0.2}70%{transform:scale(1.1);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes hz-drop{0%{transform:translateY(-10px) scale(0.8);opacity:0.3}100%{transform:translateY(0) scale(1);opacity:1}}
@keyframes gameTipFadeIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
`}</style>
      <div
        className="min-h-[100dvh] text-[#4b3421] [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]"
        style={{
          background:
            "radial-gradient(circle at 18% 6%, rgba(255, 185, 40, 0.22), transparent 40%), radial-gradient(circle at 86% 90%, rgba(47, 183, 141, 0.16), transparent 44%), linear-gradient(180deg, #fef6e7 0%, #fdeecd 100%)",
        }}
      >
        <main
          aria-label="汉字拼字"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[560px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(20px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Hanzi Parts</p>
              <h1 className="mt-1 mb-0 text-[30px] leading-[1.1]">汉字拼字</h1>
            </div>
            <div
              aria-label="当前关卡"
              className={cn(
                "inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full border-2 border-[#ff8a3d] bg-white px-4 font-extrabold text-[#f07018]",
                SOFT_SHADOW_CLASS,
              )}
            >
              第 {state.level} 关
            </div>
            <button
              type="button"
              onClick={reopenTip}
              aria-label="查看玩法说明"
              aria-controls="game-first-tip-bar"
              aria-expanded={tipVisible}
              className="ml-2 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-[#e8a33d] bg-[#fff7e6] text-[18px] leading-none font-extrabold text-[#b07a1e] transition-transform duration-150 active:scale-[0.92]"
            >
              ?
            </button>
          </header>

          {/* 玩法提示条（复刻静态线 game-tip.js 注入行为：插在页头之后） */}
          {tipVisible && (
            <section
              id="game-first-tip-bar"
              role="note"
              aria-label="玩法说明"
              className={cn(
                "mb-3.5 flex items-center gap-3 rounded-[14px] border-2 border-dashed border-[#e8a33d] bg-[#fff7e6] px-3.5 py-3 [animation:gameTipFadeIn_240ms_ease]",
              )}
            >
              <p className="m-0 flex-1 text-[13.5px] leading-[1.7] font-semibold text-[#6b4e16]">
                点下面两个部件试着拼字，日加月就能拼出明；拼中清单里的字就点亮，全部点亮就过关。
              </p>
              <button
                type="button"
                onClick={dismissTip}
                className="min-h-[44px] shrink-0 cursor-pointer rounded-full border-0 bg-[#e8a33d] px-4 text-sm font-extrabold text-[#5c4300] transition-transform duration-120 active:scale-[0.95]"
              >
                知道了
              </button>
            </section>
          )}

          <section aria-label="本局状态" className="grid grid-cols-3 gap-2">
            <article
              className={cn(
                "min-h-[66px] min-w-0 rounded-md border-2 border-[#f0dcb8] bg-white px-[9px] py-2.5",
                SOFT_SHADOW_CLASS,
              )}
            >
              <span className={cn(EYEBROW_CLASS, "block")}>目标进度</span>
              <strong className="mt-1.5 block text-[20px] leading-none">
                {state.foundCount}/{state.targets.length}
              </strong>
            </article>
            <article
              className={cn(
                "min-h-[66px] min-w-0 rounded-md border-2 border-[#f0dcb8] bg-white px-[9px] py-2.5",
                SOFT_SHADOW_CLASS,
              )}
            >
              <span className={cn(EYEBROW_CLASS, "block")}>失误</span>
              <strong className="mt-1.5 block text-[20px] leading-none">{state.mistakes}</strong>
            </article>
            <article
              className={cn(
                "min-h-[66px] min-w-0 rounded-md border-2 border-[#f0dcb8] bg-white px-[9px] py-2.5",
                SOFT_SHADOW_CLASS,
              )}
            >
              <span className={cn(EYEBROW_CLASS, "block")}>当前星级</span>
              <strong
                aria-label={`${stars} 星`}
                className="mt-1.5 block text-[18px] leading-none tracking-[0.12em] text-[#ffb928]"
              >
                <StarsRow value={stars} />
              </strong>
            </article>
          </section>

          <section aria-label="目标清单">
            <p className={cn(EYEBROW_CLASS, "mb-2")}>本关目标</p>
            <div className="flex flex-wrap gap-2.5">
              {state.targets.map((entry, index) => {
                const found = state.foundFlags[index];
                return (
                  <div
                    key={entry.char}
                    aria-label={found ? `已拼出 ${entry.char}` : `目标字 ${entry.char}，待拼出`}
                    className={cn(
                      "flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-md border-2 p-2.5 text-center [flex:1_1_88px] [transition:border-color_200ms_ease,background-color_200ms_ease,box-shadow_220ms_ease] max-[360px]:min-w-[80px]",
                      found
                        ? "border-solid border-[#2fb78d] bg-[rgba(47,183,141,0.16)] shadow-[0_8px_18px_rgba(122,78,30,0.12)] [animation:hz-pop_460ms_ease]"
                        : "border-dashed border-[#f0dcb8] bg-[#fffaf1]",
                    )}
                  >
                    <span
                      className={cn(
                        "text-[13px] leading-none font-bold",
                        found ? "text-[#1d8f6c]" : "text-[#a8845c]",
                      )}
                    >
                      {found ? entry.pinyin : "？"}
                    </span>
                    <strong
                      className={cn(
                        "text-[34px] leading-[1.1]",
                        found ? "text-[#4b3421]" : "font-normal text-[rgba(168,132,92,0.3)]",
                      )}
                    >
                      {found ? entry.char : "？"}
                    </strong>
                    <span
                      className={cn(
                        "text-xs leading-[1.2]",
                        found ? "text-[#1d8f6c]" : "text-[#a8845c]",
                      )}
                    >
                      {found ? entry.word : "待拼出"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-label="合成台" className="flex flex-col">
            <p className={cn(EYEBROW_CLASS, "mb-2")}>合成台</p>
            <div
              ref={benchRef}
              className={cn(
                "flex min-h-[88px] items-center justify-center rounded-lg border-2 border-dashed px-3 py-2.5 [transition:background-color_180ms_ease]",
                state.benchError
                  ? "border-[#e5533c] bg-[rgba(229,83,60,0.12)]"
                  : "border-[#ff8a3d] bg-white",
                SOFT_SHADOW_CLASS,
              )}
            >
              {state.benchMode === "result" && state.benchResult ? (
                <div className="flex items-center justify-center gap-3.5 [animation:hz-pop_460ms_ease]">
                  <strong className="text-[44px] leading-none text-[#f07018]">
                    {state.benchResult.char}
                  </strong>
                  <span className="text-[15px] font-bold text-[#a8845c]">
                    {state.benchResult.pinyin} · {state.benchResult.word}
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3">
                  {[0, 1].map((slotIndex) => {
                    const part = state.benchParts[slotIndex];
                    return (
                      <Fragment key={slotIndex}>
                        {slotIndex === 1 && (
                          <span className="text-2xl font-extrabold text-[#ff8a3d]">+</span>
                        )}
                        {part ? (
                          <span className="inline-flex h-[60px] min-w-[60px] items-center justify-center rounded-md border-2 border-[#ff8a3d] bg-[rgba(255,138,61,0.16)] px-2.5 text-[32px] font-extrabold text-[#4b3421] [animation:hz-drop_240ms_ease]">
                            {part}
                          </span>
                        ) : (
                          <span className="inline-flex size-[60px] items-center justify-center rounded-md border-2 border-dashed border-[#f0dcb8] text-[26px] font-extrabold text-[rgba(168,132,92,0.3)]">
                            ？
                          </span>
                        )}
                      </Fragment>
                    );
                  })}
                </div>
              )}
            </div>
            <p
              className={cn(
                "mt-2 mb-0 min-h-5 text-center text-[13px] leading-[1.5]",
                state.benchError ? "text-[#e5533c]" : "text-[#a8845c]",
              )}
            >
              {state.benchMessage}
            </p>
          </section>

          <section aria-label="部件池">
            <p className={cn(EYEBROW_CLASS, "mb-2")}>部件池</p>
            <div className="grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(76px,1fr))] max-[360px]:[grid-template-columns:repeat(auto-fill,minmax(64px,1fr))]">
              {state.pool.map((part, index) => {
                const used = state.used[index];
                const isSelected = state.selected.includes(index);
                const isShaking = state.shakeIndexes.includes(index);
                return (
                  <button
                    key={part}
                    ref={(element) => {
                      cardRefs.current[index] = element;
                    }}
                    type="button"
                    aria-label={`部件 ${part}`}
                    disabled={used}
                    onClick={() => tapPart(index)}
                    className={cn(
                      "min-h-[72px] cursor-pointer rounded-md border-2 bg-white px-1 py-1.5 text-[34px] leading-none font-extrabold text-[#4b3421] [transition:transform_120ms_ease,border-color_160ms_ease,box-shadow_160ms_ease,opacity_160ms_ease] active:scale-[0.94] disabled:cursor-not-allowed",
                      SOFT_SHADOW_CLASS,
                      isSelected &&
                        "-translate-y-1 border-[#ff8a3d] bg-[rgba(255,138,61,0.16)] shadow-[0_0_0_4px_rgba(255,138,61,0.16),0_8px_18px_rgba(122,78,30,0.12)]",
                      isShaking &&
                        "[animation:hz-shake_440ms_ease] border-[#e5533c] text-[#e5533c]",
                      used && "opacity-[0.32] shadow-none",
                    )}
                  >
                    {part}
                  </button>
                );
              })}
            </div>
          </section>

          <p className="m-0 text-center text-[13px] leading-[1.55] text-[#a8845c]">
            点两个部件试一试：拼出目标清单里的字就能点亮它，顺序无所谓。
          </p>

          <footer className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 飞入合成台的浮动部件副本（与静态线 .fly-part 一致：固定定位、不可交互） */}
        {flyItems.map((item, index) => (
          <div
            key={`${item.part}-${index}`}
            className={cn(
              "pointer-events-none fixed z-40 flex size-16 items-center justify-center rounded-md border-2 border-[#ff8a3d] bg-white text-[32px] font-extrabold text-[#4b3421] [margin:-32px_0_0_-32px] [transition:transform_300ms_cubic-bezier(0.5,0,0.6,1),opacity_300ms_ease]",
              SOFT_SHADOW_CLASS,
              item.flying && "opacity-[0.35]",
            )}
            style={{
              left: item.x,
              top: item.y,
              transform: item.flying
                ? `translate(${item.dx}px, ${item.dy}px) scale(0.45)`
                : undefined,
            }}
          >
            {item.part}
          </div>
        ))}

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时 650ms 控制 */}
        {state.showWin && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(75,52,33,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="win-title"
              className="max-h-[86vh] w-full max-w-[480px] overflow-y-auto rounded-[28px] border-2 border-[#f0dcb8] bg-white p-6 shadow-[0_16px_34px_rgba(122,78,30,0.16)]"
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="win-title" className="mt-1 mb-0 text-[26px] leading-[1.1]">
                合字成功！
              </h2>
              <p
                aria-label={`${state.savedStars} 星`}
                className="mt-2.5 mb-0 text-[30px] leading-none tracking-[0.2em] text-[#ffb928]"
              >
                <StarsRow value={state.savedStars} />
              </p>
              <p className="mt-2.5 mb-0 text-sm text-[#a8845c]">
                失误 <strong className="text-[#4b3421]">{state.mistakes}</strong> 次
              </p>
              <div className="mt-3.5 flex flex-col gap-2">
                {state.targets.map((entry) => (
                  <div
                    key={entry.char}
                    className="flex items-center gap-3 rounded-md border-2 border-[#f0dcb8] bg-[#fffaf1] px-3 py-2.5"
                  >
                    <strong className="text-[26px] leading-none">{entry.char}</strong>
                    <span className="text-sm font-bold text-[#a8845c]">
                      {entry.pinyin} · {entry.word}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                  再玩一次
                </button>
                {/* 与静态线一致：最后一关不展示「下一关」（主按钮仅一个时占满整行） */}
                {state.level < LEVEL_TOTAL ? (
                  <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                    下一关
                  </button>
                ) : (
                  <span />
                )}
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：12 关全列出，未解锁禁用，星级快照打开时读取 */}
        {pickerOpen && (
          <section className="fixed inset-0 z-20 flex items-end justify-center bg-[rgba(75,52,33,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="level-title"
              className="max-h-[86vh] w-full max-w-[480px] overflow-y-auto rounded-[28px] border-2 border-[#f0dcb8] bg-white p-6 shadow-[0_16px_34px_rgba(122,78,30,0.16)]"
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="level-title" className="mt-1 mb-0 text-[26px] leading-[1.1]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2 overflow-y-auto">
                {Array.from({ length: LEVEL_TOTAL }, (_, index) => index + 1).map((level) => {
                  const locked = level > pickerUnlocked;
                  const levelStars = pickerStars[level - 1] ?? 0;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={locked}
                      aria-label={
                        locked ? `第 ${level} 关，未解锁` : `第 ${level} 关，已获得 ${levelStars} 星`
                      }
                      onClick={() => selectLevel(level)}
                      className={cn(
                        "flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-md border-2 border-[#f0dcb8] bg-[#fffaf1] px-1 py-1.5 font-extrabold text-[#4b3421]",
                        level === state.level && "border-[#ff8a3d] bg-[rgba(255,138,61,0.16)]",
                        locked && "cursor-not-allowed opacity-[0.55]",
                      )}
                    >
                      <span className="text-[18px] leading-none">{level}</span>
                      <span className="text-xs leading-none tracking-[0.1em] text-[#ffb928]">
                        {locked ? "🔒" : levelStars > 0 ? "★".repeat(levelStars) : "·"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={closeLevels}
                  className={cn(PRIMARY_BTN_CLASS, "col-span-full")}
                >
                  返回游戏
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </GameShell>
  );
}
