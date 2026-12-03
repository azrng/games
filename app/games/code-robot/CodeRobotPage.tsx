/*
 * 编程小机器人（React 线重写）：玩法、视觉与文案逐值对齐静态线 src/code-robot/。
 * 蓝橙机器人配色为该游戏自身视觉（design-system.yaml 允许的游戏内容配色，允许硬编码），
 * 取值与静态线 style.css 逐一对应；本游戏专属 @keyframes（gameTipFadeIn / robotShake）
 * 与「机器人顶部方向箭头」这类 ::before 伪元素规则由页面自带 <style> 承载，不改共享样式文件。
 * 交互：点指令块编排程序、点小卡删指令、点运行逐步执行（400ms/步）、
 * 撞墙冒烟中断、演示自动打样、重开 / 关卡选择 / 过关结算与解锁推进。
 */
import { GameShell } from "@/components/common/GameShell";
import { GameTipBar, gameTipHelpClass, useGameTip } from "@/components/common/GameTipBar";
import { cn } from "cn";
import {
  ARROW_ANGLE,
  COMMAND_LABEL,
  COMMAND_NAME,
  HOWTO_TIP_TEXT,
  levelCount,
  maxProgramLength,
} from "./logic";
import { useCodeRobot } from "./useCodeRobot";

/* 静态线 gameTipFadeIn（玩法提示条淡入）/ robotShake（撞墙棋盘抖动）的逐值重写 */
const CODE_ROBOT_KEYFRAMES = `
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes robotShake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  50% { transform: translateX(5px); }
  75% { transform: translateX(-3px); }
}
/* 机器人顶部方向箭头：::before 伪元素绘制三角，随朝向旋转（静态线 .robot-heading 同款） */
.cr-heading::before {
  content: "";
  position: absolute;
  top: 1%;
  left: 50%;
  margin-left: -6px;
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-bottom: 10px solid #f28c00;
}
`;

/* 页面底色：双色光晕 + 三段上下渐变（与静态线 body 背景一致，多层背景用 style 传递） */
const PAGE_BACKGROUND = {
  backgroundImage:
    "radial-gradient(circle at 18% 6%, rgba(46, 196, 182, 0.16), transparent 40%), radial-gradient(circle at 84% 90%, rgba(255, 159, 28, 0.16), transparent 44%), linear-gradient(180deg, #c9e9ff 0%, #e8f6ff 46%, #fff6e0 100%)",
} as const;

/* 与静态线对齐的共用样式片段 */
const EYEBROW_CLASS = "m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#6b84a3]";
const SOFT_SHADOW_CLASS = "shadow-[0_8px_18px_rgba(31,74,122,0.1)]";
const GHOST_BTN_CLASS = cn(
  "min-h-12 cursor-pointer rounded-md border border-[#b9d4ee] bg-white font-bold text-[#1f3a5f]",
  SOFT_SHADOW_CLASS,
  "transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50",
);
const PRIMARY_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#2ec4b6] text-base font-extrabold text-[#00332e] shadow-[0_12px_24px_rgba(46,196,182,0.34)] transition-transform duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50";
const STOP_BTN_CLASS =
  "min-h-[52px] cursor-pointer rounded-md bg-[#ef476f] text-base font-extrabold text-white shadow-[0_12px_24px_rgba(239,71,111,0.32)] transition-transform duration-[120ms] active:scale-[0.97]";
const CMD_BTN_CLASS =
  "flex min-h-[72px] cursor-pointer flex-col items-center justify-center gap-[3px] rounded-md font-extrabold transition-[transform,opacity] duration-[120ms] active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-50";
const CMD_CHIP_CLASS =
  "flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-[12px] border-2 border-[#b9d4ee] bg-white text-[20px] leading-none transition-[transform,border-color,box-shadow] duration-[120ms] active:scale-[0.92] disabled:cursor-not-allowed disabled:opacity-50";
const LEVEL_ITEM_CLASS =
  "min-h-[52px] cursor-pointer rounded-md border border-[#b9d4ee] bg-[#f3faff] text-[17px] font-extrabold text-[#1f3a5f]";
const MODAL_OVERLAY_CLASS =
  "fixed inset-0 z-20 flex items-end justify-center bg-[rgba(16,42,67,0.55)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]";
const MODAL_CARD_CLASS =
  "w-[min(100%,460px)] rounded-[28px] border border-[#d9e8f7] bg-white p-6 shadow-[0_30px_70px_rgba(16,42,67,0.4)]";

export default function CodeRobotPage() {
  const tip = useGameTip("code-robot");
  const {
    state,
    pickerUnlocked,
    pickerStars,
    appendCommand,
    removeCommand,
    clearProgram,
    runProgram,
    stopProgram,
    playDemo,
    restart,
    selectLevel,
    openLevels,
    closeLevels,
    nextLevel,
  } = useCodeRobot();

  const { parsed, program, running } = state;
  const limit = maxProgramLength(state.level);
  /* 按钮禁用条件与静态线 updateControls 一致 */
  const runDisabled = running || program.length === 0;

  return (
    <GameShell title="编程小机器人 - 游戏平台">
      <style>{CODE_ROBOT_KEYFRAMES}</style>
      <div
        className="min-h-[100dvh] touch-manipulation text-[#1f3a5f] [-webkit-tap-highlight-color:transparent]"
        style={PAGE_BACKGROUND}
      >
        {/* 静态线 .game-shell：520px 居中列布局，顶部为悬浮返回按钮预留安全区 */}
        <main
          aria-label="编程小机器人"
          className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-[13px] px-4 pt-[calc(max(16px,env(safe-area-inset-top))+48px)] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5"
        >
          <header className="flex items-start justify-between gap-3">
            <div>
              <p className={EYEBROW_CLASS}>Code Robot</p>
              <h1 className="mt-1 mb-0 text-[28px] leading-[1.1]">编程小机器人</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <div
                aria-label="当前关卡"
                className={cn(
                  "inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full border-2 border-[#b9d4ee] bg-white px-4 font-extrabold text-[#1fa89b]",
                  SOFT_SHADOW_CLASS,
                )}
              >
                第 {state.level} 关
              </div>
              {/* game-tip.js 同款「?」按钮：错过首次提示也能随时找回玩法说明 */}
              <button
                type="button"
                className={gameTipHelpClass}
                aria-label="查看玩法说明"
                onClick={tip.showTip}
              >
                ?
              </button>
            </div>
          </header>

          {/* 首次进入的玩法说明提示条：关闭状态记入存档（game-tip.js 同键），之后不再自动出现 */}
          {tip.tipVisible && <GameTipBar text={HOWTO_TIP_TEXT} onDismiss={tip.dismissTip} />}

          <section aria-label="本关状态" className="grid grid-cols-3 gap-2">
            {[
              { label: "指令数", value: `${program.length}/${limit}` },
              { label: "Par 步数", value: String(parsed.par) },
              { label: "最佳星级", value: state.bestStars > 0 ? "★".repeat(state.bestStars) : "--" },
            ].map((card) => (
              <article
                key={card.label}
                className={cn(
                  "min-h-[64px] min-w-0 rounded-md border border-[#d9e8f7] bg-white px-[9px] py-[10px]",
                  SOFT_SHADOW_CLASS,
                )}
              >
                <span className={cn(EYEBROW_CLASS, "block")}>{card.label}</span>
                <strong className="mt-1.5 block text-[19px] leading-[1.1]">{card.value}</strong>
              </article>
            ))}
          </section>

          {/* 机器人棋盘：格子层只由关卡数据决定，机器人图层用 transform 补间移动 */}
          <section aria-label="机器人棋盘" className="flex justify-center">
            <div className="w-[min(100%,452px)] rounded-[24px] border border-[#d9e8f7] bg-white p-[clamp(10px,3vw,14px)] shadow-[0_16px_34px_rgba(31,74,122,0.16)]">
              <div
                aria-live="polite"
                aria-label={`第 ${state.level} 关，${parsed.size} 乘 ${parsed.size} 机器人棋盘`}
                className={cn(
                  "relative grid aspect-square w-full",
                  state.crashing && "[animation:robotShake_480ms_ease]",
                )}
                style={{
                  gridTemplateColumns: `repeat(${parsed.size}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${parsed.size}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: parsed.size * parsed.size }, (_, index) => {
                  const isWall = parsed.walls.includes(index);
                  const isGoal =
                    Math.floor(index / parsed.size) === parsed.goal.row &&
                    index % parsed.size === parsed.goal.col;
                  const isGem = parsed.gems.includes(index);
                  /* 宝石被收集后缩小淡出（静态线 is-taken 同款过渡） */
                  const taken = isGem && state.collected.includes(index);
                  return (
                    <div key={index} className="min-h-0 min-w-0 p-[3px]">
                      <span
                        className={cn(
                          "flex h-full w-full min-h-0 items-center justify-center rounded-[12px] border text-[clamp(20px,6.4vw,40px)] leading-none transition-[transform,opacity] duration-[260ms]",
                          isWall && "border-[#dcc9ae] bg-[#efe4d4]",
                          !isWall && isGoal && "border-[#f2d488] bg-[#fff1cf]",
                          !isWall && !isGoal && isGem && "border-[#97e6cf] bg-[#dff8f1]",
                          !isWall && !isGoal && !isGem && "border-[#d9e8f7] bg-white",
                          taken && "scale-[0.2] opacity-0",
                        )}
                      >
                        {isWall ? "🧱" : isGoal ? "🏁" : isGem && !taken ? "💎" : ""}
                      </span>
                    </div>
                  );
                })}
                {/* 机器人图层覆盖在网格上，按百分比位移对齐格子；归位瞬间禁用过渡 */}
                <div aria-hidden className="pointer-events-none absolute inset-0">
                  <div
                    className={cn(
                      "absolute left-0 top-0 flex aspect-square items-center justify-center p-[3px]",
                      state.instant
                        ? "transition-none"
                        : "[transition:transform_400ms_cubic-bezier(0.34,1.25,0.5,1)]",
                    )}
                    style={{
                      width: `calc(100% / ${parsed.size})`,
                      transform: `translate(${state.robot.col * 100}%, ${state.robot.row * 100}%)`,
                    }}
                  >
                    <div
                      className={cn(
                        "text-[clamp(22px,7vw,44px)] leading-none [filter:drop-shadow(0_3px_4px_rgba(31,74,122,0.28))] [transition:transform_160ms_ease]",
                        state.crashing && "scale-[1.25]",
                      )}
                    >
                      {state.crashing ? "💥" : "🤖"}
                    </div>
                    <div
                      className="cr-heading absolute inset-0 [transition:transform_280ms_ease]"
                      style={{ transform: `rotate(${ARROW_ANGLE[state.robot.facing]}deg)` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          <p
            aria-live="polite"
            className="m-0 min-h-[22px] text-center text-[13px] leading-[1.55] text-[#6b84a3]"
          >
            {state.status}
          </p>

          {/* 程序序列：执行中的指令小卡高亮，点小卡删除该条指令 */}
          <section aria-label="程序序列" className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className={cn(EYEBROW_CLASS, "block")}>程序序列</span>
              <span className="text-xs text-[#6b84a3]">点小卡可删除该条指令</span>
            </div>
            <div className="flex min-h-[56px] items-center gap-2 overflow-x-auto rounded-md border border-dashed border-[#b9d4ee] bg-[#f3faff] p-1.5 max-[360px]:min-h-[52px]">
              {program.map((cmd, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => removeCommand(index)}
                  disabled={running}
                  aria-label={`第 ${index + 1} 条：${COMMAND_NAME[cmd]}，点击删除`}
                  className={cn(
                    CMD_CHIP_CLASS,
                    index === state.highlightIndex &&
                      "border-[#ff9f1c] shadow-[0_0_0_3px_rgba(255,159,28,0.32)]",
                  )}
                >
                  {COMMAND_LABEL[cmd]}
                </button>
              ))}
            </div>
            {program.length === 0 && (
              <p className="m-0 text-center text-xs text-[#6b84a3]">
                程序还是空的，点下面的指令块添加吧。
              </p>
            )}
          </section>

          <section aria-label="指令块" className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => appendCommand("F")}
              disabled={running}
              className={cn(CMD_BTN_CLASS, "bg-[#2ec4b6] text-[#00332e] shadow-[0_10px_20px_rgba(46,196,182,0.32)]")}
            >
              <span aria-hidden className="text-[26px] leading-none">
                ⬆️
              </span>
              <span className="text-[13px]">前进</span>
            </button>
            <button
              type="button"
              onClick={() => appendCommand("L")}
              disabled={running}
              className={cn(CMD_BTN_CLASS, "bg-[#ff9f1c] text-[#4a2800] shadow-[0_10px_20px_rgba(255,159,28,0.32)]")}
            >
              <span aria-hidden className="text-[26px] leading-none">
                ↰
              </span>
              <span className="text-[13px]">左转</span>
            </button>
            <button
              type="button"
              onClick={() => appendCommand("R")}
              disabled={running}
              className={cn(CMD_BTN_CLASS, "bg-[#ff9f1c] text-[#4a2800] shadow-[0_10px_20px_rgba(255,159,28,0.32)]")}
            >
              <span aria-hidden className="text-[26px] leading-none">
                ↱
              </span>
              <span className="text-[13px]">右转</span>
            </button>
          </section>

          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" onClick={runProgram} disabled={runDisabled} className={PRIMARY_BTN_CLASS}>
              ▶ 运行
            </button>
            {running && (
              <button type="button" onClick={stopProgram} className={STOP_BTN_CLASS}>
                ■ 停止
              </button>
            )}
            <button type="button" onClick={clearProgram} disabled={running} className={GHOST_BTN_CLASS}>
              清空程序
            </button>
          </footer>
          <footer className="grid grid-cols-3 gap-2.5">
            <button type="button" onClick={playDemo} disabled={running} className={GHOST_BTN_CLASS}>
              演示
            </button>
            <button type="button" onClick={restart} disabled={running} className={GHOST_BTN_CLASS}>
              重开本关
            </button>
            <button type="button" onClick={openLevels} disabled={running} className={GHOST_BTN_CLASS}>
              关卡选择
            </button>
          </footer>
        </main>

        {/* 过关结算弹窗：底部卡片（对齐静态线 overlay-modal），弹出时机由 Hook 延时控制 */}
        {state.winOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="code-robot-win-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Level Clear</p>
              <h2 id="code-robot-win-title" className="mt-1 mb-0 text-[25px] leading-[1.1]">
                任务完成！
              </h2>
              <p
                aria-label={`${state.resultStars} 星`}
                className="mb-0 mt-2.5 text-[30px] leading-none tracking-[0.2em] text-[#ff9f1c]"
              >
                {[0, 1, 2].map((index) => (
                  <span
                    key={index}
                    className={index >= state.resultStars ? "text-[rgba(107,132,163,0.28)]" : undefined}
                  >
                    ★
                  </span>
                ))}
              </p>
              <div className="mt-[18px] grid grid-cols-3 gap-2.5">
                {[
                  { label: "使用指令", value: String(state.resultSteps) },
                  { label: "Par 步数", value: String(parsed.par) },
                  { label: "收集宝石", value: String(parsed.gems.length) },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-[#d9e8f7] bg-[#f3faff] p-3">
                    <span className={cn(EYEBROW_CLASS, "block")}>{item.label}</span>
                    <strong className="mt-1.5 block text-[20px]">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="mt-[18px] grid grid-cols-2 gap-2.5">
                <button type="button" onClick={restart} className={GHOST_BTN_CLASS}>
                  再玩一次
                </button>
                <button type="button" onClick={nextLevel} className={PRIMARY_BTN_CLASS}>
                  {state.level < levelCount() ? "下一关" : "选择关卡"}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 关卡选择弹窗：锁定关显示 🔒，已解锁关带星级悬浮提示，当前关主色高亮 */}
        {state.levelsOpen && (
          <section className={MODAL_OVERLAY_CLASS}>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="code-robot-level-title"
              className={MODAL_CARD_CLASS}
            >
              <p className={EYEBROW_CLASS}>Levels</p>
              <h2 id="code-robot-level-title" className="mt-1 mb-0 text-[25px] leading-[1.1]">
                选择关卡
              </h2>
              <div className="mt-4 grid max-h-[46vh] grid-cols-4 gap-2 overflow-y-auto">
                {Array.from({ length: levelCount() }, (_, offset) => offset + 1).map((level) => {
                  const locked = level > pickerUnlocked;
                  const stars = pickerStars[level - 1] ?? 0;
                  if (locked) {
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled
                        aria-label={`第 ${level} 关，暂未解锁`}
                        className={cn(LEVEL_ITEM_CLASS, "cursor-not-allowed opacity-[0.55]")}
                      >
                        🔒
                      </button>
                    );
                  }
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => selectLevel(level)}
                      title={stars > 0 ? `最佳 ${stars} 星` : "尚未获得星级"}
                      aria-label={`第 ${level} 关${stars > 0 ? `，最佳 ${stars} 星` : ""}`}
                      className={cn(
                        LEVEL_ITEM_CLASS,
                        level === state.level && "border-[#ff9f1c] bg-[#ff9f1c] text-[#4a2800]",
                      )}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <div className="mt-[18px] grid grid-cols-1">
                <button type="button" onClick={closeLevels} className={PRIMARY_BTN_CLASS}>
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
