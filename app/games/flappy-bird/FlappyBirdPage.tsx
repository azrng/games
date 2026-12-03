/*
 * 像素鸟（React 线重写）：玩法与视觉对齐静态线 src/flappy-bird/。
 * 上游出处：MIT 协议开源项目 nebez/floppybird（https://github.com/nebez/floppybird），
 * 静态线为其原生化移植，本页按静态线布局逐层还原：480px 游戏列居中，
 * 天空 / 飞行区 / 管道 / 鸟 / 大分数 / 开始画面 / 结算面板全部为 React 状态驱动的
 * DOM 分层渲染（无命令式 DOM 包壳），专属样式与 @keyframes 由页内 <style> 承载。
 * 素材继续引用静态线 src/flappy-bird/assets/（不复制进 app/），
 * 路径统一用 BASE_URL 拼绝对路径：静态版相对路径在 React 路由下会断。
 */
import { useEffect, useRef } from "react";
import { GameShell } from "@/components/common/GameShell";
import {
  DEAD_DROP_DURATION,
  SCORE_IN_DURATION,
  SCORE_OUT_DURATION,
  SPLASH_IN_DURATION,
  SPLASH_OUT_DURATION,
} from "./logic";
import { useFlappyBird } from "./useFlappyBird";

/* 静态素材绝对路径前缀：dev 与 build 产物均以 BASE_URL 开头才可达 */
const ASSET_BASE = `${import.meta.env.BASE_URL}src/flappy-bird/assets/`;

/* 数字位图：逐位替换为对应数字图片（对齐静态线 setBitmapScore） */
function DigitNumber({ value, prefix }: { value: number; prefix: "font_big" | "font_small" }) {
  return (
    <>
      {String(value)
        .split("")
        .map((digit, index) => (
          <img key={`${index}-${digit}`} src={`${ASSET_BASE}${prefix}_${digit}.png`} alt={digit} />
        ))}
    </>
  );
}

/* 页面专属样式：选择器全部收在 .fb- 前缀内，不污染全局；
   结构与数值逐条对齐静态线 style.css，静态线的 animPipe 由 rAF 驱动管道位移替代 */
const PAGE_CSS = `
@keyframes fbSky {
  0% { background-position: 0px 100%; }
  100% { background-position: -275px 100%; }
}
@keyframes fbLand {
  0% { background-position: 0px 0px; }
  100% { background-position: -335px 0px; }
}
@keyframes fbBirdFlap {
  from { background-position: 0px 0px; }
  to { background-position: 0px -96px; }
}
@keyframes fbCeiling {
  0% { background-position: 0px 0px; }
  100% { background-position: -63px 0px; }
}

.fb-page {
  min-height: 100dvh;
  font-family: monospace;
  font-size: 12px;
  color: #fff;
  background: #4ec0ca;
}
.fb-page,
.fb-page * {
  box-sizing: border-box;
  /* 禁止选中文本，避免操作时出现蓝色选区 */
  -webkit-touch-callout: none;
  -webkit-user-select: none;
  user-select: none;
}

.fb-gamecontainer {
  position: relative;
  width: 100%;
  height: 100dvh;
  min-height: 525px;
  /* 宽屏下收窄为居中游戏列：管道生成点 900px 落在列外，避免在屏幕中间突然出现 */
  max-width: 480px;
  margin: 0 auto;
  overflow: hidden;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.06), 0 0 48px rgba(0, 0, 0, 0.22);
}

.fb-gamescreen {
  position: absolute;
  width: 100%;
  height: 100%;
}

.fb-sky {
  position: absolute;
  top: 0;
  width: 100%;
  height: 80%;
  background-image: url('${ASSET_BASE}sky.png');
  background-repeat: repeat-x;
  background-position: 0px 100%;
  background-color: #4ec0ca;
  animation: fbSky 7s linear infinite;
}

.fb-flyarea {
  position: absolute;
  bottom: 0;
  height: 420px;
  width: 100%;
  /* 触屏拖动控制小鸟时不触发页面滚动 */
  touch-action: none;
}

.fb-ceiling {
  position: absolute;
  top: -16px;
  height: 16px;
  width: 100%;
  background-image: url('${ASSET_BASE}ceiling.png');
  background-repeat: repeat-x;
  animation: fbCeiling 481ms linear infinite;
}

.fb-land {
  position: absolute;
  bottom: 0;
  width: 100%;
  height: 20%;
  background-image: url('${ASSET_BASE}land.png');
  background-repeat: repeat-x;
  background-position: 0px 0px;
  background-color: #ded895;
  animation: fbLand 2516ms linear infinite;
}

.fb-bird {
  position: absolute;
  left: 60px;
  width: 34px;
  height: 24px;
  background-image: url('${ASSET_BASE}bird.png');
  animation: fbBirdFlap 300ms steps(4) infinite;
}

.fb-pipe {
  position: absolute;
  width: 52px;
  height: 100%;
  z-index: 10;
}

.fb-pipe-upper {
  position: absolute;
  top: 0;
  width: 52px;
  background-image: url('${ASSET_BASE}pipe.png');
  background-repeat: repeat-y;
  background-position: center;
}
/* 上管管口：贴在上管底端的下压帽 */
.fb-pipe-upper::after {
  content: "";
  position: absolute;
  bottom: 0;
  width: 52px;
  height: 26px;
  background-image: url('${ASSET_BASE}pipe-down.png');
}

.fb-pipe-lower {
  position: absolute;
  bottom: 0;
  width: 52px;
  background-image: url('${ASSET_BASE}pipe.png');
  background-repeat: repeat-y;
  background-position: center;
}
/* 下管管口：贴在下管顶端的上压帽 */
.fb-pipe-lower::after {
  content: "";
  position: absolute;
  top: 0;
  width: 52px;
  height: 26px;
  background-image: url('${ASSET_BASE}pipe-up.png');
}

.fb-bigscore {
  position: absolute;
  top: 20px;
  /* 大分数在游戏列内水平居中 */
  left: 50%;
  transform: translateX(-50%);
  z-index: 100;
}
.fb-bigscore img {
  display: inline-block;
  padding: 1px;
}

.fb-splash {
  position: absolute;
  opacity: 0;
  top: 75px;
  /* 开始画面居中；不用 transform 居中，样式只动画 opacity */
  left: 50%;
  margin-left: -94px;
  width: 188px;
  height: 170px;
  background-image: url('${ASSET_BASE}splash.png');
  background-repeat: no-repeat;
}

.fb-scoreboard {
  position: absolute;
  top: 64px;
  /* 结算面板居中；显示态会覆写 transform，故用负边距居中 */
  left: 50%;
  margin-left: -118px;
  width: 236px;
  height: 280px;
  background-image: url('${ASSET_BASE}scoreboard.png');
  background-repeat: no-repeat;
  opacity: 0;
  z-index: 1000;
  /* 面板本身不拦截点击（点按穿透到游戏列），重开按钮单独恢复可点 */
  pointer-events: none;
}

.fb-medal {
  position: absolute;
  top: 114px;
  left: 32px;
  width: 44px;
  height: 44px;
}

.fb-currentscore {
  position: absolute;
  top: 105px;
  left: 107px;
  width: 104px;
  height: 14px;
  text-align: right;
}
.fb-currentscore img {
  padding-left: 2px;
}

.fb-highscore {
  position: absolute;
  top: 147px;
  left: 107px;
  width: 104px;
  height: 14px;
  text-align: right;
}
.fb-highscore img {
  padding-left: 2px;
}

.fb-replay {
  position: absolute;
  top: 205px;
  /* 重开按钮随结算面板居中 */
  left: 50%;
  margin-left: -35px;
  height: 115px;
  width: 70px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}
/* replay.png 原图宽 115px，压回按钮盒尺寸避免溢出结算面板 */
.fb-replay img {
  display: block;
  width: 70px;
  height: 115px;
}

.fb-footer {
  position: absolute;
  bottom: 3px;
  left: 3px;
}
.fb-footer a,
.fb-footer a:link,
.fb-footer a:visited,
.fb-footer a:hover,
.fb-footer a:active {
  display: block;
  padding: 2px;
  text-decoration: none;
  color: #fff;
}
`;

export default function FlappyBirdPage() {
  const { ui, splashIn, primaryPress, handleTouchStart, replay } = useFlappyBird();
  const containerRef = useRef<HTMLElement | null>(null);

  /* 输入监听：鼠标按下与触屏点按都挂在游戏列上（触屏需非被动监听才能 preventDefault） */
  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    container.addEventListener("mousedown", primaryPress);
    container.addEventListener("touchstart", handleTouchStart, { passive: false });
    return () => {
      container.removeEventListener("mousedown", primaryPress);
      container.removeEventListener("touchstart", handleTouchStart);
    };
  }, [primaryPress, handleTouchStart]);

  /* 天空 / 地面 / 天花板 / 鸟的动画只在开始画面与对局中播放，死亡后全部暂停（对齐静态线） */
  const animatedPlayState = ui.phase === "splash" || ui.phase === "playing" ? "running" : "paused";
  /* 鸟的坠落姿态从死亡保持到结算面板收起，回到开始画面时复位 */
  const birdFallen = ui.phase === "dying" || ui.phase === "score" || ui.phase === "restarting";
  const scorePanelOpen = ui.phase === "score" || ui.phase === "restarting";

  return (
    <GameShell title="像素鸟 - 游戏平台">
      <style>{PAGE_CSS}</style>
      <div className="fb-page">
        <main ref={containerRef} className="fb-gamecontainer" aria-label="像素鸟">
          <div className="fb-gamescreen">
            <div className="fb-sky" style={{ animationPlayState: animatedPlayState }}>
              <div className="fb-flyarea">
                <div className="fb-ceiling" style={{ animationPlayState: animatedPlayState }} />

                {/* 管道：React 状态驱动逐帧渲染（横向位移由主循环按静态 CSS 动画同速推进） */}
                {ui.pipes.map((pipe) => (
                  <div key={pipe.id} className="fb-pipe" style={{ left: `${pipe.x}px` }}>
                    <div className="fb-pipe-upper" style={{ height: `${pipe.topheight}px` }} />
                    <div className="fb-pipe-lower" style={{ height: `${pipe.bottomheight}px` }} />
                  </div>
                ))}

                {/* 鸟：top 随物理步进、transform 随俯仰角；死亡后 1s 坠落到地面并保持姿态 */}
                <div
                  className="fb-bird"
                  style={{
                    top: `${ui.position}px`,
                    transform: birdFallen ? `translateY(${ui.dropY}px) rotate(90deg)` : `rotate(${ui.rotation}deg)`,
                    transition: ui.phase === "dying" ? `transform ${DEAD_DROP_DURATION}ms ease-in-out` : undefined,
                    animationPlayState: animatedPlayState,
                  }}
                />

                {/* 大分数：仅对局与坠落阶段显示（结算面板弹出前清空，对齐静态线） */}
                {(ui.phase === "playing" || ui.phase === "dying") && (
                  <div className="fb-bigscore" aria-label={`得分 ${ui.score}`}>
                    <DigitNumber value={ui.score} prefix="font_big" />
                  </div>
                )}

                {/* 开始画面：进入时 2s 淡入，开局 0.5s 淡出 */}
                <div
                  className="fb-splash"
                  style={{
                    opacity: splashIn ? 1 : 0,
                    transition: `opacity ${ui.phase === "splash" ? SPLASH_IN_DURATION : SPLASH_OUT_DURATION}ms ease`,
                  }}
                />

                {/* 结算面板：奖牌 + 本局分 / 最高分（数字位图）+ 重开按钮，600ms 淡入、重开 1s 淡出 */}
                <div
                  className="fb-scoreboard"
                  style={{
                    opacity: ui.phase === "score" ? 1 : 0,
                    transform: scorePanelOpen ? "translateY(40px)" : "none",
                    transition:
                      ui.phase === "restarting"
                        ? `opacity ${SCORE_OUT_DURATION}ms ease`
                        : `opacity ${SCORE_IN_DURATION}ms ease, transform ${SCORE_IN_DURATION}ms ease`,
                  }}
                >
                  {scorePanelOpen && (
                    <>
                      {ui.panelReady && ui.medal !== "" && (
                        <div className="fb-medal">
                          <img src={`${ASSET_BASE}medal_${ui.medal}.png`} alt={ui.medal} />
                        </div>
                      )}
                      <div className="fb-currentscore">
                        <DigitNumber value={ui.score} prefix="font_small" />
                      </div>
                      <div className="fb-highscore">
                        <DigitNumber value={ui.highscore} prefix="font_small" />
                      </div>
                      {ui.panelReady && (
                        <button type="button" className="fb-replay" onClick={replay} aria-label="重新开始">
                          <img src={`${ASSET_BASE}replay.png`} alt="" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="fb-land" style={{ animationPlayState: animatedPlayState }} />
          </div>

          <footer className="fb-footer">
            {/* 依据上游 MIT 协议保留原作者署名 */}
            <a href="https://www.dotgears.com/">original game/concept/art by dong nguyen</a>
            <a href="https://nebezb.com/">recreated by nebez briefkani</a>
            <a href="https://github.com/nebez/floppybird/">upstream: nebez/floppybird</a>
          </footer>
        </main>
      </div>
    </GameShell>
  );
}
