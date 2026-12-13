import{D as e,_ as t,s as n,u as r,v as i,w as a}from"./index-CqW4aOJ5.js";import{t as o}from"./GameShell-p3HhYPoB.js";var s=e(a()),c={easy:{label:`简单`,baseSize:13,sizeStep:2,baseCellSize:40,cellShrinkEvery:3,cellShrinkStep:1,minCellSize:28},medium:{label:`中等`,baseSize:19,sizeStep:2,baseCellSize:34,cellShrinkEvery:2,cellShrinkStep:1,minCellSize:22},hard:{label:`困难`,baseSize:27,sizeStep:2,baseCellSize:28,cellShrinkEvery:2,cellShrinkStep:1,minCellSize:16}},l=[`easy`,`medium`,`hard`],u={x:1,y:1},d={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}},f={ArrowUp:`up`,ArrowDown:`down`,ArrowLeft:`left`,ArrowRight:`right`,w:`up`,s:`down`,a:`left`,d:`right`};function p(e){return e.length===1?e.toLowerCase():e}function m(e,t){return`${e},${t}`}function h(e,t){let n=c[e],r=Math.max(0,t-1),i=n.baseSize+r*n.sizeStep,a=Math.floor(r/n.cellShrinkEvery)*n.cellShrinkStep;return{width:i,height:i,cellSize:Math.max(n.minCellSize,n.baseCellSize-a),label:n.label}}function g(e,t,n=Math.random){let r=Array.from({length:t},()=>Array(e).fill(1)),i=u.x,a=u.y;r[a][i]=0;let o=[{x:i,y:a}];for(;o.length>0;){let i=o[o.length-1],a=[[0,-2],[2,0],[0,2],[-2,0]].filter(([n,a])=>{let o=i.x+n,s=i.y+a;return o>0&&o<e-1&&s>0&&s<t-1&&r[s][o]===1});if(a.length===0){o.pop();continue}let[s,c]=a[Math.floor(n()*a.length)];r[i.y+c/2][i.x+s/2]=0,r[i.y+c][i.x+s]=0,o.push({x:i.x+s,y:i.y+c})}return r}function _(e,t,n){let r=e.length,i=e[0].length,a=Array.from({length:r},()=>Array(i).fill(-1)),o=[{x:t,y:n}];a[n][t]=0;for(let t=0;t<o.length;t+=1){let n=o[t];for(let[t,s]of[[0,-1],[1,0],[0,1],[-1,0]]){let c=n.x+t,l=n.y+s;c>=0&&c<i&&l>=0&&l<r&&e[l][c]===0&&a[l][c]===-1&&(a[l][c]=a[n.y][n.x]+1,o.push({x:c,y:l}))}}return a}function v(e,t,n){let r={x:u.x,y:u.y},i=0;for(let a=0;a<n;a+=1)for(let n=0;n<t;n+=1)e[a][n]>i&&(i=e[a][n],r={x:n,y:a});return r}function y(e,t,n=Math.random){let r=g(e,t,n),i=_(r,u.x,u.y),a=v(i,e,t);return{maze:r,start:{x:u.x,y:u.y},end:a,optimalSteps:i[a.y][a.x]}}function b(e,t,n,r,i){let a=e.length,o=e[0].length,s=t+r,c=n+i;return s>=0&&s<o&&c>=0&&c<a&&e[c][s]===0?{x:s,y:c}:null}function x(e,t){if(t<=0)return{grade:`--`,note:``};let n=e-t;return n<=0?{grade:`S`,note:`完美路线！`}:n<=Math.max(2,Math.round(t*.15))?{grade:`A`,note:`仅多走 ${n} 步，`}:n<=Math.round(t*.4)?{grade:`B`,note:`多走了 ${n} 步，`}:{grade:`C`,note:`多绕了 ${n} 步，`}}function S(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function C(e){return typeof e==`number`&&Number.isSafeInteger(e)&&e>=0}function w(e){if(!e)return{};let t;try{t=JSON.parse(e)}catch{return{}}if(!S(t))return{};let n={};for(let e of l){let r=t[e];if(!S(r))continue;let i=C(r.maxLevel)?r.maxLevel:0,a={};if(S(r.levels))for(let[e,t]of Object.entries(r.levels)){let n=Number(e);!C(n)||n<1||String(n)!==e||!S(t)||C(t.time)&&C(t.steps)&&t.steps!==0&&(a[e]={time:t.time,steps:t.steps},i=Math.max(i,n))}i>0&&(n[e]={maxLevel:i,levels:a})}return n}function T(e){return JSON.stringify(e)}function E(e,t,n,r,i){let a=e[t]||{maxLevel:0,levels:{}},o=String(n),s=a.levels[o]||null,c=!s||r<s.time,l=!s||i<s.steps,u={...a.levels};u[o]={time:c||!s?r:s.time,steps:l||!s?i:s.steps};let d={maxLevel:Math.max(a.maxLevel,n),levels:u};return{records:{...e,[t]:d},previous:s,isNewBestTime:c}}function D(e,t,n){return e?t?`🏆 新纪录！比之前最快的 ${O(e.time)} 更快。`:n===e.time?`追平了本关最快纪录！`:`距本关最快纪录（${O(e.time)}）还差 ${O(n-e.time)}。`:`🏆 本关首次通关，纪录已保存。`}function O(e){if(e<60)return`${e}秒`;let t=Math.floor(e/60),n=e%60;return`${t}分${String(n).padStart(2,`0`)}秒`}var k=`app_maze_records`;function A(){return{phase:`select`,difficulty:null,level:1,steps:0,startTime:0,elapsedTime:0,timerRunning:!1,maze:null,player:{x:u.x,y:u.y},partner:{x:0,y:0},partnerFound:!1,optimalSteps:0,visited:new Set,missionText:`选择难度后开始挑战。每通关一关，迷宫会更大、更紧凑，也更考验路线判断。`,records:w(n(k)),win:null}}function j(e,t){let n=h(e,t),r=y(n.width,n.height);return{maze:r.maze,player:r.start,partner:r.end,optimalSteps:r.optimalSteps,visited:new Set([m(r.start.x,r.start.y)])}}function M(){let[e,t]=(0,s.useState)(A),i=(0,s.useRef)(e);i.current=e;let a=(0,s.useCallback)(e=>{i.current=e,t(e)},[]),o=(0,s.useRef)([]),c=(0,s.useRef)(null),l=(0,s.useCallback)(()=>{o.current=[],c.current!==null&&(clearInterval(c.current),c.current=null)},[]),u=(0,s.useCallback)((e,t)=>{let o=i.current;if(!o.maze||!o.difficulty)return;let s=b(o.maze,o.player.x,o.player.y,e,t);if(!s)return;let c=new Set(o.visited);c.add(m(o.player.x,o.player.y)),c.add(m(s.x,s.y));let l=o.steps+1;if(s.x!==o.partner.x||s.y!==o.partner.y||o.partnerFound){a({...o,player:s,steps:l,visited:c});return}let u=x(l,o.optimalSteps),d=E(w(n(k)),o.difficulty,o.level,o.elapsedTime,l);r(k,T(d.records)),a({...o,player:s,steps:l,visited:c,partnerFound:!0,timerRunning:!1,phase:`won`,records:d.records,win:{time:o.elapsedTime,steps:l,optimalSteps:o.optimalSteps,grade:u.grade,note:u.note,recordMessage:D(d.previous,d.isNewBestTime,o.elapsedTime)}})},[a]),h=(0,s.useCallback)(()=>{let e=o.current;if(i.current.phase!==`playing`||e.length===0){l();return}let t=f[e[e.length-1]];t&&u(d[t].x,d[t].y)},[u,l]),g=(0,s.useCallback)(e=>{let t=f[e];t&&(o.current.includes(e)||o.current.push(e),u(d[t].x,d[t].y),c.current===null&&(c.current=setInterval(h,130)))},[u,h]),_=(0,s.useCallback)(e=>{let t=o.current.indexOf(e);t!==-1&&o.current.splice(t,1),o.current.length===0&&c.current!==null&&(clearInterval(c.current),c.current=null)},[]);return(0,s.useEffect)(()=>()=>l(),[l]),(0,s.useEffect)(()=>{let e=e=>{let t=p(e.key);f[t]&&(e.preventDefault(),e.repeat||i.current.phase!==`playing`||g(t))},t=e=>{_(p(e.key))},n=()=>l();return document.addEventListener(`keydown`,e),document.addEventListener(`keyup`,t),window.addEventListener(`blur`,n),()=>{document.removeEventListener(`keydown`,e),document.removeEventListener(`keyup`,t),window.removeEventListener(`blur`,n)}},[g,_,l]),(0,s.useEffect)(()=>{if(!e.timerRunning)return;let t=setInterval(()=>{let e=i.current;e.timerRunning&&a({...e,elapsedTime:Math.floor((Date.now()-e.startTime)/1e3)})},1e3);return()=>clearInterval(t)},[e.timerRunning,a]),{state:e,startGame:(0,s.useCallback)(e=>{let t=i.current;a({...t,phase:`playing`,difficulty:e,level:1,steps:0,startTime:Date.now(),elapsedTime:0,timerRunning:!0,partnerFound:!1,win:null,missionText:`找到终点处的伙伴后进入下一关。随着关卡提升，迷宫会持续扩大。`,...j(e,1)})},[a]),nextLevel:(0,s.useCallback)(()=>{let e=i.current;if(e.phase!==`won`||!e.difficulty)return;let t=e.level+1;a({...e,phase:`playing`,level:t,steps:0,startTime:Date.now(),elapsedTime:0,timerRunning:!0,partnerFound:!1,win:null,missionText:`难度已经提升。留意更长的岔路与更紧凑的视野。`,...j(e.difficulty,t)})},[a]),returnToLevelSelect:(0,s.useCallback)(()=>{l();let e=i.current;a({...e,phase:`select`,difficulty:null,level:1,steps:0,elapsedTime:0,partnerFound:!1,timerRunning:!1,win:null,records:w(n(k))})},[a,l]),pressDirection:g,releaseDirection:_}}var N=t(),P=4,F=100,I=1600,L=2400,R=`
.mz-page {
  --mz-page: #eff3f8;
  --mz-panel: #ffffff;
  --mz-panel-muted: #f6f8fb;
  --mz-stage: #f9fbff;
  --mz-border-strong: #b8c4d8;
  --mz-text: #172033;
  --mz-ink: #1d3157;
  --mz-muted: #5d6880;
  --mz-primary: #2957c8;
  --mz-primary-bright: #3f74ff;
  --mz-primary-soft: #e8efff;
  --mz-success: #2f9e44;
  --mz-success-soft: #eaf7ef;
  --mz-amber: #f59e0b;
  --mz-amber-deep: #d97706;
  --mz-amber-soft: #fff3d8;
  --mz-coral: #ff6f5b;
  --mz-coral-deep: #e8503c;
  --mz-shadow: 0 18px 40px rgba(31, 50, 81, 0.12);
  --mz-shadow-soft: 0 10px 24px rgba(31, 50, 81, 0.08);
  --mz-r-xl: 24px;
  --mz-r-lg: 16px;
  position: fixed;
  inset: 0;
  overflow: hidden;
  overscroll-behavior: none;
  touch-action: manipulation;
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: var(--mz-text);
  background:
    radial-gradient(1100px 560px at 88% -12%, rgba(255, 202, 120, 0.38), transparent 62%),
    radial-gradient(900px 520px at -8% 112%, rgba(41, 87, 200, 0.15), transparent 60%),
    linear-gradient(180deg, #f7f9fc 0%, var(--mz-page) 100%);
}

.mz-page button {
  font: inherit;
  border: 0;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

/* 舞台：藏宝图坐标网格（经纬线 + 交点圆点）与暖色晨光 / 四角暗角 */
.mz-stage {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--mz-stage);
}

.mz-stage::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background-image:
    radial-gradient(rgba(41, 87, 200, 0.1) 1.2px, transparent 1.2px),
    linear-gradient(rgba(151, 170, 205, 0.14) 1px, transparent 1px),
    linear-gradient(90deg, rgba(151, 170, 205, 0.14) 1px, transparent 1px);
  background-size: 36px 36px, 36px 36px, 36px 36px;
  background-position: 18px 18px, 0 0, 0 0;
}

.mz-stage::after {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(720px 460px at 78% 16%, rgba(255, 196, 110, 0.14), transparent 65%),
    radial-gradient(140% 120% at 50% 50%, transparent 60%, rgba(31, 50, 81, 0.08) 100%);
}

/* 迷宫平面：translate3d 取景 + CSS 过渡（对应静态线 #maze-container） */
.mz-plane {
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: top left;
  transition: transform 0.12s linear;
  will-change: transform;
  contain: layout style paint;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  box-shadow: 0 18px 44px rgba(31, 50, 81, 0.16);
}

.mz-canvas-base,
.mz-canvas-actor {
  position: absolute;
  left: 0;
  top: 0;
  display: block;
}

/* ===== 侧栏 HUD ===== */
.mz-sidebar {
  position: fixed;
  top: max(64px, calc(env(safe-area-inset-top) + 46px));
  left: max(18px, env(safe-area-inset-left));
  bottom: max(18px, env(safe-area-inset-bottom));
  /* 页内层级整体缩放：静态线侧栏 120 / 方向键 130 / 弹窗 200，而共享外壳返回按钮为 z-50，
     故压为 20 / 30 / 40，保持「弹窗 > 方向键 > 侧栏」相对关系且返回按钮仍在最上层（同静态线 9999） */
  z-index: 20;
  width: 318px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  pointer-events: auto;
}

.mz-hud {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 22px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(215, 222, 234, 0.9);
  border-radius: var(--mz-r-xl);
  box-shadow: var(--mz-shadow);
  backdrop-filter: blur(14px);
  animation: mzRise 0.5s ease backwards;
}

/* 卡片顶部的探险配色光带 */
.mz-hud::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--mz-amber), var(--mz-coral) 40%, var(--mz-primary-bright));
}

/* 地图水印 */
.mz-hud::after {
  content: "🗺️";
  position: absolute;
  right: -8px;
  bottom: -16px;
  font-size: 76px;
  line-height: 1;
  opacity: 0.07;
  transform: rotate(-12deg);
  pointer-events: none;
}

.mz-hud-kicker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 4px 11px;
  border-radius: 999px;
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
  align-self: flex-start;
}

.mz-stat-label,
.mz-difficulty-tag,
.mz-hint-title {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.07em;
  color: var(--mz-muted);
}

.mz-hud-copy h1 {
  margin: 10px 0 8px;
  font-size: clamp(23px, 2.1vw, 26px);
  line-height: 1.18;
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--mz-ink);
}

.mz-hud-copy h1 em {
  font-style: normal;
  background: linear-gradient(120deg, var(--mz-amber-deep), var(--mz-coral) 55%, var(--mz-primary-bright));
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.mz-goal {
  margin: 0;
  padding-top: 10px;
  border-top: 1px dashed var(--mz-border-strong);
  font-size: 13px;
  line-height: 1.6;
  color: var(--mz-muted);
}

.mz-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

.mz-stat-card {
  min-height: 72px;
  padding: 12px 14px;
  border-radius: var(--mz-r-lg);
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(215, 222, 234, 0.9);
  box-shadow: var(--mz-shadow-soft);
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
  animation: mzRise 0.5s ease backwards;
}

.mz-stat-card:nth-child(1) { animation-delay: 0.05s; }
.mz-stat-card:nth-child(2) { animation-delay: 0.08s; }
.mz-stat-card:nth-child(3) { animation-delay: 0.11s; }
.mz-stat-card:nth-child(4) { animation-delay: 0.14s; }
.mz-stat-card:nth-child(5) { animation-delay: 0.17s; }
.mz-stat-card:nth-child(6) { animation-delay: 0.2s; }

.mz-stat-card:hover {
  transform: translateY(-2px);
  border-color: rgba(245, 158, 11, 0.45);
}

.mz-stat-value {
  display: block;
  margin-top: 6px;
  font-size: 17px;
  font-weight: 800;
  line-height: 1.25;
  color: var(--mz-ink);
  font-variant-numeric: tabular-nums;
  word-break: break-word;
}

.mz-control-hint {
  margin-top: auto;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.85);
  border: 1px dashed var(--mz-border-strong);
  border-radius: var(--mz-r-lg);
  backdrop-filter: blur(10px);
  animation: mzRise 0.5s ease backwards 0.22s;
}

.mz-hint-title {
  margin-bottom: 8px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.mz-hint-keys {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.mz-key-group {
  display: inline-flex;
  gap: 4px;
}

.mz-page kbd {
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  color: var(--mz-ink);
  background: #ffffff;
  border: 1px solid var(--mz-border-strong);
  border-bottom-width: 2px;
  border-radius: 6px;
  box-shadow: 0 1px 0 rgba(31, 50, 81, 0.08);
}

.mz-hint-sep {
  font-size: 11px;
  color: var(--mz-muted);
}

.mz-restart-btn {
  padding: 12px 16px;
  border-radius: var(--mz-r-lg);
  background: rgba(255, 255, 255, 0.85);
  border: 1px dashed var(--mz-border-strong);
  color: var(--mz-muted);
  font-size: 13px;
  font-weight: 700;
  backdrop-filter: blur(10px);
  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease;
  animation: mzRise 0.5s ease backwards 0.2s;
}

.mz-restart-btn:hover {
  color: var(--mz-amber-deep);
  border-color: rgba(245, 158, 11, 0.55);
  background: #ffffff;
}

.mz-restart-btn.armed {
  color: #ffffff;
  background: linear-gradient(135deg, var(--mz-coral), var(--mz-coral-deep));
  border-color: transparent;
  box-shadow: 0 10px 22px rgba(232, 80, 60, 0.28);
}

.mz-restart-btn:focus-visible {
  outline: 3px solid rgba(41, 87, 200, 0.4);
  outline-offset: 2px;
}

/* ===== 触屏虚拟方向键：仅粗指针（触屏）设备显示，固定右下角 ===== */
.mz-dpad {
  position: fixed;
  right: calc(max(14px, env(safe-area-inset-right)) + 2px);
  bottom: calc(max(14px, env(safe-area-inset-bottom)) + 2px);
  z-index: 30;
  display: none;
  grid-template-columns: repeat(3, 54px);
  grid-template-rows: repeat(3, 54px);
  gap: 5px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.mz-dpad-btn[data-direction="up"] { grid-area: 1 / 2; }
.mz-dpad-btn[data-direction="left"] { grid-area: 2 / 1; }
.mz-dpad-btn[data-direction="right"] { grid-area: 2 / 3; }
.mz-dpad-btn[data-direction="down"] { grid-area: 3 / 2; }

.mz-dpad-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(184, 196, 216, 0.85);
  color: var(--mz-ink);
  font-size: 17px;
  line-height: 1;
  box-shadow: var(--mz-shadow-soft);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.mz-dpad-btn.pressed {
  background: rgba(41, 87, 200, 0.28);
  border-color: rgba(41, 87, 200, 0.5);
  color: var(--mz-primary);
}

@media (hover: none) and (pointer: coarse) {
  .mz-dpad { display: grid; }
}

/* ===== 选择页 / 结算弹窗 ===== */
.mz-overlay {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background:
    radial-gradient(900px 600px at 72% 18%, rgba(255, 193, 110, 0.16), transparent 60%),
    rgba(23, 32, 51, 0.42);
  backdrop-filter: blur(10px);
}

.mz-overlay-card {
  position: relative;
  overflow: auto;
  max-height: 100%;
  width: min(100%, 1000px);
  padding: 34px 36px 32px;
  border-radius: 28px;
  background: rgba(255, 255, 255, 0.97);
  border: 1px solid rgba(215, 222, 234, 0.95);
  box-shadow: 0 30px 70px rgba(31, 50, 81, 0.24);
  animation: mzPop 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards;
}

.mz-overlay-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: linear-gradient(90deg, var(--mz-amber), var(--mz-coral) 40%, var(--mz-primary-bright));
}

.mz-difficulty-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.mz-overlay-card h2 {
  margin: 14px 0 10px;
  font-size: clamp(30px, 4vw, 44px);
  font-weight: 800;
  letter-spacing: 0.01em;
  color: var(--mz-ink);
}

.mz-overlay-sub {
  margin: 0;
  max-width: 680px;
  color: var(--mz-muted);
  line-height: 1.7;
  font-size: 15px;
}

.mz-difficulty-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 26px;
}

.mz-difficulty-card {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  padding: 20px 20px 18px;
  text-align: left;
  color: var(--mz-text);
  border-radius: 20px;
  background: var(--mz-panel-muted);
  border: 1px solid rgba(215, 222, 234, 0.9);
  transition: transform 0.22s ease, border-color 0.22s ease, background-color 0.22s ease, box-shadow 0.22s ease;
}

/* 每档难度的大号水印徽记 */
.mz-difficulty-card::after {
  position: absolute;
  right: -10px;
  top: -14px;
  font-size: 88px;
  line-height: 1;
  opacity: 0.1;
  transform: rotate(12deg);
  pointer-events: none;
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.mz-difficulty-card[data-difficulty="easy"]::after { content: "🌿"; }
.mz-difficulty-card[data-difficulty="medium"]::after { content: "🧭"; }
.mz-difficulty-card[data-difficulty="hard"]::after { content: "🌋"; }

.mz-difficulty-card:hover {
  transform: translateY(-4px);
  background: #ffffff;
}

.mz-difficulty-card:hover::after {
  transform: rotate(4deg) scale(1.08);
  opacity: 0.16;
}

.mz-difficulty-card[data-difficulty="easy"]:hover {
  border-color: rgba(47, 158, 68, 0.4);
  box-shadow: 0 18px 34px rgba(47, 158, 68, 0.16);
}

.mz-difficulty-card[data-difficulty="medium"]:hover {
  border-color: rgba(245, 158, 11, 0.45);
  box-shadow: 0 18px 34px rgba(245, 158, 11, 0.18);
}

.mz-difficulty-card[data-difficulty="hard"]:hover {
  border-color: rgba(232, 80, 60, 0.4);
  box-shadow: 0 18px 34px rgba(232, 80, 60, 0.16);
}

.mz-difficulty-card:focus-visible,
.mz-primary-btn:focus-visible {
  outline: 3px solid rgba(41, 87, 200, 0.4);
  outline-offset: 2px;
}

.mz-difficulty-card h3 {
  margin: 6px 0 2px;
  font-size: 24px;
  font-weight: 800;
  color: var(--mz-ink);
}

.mz-difficulty-card p {
  margin: 0;
  color: var(--mz-muted);
  line-height: 1.65;
  font-size: 13.5px;
}

.mz-difficulty-highlight {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 800;
  background: var(--mz-primary-soft);
  color: var(--mz-primary);
}

.mz-difficulty-card[data-difficulty="easy"] .mz-difficulty-highlight {
  background: var(--mz-success-soft);
  color: #1f7a33;
}

.mz-difficulty-card[data-difficulty="medium"] .mz-difficulty-highlight {
  background: var(--mz-amber-soft);
  color: var(--mz-amber-deep);
}

.mz-difficulty-card[data-difficulty="hard"] .mz-difficulty-highlight {
  background: #ffe9e4;
  color: var(--mz-coral-deep);
}

.mz-difficulty-cta {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 800;
  color: var(--mz-primary);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.mz-difficulty-card:hover .mz-difficulty-cta,
.mz-difficulty-card:focus-visible .mz-difficulty-cta {
  opacity: 1;
  transform: none;
}

.mz-difficulty-record {
  margin-top: 10px;
  font-size: 12px;
  font-weight: 700;
  color: var(--mz-muted);
}

/* ===== 通关结算卡片 ===== */
.mz-message-card {
  width: min(100%, 440px);
  padding: 34px 30px 30px;
  text-align: center;
}

.mz-message-emoji {
  display: block;
  font-size: 52px;
  line-height: 1;
  margin-bottom: 10px;
  animation: mzBounceIn 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.4) backwards 0.1s;
}

.mz-message-card h3 {
  margin: 12px 0 10px;
  font-size: 30px;
  font-weight: 800;
  color: var(--mz-ink);
}

.mz-message-card p {
  margin: 0;
  color: var(--mz-muted);
  line-height: 1.7;
}

.mz-message-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin-top: 18px;
}

.mz-mini-stat {
  padding: 10px 6px;
  border-radius: 14px;
  background: var(--mz-panel-muted);
  border: 1px solid rgba(215, 222, 234, 0.9);
}

.mz-mini-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: var(--mz-muted);
}

.mz-mini-value {
  display: block;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 800;
  color: var(--mz-ink);
  font-variant-numeric: tabular-nums;
}

.mz-message-card .mz-message-record {
  margin-top: 12px;
  font-size: 13px;
  font-weight: 700;
  color: var(--mz-amber-deep);
}

/* 通关彩带：仅在结算卡片内循环飘落 */
.mz-confetti {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.mz-confetti i {
  position: absolute;
  top: -14px;
  width: 8px;
  height: 14px;
  border-radius: 2px;
  opacity: 0;
  animation: mzConfettiFall 2.8s ease-in infinite;
}

.mz-confetti i:nth-child(1) { left: 4%; background: var(--mz-amber); animation-delay: 0s; }
.mz-confetti i:nth-child(2) { left: 12%; background: var(--mz-coral); animation-delay: 0.5s; animation-duration: 2.4s; }
.mz-confetti i:nth-child(3) { left: 22%; background: var(--mz-primary-bright); animation-delay: 0.2s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(4) { left: 30%; background: var(--mz-success); animation-delay: 0.9s; animation-duration: 3.1s; }
.mz-confetti i:nth-child(5) { left: 38%; background: var(--mz-amber); animation-delay: 0.4s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(6) { left: 47%; background: var(--mz-coral); animation-delay: 1.2s; animation-duration: 2.5s; }
.mz-confetti i:nth-child(7) { left: 55%; background: var(--mz-primary-bright); animation-delay: 0.7s; }
.mz-confetti i:nth-child(8) { left: 63%; background: var(--mz-success); animation-delay: 0.1s; animation-duration: 3s; border-radius: 50%; height: 9px; }
.mz-confetti i:nth-child(9) { left: 72%; background: var(--mz-amber); animation-delay: 1s; animation-duration: 2.3s; }
.mz-confetti i:nth-child(10) { left: 80%; background: var(--mz-coral); animation-delay: 0.3s; }
.mz-confetti i:nth-child(11) { left: 88%; background: var(--mz-primary-bright); animation-delay: 0.8s; animation-duration: 2.6s; }
.mz-confetti i:nth-child(12) { left: 95%; background: var(--mz-success); animation-delay: 0.6s; border-radius: 50%; height: 9px; }

.mz-primary-btn {
  margin-top: 24px;
  min-height: 50px;
  padding: 0 26px;
  border-radius: 999px;
  background: linear-gradient(135deg, var(--mz-primary-bright), var(--mz-primary));
  color: #ffffff;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.02em;
  box-shadow: 0 14px 28px rgba(41, 87, 200, 0.28);
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.mz-primary-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 18px 34px rgba(41, 87, 200, 0.34);
}

.mz-primary-btn:active {
  transform: translateY(0) scale(0.98);
}

@keyframes mzConfettiFall {
  0% {
    opacity: 0;
    transform: translateY(0) rotate(0deg);
  }

  8% { opacity: 1; }

  100% {
    opacity: 0;
    transform: translateY(430px) rotate(540deg);
  }
}

@keyframes mzRise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}

@keyframes mzPop {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.96);
  }
}

@keyframes mzBounceIn {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}

@media (max-width: 1100px) {
  .mz-sidebar { width: 286px; }
  .mz-hud { padding: 18px; }
  .mz-stat-value { font-size: 15px; }
}

@media (max-width: 900px) {
  .mz-sidebar {
    top: max(58px, calc(env(safe-area-inset-top) + 46px));
    left: max(14px, env(safe-area-inset-left));
    right: max(14px, env(safe-area-inset-right));
    bottom: auto;
    width: auto;
  }

  .mz-hud {
    padding: 14px 16px;
    border-radius: 20px;
  }

  .mz-hud::after { display: none; }

  .mz-control-hint { display: none; }

  .mz-restart-btn { display: none; }

  .mz-stats {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .mz-stat-card {
    min-height: 58px;
    padding: 9px 10px;
  }

  .mz-stat-value { font-size: 13px; }
}

@media (max-width: 720px) {
  .mz-plane {
    transition: none;
    box-shadow: none;
  }

  .mz-sidebar { top: max(16px, env(safe-area-inset-top)); gap: 8px; }
  .mz-hud { padding: 10px 14px; margin-left: 56px; }
  .mz-hud-kicker, .mz-goal { display: none; }
  .mz-hud-copy h1 { margin: 0; font-size: 19px; text-align: center; }
  .mz-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .mz-stat-card { min-height: 0; padding: 5px 9px; }
  .mz-stat-value { margin-top: 2px; }
  .mz-dpad { right: 50%; transform: translateX(50%); }
  .mz-message-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .mz-overlay { padding: max(66px, calc(env(safe-area-inset-top) + 54px)) 12px max(12px, env(safe-area-inset-bottom)); }
  .mz-overlay-card { padding: 16px; border-radius: 24px; }
  .mz-overlay-card h2 { margin: 4px 0; font-size: 24px; }
  .mz-overlay-sub { font-size: 13px; line-height: 1.5; }
  .mz-difficulty-grid { grid-template-columns: 1fr; gap: 10px; margin-top: 12px; }
  .mz-difficulty-card {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 5px;
    padding: 12px;
    border-radius: 16px;
  }
  .mz-difficulty-highlight { justify-self: start; }
  .mz-difficulty-card h3 { margin: 0; font-size: 18px; }
  .mz-difficulty-card p { grid-column: span 2; line-height: 1.5; }
  .mz-difficulty-record, .mz-difficulty-cta { margin: 0; }
  .mz-difficulty-cta { opacity: 1; transform: none; }
}

@media (min-width: 901px) and (max-height: 680px) {
  .mz-sidebar { overflow-y: auto; }
  .mz-control-hint { display: none; }
}

@media (max-width: 900px) and (max-height: 540px) {
  .mz-sidebar { left: max(70px, calc(env(safe-area-inset-left) + 54px)); top: max(14px, env(safe-area-inset-top)); }
  .mz-hud, .mz-stat-card:nth-child(n+4) { display: none; }
  .mz-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mz-dpad { right: max(14px, env(safe-area-inset-right)); transform: none; }
}

@media (prefers-reduced-motion: reduce) {
  .mz-hud,
  .mz-stat-card,
  .mz-control-hint,
  .mz-restart-btn,
  .mz-overlay-card,
  .mz-message-emoji,
  .mz-confetti i {
    animation: none;
  }

  .mz-plane {
    transition: none;
  }
}
`;function z(e,t,n){return Math.min(n,Math.max(t,e))}function B(e){let t=window.devicePixelRatio||1;return Math.round(e*t)/t}function V(){return typeof window.matchMedia==`function`&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches}function H(e,t,n,r,i,a){let o=Math.max(0,Math.min(a,r/2,i/2));e.beginPath(),e.moveTo(t+o,n),e.arcTo(t+r,n,t+r,n+i,o),e.arcTo(t+r,n+i,t,n+i,o),e.arcTo(t,n+i,t,n,o),e.arcTo(t,n,t+r,n,o),e.closePath()}function U(e,t,n,r,i,a){let o=160*Math.PI/180,s=Math.sin(o),c=-Math.cos(o),l=t+r/2,u=n+r/2,d=(Math.abs(s)+Math.abs(c))*r/2,f=e.createLinearGradient(l-s*d,u-c*d,l+s*d,u+c*d);return f.addColorStop(0,i),f.addColorStop(1,a),f}function W(e,t,n,r){let i=e.createLinearGradient(0,n,0,n+r);i.addColorStop(0,`#3d5786`),i.addColorStop(.45,`#2c4166`),i.addColorStop(1,`#22334f`),e.fillStyle=i,H(e,t,n,r,r,P),e.fill(),e.save(),H(e,t,n,r,r,P),e.clip(),e.fillStyle=`rgba(255, 255, 255, 0.16)`,e.fillRect(t,n,r,1),e.fillStyle=`rgba(12, 22, 40, 0.4)`,e.fillRect(t,n+r-2,r,2),e.fillStyle=`rgba(255, 255, 255, 0.05)`,e.fillRect(t,n,1,r),e.restore()}function G(e,t,n,r){e.fillStyle=U(e,t,n,r,`#fffdf7`,`#f3ecda`),H(e,t,n,r,r,P),e.fill(),e.strokeStyle=`rgba(180, 141, 87, 0.07)`,e.lineWidth=1,H(e,t+.5,n+.5,r-1,r-1,P),e.stroke()}function K(e,t,n,r){e.fillStyle=U(e,t,n,r,`#fdeecb`,`#fbe4b8`),H(e,t,n,r,r,P),e.fill(),e.strokeStyle=`rgba(245, 158, 11, 0.18)`,e.lineWidth=1,H(e,t+.5,n+.5,r-1,r-1,P),e.stroke();let i=t+r/2,a=n+r/2,o=r*.72,s=e.createRadialGradient(i,a,0,i,a,o);s.addColorStop(0,`rgba(217, 119, 6, 0.5)`),s.addColorStop(.12,`rgba(217, 119, 6, 0.5)`),s.addColorStop(.34,`rgba(245, 158, 11, 0.16)`),s.addColorStop(.6,`rgba(245, 158, 11, 0)`),e.fillStyle=s,e.beginPath(),e.arc(i,a,o,0,Math.PI*2),e.fill()}function q(e,t,n,r){let i=t.length,a=t[0].length;for(let o=0;o<i;o+=1)for(let i=0;i<a;i+=1){let a=i*r,s=o*r;t[o][i]===1?W(e,a,s,r):n.has(m(i,o))?K(e,a,s,r):G(e,a,s,r)}}function J(e,t,n,r,i){let a=i?0:(1-Math.cos(r%I/I*Math.PI*2))/2,o=1+.05*a,s=t.x*n+n/2,c=t.y*n+n/2;e.save(),e.translate(s,c),e.scale(o,o),e.shadowColor=`rgba(255, 111, 91, ${(.3+.25*a).toFixed(3)})`,e.shadowBlur=14+12*a;let l=e.createRadialGradient(0,-n*.12,0,0,-n*.12,n*.8);l.addColorStop(0,`#ffd9a8`),l.addColorStop(.26,`#ffd9a8`),l.addColorStop(.55,`#ffb066`),l.addColorStop(1,`#ff6f5b`),e.fillStyle=l,H(e,-n/2,-n/2,n,n,P),e.fill(),e.shadowColor=`transparent`,e.shadowBlur=0,e.strokeStyle=`rgba(255, 255, 255, 0.5)`,e.lineWidth=1,H(e,-n/2+.5,-n/2+.5,n-1,n-1,P),e.stroke(),e.restore()}function Y(e,t,n,r,i){let a=r/100;e.save(),e.shadowColor=`rgba(31, 50, 81, 0.32)`,e.shadowBlur=8,e.shadowOffsetY=6,e.fillStyle=i.body,e.beginPath(),e.arc(t,n,44*a,0,Math.PI*2),e.fill(),e.restore(),e.strokeStyle=i.edge,e.lineWidth=4*a,e.beginPath(),e.arc(t,n,44*a,0,Math.PI*2),e.stroke(),e.fillStyle=`#262626`;for(let r of[-1,1])e.beginPath(),e.arc(t+15*a*r,n-8*a,5.5*a,0,Math.PI*2),e.fill();e.fillStyle=`#ffffff`;for(let r of[-1,1])e.beginPath(),e.arc(t+13*a*r,n-10*a,1.8*a,0,Math.PI*2),e.fill();e.fillStyle=i.cheek;for(let r of[-1,1])e.beginPath(),e.arc(t+24*a*r,n+6*a,6*a,0,Math.PI*2),e.fill();e.strokeStyle=`#262626`,e.lineWidth=5*a,e.lineCap=`round`,e.beginPath(),e.moveTo(t-14*a,n+13*a),e.quadraticCurveTo(t,n+27*a,t+14*a,n+13*a),e.stroke()}function X(e,t,n,r,i){let a=n*.9,o=t.x*n+n/2,s=t.y*n+n/2,c=i?0:(1-Math.cos(r%L/L*Math.PI*2))/2,l=.85+.15*c,u=a*1.3*(1+.08*c),d=e.createRadialGradient(o,s,0,o,s,u);d.addColorStop(0,`rgba(255, 187, 92, ${(.4*l).toFixed(3)})`),d.addColorStop(.45,`rgba(255, 187, 92, ${(.14*l).toFixed(3)})`),d.addColorStop(.7,`rgba(255, 187, 92, 0)`),e.fillStyle=d,e.beginPath(),e.arc(o,s,u,0,Math.PI*2),e.fill(),Y(e,o,s,a,{body:`#ffd166`,edge:`#e8a93c`,cheek:`rgba(255, 159, 104, 0.55)`})}function Z(e,t,n){Y(e,t.x*n+n/2,t.y*n+n/2,n*.9,{body:`#ff9fb2`,edge:`#e97b93`,cheek:`rgba(255, 111, 143, 0.4)`})}function Q(e,t,n,r){if(!t||r)return{x:e.x,y:e.y};let i=z((n-t.start)/F,0,1);return{x:t.from.x+(t.to.x-t.from.x)*i,y:t.from.y+(t.to.y-t.from.y)*i}}var ee=[{id:`easy`,highlight:`🌿 轻探模式`,title:`简单`,desc:`13×13 起步，适合熟悉玩法。每一关迷宫都会继续增长，后续也需要认真找路。`},{id:`medium`,highlight:`🧭 追踪模式`,title:`中等`,desc:`19×19 起步，转角更多、回溯成本更高，适合想要稳定挑战的玩家。`},{id:`hard`,highlight:`🌋 深渊模式`,title:`困难`,desc:`27×27 起步，视野更紧、路线更长。通关后增长也更明显，真正考验方向感。`}],$={up:`ArrowUp`,down:`ArrowDown`,left:`ArrowLeft`,right:`ArrowRight`},te={up:`▲`,left:`◀`,right:`▶`,down:`▼`},ne={up:`向上移动`,left:`向左移动`,right:`向右移动`,down:`向下移动`},re=[`up`,`left`,`right`,`down`];function ie(){let{state:e,startGame:t,nextLevel:n,returnToLevelSelect:r,pressDirection:a,releaseDirection:c}=M(),l=(0,s.useRef)(null),u=(0,s.useRef)(null),d=(0,s.useRef)(null),f=(0,s.useRef)(null),p=(0,s.useRef)(null),[m,g]=(0,s.useState)(()=>window.devicePixelRatio||1),[_,v]=(0,s.useState)({x:0,y:0,scale:1,clip:`none`}),[y,b]=(0,s.useState)(()=>new Set),[x,S]=(0,s.useState)(!1),C=(0,s.useRef)(null),w=(0,s.useRef)(0),T=(0,s.useRef)(null),E=(0,s.useRef)(e.player),D=(0,s.useMemo)(()=>e.difficulty?h(e.difficulty,e.level):null,[e.difficulty,e.level]),k=(0,s.useRef)({phase:e.phase,maze:e.maze,player:e.player,partner:e.partner,partnerFound:e.partnerFound,config:D});k.current={phase:e.phase,maze:e.maze,player:e.player,partner:e.partner,partnerFound:e.partnerFound,config:D};let A=(0,s.useCallback)(()=>{let e=l.current,t=u.current,n=k.current;if(!e||!t||!n.config)return;let{cellSize:r,width:i,height:a}=n.config,o=window.innerWidth<=900,s=o?14:18,c=t.getBoundingClientRect(),f=s,p=s,m=s,h=s;c.width>0&&c.height>0&&(o?f=Math.max(f,c.bottom+s):h=Math.max(h,c.right+s));let g=d.current?.getBoundingClientRect();g&&g.width>0&&(g.left<e.clientWidth/2?m=e.clientHeight-g.top+s:p=e.clientWidth-g.left+s);let _=Math.max(120,e.clientWidth-h-p),y=Math.max(120,e.clientHeight-f-m),b=Math.floor(Math.min(_/i,y/a)),x=o?Math.min(r,Math.max(22,b)):r,S=i*x,C=a*x,w=(n.player.x+.5)*x,T=(n.player.y+.5)*x,E=h+_/2,D=f+y/2,O=E-w,A=D-T,j=S<=_?h+(_-S)/2:z(O,h+_-S,h),M=C<=y?f+(y-C)/2:z(A,f+y-C,f);v({x:B(j),y:B(M),scale:x/r,clip:`inset(${f}px ${p}px ${m}px ${h}px round 10px)`})},[]),j=(0,s.useCallback)(()=>{w.current&&cancelAnimationFrame(w.current),w.current=requestAnimationFrame(()=>{w.current=0,A()})},[A]);(0,s.useEffect)(()=>()=>{w.current&&cancelAnimationFrame(w.current)},[]),(0,s.useEffect)(()=>{e.maze&&e.phase!==`select`&&j()},[e.maze,e.player,e.phase,j]),(0,s.useEffect)(()=>{let e=()=>{g(window.devicePixelRatio||1),k.current.maze&&k.current.phase!==`select`&&j()};return window.addEventListener(`resize`,e),()=>window.removeEventListener(`resize`,e)},[j]),(0,s.useEffect)(()=>{let t=f.current,n=e.maze;if(!t||!n||!D)return;let r=D.width*D.cellSize,i=D.height*D.cellSize;t.width=Math.max(1,Math.round(r*m)),t.height=Math.max(1,Math.round(i*m));let a=t.getContext(`2d`);a&&(a.setTransform(m,0,0,m,0,0),a.clearRect(0,0,r,i),q(a,n,e.visited,D.cellSize))},[e.maze,e.visited,D,m]),(0,s.useEffect)(()=>{let t=p.current;if(!t||!e.maze||!D)return;let n=D.width*D.cellSize,r=D.height*D.cellSize;t.width=Math.max(1,Math.round(n*m)),t.height=Math.max(1,Math.round(r*m));let i=t.getContext(`2d`);i&&i.setTransform(m,0,0,m,0,0)},[e.maze,D,m]),(0,s.useEffect)(()=>{T.current=null,E.current=e.player},[e.maze]),(0,s.useEffect)(()=>{let t=E.current;e.maze&&(t.x!==e.player.x||t.y!==e.player.y)&&(T.current={from:t,to:e.player,start:performance.now()}),E.current=e.player},[e.player,e.maze]);let P=(0,s.useRef)(()=>{});P.current=()=>{let e=p.current,t=k.current;if(!e||!t.config)return;let n=e.getContext(`2d`);if(!n)return;let{cellSize:r,width:i,height:a}=t.config;n.clearRect(0,0,i*r,a*r);let o=performance.now(),s=V();J(n,t.partner,r,o,s),X(n,Q(t.player,T.current,o,s),r,o,s),t.partnerFound&&Z(n,t.partner,r)},(0,s.useEffect)(()=>{if(!e.maze)return;let t=0,n=()=>{t=requestAnimationFrame(n),P.current()};return t=requestAnimationFrame(n),()=>cancelAnimationFrame(t)},[e.maze]);let F=(0,s.useCallback)(()=>{e.phase!==`select`&&(x?(C.current!==null&&(clearTimeout(C.current),C.current=null),S(!1),r()):(S(!0),C.current!==null&&clearTimeout(C.current),C.current=setTimeout(()=>{C.current=null,S(!1)},2500)))},[x,r,e.phase]);(0,s.useEffect)(()=>()=>{C.current!==null&&clearTimeout(C.current)},[]);let I=(0,s.useCallback)((t,n)=>{t.preventDefault(),t.currentTarget.setPointerCapture(t.pointerId),e.phase===`playing`&&(b(e=>{if(e.has(n))return e;let t=new Set(e);return t.add(n),t}),a($[n]))},[a,e.phase]),L=(0,s.useCallback)(e=>{b(t=>{if(!t.has(e))return t;let n=new Set(t);return n.delete(e),n}),c($[e])},[c]),H=D?D.width*D.cellSize:0,U=D?D.height*D.cellSize:0,W=e.difficulty&&e.records[e.difficulty]||null,G=[{label:`🚩 关卡`,value:String(e.level)},{label:`👣 步数`,value:String(e.steps)},{label:`⏱️ 耗时`,value:O(e.elapsedTime)},{label:`🗺️ 尺寸`,value:D?`${D.width}×${D.height}`:`--`},{label:`⚡ 模式`,value:D?D.label:`未开始`},{label:`🏆 最深`,value:e.difficulty&&W?`第 ${W.maxLevel} 关`:`--`}];return(0,N.jsxs)(o,{title:`迷宫冒险`,children:[(0,N.jsx)(`style`,{children:R}),(0,N.jsxs)(`div`,{className:`mz-page`,children:[(0,N.jsx)(`div`,{ref:l,className:`mz-stage`,style:{clipPath:_.clip},children:e.maze&&D&&(0,N.jsxs)(`div`,{className:`mz-plane`,style:{width:H,height:U,transform:`translate3d(${_.x}px, ${_.y}px, 0) scale(${_.scale})`},"aria-hidden":`true`,children:[(0,N.jsx)(`canvas`,{ref:f,className:`mz-canvas-base`,style:{width:H,height:U}}),(0,N.jsx)(`canvas`,{ref:p,className:`mz-canvas-actor`,style:{width:H,height:U}})]})}),(0,N.jsxs)(`aside`,{ref:u,className:`mz-sidebar`,children:[(0,N.jsx)(`section`,{className:`mz-hud`,children:(0,N.jsxs)(`div`,{className:`mz-hud-copy`,children:[(0,N.jsx)(`p`,{className:`mz-hud-kicker`,children:`🧭 迷宫冒险`}),(0,N.jsxs)(`h1`,{children:[`穿过迷宫，`,(0,N.jsx)(`em`,{children:`找到伙伴`})]}),(0,N.jsx)(`p`,{className:`mz-goal`,children:e.missionText})]})}),(0,N.jsx)(`section`,{className:`mz-stats`,"aria-label":`对局统计`,children:G.map(e=>(0,N.jsxs)(`article`,{className:`mz-stat-card`,children:[(0,N.jsx)(`p`,{className:`mz-stat-label`,children:e.label}),(0,N.jsx)(`span`,{className:`mz-stat-value`,children:e.value})]},e.label))}),(0,N.jsx)(`button`,{type:`button`,className:i(`mz-restart-btn`,x&&`armed`),onClick:F,children:x?`⚠️ 再点一次确认重开`:`🔄 重新选择难度`}),(0,N.jsxs)(`section`,{className:`mz-control-hint`,children:[(0,N.jsx)(`p`,{className:`mz-hint-title`,children:`操作方式`}),(0,N.jsxs)(`div`,{className:`mz-hint-keys`,children:[(0,N.jsxs)(`span`,{className:`mz-key-group`,children:[(0,N.jsx)(`kbd`,{children:`W`}),(0,N.jsx)(`kbd`,{children:`A`}),(0,N.jsx)(`kbd`,{children:`S`}),(0,N.jsx)(`kbd`,{children:`D`})]}),(0,N.jsx)(`span`,{className:`mz-hint-sep`,children:`或`}),(0,N.jsxs)(`span`,{className:`mz-key-group`,children:[(0,N.jsx)(`kbd`,{children:`↑`}),(0,N.jsx)(`kbd`,{children:`←`}),(0,N.jsx)(`kbd`,{children:`↓`}),(0,N.jsx)(`kbd`,{children:`→`})]}),(0,N.jsx)(`span`,{className:`mz-hint-sep`,children:`移动，触屏设备可按住右下角虚拟方向键`})]})]})]}),e.phase!==`select`&&(0,N.jsx)(`div`,{ref:d,className:`mz-dpad`,role:`group`,"aria-label":`虚拟方向键`,onContextMenu:e=>e.preventDefault(),children:re.map(e=>(0,N.jsx)(`button`,{type:`button`,className:i(`mz-dpad-btn`,y.has(e)&&`pressed`),"data-direction":e,"aria-label":ne[e],onPointerDown:t=>I(t,e),onPointerUp:()=>L(e),onPointerCancel:()=>L(e),children:te[e]},e))}),e.phase===`select`&&(0,N.jsx)(`section`,{className:`mz-overlay`,children:(0,N.jsxs)(`div`,{className:`mz-overlay-card`,children:[(0,N.jsx)(`p`,{className:`mz-difficulty-tag`,children:`🧭 难度选择`}),(0,N.jsx)(`h2`,{children:`迷宫冒险`}),(0,N.jsx)(`p`,{className:`mz-overlay-sub`,children:`找到发光处的伙伴即可过关。难度越高，起始迷宫越大，后续每关还会继续扩大。`}),(0,N.jsx)(`div`,{className:`mz-difficulty-grid`,children:ee.map(n=>{let r=e.records[n.id]||null;return(0,N.jsxs)(`button`,{type:`button`,className:`mz-difficulty-card`,"data-difficulty":n.id,onClick:()=>t(n.id),children:[(0,N.jsx)(`span`,{className:`mz-difficulty-highlight`,children:n.highlight}),(0,N.jsx)(`h3`,{children:n.title}),(0,N.jsx)(`p`,{children:n.desc}),(0,N.jsx)(`span`,{className:`mz-difficulty-record`,children:r?`🏆 最深到过第 ${r.maxLevel} 关`:`尚未留下纪录`}),(0,N.jsx)(`span`,{className:`mz-difficulty-cta`,children:`开始探索 →`})]},n.id)})})]})}),e.phase===`won`&&e.win&&(0,N.jsx)(`section`,{className:`mz-overlay`,children:(0,N.jsxs)(`div`,{className:`mz-overlay-card mz-message-card`,children:[(0,N.jsx)(`div`,{className:`mz-confetti`,"aria-hidden":`true`,children:Array.from({length:12},(e,t)=>(0,N.jsx)(`i`,{},t))}),(0,N.jsx)(`span`,{className:`mz-message-emoji`,children:`🎉`}),(0,N.jsx)(`p`,{className:`mz-difficulty-tag`,children:`通关完成`}),(0,N.jsx)(`h3`,{children:`找到伙伴了`}),(0,N.jsx)(`p`,{children:`${e.win.note}下一关迷宫会继续扩大。`}),(0,N.jsxs)(`div`,{className:`mz-message-stats`,children:[(0,N.jsxs)(`div`,{className:`mz-mini-stat`,children:[(0,N.jsx)(`span`,{className:`mz-mini-label`,children:`用时`}),(0,N.jsx)(`span`,{className:`mz-mini-value`,children:O(e.win.time)})]}),(0,N.jsxs)(`div`,{className:`mz-mini-stat`,children:[(0,N.jsx)(`span`,{className:`mz-mini-label`,children:`步数`}),(0,N.jsx)(`span`,{className:`mz-mini-value`,children:`${e.win.steps} 步`})]}),(0,N.jsxs)(`div`,{className:`mz-mini-stat`,children:[(0,N.jsx)(`span`,{className:`mz-mini-label`,children:`最短步数`}),(0,N.jsx)(`span`,{className:`mz-mini-value`,children:e.win.optimalSteps>0?`${e.win.optimalSteps} 步`:`--`})]}),(0,N.jsxs)(`div`,{className:`mz-mini-stat`,children:[(0,N.jsx)(`span`,{className:`mz-mini-label`,children:`路线评级`}),(0,N.jsx)(`span`,{className:`mz-mini-value`,children:e.win.grade})]})]}),(0,N.jsx)(`p`,{className:`mz-message-record`,children:e.win.recordMessage}),(0,N.jsx)(`button`,{type:`button`,className:`mz-primary-btn`,onClick:n,children:`进入第 ${e.level+1} 关`})]})})]})]})}export{ie as default};