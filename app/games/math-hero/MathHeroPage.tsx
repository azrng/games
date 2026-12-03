/*
 * 数学小勇士（React 线重写）：玩法与视觉逐值对齐静态线 src/math-hero/。
 * 三屏结构（选关首页 / 战斗 / 结算）与弹窗全部由 useMathHero 状态机驱动；
 * 天空渐变、城堡墙、怪兽举题、火球追踪等视觉为本游戏专属样式（design-system.yaml
 * 允许的游戏内容配色），自静态线 style.css 逐值移植到页内 <style>（id 选择器改 mh- 前缀类，
 * 元素类名保留静态线 m- 前缀），不改共享样式文件。
 * 逐帧下落 / 火球位置由 hook 直写实体 style，本组件只按 state 渲染离散结构。
 */
import { Fragment } from "react";
import { GameShell } from "@/components/common/GameShell";
import { cn } from "cn";
import {
  GROUPS,
  LEVELS,
  TOTAL_STARS,
  dailyBest,
  dateStr,
  isUnlocked,
  levelStars,
  totalStars,
} from "./logic";
import { useMathHero } from "./useMathHero";

/*
 * 页面专属样式与 keyframes：逐值移植静态线 style.css。
 * 命名调整：#mathApp → .mh-app，其余 id 选择器 → .mh-<语义> 类；m-* 元素类名原样保留。
 * 静态线的 .screen.active 显隐机制改为条件渲染，未移植 .hidden 规则与全局 * 重置
 * （Tailwind preflight 已承担 margin / box-sizing 重置）。
 */
const MATH_HERO_STYLES = `
.mh-app {
  position: fixed; inset: 0; z-index: 10;
  background: linear-gradient(180deg, #63b7f2 0%, #cdeeff 55%, #d8f5d8 100%);
  display: flex; flex-direction: column;
  font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
  user-select: none; -webkit-user-select: none;
  touch-action: manipulation; overscroll-behavior: none;
  -webkit-tap-highlight-color: transparent;
}
.mh-screen { position: absolute; inset: 0; display: flex; flex-direction: column; }
.mh-home { overflow-y: auto; align-items: center; }
.m-inner { width: 100%; max-width: 680px; margin: auto; display: flex; flex-direction: column;
  align-items: center; padding: 14px 16px 22px; position: relative; }
.m-deco { position: absolute; pointer-events: none; opacity: .9; z-index: 0; }
.m-sun { top: 2%; right: 6%; font-size: 38px; animation: mSpin 26s linear infinite; }
.m-cloud1 { top: 6%; left: 4%; font-size: 32px; animation: mDrift 22s ease-in-out infinite; }
.m-cloud2 { top: 15%; right: 10%; font-size: 24px; animation: mDrift 30s ease-in-out infinite reverse; }
.m-deco2 { bottom: 8%; left: 8%; font-size: 28px; animation: mDrift 18s ease-in-out infinite; }
@keyframes mDrift { 0%, 100% { transform: translateX(-14px); } 50% { transform: translateX(14px); } }
@keyframes mSpin { to { transform: rotate(360deg); } }
.m-top { width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px;
  z-index: 2; margin-bottom: 10px; }
.m-pill { background: rgba(255,255,255,.92); border-radius: 999px; padding: 5px 14px;
  font-weight: bold; color: #33415c; box-shadow: 0 2px 6px rgba(0,0,0,.12);
  font-size: 14px; white-space: nowrap; }
.m-topBtns { display: flex; gap: 8px; }
.m-icon-btn { border: none; border-radius: 12px; width: 42px; height: 38px; cursor: pointer;
  background: rgba(255,255,255,.92); font-size: 18px; font-family: inherit;
  box-shadow: 0 2px 6px rgba(0,0,0,.12); }
.m-icon-btn.wide { width: auto; padding: 0 10px; font-size: 13px; font-weight: bold; color: #33415c; }
.m-icon-btn:active { transform: scale(.93); }
.m-title { margin: 2px 0 2px; font-size: clamp(28px, 6.5vw, 42px); letter-spacing: 3px; color: #ff6b35;
  text-shadow: 2px 3px 0 #fff, 4px 6px 0 rgba(0,0,0,.12); z-index: 2; text-align: center; }
.m-sub { color: #4a5a7a; font-weight: bold; font-size: 14.5px; margin-bottom: 12px; z-index: 2; }
.m-daily { width: 100%; max-width: 470px; display: flex; justify-content: center; align-items: center;
  gap: 8px; margin-bottom: 6px; z-index: 2; }
.m-btn { border: none; border-radius: 14px; padding: 11px 24px; cursor: pointer; font-size: 17px;
  font-weight: bold; color: #fff; font-family: inherit; background: linear-gradient(180deg, #ff9f1c, #ff7b00);
  box-shadow: 0 4px 0 #d96a00; transition: transform .05s; }
.m-btn:active { transform: translateY(3px); box-shadow: 0 1px 0 #d96a00; }
.m-btn.green { background: linear-gradient(180deg, #43c96b, #2a9d4e); box-shadow: 0 4px 0 #228540; }
.m-btn.green:active { box-shadow: 0 1px 0 #228540; }
.m-btn.blue { background: linear-gradient(180deg, #4d96ff, #2f6fe0); box-shadow: 0 4px 0 #2a5cb8; }
.m-btn.blue:active { box-shadow: 0 1px 0 #2a5cb8; }
.m-btn.sm { font-size: 14px; padding: 8px 16px; border-radius: 11px; }
.mh-grid { width: 100%; max-width: 500px; z-index: 2; }
.m-group-label { margin: 10px 4px 6px; font-weight: bold; color: #56719c; font-size: 14px; }
.m-level-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
.m-level-card { border: none; border-radius: 16px; padding: 10px 3px 9px; cursor: pointer;
  background: #fff; box-shadow: 0 4px 0 rgba(0,0,0,.15); font-family: inherit;
  display: flex; flex-direction: column; align-items: center; gap: 3px; }
.m-level-card:not(:disabled):active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(0,0,0,.15); }
.m-level-card:disabled { opacity: .55; filter: grayscale(1); cursor: default; }
.m-lc-icon { font-size: 27px; line-height: 1.2; }
.m-lc-name { font-size: 12px; font-weight: bold; color: #45568a; text-align: center; }
.m-lc-stars { font-size: 11px; letter-spacing: 1px; }
.m-lc-stars i { font-style: normal; filter: grayscale(1); opacity: .3; }
.m-lc-stars i.on { filter: none; opacity: 1; }
.m-link { margin-top: 12px; border: none; background: none; cursor: pointer; color: #8494b5;
  font-size: 13px; font-weight: bold; font-family: inherit; text-decoration: underline; z-index: 2; }

/* ---------- 游戏屏 ---------- */
.mh-hud { display: flex; align-items: center; gap: 8px; padding: 8px 12px 8px 96px;
  /* 左侧留白避开平台返回按钮（左上角固定，宽约 60px） */
  background: rgba(255,255,255,.55); }
.m-spacer { flex: 1; }
.mh-hearts.pulse { animation: mPulse .4s; }
@keyframes mPulse { 50% { transform: scale(1.35); } }
.mh-area { position: relative; flex: 1; overflow: hidden; }
.mh-area.shake { animation: mShake .45s; }
@keyframes mShake {
  0%, 100% { transform: none; } 20% { transform: translate(-9px, 3px); }
  40% { transform: translate(8px, -3px); } 60% { transform: translate(-6px, 2px); }
  80% { transform: translate(4px, 0); } }
.m-monster { position: absolute; transform: translateX(-50%); z-index: 5;
  display: flex; flex-direction: column; align-items: center; }
.m-monster .m-in { display: flex; flex-direction: column; align-items: center;
  animation: mBob 1.6s ease-in-out infinite alternate; }
@keyframes mBob { from { margin-top: 0; } to { margin-top: -8px; } }
.m-monster .m-bubble { background: #fff; border: 3px solid #2b3a67; border-radius: 13px;
  padding: 2px 12px; font-size: clamp(19px, 4.5vw, 28px); font-weight: bold; color: #22315a;
  box-shadow: 0 3px 0 rgba(0,0,0,.18); white-space: nowrap; }
.m-monster .m-body { font-size: clamp(34px, 8.5vw, 52px); line-height: 1; margin-top: -6px;
  filter: drop-shadow(0 3px 3px rgba(0,0,0,.25)); }
.m-monster.dead { transition: transform .25s, opacity .25s;
  transform: translateX(-50%) scale(0); opacity: 0; }
.m-monster.breach { transition: transform .38s ease-in, opacity .38s;
  transform: translateX(-50%) translateY(46px) scale(.5); opacity: 0; }
.m-fireball { position: absolute; font-size: 27px; z-index: 8; pointer-events: none;
  filter: drop-shadow(0 0 7px #ff9f1c); }
.m-explosion { position: absolute; font-size: 56px; z-index: 9; pointer-events: none;
  transform: translate(-50%, -50%); animation: mBoom .5s ease-out forwards; }
@keyframes mBoom {
  0% { transform: translate(-50%, -50%) scale(.4); opacity: 1; }
  65% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1.6); opacity: 0; } }
.m-float-text { position: absolute; font-size: 23px; font-weight: bold; z-index: 9;
  pointer-events: none; transform: translateX(-50%); animation: mFloatUp .95s ease-out forwards;
  text-shadow: 1px 2px 0 #fff; }
@keyframes mFloatUp { to { transform: translate(-50%, -46px); opacity: 0; } }
.mh-combo { position: absolute; top: 6%; left: 50%; transform: translateX(-50%);
  font-size: clamp(20px, 5vw, 30px); font-weight: bold; color: #ff6b35; z-index: 9;
  pointer-events: none; text-shadow: 1px 2px 0 #fff; opacity: 0; }
.mh-combo.pop { animation: mComboPop .85s ease-out; }
@keyframes mComboPop {
  0% { opacity: 0; transform: translateX(-50%) scale(.5); }
  15% { opacity: 1; transform: translateX(-50%) scale(1.18); }
  70% { opacity: 1; transform: translateX(-50%) scale(1); }
  100% { opacity: 0; transform: translateX(-50%) scale(1); } }
.mh-wall { position: absolute; left: 0; right: 0; bottom: 0; height: 92px; z-index: 6;
  display: flex; align-items: center; justify-content: center;
  background: repeating-linear-gradient(0deg, rgba(0,0,0,.08) 0 2px, transparent 2px 20px),
    repeating-linear-gradient(90deg, rgba(0,0,0,.08) 0 2px, transparent 2px 44px),
    linear-gradient(180deg, #e0aa6b, #b97a41);
  border-top: 8px solid #7bc74d; }
.mh-hero { font-size: clamp(32px, 8vw, 50px); animation: mHeroBob 1.3s ease-in-out infinite alternate; }
@keyframes mHeroBob { from { transform: translateY(0); } to { transform: translateY(-4px); } }
.mh-hero.throw { animation: mThrow .3s ease-out; }
@keyframes mThrow { 50% { transform: scale(1.3) rotate(-8deg); } }
.mh-answer-bar { display: flex; justify-content: center; padding: 5px 0 0; }
.mh-answer { min-width: 170px; text-align: center; font-size: clamp(24px, 5.5vw, 36px); font-weight: bold;
  background: #fff; border: 3px solid #ffb703; border-radius: 16px; padding: 3px 24px;
  color: #22315a; box-shadow: 0 4px 0 rgba(0,0,0,.18); }
.mh-answer.ok { background: #d1fae5; border-color: #22c55e; }
.mh-answer.no { background: #fee2e2; border-color: #ef4444; animation: mWiggle .4s; }
@keyframes mWiggle {
  0%, 100% { transform: translateX(0); } 25% { transform: translateX(-8px); }
  50% { transform: translateX(8px); } 75% { transform: translateX(-5px); } }
/* 电脑端隐藏九宫格键盘，用物理键盘输入（0-9、退格、回车）；
   触屏设备（手机 / 平板）没有物理键盘，按指针类型恢复九宫格，否则无法作答 */
.mh-keypad { display: none !important; }
@media (pointer: coarse) {
  .mh-keypad { display: flex !important; justify-content: center;
    padding: 6px 12px calc(8px + env(safe-area-inset-bottom)); }
}
.m-kp-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; width: 100%;
  max-width: 480px; }
.m-kp { border: none; border-radius: 13px; cursor: pointer; height: clamp(46px, 8.5vh, 60px);
  font-size: clamp(19px, 3.5vh, 27px); font-weight: bold; font-family: inherit; color: #22315a;
  background: linear-gradient(180deg, #fff, #e6ecf7); box-shadow: 0 4px 0 #b6c2d9; }
.m-kp:active { transform: translateY(3px); box-shadow: 0 1px 0 #b6c2d9; }
.m-kp.del { background: linear-gradient(180deg, #ffd08a, #ff9f1c); color: #7c2d00; box-shadow: 0 4px 0 #d96a00; }
.m-kp.ok { background: linear-gradient(180deg, #43c96b, #2a9d4e); color: #fff; box-shadow: 0 4px 0 #228540;
  font-size: clamp(21px, 4vh, 30px); }
.m-kp:disabled { opacity: .55; }
.m-overlay { position: absolute; inset: 0; z-index: 50; background: rgba(20,30,60,.55);
  backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; }
.m-card { background: #fff; border-radius: 22px; padding: 28px 36px; text-align: center;
  box-shadow: 0 10px 30px rgba(0,0,0,.3); max-width: 560px; min-width: 320px; width: 90%;
  display: flex; flex-direction: column; gap: 10px; align-items: center; }
.m-card h2 { margin: 0; color: #33415c; }
.m-card h3 { margin: 0 0 6px; color: #ff6b35; }
.m-modal-text { font-size: 16px; color: #45568a; line-height: 1.7; }
.m-modal-text b { color: #ff6b00; }
.m-modal-text p { margin: 6px 0; }
.m-modal-btns { display: flex; gap: 11px; justify-content: center; flex-wrap: wrap; }
/* 结算界面：在整个屏幕中垂直 + 水平居中 */
.mh-result { align-items: center; justify-content: center; padding: 20px; }
.m-rEmoji { font-size: 68px; line-height: 1.2; animation: mHeroBob 1s ease-in-out infinite alternate; }
.mh-r-title { margin: 6px 0; font-size: 28px; color: #33415c; }
.m-rStars { min-height: 54px; font-size: 44px; letter-spacing: 4px; }
.m-rStars i { font-style: normal; display: inline-block; }
.m-rStars i.on { animation: mStarPop .55s both; }
@keyframes mStarPop { 0% { transform: scale(0) rotate(-40deg); } 60% { transform: scale(1.35); }
  100% { transform: scale(1); } }
.m-rStars i.off { filter: grayscale(1); opacity: .3; }
.m-rStats { text-align: left; margin: 6px 0 12px; width: 100%; max-width: 380px; }
.m-stat { display: flex; justify-content: space-between; gap: 26px; padding: 6px 4px;
  font-size: 16px; color: #56719c; border-bottom: 1px dashed #dbe4f5; }
.m-stat b { color: #33415c; }
.m-rBtns { display: flex; flex-direction: column; gap: 10px; margin-top: 6px; width: 100%;
  max-width: 320px; align-items: stretch; }
.m-rBtns .m-btn { width: 100%; padding: 13px 20px; font-size: 18px; }
`;

/* 单只举题怪兽：位置初始值由出生参数给定，此后 top 由主循环直写（style 属性值不变，React 不会回写覆盖） */
function MonsterSprite(props: {
  id: number;
  text: string;
  emoji: string;
  leftPct: number;
  startY: number;
  status: "falling" | "dead" | "breach";
  registerEl: (id: number, el: HTMLDivElement | null) => void;
}) {
  return (
    <div
      ref={(el) => {
        props.registerEl(props.id, el);
      }}
      className={cn("m-monster", props.status === "dead" && "dead", props.status === "breach" && "breach")}
      style={{ left: `${props.leftPct}%`, top: `${props.startY}%` }}
    >
      <div className="m-in">
        <div className="m-bubble">{props.text} = ?</div>
        <div className="m-body">{props.emoji}</div>
      </div>
    </div>
  );
}

/* 首页 / 选关 */
function HomeScreen(props: {
  total: number;
  sound: boolean;
  speech: boolean;
  dailyBest: number;
  stars: number[];
  unlocked: boolean[];
  onToggleSound: () => void;
  onToggleSpeech: () => void;
  onStartLevel: (idx: number) => void;
  onStartDaily: () => void;
  onOpenReset: () => void;
}) {
  return (
    <section className="mh-screen mh-home" aria-label="数学小勇士选关">
      <div className="m-inner">
        <span className="m-deco m-sun" aria-hidden>
          ☀️
        </span>
        <span className="m-deco m-cloud1" aria-hidden>
          ☁️
        </span>
        <span className="m-deco m-cloud2" aria-hidden>
          ☁️
        </span>
        <span className="m-deco m-deco2" aria-hidden>
          🌈
        </span>
        <div className="m-top">
          <div className="m-pill" aria-label={`已获星星 ${props.total} / ${TOTAL_STARS}`}>
            ⭐ {props.total}/{TOTAL_STARS}
          </div>
          <div className="m-topBtns">
            <button type="button" className="m-icon-btn" aria-label="音效开关" onClick={props.onToggleSound}>
              {props.sound ? "🔊" : "🔇"}
            </button>
            <button type="button" className="m-icon-btn wide" aria-label="读题开关" onClick={props.onToggleSpeech}>
              🗣️读题:{props.speech ? "开" : "关"}
            </button>
          </div>
        </div>
        <h1 className="m-title">🛡️ 数学小勇士</h1>
        <p className="m-sub">心算答案，炮轰怪兽，守护城堡！</p>
        <button type="button" className="m-btn m-daily" onClick={props.onStartDaily}>
          🎁 每日挑战
          <span>{props.dailyBest > 0 ? `最佳${props.dailyBest}题` : ""}</span>
        </button>
        <div className="mh-grid">
          {GROUPS.map(([start, label]) => (
            <Fragment key={start}>
              <div className="m-group-label">{label}</div>
              <div className="m-level-row">
                {LEVELS.slice(start, start + 3).map((level, offset) => {
                  const idx = start + offset;
                  const stars = props.stars[idx];
                  const locked = !props.unlocked[idx];
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="m-level-card"
                      disabled={locked}
                      onClick={() => props.onStartLevel(idx)}
                      aria-label={`第 ${idx + 1} 关 ${level.name}${locked ? "，未解锁" : `，${stars} 星`}`}
                    >
                      <span className="m-lc-icon">{locked ? "🔒" : level.icon}</span>
                      <span className="m-lc-name">
                        {idx + 1}.{level.name}
                      </span>
                      <span className="m-lc-stars" aria-hidden>
                        {[0, 1, 2].map((k) => (
                          <i key={k} className={k < stars ? "on" : ""}>
                            ⭐
                          </i>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Fragment>
          ))}
        </div>
        <button type="button" className="m-link" onClick={props.onOpenReset}>
          🗑️ 重置进度
        </button>
      </div>
    </section>
  );
}

/* 解锁判定与静态线 unlocked(i) 一致：上一关拿过星（>0）即解锁 */
export default function MathHeroPage() {
  const {
    save,
    state,
    areaRef,
    wallRef,
    heroRef,
    registerMonsterEl,
    registerFireballEl,
    startLevel,
    startDaily,
    nextLevel,
    retry,
    quitToHome,
    pauseGame,
    resumeGame,
    pressDigit,
    pressBackspace,
    submit,
    toggleSound,
    toggleSpeech,
    openResetModal,
    closeModal,
    confirmReset,
  } = useMathHero();

  /* 首页星级 / 解锁快照：按关卡下标取值，供选关卡片渲染 */
  const stars = LEVELS.map((_, i) => levelStars(save, i));
  const unlocked = LEVELS.map((_, i) => isUnlocked(save, i));
  const todayBest = dailyBest(save, dateStr());
  const result = state.result;

  return (
    <GameShell title="数学小勇士 - 游戏平台">
      <style>{MATH_HERO_STYLES}</style>
      <div className="mh-app">
        {state.screen === "home" && (
          <HomeScreen
            total={totalStars(save)}
            sound={save.sound}
            speech={save.speech}
            dailyBest={todayBest}
            stars={stars}
            unlocked={unlocked}
            onToggleSound={toggleSound}
            onToggleSpeech={toggleSpeech}
            onStartLevel={startLevel}
            onStartDaily={startDaily}
            onOpenReset={openResetModal}
          />
        )}

        {state.screen === "game" && (
          <section className="mh-screen" aria-label="数学小勇士对局">
            <div className="mh-hud">
              <span
                className={cn("m-pill", "mh-hearts", state.heartsPulseOn && "pulse")}
                aria-label={`剩余生命 ${state.hearts} 颗心`}
              >
                {"❤️".repeat(state.hearts)}
                {"🤍".repeat(Math.max(0, 3 - state.hearts))}
              </span>
              <span className="m-pill" aria-live="polite">
                {state.mode === "level" ? `🎯 ${state.solved}/${state.goal}` : `🎯 答对 ${state.solved}`}
              </span>
              <div className="m-spacer" />
              <span className="m-pill">{state.score} 分</span>
              <button type="button" className="m-icon-btn" aria-label="暂停" onClick={pauseGame}>
                ⏸️
              </button>
            </div>
            <div
              ref={areaRef}
              className={cn("mh-area", state.shakeOn && "shake")}
              onContextMenu={(e) => e.preventDefault()}
            >
              <div key={state.comboPop?.nonce ?? 0} className={cn("mh-combo", state.comboPop && "pop")}>
                {state.comboPop?.text}
              </div>
              <div ref={wallRef} className="mh-wall">
                {/* 投掷计数变化时重挂载以重放投掷动画（与静态线 class 强制重播等效） */}
                <span
                  key={state.throwNonce}
                  ref={heroRef}
                  className={cn("mh-hero", state.throwNonce > 0 && "throw")}
                >
                  🦸
                </span>
              </div>
              {state.monsters.map((monster) => (
                <MonsterSprite key={monster.id} registerEl={registerMonsterEl} {...monster} />
              ))}
              {state.fireballs.map((fireball) => (
                <div
                  key={fireball.id}
                  ref={(el) => {
                    registerFireballEl(fireball.id, el);
                  }}
                  className="m-fireball"
                  style={{ left: fireball.x, top: fireball.y }}
                >
                  🔥
                </div>
              ))}
              {state.effects.map((effect) =>
                effect.kind === "explosion" ? (
                  <div key={effect.id} className="m-explosion" style={{ left: effect.x, top: effect.y }}>
                    💥
                  </div>
                ) : (
                  <div
                    key={effect.id}
                    className="m-float-text"
                    style={{ left: effect.x, top: effect.y, color: effect.color }}
                  >
                    {effect.text}
                  </div>
                ),
              )}
            </div>
            <div className="mh-answer-bar">
              {/* nonce 变化时重挂载重放抖动 / 判定动画（与静态线强制回流重播等效） */}
              <div key={state.answer.nonce} className={cn("mh-answer", state.answer.cls !== "" && state.answer.cls)}>
                {state.answer.text}
              </div>
            </div>
            <div className="mh-keypad">
              <div className="m-kp-grid">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <button key={n} type="button" className="m-kp" onClick={() => pressDigit(String(n))}>
                    {n}
                  </button>
                ))}
                <button type="button" className="m-kp del" aria-label="退格" onClick={pressBackspace}>
                  ⌫
                </button>
                <button type="button" className="m-kp" onClick={() => pressDigit("0")}>
                  0
                </button>
                <button type="button" className="m-kp ok" aria-label="确认答案" onClick={submit}>
                  ✔️
                </button>
              </div>
            </div>

            {state.phase === "paused" && state.modal === null && (
              <div className="m-overlay">
                <div className="m-card" role="dialog" aria-modal="true" aria-label="暂停中">
                  <h2>⏸️ 暂停中</h2>
                  <button type="button" className="m-btn green" onClick={resumeGame}>
                    继续游戏
                  </button>
                  <button type="button" className="m-btn blue" onClick={quitToHome}>
                    返回选关
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {state.screen === "result" && result && (
          <section className="mh-screen mh-result" aria-label="结算">
            <div className="m-card">
              <div className="m-rEmoji" aria-hidden>
                {result.emoji}
              </div>
              <h2 className="mh-r-title">{result.title}</h2>
              <div className="m-rStars" aria-label={result.kind === "level" ? `${result.stars} 星` : "每日挑战"}>
                {result.kind === "level" &&
                  [0, 1, 2].map((i) => (
                    <i
                      key={i}
                      className={i < result.stars ? "on" : "off"}
                      style={{ animationDelay: `${(0.15 + i * 0.3).toFixed(2)}s` }}
                    >
                      {i < result.stars ? "⭐" : "☆"}
                    </i>
                  ))}
              </div>
              <div className="m-rStats">
                <div className="m-stat">
                  <span>答对</span>
                  <b>{result.solved} 题</b>
                </div>
                <div className="m-stat">
                  <span>最高连击</span>
                  <b>x{result.bestCombo}</b>
                </div>
                <div className="m-stat">
                  <span>得分</span>
                  <b>{result.score} 分</b>
                </div>
                {result.kind === "daily" && (
                  <div className="m-stat">
                    <span>今日最佳</span>
                    <b>{result.dailyBest} 题</b>
                  </div>
                )}
              </div>
              <div className="m-rBtns">
                {result.showNext && (
                  <button type="button" className="m-btn green" onClick={nextLevel}>
                    下一关 ▶
                  </button>
                )}
                <button type="button" className="m-btn" onClick={retry}>
                  再玩一次
                </button>
                <button type="button" className="m-btn blue" onClick={quitToHome}>
                  返回选关
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 通用弹窗：新手玩法提示 / 重置进度确认 */}
        {state.modal === "tip" && (
          <div className="m-overlay">
            <div className="m-card" role="dialog" aria-modal="true" aria-label="怎么玩">
              <div className="m-modal-text">
                <h3>🎮 怎么玩</h3>
                <p>
                  一只小怪兽举着<b>算式</b>从天而降。
                  <br />
                  心算答案，在下方键盘<b>输入数字</b>，<br />
                  按 <b>✔️</b> 或回车键开炮！
                </p>
                <p>
                  <b>每题只有一次机会！</b>
                  <br />
                  打错或来不及，怪兽就会撞进城堡，<br />
                  丢一颗心 ❤️
                </p>
                <p>
                  守住 3 颗心、答完题目，<br />
                  就能拿满 3 颗星 ⭐
                </p>
              </div>
              <div className="m-modal-btns">
                <button type="button" className="m-btn sm" onClick={resumeGame}>
                  开始冒险！
                </button>
              </div>
            </div>
          </div>
        )}
        {state.modal === "reset" && (
          <div className="m-overlay">
            <div className="m-card" role="dialog" aria-modal="true" aria-label="重置进度">
              <div className="m-modal-text">
                <h3>🗑️ 重置进度</h3>
                <p>确定要清空全部星星和每日记录吗？</p>
              </div>
              <div className="m-modal-btns">
                <button type="button" className="m-btn blue sm" onClick={closeModal}>
                  取消
                </button>
                <button type="button" className="m-btn sm" onClick={confirmReset}>
                  清空
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameShell>
  );
}
