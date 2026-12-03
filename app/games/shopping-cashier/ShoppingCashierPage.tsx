/*
 * 购物小掌柜（React 线重写）：玩法与视觉逐值对齐静态线 src/shopping-cashier/。
 * 暖橙糖果铺配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码）；
 * 布局间距 / 圆角 / 阴影对齐静态线 style.css，本游戏专属 @keyframes（scCheer / scShake / scPop）
 * 由页面自带 <style> 承载，不改共享样式文件。
 * 交互：点面额付款（点台面标签可撤回）、凑整支付与找零输入两阶段、清空可退出找零重付（不计失误）、
 * 失误减星、累计 4 次失误温和回退重开、重开 / 关卡选择 / 结算推进与解锁。
 */
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import { ALL_DENOMINATIONS, ORDERS_PER_LEVEL, levelConfig, levelCount } from "./logic";
import { useShoppingCashier } from "./useShoppingCashier";

/* 静态线 cheer / shake / pop 的重写（加 sc 前缀防全局冲突）：仅本游戏使用 */
const CASHIER_KEYFRAMES = `
@keyframes scCheer {
  0% { transform: scale(1); }
  35% { transform: scale(1.04); }
  70% { transform: scale(0.99); }
  100% { transform: scale(1); }
}
@keyframes scShake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  75% { transform: translateX(5px); }
}
@keyframes scPop {
  0% { transform: scale(0.85); }
  60% { transform: scale(1.15); }
  100% { transform: scale(1); }
}
`;

/* 页面底色：双色光晕 + 上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 6%, rgba(247, 183, 51, 0.22), transparent 40%), radial-gradient(circle at 85% 92%, rgba(63, 157, 99, 0.16), transparent 44%), linear-gradient(180deg, #ffe9c4 0%, #fff3dd 100%)",
} as const;

/* 与静态线 style.css 对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#a5907a]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(146,92,38,0.12)]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-[16px] border border-[#f3ddba] bg-[#fffdf6] font-bold text-[#4a3728]",
  SOFT_SHADOW_CLASS,
  "transition-transform duration-[120ms] active:scale-[0.97]",
);
const PRIMARY_BTN_CLASS = cn(
  "min-h-[56px] cursor-pointer rounded-[16px] bg-[linear-gradient(160deg,#ff8a3d,#ef6c1a)] text-[18px] font-extrabold tracking-[0.12em] text-white",
  "shadow-[0_12px_24px_rgba(239,108,26,0.32)]",
  "transition-transform duration-[120ms] active:scale-[0.97]",
);
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(74,55,40,0.45)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-[min(100%,460px)] rounded-[28px] border border-[#f3ddba] bg-[#fffdf6] p-6 text-center shadow-[0_16px_36px_rgba(146,92,38,0.18)]";

/* 面额按钮配色：1 元银色硬币，其余纸币色块（与静态线 money-btn 各色逐一对应） */
function moneyButtonClass(value: number): string {
  if (value === 1) {
    return cn(
      "size-[68px] justify-self-center self-center rounded-full text-[17px] text-[#5d6675]",
      "bg-[radial-gradient(circle_at_34%_30%,#f4f6fa_0%,#b6bfd0_80%)]",
      "shadow-[inset_0_0_0_3px_rgba(255,255,255,0.75),inset_0_-4px_8px_rgba(93,102,117,0.4),0_8px_18px_rgba(146,92,38,0.12)]",
    );
  }
  const noteColors: Record<number, string> = {
    5: "bg-[linear-gradient(155deg,#8a5fc0,#64409a)]",
    10: "bg-[linear-gradient(155deg,#4f7ecb,#35589e)]",
    20: "bg-[linear-gradient(155deg,#b06a3b,#8a4a22)]",
    50: "bg-[linear-gradient(155deg,#3f9d63,#237246)]",
    100: "bg-[linear-gradient(155deg,#d4574e,#a83228)]",
  };
  return cn(
    "min-h-16 rounded-[14px] text-[21px] text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.28)]",
    "shadow-[inset_0_0_0_2px_rgba(255,255,255,0.4),0_8px_18px_rgba(146,92,38,0.12)]",
    noteColors[value] ?? "bg-[#ff8a3d]",
  );
}

export default function ShoppingCashierPage() {
  const {
    state,
    paidTotal,
    addNote,
    removeNote,
    clearTray,
    submitPayment,
    confirmChange,
    submitChange,
    typeChangeInput,
    restart,
    replay,
    nextFromResult,
    openLevels,
    closeLevels,
    selectLevel,
  } = useShoppingCashier();

  const mode = levelConfig(state.level).mode;
  const order = state.order;

  return (
    <GameShell title="购物小掌柜 - 游戏平台">
      <style>{CASHIER_KEYFRAMES}</style>
      <div className="min-h-[100dvh] touch-manipulation text-[#4a3728] [-webkit-tap-highlight-color:transparent]" style={PAGE_BACKGROUND}>
        {/* 静态线 .game-shell：520px 居中列布局；移动端为悬浮返回按钮预留顶部安全区 */}
        <main
          aria-label="购物小掌柜"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Shopping Cashier</p>
              <h1 className="mt-1 mb-0 text-[28px] leading-[1.08] font-bold">购物小掌柜</h1>
            </div>
            <div
              aria-label="当前关卡"
              className="inline-flex min-h-[44px] min-w-[84px] items-center justify-center rounded-full bg-[rgba(255,138,61,0.16)] px-4 font-extrabold text-[#ef6c1a]"
            >
              第 {state.level} 关
            </div>
          </header>

          {/* 本关进度：5 个订单圆点 + 失误计数 */}
          <section aria-label="本关进度" className="flex items-center justify-between gap-3">
            <div className="flex gap-2">
              {Array.from({ length: ORDERS_PER_LEVEL }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    "size-3 rounded-full",
                    index < state.orderIndex
                      ? "bg-[#f7b733] shadow-[0_0_0_3px_rgba(247,183,51,0.25)]"
                      : "bg-[rgba(165,144,122,0.35)]",
                  )}
                />
              ))}
            </div>
            <span className="text-[13px] font-bold text-[#a5907a]">失误 {state.levelMistakes} 次</span>
          </section>

          {/* 顾客订单卡：答对时金边跳动 */}
          <section
            aria-label="顾客订单"
            className={cn(
              "rounded-[24px] border border-[#f3ddba] bg-[#fffdf6] p-3.5",
              SOFT_SHADOW_CLASS,
              state.successPulse && "border-[#2fa566] [animation:scCheer_700ms_ease]",
            )}
          >
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-[#ffedd0] text-[26px]">
                {order.customer}
              </span>
              <p className="m-0 text-[15px] font-bold">我想买「{order.item.name}」</p>
            </div>
            <div className="mt-3 flex items-center gap-4 rounded-[16px] border border-dashed border-[#f3ddba] bg-[linear-gradient(150deg,#ffffff_0%,#ffedd0_100%)] px-3.5 py-3">
              <span aria-hidden className="text-[56px] leading-none max-[360px]:text-[46px]">
                {order.item.emoji}
              </span>
              <div className="flex flex-col gap-2">
                <span className="text-[17px] font-extrabold">{order.item.name}</span>
                {/* 单价 × 数量行：数量为 1 时隐藏 */}
                {order.qty > 1 && (
                  <span className="text-[13px] font-bold text-[#a5907a]">
                    单价 {order.unitPrice} 元 × {order.qty} {order.item.unit}
                  </span>
                )}
                <span
                  className={cn(
                    "self-start rounded-full bg-[#f7b733] px-3.5 py-1 text-[18px] font-extrabold text-[#5c3d00]",
                    SOFT_SHADOW_CLASS,
                  )}
                >
                  {order.price}元
                </span>
              </div>
            </div>
            {/* 找零模式题面：价签提示，找零金额由玩家心算后输入 */}
            {mode === "change" && (
              <p className="mt-3 mb-0 rounded-[12px] bg-[rgba(255,138,61,0.16)] px-3 py-2.5 text-center text-[14px] font-extrabold text-[#ef6c1a]">
                价签 {order.price} 元；付多了商家会找零
              </p>
            )}
          </section>

          <section aria-label="收银台" className="flex flex-1 flex-col gap-3">
            {/* 付款台：累计金额与面额张数标签 */}
            <div className="rounded-[16px] border-2 border-dashed border-[#ff8a3d] bg-[#fffdf6] p-3">
              <div className="flex items-baseline justify-between gap-2.5">
                <span className={EYEBROW_CLASS}>付款台</span>
                <strong className="text-[20px] text-[#ef6c1a]">已付 {paidTotal} 元</strong>
              </div>
              <div aria-live="polite" className="mt-2.5 flex min-h-[44px] flex-wrap items-center gap-2">
                {state.selected.length === 0 ? (
                  <span className="text-[13px] text-[#a5907a]">还没放钱，点下面的面额试一试</span>
                ) : (
                  buildChipSummary(state.selected).map((entry) => (
                    <button
                      key={entry.value}
                      type="button"
                      onClick={() => removeNote(entry.value)}
                      aria-label={`撤回一张${entry.value}元`}
                      className="min-h-[44px] cursor-pointer rounded-full border-2 border-[#ff8a3d] bg-[rgba(255,138,61,0.16)] px-4 font-extrabold text-[#ef6c1a] transition-transform duration-[120ms] active:scale-[0.94]"
                    >
                      {entry.value}元 × {entry.count}
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* 反馈区三态：默认引导 / 付错警告（抖动）/ 付对表扬（弹跳） */}
            <p
              className={cn(
                "m-0 min-h-[22px] text-center font-extrabold",
                state.feedbackTone === "warn" && "text-[#e5533d] [animation:scShake_360ms_ease]",
                state.feedbackTone === "good" && "text-[#2fa566] [animation:scPop_360ms_ease]",
                state.feedbackTone === "" && "text-[#a5907a]",
              )}
            >
              {state.feedbackText}
            </p>

            {/* 面额按钮：找零阶段切换为找零输入面板 */}
            {state.phase === "pay" ? (
              <div className="grid grid-cols-3 gap-2.5">
                {ALL_DENOMINATIONS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => addNote(value)}
                    aria-label={`放入一张${value}元`}
                    className={cn(
                      "cursor-pointer border-0 font-extrabold tracking-[0.04em] transition-transform duration-[120ms] active:scale-[0.95]",
                      moneyButtonClass(value),
                    )}
                  >
                    {value}元
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-[16px] border-2 border-dashed border-[#f7b733] bg-[#fffdf6] p-3.5">
                <label htmlFor="shopping-cashier-change-input" className="text-[14px] font-extrabold tracking-[0.08em] uppercase text-[#ef6c1a]">
                  商家应退
                </label>
                <input
                  id="shopping-cashier-change-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  placeholder="?"
                  aria-label="输入商家应退的零钱金额"
                  autoFocus
                  value={state.changeInput}
                  onChange={(event) => typeChangeInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submitChange();
                  }}
                  disabled={state.changeRevealed}
                  className={cn(
                    "h-[56px] w-[120px] rounded-[16px] border-2 border-[#ff8a3d] bg-white px-3 text-center text-[26px] font-extrabold text-[#4a3728]",
                    "outline-none focus-visible:outline-[2px] focus-visible:outline-offset-2 focus-visible:outline-[#ef6c1a]",
                    "disabled:bg-[#ffedd0] disabled:text-[#ef6c1a]",
                    "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
                  )}
                />
                <span className="text-[18px] font-extrabold text-[#ef6c1a]">元</span>
                <button type="button" onClick={confirmChange} className={cn(PRIMARY_BTN_CLASS, "px-[22px]")}>
                  {state.changeRevealed ? "好的" : "确认找零"}
                </button>
              </div>
            )}

            {/* 动作区：付账独占一行，下方清空/重开/关卡 */}
            <div className="grid grid-cols-3 gap-2.5">
              {state.phase === "pay" && (
                <button type="button" onClick={submitPayment} className={cn(PRIMARY_BTN_CLASS, "col-span-3")}>
                  付账
                </button>
              )}
              <button type="button" onClick={clearTray} className={GHOST_BTN_CLASS}>
                清空
              </button>
              <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                重开
              </button>
              <button type="button" onClick={openLevels} className={GHOST_BTN_CLASS}>
                关卡
              </button>
            </div>
          </section>
        </main>

        {/* 结算弹窗：下一单 / 过关星级 / 失误回退 三种形态共用（kind 由 Hook 状态机决定） */}
        {state.resultOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="shopping-cashier-result-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Good Job</p>
              <h2 id="shopping-cashier-result-title" className="mt-1.5 mb-0 text-[24px] leading-[1.08] font-bold">
                {state.resultTitle}
              </h2>
              {/* 星级只在过关结算展示：3 星起步每失误减一星 */}
              {state.resultKind === "level" && (
                <p aria-label={`${state.resultStars} 星`} className="mt-2.5 mb-0 text-[32px] leading-none tracking-[0.2em] text-[#f7b733]">
                  {[0, 1, 2].map((index) => (
                    <span key={index} className={index >= state.resultStars ? "text-[rgba(165,144,122,0.3)]" : undefined}>
                      ★
                    </span>
                  ))}
                </p>
              )}
              <p className="mt-2.5 mb-0 text-[14px] font-bold text-[#a5907a]">{state.resultDetail}</p>
              <div className="mt-[18px] flex gap-2.5">
                {state.resultShowReplay && (
                  <button type="button" onClick={replay} className={cn(GHOST_BTN_CLASS, "flex-1")}>
                    再玩一次
                  </button>
                )}
                <button type="button" onClick={nextFromResult} className={cn(PRIMARY_BTN_CLASS, "flex-1")}>
                  {state.resultNextLabel}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：只列出已解锁关（与静态线 renderLevelPicker 一致），通关过的关金框高亮 */}
        {state.levelsOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div role="dialog" aria-modal="true" aria-labelledby="shopping-cashier-level-title" className={MODAL_CARD_CLASS}>
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="shopping-cashier-level-title" className="mt-1.5 mb-0 text-[24px] leading-[1.08] font-bold">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2.5 overflow-y-auto">
                {Array.from({ length: state.pickerUnlocked }, (_, offset) => offset + 1).map((level) => {
                  const stars = state.pickerStars[level - 1] ?? 0;
                  const cleared = stars > 0;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => selectLevel(level)}
                      aria-label={`第 ${level} 关${cleared ? `，最佳 ${stars} 星` : ""}`}
                      className={cn(
                        "min-h-[52px] cursor-pointer rounded-[16px] border border-[#f3ddba] bg-[#ffedd0] text-[18px] font-extrabold text-[#4a3728]",
                        cleared && "border-[#f7b733] bg-[#fff6df] text-[#a06e00]",
                        level === state.level && "border-[#ef6c1a] bg-[#ff8a3d] text-white",
                      )}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] flex gap-2.5">
                <button type="button" onClick={closeLevels} className={cn(PRIMARY_BTN_CLASS, "flex-1")}>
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

/* 付款台面额张数汇总（与静态线 coinCountSummary 同口径，供标签渲染） */
function buildChipSummary(selected: number[]): { value: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const value of selected) {
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map((entry) => ({ value: entry[0], count: entry[1] }))
    .sort((a, b) => b.value - a.value);
}

/* 引用 levelCount 供后续扩展校验（保持与样板一致的导出面） */
void levelCount;
