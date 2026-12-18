import{_ as e,k as t,s as n,u as r,v as i,w as a}from"./index-6aD9jpId.js";import{t as o}from"./GameShell-Bb_L2H2R.js";var s=t(a()),c=.22,l=.04,u=.04,d=.05,f={I:{size:4,cells:[[0,1],[1,1],[2,1],[3,1]]},O:{size:4,cells:[[1,0],[2,0],[1,1],[2,1]]},T:{size:3,cells:[[1,0],[0,1],[1,1],[2,1]]},J:{size:3,cells:[[0,0],[0,1],[1,1],[2,1]]},L:{size:3,cells:[[2,0],[0,1],[1,1],[2,1]]},S:{size:3,cells:[[1,0],[2,0],[0,1],[1,1]]},Z:{size:3,cells:[[0,0],[1,0],[1,1],[2,1]]}},p=(()=>{let e={};for(let t of Object.keys(f)){let{size:n,cells:r}=f[t],i=[r];for(let e=1;e<4;e++)i.push(i[e-1].map(([e,t])=>[n-1-t,e]));e[t]=i}return e})(),m={"0>1":[[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],"1>0":[[0,0],[1,0],[1,1],[0,-2],[1,-2]],"1>2":[[0,0],[1,0],[1,1],[0,-2],[1,-2]],"2>1":[[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],"2>3":[[0,0],[1,0],[1,-1],[0,2],[1,2]],"3>2":[[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],"3>0":[[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],"0>3":[[0,0],[1,0],[1,-1],[0,2],[1,2]]},h={"0>1":[[0,0],[-2,0],[1,0],[-2,1],[1,-2]],"1>0":[[0,0],[2,0],[-1,0],[2,-1],[-1,2]],"1>2":[[0,0],[-1,0],[2,0],[-1,-2],[2,1]],"2>1":[[0,0],[1,0],[-2,0],[1,2],[-2,-1]],"2>3":[[0,0],[2,0],[-1,0],[2,-1],[-1,2]],"3>2":[[0,0],[-2,0],[1,0],[-2,1],[1,-2]],"3>0":[[0,0],[1,0],[-2,0],[1,2],[-2,-1]],"0>3":[[0,0],[-1,0],[2,0],[-1,-2],[2,1]]};function g(e){return(.8-(e-1)*.007)**(e-1)}function _(e=Math.random){let t=Array.from({length:22},()=>Array(10).fill(null)),n=[],r=[],i={board:t,queue:r,active:null,hold:null,canHold:!0,score:0,lines:0,level:1,combo:-1,b2b:!1,over:!1,lastLock:null,clearingRows:null,clearingT:0,lockTimer:0,lockResets:0,gravityAcc:0,lastAction:``};function a(){for(;r.length<5;){if(!n.length){for(let e of[`I`,`J`,`L`,`O`,`S`,`T`,`Z`])n.push(e);for(let t=n.length-1;t>0;t--){let r=Math.floor(e()*(t+1));[n[t],n[r]]=[n[r],n[t]]}}r.push(n.shift())}}function o(e,n,r,i){for(let[a,o]of p[e][n]){let e=r+a,n=i+o;if(e<0||e>=10||n>=22||n>=0&&t[n][e])return!0}return!1}function s(e){let t={type:e,rot:0,x:3,y:0};return o(e,0,t.x,t.y)?(i.over=!0,i.active=t,null):(i.active=t,i.lockTimer=0,i.lockResets=0,i.gravityAcc=0,i.lastAction=``,t)}function c(){a();let e=r.shift();return a(),s(e)}function l(){let e=i.active;e&&o(e.type,e.rot,e.x,e.y+1)&&i.lockResets<15&&(i.lockTimer=0,i.lockResets+=1)}let u={core:i,start(){t.forEach(e=>e.fill(null)),n.length=0,r.length=0,i.active=null,i.hold=null,i.canHold=!0,i.score=0,i.lines=0,i.level=1,i.combo=-1,i.b2b=!1,i.over=!1,i.lastLock=null,i.clearingRows=null,i.clearingT=0,c()},tryMove(e){let t=i.active;return!t||i.over||i.clearingRows?!1:!o(t.type,t.rot,t.x+e,t.y)&&(t.x+=e,i.lastAction=`move`,l(),!0)},rotate(e){let t=i.active;if(!t||i.over||i.clearingRows)return!1;if(t.type===`O`)return!0;let n=t.rot,r=(n+(e===1?1:3))%4,a=(t.type===`I`?h:m)[`${n}>${r}`];for(let[e,n]of a)if(!o(t.type,r,t.x+e,t.y+n))return t.rot=r,t.x+=e,t.y+=n,i.lastAction=`rotate`,l(),!0;return!1},softDrop(){let e=i.active;return!e||i.over||i.clearingRows?!1:!o(e.type,e.rot,e.x,e.y+1)&&(e.y+=1,i.lastAction=`move`,i.score+=1,i.lockTimer=0,i.gravityAcc=0,!0)},ghostY(){let e=i.active;if(!e)return-1;let t=e.y;for(;!o(e.type,e.rot,e.x,t+1);)t+=1;return t},hardDrop(){let e=i.active;if(!e||i.over||i.clearingRows)return 0;let t=u.ghostY(),n=t-e.y;return i.score+=n*2,e.y=t,u.lockPiece(),n},doHold(){let e=i.active;if(!e||i.over||i.clearingRows||!i.canHold)return!1;let t=i.hold;return i.hold=e.type,i.canHold=!1,t?s(t):c(),!0},detectTSpin(){let e=i.active;if(!e||e.type!==`T`||i.lastAction!==`rotate`)return null;let n=(e,n)=>e<0||e>=10||n>=22||n>=0&&!!t[n][e],r=[n(e.x,e.y),n(e.x+2,e.y),n(e.x,e.y+2),n(e.x+2,e.y+2)];if(r.filter(Boolean).length<3)return null;let a=[[0,1],[1,3],[2,3],[0,2]][e.rot];return r[a[0]]&&r[a[1]]?`full`:`mini`},lockPiece(){let e=i.active;if(!e)return;let n=u.detectTSpin();for(let[n,r]of p[e.type][e.rot]){let i=e.y+r;i>=0&&(t[i][e.x+n]=e.type)}i.active=null,i.canHold=!0;let r=[];for(let e=0;e<22;e++)t[e].every(Boolean)&&r.push(e);let a=r.length,o=0;o=n===`full`?[400,800,1200,1600][a]:n===`mini`?[100,200,400][a]:[0,100,300,500,800][a];let s=a===4||n!==null&&a>0;o>0&&s&&i.b2b&&(o*=1.5),i.b2b=a===0?i.b2b:s;let l=o*i.level;a>0?(i.combo+=1,i.combo>=1&&(l+=50*i.combo*i.level)):i.combo=-1,i.score+=l,i.lines+=a,i.level=1+Math.floor(i.lines/10),i.lastLock={clears:a,rows:r,tspin:n,points:l},a>0?(i.clearingRows=r,i.clearingT=0):c()},advance(e){if(i.over)return;if(i.clearingRows){if(i.clearingT+=e,i.clearingT>=.22){let e=i.clearingRows.slice().sort((e,t)=>t-e);for(let n of e)t.splice(n,1),t.unshift(Array(10).fill(null));i.clearingRows=null,c()}return}let n=i.active;if(!n)return;if(o(n.type,n.rot,n.x,n.y+1)){i.lockTimer+=e,i.lockTimer>=.5&&u.lockPiece();return}i.gravityAcc+=e;let r=g(i.level);for(;i.gravityAcc>=r&&!o(n.type,n.rot,n.x,n.y+1);)i.gravityAcc-=r,n.y+=1,i.lastAction=`move`;o(n.type,n.rot,n.x,n.y+1)&&(i.gravityAcc=0)}};return u}var v=`app_tetris_best_v1`,y=typeof window<`u`&&window.matchMedia(`(hover: none) and (pointer: coarse)`).matches;function b(){return Number(n(v))||0}function x(){return{title:`俄罗斯方块`,desc:``,btn:`开始游戏`,isMenu:!0}}function S(){let[e,t]=(0,s.useState)(()=>({phase:`menu`,score:0,lines:0,level:1,best:b(),canHold:!0,musicOn:!1,overlay:x()})),n=(0,s.useRef)(e);n.current=e;let i=(0,s.useRef)(null),a=(0,s.useRef)(null);if(a.current===null){let e=_();e.start(),a.current=e}let o=(0,s.useRef)(null);(0,s.useEffect)(()=>()=>{o.current?.pause()},[]);let c=(0,s.useRef)({left:!1,right:!1,soft:!1}),f=(0,s.useRef)(0),p=(0,s.useRef)(0),m=(0,s.useRef)(0),h=(0,s.useRef)(0),g=(0,s.useCallback)(e=>{let r={...n.current,...e};n.current=r,t(r)},[]),S=(0,s.useCallback)(e=>{let t=n.current,{score:r,lines:i,level:a,canHold:o}=e.core;(t.score!==r||t.lines!==i||t.level!==a||t.canHold!==o)&&g({score:r,lines:i,level:a,canHold:o})},[g]),C=(0,s.useCallback)(()=>{let e=_();e.start(),i.current=e,g({phase:`playing`,score:0,lines:0,level:1,canHold:!0,overlay:null})},[g]),w=(0,s.useCallback)(()=>{let e=n.current.phase;e===`playing`?g({phase:`paused`,overlay:{title:`已暂停`,desc:y?`点击屏幕继续`:`按 P 或点击屏幕继续`,btn:`继续`,isMenu:!1}}):e===`paused`&&g({phase:`playing`,overlay:null})},[g]),T=(0,s.useCallback)(e=>{if(!e.core.over||n.current.phase===`over`)return;let{score:t,lines:i}=e.core,a=n.current.best;t>a&&(a=t,r(v,String(a))),g({phase:`over`,best:a,overlay:{title:`游戏结束`,desc:`本局 ${t} 分 · ${i} 行`,btn:`再来一局`,isMenu:!1}})},[g]),E=(0,s.useCallback)(()=>{if(!o.current){let e=new Audio(`/games/games/tetris/music.mp3`);e.loop=!0,e.volume=.35,o.current=e}let e=o.current;n.current.musicOn?(e.pause(),e.currentTime=0,g({musicOn:!1})):e.play().then(()=>g({musicOn:!0})).catch(()=>g({musicOn:!1}))},[g]),D=(0,s.useCallback)(()=>{let e=i.current;n.current.phase===`playing`&&e&&e.doHold()},[]),O=(0,s.useCallback)(e=>{let t=n.current.phase;if(t===`menu`||t===`over`){C();return}if(t!==`playing`)return;let r=i.current;r&&(e===`left`?(c.current.left=!0,f.current=-1,p.current=0,r.tryMove(-1)):e===`right`?(c.current.right=!0,f.current=1,p.current=0,r.tryMove(1)):e===`soft`?c.current.soft=!0:e===`rotate-cw`?r.rotate(1):e===`hard`?r.hardDrop():e===`hold`&&r.doHold())},[C]),k=(0,s.useCallback)(e=>{e===`left`&&(c.current.left=!1,f.current===-1&&(f.current=0),p.current=0),e===`right`&&(c.current.right=!1,f.current===1&&(f.current=0),p.current=0),e===`soft`&&(c.current.soft=!1)},[]);return(0,s.useEffect)(()=>{let e=0,t=performance.now(),r=a=>{e=requestAnimationFrame(r);let o=Math.min(d,(a-t)/1e3);t=a;let s=i.current;if(s&&n.current.phase===`playing`){if(s.core.clearingRows)s.advance(o);else{if(f.current!==0&&(p.current+=o,p.current>=.17))for(m.current+=o;m.current>=l&&(m.current-=l,s.tryMove(f.current)););if(c.current.soft)for(h.current+=o;h.current>=u&&(h.current-=u,s.softDrop()););else h.current=0;s.advance(o)}S(s),T(s)}};return e=requestAnimationFrame(r),()=>cancelAnimationFrame(e)},[S,T]),(0,s.useEffect)(()=>{let e=e=>{let t=n.current.phase;if(t===`menu`||t===`over`){e.ctrlKey||e.metaKey||e.altKey||e.key===`F5`||e.key.startsWith(`F`)||((e.code===`Space`||e.code.startsWith(`Arrow`))&&e.preventDefault(),C());return}if(e.code===`KeyP`||e.code===`Escape`){e.preventDefault(),w();return}if(e.code===`KeyR`){e.preventDefault(),C();return}if(e.code===`KeyS`){e.preventDefault(),E();return}if(t!==`playing`)return;let r=i.current;if(r)switch(e.code){case`ArrowLeft`:e.repeat||(c.current.left=!0,f.current=-1,p.current=0,m.current=0,r.tryMove(-1)),e.preventDefault();break;case`ArrowRight`:e.repeat||(c.current.right=!0,f.current=1,p.current=0,m.current=0,r.tryMove(1)),e.preventDefault();break;case`ArrowDown`:e.repeat||(c.current.soft=!0),e.preventDefault();break;case`ArrowUp`:case`KeyX`:e.repeat||r.rotate(1),e.preventDefault();break;case`KeyZ`:e.repeat||r.rotate(-1),e.preventDefault();break;case`Space`:e.repeat||r.hardDrop(),e.preventDefault();break;case`KeyC`:case`ShiftLeft`:case`ShiftRight`:e.repeat||r.doHold(),e.preventDefault()}},t=e=>{e.code===`ArrowLeft`&&(c.current.left=!1,f.current===-1&&(f.current=+!!c.current.right),p.current=0),e.code===`ArrowRight`&&(c.current.right=!1,f.current===1&&(f.current=c.current.left?-1:0),p.current=0),e.code===`ArrowDown`&&(c.current.soft=!1)};return document.addEventListener(`keydown`,e),document.addEventListener(`keyup`,t),()=>{document.removeEventListener(`keydown`,e),document.removeEventListener(`keyup`,t)}},[C,w,E]),(0,s.useEffect)(()=>{let e=()=>{c.current.left=!1,c.current.right=!1,c.current.soft=!1,f.current=0,p.current=0,m.current=0,h.current=0,n.current.phase===`playing`&&w()};return window.addEventListener(`blur`,e),()=>window.removeEventListener(`blur`,e)},[w]),{hud:e,gameRef:i,demoRef:a,startGame:C,togglePause:w,toggleMusic:E,pressHold:D,padDown:O,padUp:k}}var C=e(),w=`#39482e`,T=30;function E(e,t){return String(e).padStart(t,` `)}function D(e,t,n,r,i=1,a=w){e.globalAlpha=i,e.strokeStyle=a,e.lineWidth=Math.max(2,r*.11),e.strokeRect(t+1.5,n+1.5,r-3,r-3);let o=Math.max(3,r*.34);e.fillStyle=a,e.fillRect(t+(r-o)/2,n+(r-o)/2,o,o),e.globalAlpha=1}function O(e,t,n,r){let i=p[t][0],a=i.map(e=>e[0]),o=i.map(e=>e[1]),s=Math.min(...a),c=Math.max(...a),l=Math.min(...o),u=Math.max(...o),d=(c-s+1)*32,f=(u-l+1)*32;for(let[t,a]of i)D(e,n-d/2+(t-s)*32,r-f/2+(a-l)*32,32)}function k(e,t,n,r){let i=window.devicePixelRatio||1;e.width=n*i,e.height=r*i,t.setTransform(i,0,0,i,0,0)}function A(e,t,n){return{onPointerDown:n=>{n.preventDefault(),t(e)},onPointerUp:()=>n(e),onPointerCancel:()=>n(e),onPointerLeave:()=>n(e),onContextMenu:e=>e.preventDefault()}}var j=`
.tt-root {
  --page-bg: #009688;
  --console-body: #f0cc19;
  --console-edge: #262004;
  --bezel-black: #1a1c12;
  --lcd-bg: #9ead86;
  --lcd-ink: #1e2418;
  --lcd-ghost: #8f9d77;
  --pad-blue: #5a65f1;
  --pad-blue-hi: #7780f3;
  --pad-blue-lo: #5862ec;
  --key-green: #2dc421;
  --key-red: #dd1a1a;
  /* 回字格纹理：格外框描边 + 中心实心小方块，棋盘与 LCD 共用母题 */
  --cell-texture: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Crect x='2' y='2' width='26' height='26' fill='none' stroke='%23879372' stroke-width='4'/%3E%3Crect x='10' y='10' width='10' height='10' fill='%238A9775'/%3E%3C/svg%3E");
  /* 对齐掌机原版：整页青绿底（替代静态线 body 背景） */
  min-height: 100dvh;
  background: var(--page-bg);
  color: var(--lcd-ink);
}

.tt-shell {
  max-width: 1000px;
  margin: 0 auto;
  padding: max(20px, calc(env(safe-area-inset-top) + 20px)) 16px 40px;
}

/* ===== 机身 ===== */

.tt-console {
  position: relative;
  background: var(--console-body);
  border-radius: 24px;
  padding: 22px 58px 32px;
  /* 浅金高光斜面 + 底部暗边，复刻掌机塑料外壳光影（无深色描边） */
  box-shadow:
    inset 0 0 0 3px rgba(255, 255, 255, 0.32),
    inset 0 -6px 0 rgba(0, 0, 0, 0.08),
    0 16px 36px rgba(0, 0, 0, 0.3);
}

/* ===== 屏幕总成（装饰列 + 标题带 + 黑框屏） ===== */

.tt-screen-zone {
  position: relative;
}

/* 机身两侧的方块形状装饰列（回字格簇） */
.tt-deco-col {
  position: absolute;
  top: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 26px;
}

.tt-deco-col svg {
  width: 56px;
  overflow: visible;
}

.tt-deco-col rect {
  fill: none;
  stroke: var(--console-edge);
  stroke-width: 0.2;
}

.tt-deco-col rect.core {
  fill: var(--console-edge);
  stroke: none;
}

.tt-deco-left { left: -44px; }

.tt-deco-right { right: -44px; }

/* 顶部标题带：粗黑条 + 四黑点 + 居中黑字；负 margin 让粗条与屏框顶边融合 */
.tt-console-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  margin: 0 6px -12px;
  padding: 0 14px;
  position: relative;
  z-index: 1;
}

.tt-top-bar {
  width: 76px;
  height: 15px;
  background: var(--console-edge);
  border-radius: 2px;
}

.tt-title-dots {
  display: flex;
  gap: 14px;
}

.tt-title-dots i {
  width: 14px;
  height: 14px;
  background: var(--console-edge);
}

.tt-console-top h1 {
  /* 机身黄底遮挡穿过的框顶线，形成旧版「标题区间断线」效果 */
  margin: 0;
  padding: 0 14px 4px;
  background: var(--console-body);
  position: relative;
  z-index: 2;
  font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif;
  font-size: 40px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: #111;
  white-space: nowrap;
}

/* 黑框屏：黑边框 + 内黄圈 + LCD */
.tt-console-screen {
  background: var(--console-body);
  border: 8px solid var(--bezel-black);
  border-radius: 14px;
  padding: 30px 44px;
  box-shadow: 0 2px 0 rgba(0, 0, 0, 0.18);
}

.tt-screen-body {
  display: flex;
  gap: 10px;
  background: var(--lcd-bg);
  border-radius: 4px;
  padding: 8px;
  /* LCD 凹槽：上内侧暗金阴影 + 下内侧亮金线 + 外缘发丝线 */
  box-shadow:
    inset 0 10px 12px -6px rgba(152, 127, 15, 0.5),
    inset 0 -7px 10px -6px rgba(250, 227, 108, 0.9),
    inset 0 0 0 1px rgba(30, 36, 24, 0.5);
}

/* ===== 棋盘（自带黑边框 + 回字格空格纹理） ===== */

.tt-board-wrap {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.tt-board {
  display: block;
  width: 356px;
  height: auto;
  aspect-ratio: 1 / 2;
  border: 3px solid var(--console-edge);
  border-radius: 2px;
  background-image: var(--cell-texture);
  background-size: 10% 5%;
}

/* ===== LCD 状态列 ===== */

.tt-lcd-col {
  flex: 0 0 218px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 6px 2px 2px 16px;
  color: var(--lcd-ink);
}

.tt-lcd-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  font-size: 16px;
  font-weight: 700;
}

/* 数据行之间的呼吸间距（对齐旧版疏密节奏） */
.tt-lcd-row:not(.tt-lcd-center):not(.tt-lcd-foot) {
  margin-bottom: 14px;
}

/* 数码管数值：底层幽灵 8（低对比常亮段码），实际数字右对齐叠在其上 */
.tt-lcd-num {
  position: relative;
  min-width: 128px;
  text-align: right;
  font-family: Consolas, "Courier New", ui-monospace, monospace;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 4px;
  font-variant-numeric: tabular-nums;
  white-space: pre;
}

.tt-lcd-num::before {
  content: attr(data-ghost);
  position: absolute;
  right: 0;
  top: 0;
  color: var(--lcd-ghost);
  opacity: 0.5;
  letter-spacing: 4px;
}

.tt-lcd-row.tt-lcd-center {
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.tt-lcd-col canvas {
  display: block;
  width: 128px;
  height: 128px;
  border: 2px solid #879372;
  border-radius: 3px;
  background-color: var(--lcd-bg);
  background-image: var(--cell-texture);
  background-size: 32px 32px; /* 与 drawMini 的 32px 块格同尺寸对齐 */
}

/* LCD 底部：静音 / 暂停图标 + 实时时钟 */
.tt-lcd-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.tt-lcd-icon {
  width: 24px;
  height: 20px;
  fill: var(--lcd-ghost);
  opacity: 0.75;
}

.tt-lcd-icon .icon-x {
  fill: none;
  stroke: var(--lcd-ghost);
  stroke-width: 2;
}

/* 状态点亮：图标转实色 */
.tt-lcd-icon.tt-is-on {
  fill: var(--lcd-ink);
  opacity: 1;
}

.tt-lcd-music.tt-is-on .icon-x {
  display: none;
}

.tt-lcd-music.tt-is-on path:first-child {
  fill: none;
  stroke: var(--lcd-ink);
  stroke-width: 1.6;
}

.tt-lcd-clock {
  margin-left: auto;
  font-family: Consolas, "Courier New", ui-monospace, monospace;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 3px;
  font-variant-numeric: tabular-nums;
}

/* ===== 开始 / 暂停浮层（透明，透出棋盘回字纹理） ===== */

.tt-board-overlay {
  position: absolute;
  inset: 0;
  border-radius: 2px;
  color: #0c0f08;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
  padding: 16px;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

/* 非菜单态（暂停/结束）不展示恐龙与 TETRIS 副标题 */
.tt-board-overlay:not(.tt-is-menu) .tt-pixel-dino,
.tt-board-overlay:not(.tt-is-menu) .tt-overlay-sub {
  display: none;
}

.tt-pixel-dino {
  width: 134px;
  margin-bottom: 6px;
  fill: #000;
  shape-rendering: crispEdges;
}

.tt-board-overlay h2 {
  margin: 0;
  font-family: "PingFang SC", "Microsoft YaHei", "Segoe UI", system-ui, sans-serif;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: 0.3em;
  text-indent: 0.3em;
  color: #000;
}

.tt-overlay-sub {
  margin: 0;
  font-family: "Segoe UI", system-ui, sans-serif;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.55em;
  text-indent: 0.55em;
  color: #000;
}

.tt-board-overlay p:not(.tt-overlay-sub) {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: rgba(30, 36, 24, 0.75);
  line-height: 1.6;
}

.tt-board-overlay p:not(.tt-overlay-sub):empty {
  display: none;
}

/* 开始按钮：触屏设备才显示（桌面按任意键开局），LCD 风格避免突兀 */
.tt-overlay-btn {
  display: none;
  margin-top: 8px;
  padding: 9px 26px;
  border: 2px solid #1e2418;
  border-radius: 6px;
  background: rgba(158, 173, 134, 0.6);
  color: #0c0f08;
  font-size: 14px;
  font-weight: 800;
  font-family: inherit;
  letter-spacing: 2px;
  cursor: pointer;
}

/* ===== 屏幕下方按键区：左列实体小键 + 掉落大钮；右列旋转 + 十字钮 ===== */

.tt-console-bottom {
  margin-top: 14px;
}

.tt-bottom-left {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.tt-mini-keys {
  display: flex;
  justify-content: center;
  gap: 44px;
}

.tt-mini-key {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 0;
  border: 0;
  background: transparent;
  font-size: 17px;
  font-weight: 700;
  color: var(--console-edge);
  font-family: inherit;
  cursor: pointer;
}

/* 光滑 3D 实体球：细深描边 + 左上高光 → 主色 → 底部暗边 */
.tt-ball {
  width: 66px;
  height: 66px;
  border-radius: 50%;
  border: 2px solid rgba(20, 30, 8, 0.55);
  background: radial-gradient(circle at 32% 28%, #4fd944 0%, var(--key-green) 48%, #1e9c18 100%);
  box-shadow: 0 4px 0 rgba(0, 0, 0, 0.25);
  transition: transform 80ms, box-shadow 80ms;
}

.tt-ball-red {
  background: radial-gradient(circle at 32% 28%, #ef4b4b 0%, var(--key-red) 48%, #b01010 100%);
}

.tt-mini-key:active .tt-ball {
  transform: translateY(3px);
  box-shadow: 0 0 0 rgba(0, 0, 0, 0.25);
}

/* ===== 手柄：掉落大蓝球（左）+ 旋转与十字蓝球（右） ===== */

.tt-touch-pad {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  width: 100%;
  padding: 0 7%;
}

.tt-drop-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
}

.tt-pad-ball {
  border: 2px solid rgba(15, 20, 60, 0.55);
  border-radius: 50%;
  background: radial-gradient(circle at 32% 28%, var(--pad-blue-hi) 0%, var(--pad-blue) 50%, var(--pad-blue-lo) 100%);
  box-shadow: 0 5px 0 rgba(30, 36, 130, 0.55), 0 10px 18px rgba(0, 0, 0, 0.22);
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: transform 80ms, box-shadow 80ms;
}

.tt-pad-ball:active {
  transform: translateY(4px);
  box-shadow: 0 1px 0 rgba(30, 36, 130, 0.55);
}

.tt-pad-drop {
  width: 220px;
  height: 220px;
}

.tt-pad-cross {
  width: 122px;
  height: 122px;
}

.tt-pad-label {
  font-size: 18px;
  font-weight: 700;
  color: var(--console-edge);
  white-space: nowrap;
}

.tt-cross-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.tt-rotate-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tt-cross-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.tt-cross-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.tt-cross-down {
  align-self: center;
}

/* 十字中央：四个独立黑色小三角呈菱形排布 */
.tt-cross-center {
  position: relative;
  width: 122px;
  height: 122px;
  margin-top: 2px;
}

.tt-tri {
  position: absolute;
  width: 0;
  height: 0;
  border: 12px solid transparent;
}

.tt-tri-up {
  left: 50%;
  top: 0;
  transform: translateX(-50%);
  border-bottom: 18px solid var(--console-edge);
  border-top: 0;
}

.tt-tri-down {
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  border-top: 18px solid var(--console-edge);
  border-bottom: 0;
}

.tt-tri-left {
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  border-right: 18px solid var(--console-edge);
  border-left: 0;
}

.tt-tri-right {
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  border-left: 18px solid var(--console-edge);
  border-right: 0;
}

.tt-hint {
  margin: 16px 0 0;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.85);
}

/* 桌面键盘玩法优先保证棋盘底行和暂停键同屏，触屏维持原来的手柄尺寸。 */
@media (pointer: fine) {
  .tt-shell {
    max-width: 820px;
    padding-top: 10px;
  }
  .tt-console { padding: 12px 50px 20px; }
  .tt-console-screen { padding: 12px 22px; }
  .tt-board { width: clamp(190px, 50dvh - 116px, 356px); }
  .tt-lcd-col { gap: 6px; }
  .tt-lcd-num, .tt-lcd-clock { font-size: clamp(18px, 3.3dvh, 26px); }
  .tt-lcd-row:not(.tt-lcd-center):not(.tt-lcd-foot) { margin-bottom: 2px; }
  .tt-lcd-col canvas { width: clamp(60px, 11dvh, 108px); height: auto; background-size: 25% 25%; }
  .tt-deco-col { top: 64px; gap: 12px; }
  .tt-deco-col svg { width: 38px; }
  .tt-mini-key { font-size: 14px; gap: 3px; }
  .tt-ball { width: 44px; height: 44px; }
}

/* ===== 触屏设备：显示开始按钮 ===== */

@media (hover: none) and (pointer: coarse) {
  .tt-overlay-btn {
    display: inline-block;
  }
}

/* ===== 手机端：整机收紧 + 按键缩放 ===== */

@media (hover: none) and (pointer: coarse) {
  .tt-root {
    overflow-x: hidden; /* 防御：装饰列等绝对定位元素撑出横向滚动 */
  }

  .tt-shell {
    padding: max(10px, calc(env(safe-area-inset-top) + 10px)) 6px 20px;
  }

  .tt-console {
    padding: 10px 26px 16px;
    border-radius: 16px;
  }

  .tt-deco-col {
    top: 64px;
    gap: 10px;
  }

  .tt-deco-col svg {
    width: 22px;
  }

  .tt-deco-left { left: 2px; }

  .tt-deco-right { right: 2px; }

  .tt-console-top {
    gap: 8px;
    margin: 0 0 -8px;
    padding: 0 6px;
  }

  .tt-top-bar {
    width: 30px;
    height: 7px;
  }

  .tt-title-dots {
    gap: 6px;
  }

  .tt-title-dots i {
    width: 6px;
    height: 6px;
  }

  .tt-console-top h1 {
    font-size: 17px;
  }

  .tt-console-screen {
    border-width: 4px;
    padding: 8px;
    border-radius: 9px;
  }

  .tt-screen-body {
    gap: 6px;
    padding: 5px;
  }

  .tt-lcd-col {
    flex-basis: 86px;
    gap: 5px;
    padding-left: 7px;
  }

  .tt-lcd-row {
    font-size: 10px;
    gap: 3px;
  }

  .tt-lcd-row span {
    white-space: nowrap;
  }

  .tt-lcd-num {
    min-width: 46px;
    font-size: 12px;
    letter-spacing: 1px;
  }

  .tt-lcd-num::before {
    letter-spacing: 1px;
  }

  .tt-lcd-col canvas {
    width: 56px;
    height: 56px;
    background-size: 14px 14px;
  }

  .tt-lcd-icon {
    width: 13px;
    height: 11px;
  }

  .tt-lcd-clock {
    font-size: 12px;
    letter-spacing: 1px;
  }

  .tt-pixel-dino {
    width: 76px;
  }

  .tt-board-overlay h2 {
    font-size: 19px;
  }

  .tt-overlay-sub {
    font-size: 12px;
  }

  /* 棋盘按一屏高度收缩：整机 + 手柄正好一屏放下 */
  .tt-board {
    width: max(
      140px,
      min(300px, calc(100vw - 136px), calc((100vh - 474px) / 2))
    );
  }

  @supports (height: 100dvh) {
    .tt-board {
      width: max(
        140px,
        min(300px, calc(100vw - 136px), calc((100dvh - 474px) / 2))
      );
    }
  }

  .tt-console-bottom {
    margin-top: 8px;
  }

  .tt-bottom-left {
    gap: 8px;
  }

  .tt-mini-keys {
    gap: 14px;
  }

  .tt-mini-key {
    font-size: 10px;
    gap: 3px;
  }

  .tt-ball {
    width: 30px;
    height: 30px;
  }

  .tt-touch-pad {
    padding: 0 2px;
    position: sticky;
    bottom: calc(env(safe-area-inset-bottom) + 4px);
  }

  .tt-drop-group {
    gap: 4px;
  }

  .tt-pad-drop {
    width: 92px;
    height: 92px;
  }

  .tt-pad-cross {
    width: 58px;
    height: 58px;
  }

  .tt-pad-label {
    font-size: 10px;
  }

  .tt-cross-center {
    width: 58px;
    height: 58px;
  }

  .tt-tri {
    border-width: 5px solid transparent;
  }

  .tt-tri-up {
    border-bottom-width: 8px;
  }

  .tt-tri-down {
    border-top-width: 8px;
  }

  .tt-tri-left {
    border-right-width: 8px;
  }

  .tt-tri-right {
    border-left-width: 8px;
  }

  .tt-hint {
    display: none;
  }
}

/* ===== 移动端桌面闸门（移植静态线 mobile-gate.css）：窄视口提示电脑端体验 ===== */

.tt-mobile-gate {
  display: none;
  position: fixed;
  inset: 0;
  z-index: 10000;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.82);
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}

/* 手机端布局视口被固定为 640px，此断点恒命中 */
@media (max-width: 640px) {
  .tt-mobile-gate {
    display: flex;
  }
}

.tt-mobile-gate-card {
  max-width: 340px;
  padding: 28px 24px;
  border-radius: 16px;
  background: #fff;
  text-align: center;
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.35);
}

.tt-mobile-gate-emoji {
  font-size: 40px;
  line-height: 1;
}

.tt-mobile-gate-tag {
  margin: 12px 0 0;
  color: #b45309;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.tt-mobile-gate-card h3 {
  margin: 6px 0 0;
  color: #111827;
  font-size: 20px;
}

.tt-mobile-gate-desc {
  margin: 10px 0 0;
  color: #4b5563;
  font-size: 14px;
  line-height: 1.6;
}

.tt-mobile-gate-actions {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.tt-mobile-gate-primary,
.tt-mobile-gate-continue {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 999px;
  font-size: 15px;
  font-weight: 700;
  text-decoration: none;
  cursor: pointer;
}

.tt-mobile-gate-primary {
  border: 0;
  background: #2957c8;
  color: #fff;
}

.tt-mobile-gate-continue {
  border: 1px solid #d7dee9;
  background: #f3f4f6;
  color: #374151;
  font-family: inherit;
}
`,M=`app_tetris_mobile_gate_dismissed`,N=[`-0.2 -0.2 3.4 2.4`,`-0.2 -0.2 2.4 2.4`,`-0.2 -0.2 2.4 3.4`,`-0.2 -0.2 3.4 2.4`,`-0.2 -0.2 2.4 2.4`],P=[`-0.2 -0.2 2.4 3.4`,`-0.2 -0.2 3.4 2.4`,`-0.2 -0.2 2.4 2.4`,`-0.2 -0.2 3.4 2.4`,`-0.2 -0.2 3.4 2.4`],F=[[`0,0`,`0.3,0.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`2,1`,`2.3,1.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`0,1`,`0.3,1.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`0,1`,`0.3,1.3,0.4,0.4,core`,`0,2`,`0.3,2.3,0.4,0.4,core`,`1,2`,`1.3,2.3,0.4,0.4,core`],[`0,1`,`0.3,1.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`2,1`,`2.3,1.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`0,1`,`0.3,1.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`],[`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`1,2`,`1.3,2.3,0.4,0.4,core`,`0,2`,`0.3,2.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`2,0`,`2.3,0.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`0,1`,`0.3,1.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`],[`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`0,1`,`0.3,1.3,0.4,0.4,core`,`2,1`,`2.3,1.3,0.4,0.4,core`],[`0,0`,`0.3,0.3,0.4,0.4,core`,`1,0`,`1.3,0.3,0.4,0.4,core`,`1,1`,`1.3,1.3,0.4,0.4,core`,`2,1`,`2.3,1.3,0.4,0.4,core`]];function I({side:e}){let t=e===`left`?N:P;return(0,C.jsx)(`div`,{className:i(`tt-deco-col`,e===`left`?`tt-deco-left`:`tt-deco-right`),"aria-hidden":`true`,children:t.map((t,n)=>(0,C.jsx)(`svg`,{viewBox:t,children:F[(e===`left`?0:5)+n].map(e=>{let[t,n,r=`1`,i=`1`,a=``]=e.split(`,`);return(0,C.jsx)(`rect`,{x:t,y:n,width:r,height:i,className:a||void 0},e)})},t+String(n)))})}function L(){let{hud:e,gameRef:t,demoRef:n,startGame:r,togglePause:a,toggleMusic:l,pressHold:u,padDown:d,padUp:f}=S(),m=(0,s.useRef)(null),h=(0,s.useRef)(null),g=(0,s.useRef)(null),[_,v]=(0,s.useState)(!0);(0,s.useEffect)(()=>{try{window.sessionStorage.getItem(M)!==`1`&&v(!1)}catch{}},[]);let y=()=>{v(!0);try{window.sessionStorage.setItem(M,`1`)}catch{}},[b,x]=(0,s.useState)(`00:00`);(0,s.useEffect)(()=>{let e=()=>{let e=new Date;x(`${String(e.getHours()).padStart(2,`0`)}:${String(e.getMinutes()).padStart(2,`0`)}`)};e();let t=window.setInterval(e,1e3);return()=>window.clearInterval(t)},[]),(0,s.useEffect)(()=>{let e=m.current,r=h.current,i=g.current,a=e?.getContext(`2d`),o=r?.getContext(`2d`),s=i?.getContext(`2d`);if(!a||!o||!s||!e||!r||!i)return;k(e,a,10*T,20*T),k(r,o,128,128),k(i,s,128,128);let l=0,u=()=>{l=requestAnimationFrame(u);let e=10*T,r=20*T;a.clearRect(0,0,e,r);let i=t.current;if(!i){o.clearRect(0,0,128,128),s.clearRect(0,0,128,128);let e=n.current;e&&e.core.queue[0]&&O(s,e.core.queue[0],64,64);return}let{core:d}=i;for(let e=2;e<22;e++)for(let t=0;t<10;t++)d.board[e][t]&&D(a,t*T,(e-2)*T,T);if(d.clearingRows){let t=1-d.clearingT/c;a.globalAlpha=.85*t,a.fillStyle=`#ffffff`;for(let t of d.clearingRows)t>=2&&a.fillRect(0,(t-2)*T,e,T);a.globalAlpha=1}let f=d.active;if(f&&!d.over){let e=i.ghostY();for(let[t,n]of p[f.type][f.rot]){let r=e+n;r>=2&&D(a,(f.x+t)*T,(r-2)*T,T,.22)}for(let[e,t]of p[f.type][f.rot]){let n=f.y+t;n>=2&&D(a,(f.x+e)*T,(n-2)*T,T)}}o.clearRect(0,0,128,128),d.hold&&O(o,d.hold,64,64),d.canHold||(o.globalAlpha=.35,o.fillStyle=`rgba(47, 61, 38, 0.9)`,o.fillRect(0,0,128,128),o.globalAlpha=1),s.clearRect(0,0,128,128),d.queue[0]&&O(s,d.queue[0],64,64)};return l=requestAnimationFrame(u),()=>cancelAnimationFrame(l)},[t,n]);let w=e.overlay;return(0,C.jsxs)(o,{title:`俄罗斯方块 - 游戏平台`,children:[(0,C.jsx)(`style`,{children:j}),(0,C.jsxs)(`div`,{className:`tt-root`,children:[(0,C.jsxs)(`main`,{className:`tt-shell`,"aria-label":`俄罗斯方块`,children:[(0,C.jsxs)(`div`,{className:`tt-console`,children:[(0,C.jsxs)(`div`,{className:`tt-screen-zone`,children:[(0,C.jsx)(I,{side:`left`}),(0,C.jsx)(I,{side:`right`}),(0,C.jsxs)(`header`,{className:`tt-console-top`,"aria-hidden":`true`,children:[(0,C.jsx)(`span`,{className:`tt-top-bar`}),(0,C.jsxs)(`span`,{className:`tt-title-dots`,children:[(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{})]}),(0,C.jsx)(`h1`,{children:`俄罗斯方块`}),(0,C.jsxs)(`span`,{className:`tt-title-dots`,children:[(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{}),(0,C.jsx)(`i`,{})]}),(0,C.jsx)(`span`,{className:`tt-top-bar`})]}),(0,C.jsx)(`div`,{className:`tt-console-screen`,children:(0,C.jsxs)(`div`,{className:`tt-screen-body`,children:[(0,C.jsxs)(`div`,{className:`tt-board-wrap`,children:[(0,C.jsx)(`canvas`,{ref:m,className:`tt-board`,"aria-label":`俄罗斯方块棋盘`}),w&&(0,C.jsxs)(`div`,{className:i(`tt-board-overlay`,w.isMenu&&`tt-is-menu`),onPointerDown:()=>{e.phase===`menu`||e.phase===`over`?r():e.phase===`paused`&&a()},children:[(0,C.jsx)(`svg`,{className:`tt-pixel-dino`,viewBox:`0 0 20 17`,"aria-hidden":`true`,children:(0,C.jsx)(`path`,{d:`M10 0h10v1h-10z M9 1h11v1h-11z M9 2h2v1h-2z M12 2h8v1h-8z M9 3h11v1h-11z M9 4h7v1h-7z M9 5h9v1h-9z M9 6h6v1h-6z M9 7h7v1h-7z M0 8h2v1h-2z M9 8h6v1h-6z M0 9h3v1h-3z M8 9h8v1h-8z M0 10h4v1h-4z M7 10h9v1h-9z M16 10h1v1h-1z M0 11h5v1h-5z M6 11h10v1h-10z M16 11h2v1h-2z M0 12h16v1h-16z M1 13h15v1h-15z M8 14h3v1h-3z M12 14h3v1h-3z M8 15h3v1h-3z M12 15h3v1h-3z M8 16h4v1h-4z M12 16h4v1h-4z`})}),(0,C.jsx)(`h2`,{children:w.title}),(0,C.jsx)(`p`,{className:`tt-overlay-sub`,"aria-hidden":`true`,children:`TETRIS`}),w.desc!==``&&(0,C.jsx)(`p`,{children:w.desc}),(0,C.jsx)(`button`,{type:`button`,className:`tt-overlay-btn`,children:w.btn})]})]}),(0,C.jsxs)(`aside`,{className:`tt-lcd-col`,"aria-label":`状态区`,children:[(0,C.jsxs)(`div`,{className:`tt-lcd-row`,children:[(0,C.jsx)(`span`,{children:`最高分`}),(0,C.jsx)(`b`,{className:`tt-lcd-num`,"data-ghost":`888888`,children:E(e.best,6)})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-row`,children:[(0,C.jsx)(`span`,{children:`分数`}),(0,C.jsx)(`b`,{className:`tt-lcd-num`,"data-ghost":`888888`,children:E(e.score,6)})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-row`,children:[(0,C.jsx)(`span`,{children:`行数`}),(0,C.jsx)(`b`,{className:`tt-lcd-num`,"data-ghost":`888`,children:E(e.lines,3)})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-row`,children:[(0,C.jsx)(`span`,{children:`级别`}),(0,C.jsx)(`b`,{className:`tt-lcd-num`,"data-ghost":`88`,children:E(e.level,2)})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-row tt-lcd-center`,children:[(0,C.jsx)(`span`,{children:`暂存`}),(0,C.jsx)(`canvas`,{ref:h,width:128,height:128,"aria-label":`暂存的方块`})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-row tt-lcd-center`,children:[(0,C.jsx)(`span`,{children:`下一个`}),(0,C.jsx)(`canvas`,{ref:g,width:128,height:128,"aria-label":`接下来的方块`})]}),(0,C.jsxs)(`div`,{className:`tt-lcd-foot`,children:[(0,C.jsxs)(`svg`,{className:i(`tt-lcd-icon tt-lcd-music`,e.musicOn&&`tt-is-on`),viewBox:`0 0 20 16`,"aria-hidden":`true`,children:[(0,C.jsx)(`path`,{d:`M2 5h4l5-4v14l-5-4H2z`}),(0,C.jsx)(`path`,{className:`icon-x`,d:`M14 5l5 6M19 5l-5 6`})]}),(0,C.jsxs)(`svg`,{className:i(`tt-lcd-icon`,e.phase===`paused`&&`tt-is-on`),viewBox:`0 0 14 16`,"aria-hidden":`true`,children:[(0,C.jsx)(`rect`,{x:`1`,y:`1`,width:`4`,height:`14`}),(0,C.jsx)(`rect`,{x:`9`,y:`1`,width:`4`,height:`14`})]}),(0,C.jsx)(`div`,{className:`tt-lcd-clock`,children:b})]})]})]})})]}),(0,C.jsx)(`div`,{className:`tt-console-bottom`,children:(0,C.jsxs)(`div`,{className:`tt-bottom-left`,children:[(0,C.jsxs)(`div`,{className:`tt-mini-keys`,children:[(0,C.jsxs)(`button`,{type:`button`,className:`tt-mini-key`,onClick:e=>{e.currentTarget.blur(),a()},children:[(0,C.jsx)(`span`,{className:`tt-ball`,"aria-hidden":`true`}),`暂停(P)`]}),(0,C.jsxs)(`button`,{type:`button`,className:`tt-mini-key`,"aria-pressed":e.musicOn,onClick:e=>{e.currentTarget.blur(),l()},children:[(0,C.jsx)(`span`,{className:`tt-ball`,"aria-hidden":`true`}),`音效(S)`]}),(0,C.jsxs)(`button`,{type:`button`,className:`tt-mini-key`,onClick:e=>{e.currentTarget.blur(),u()},children:[(0,C.jsx)(`span`,{className:`tt-ball`,"aria-hidden":`true`}),`暂存(C)`]}),(0,C.jsxs)(`button`,{type:`button`,className:`tt-mini-key`,onClick:e=>{e.currentTarget.blur(),r()},children:[(0,C.jsx)(`span`,{className:`tt-ball tt-ball-red`,"aria-hidden":`true`}),`重玩(R)`]})]}),(0,C.jsxs)(`section`,{className:`tt-touch-pad`,"aria-label":`手柄按键`,children:[(0,C.jsxs)(`div`,{className:`tt-drop-group`,children:[(0,C.jsx)(`button`,{type:`button`,className:`tt-pad-ball tt-pad-drop`,"aria-label":`掉落，硬降到底`,...A(`hard`,d,f)}),(0,C.jsx)(`span`,{className:`tt-pad-label`,children:`掉落 (SPACE)`})]}),(0,C.jsxs)(`div`,{className:`tt-cross-group`,children:[(0,C.jsxs)(`div`,{className:`tt-rotate-row`,children:[(0,C.jsx)(`button`,{type:`button`,className:`tt-pad-ball tt-pad-cross`,"aria-label":`旋转`,...A(`rotate-cw`,d,f)}),(0,C.jsx)(`span`,{className:`tt-pad-label`,children:`旋转`})]}),(0,C.jsxs)(`div`,{className:`tt-cross-row`,children:[(0,C.jsxs)(`div`,{className:`tt-cross-cell`,children:[(0,C.jsx)(`button`,{type:`button`,className:`tt-pad-ball tt-pad-cross`,"aria-label":`左移`,...A(`left`,d,f)}),(0,C.jsx)(`span`,{className:`tt-pad-label`,children:`左移`})]}),(0,C.jsxs)(`div`,{className:`tt-cross-center`,"aria-hidden":`true`,children:[(0,C.jsx)(`i`,{className:`tt-tri tt-tri-up`}),(0,C.jsx)(`i`,{className:`tt-tri tt-tri-left`}),(0,C.jsx)(`i`,{className:`tt-tri tt-tri-right`}),(0,C.jsx)(`i`,{className:`tt-tri tt-tri-down`})]}),(0,C.jsxs)(`div`,{className:`tt-cross-cell`,children:[(0,C.jsx)(`button`,{type:`button`,className:`tt-pad-ball tt-pad-cross`,"aria-label":`右移`,...A(`right`,d,f)}),(0,C.jsx)(`span`,{className:`tt-pad-label`,children:`右移`})]})]}),(0,C.jsxs)(`div`,{className:`tt-cross-cell tt-cross-down`,children:[(0,C.jsx)(`button`,{type:`button`,className:`tt-pad-ball tt-pad-cross`,"aria-label":`下移`,...A(`soft`,d,f)}),(0,C.jsx)(`span`,{className:`tt-pad-label`,children:`下移`})]})]})]})]})})]}),(0,C.jsx)(`p`,{className:`tt-hint`,children:`← → 移动 · ↑/X 旋转 · Z 反旋 · ↓ 软降 · 空格硬降 · C 暂存 · P 暂停 · S 音效 · R 重玩`})]}),!_&&(0,C.jsx)(`div`,{className:`tt-mobile-gate`,children:(0,C.jsxs)(`div`,{className:`tt-mobile-gate-card`,children:[(0,C.jsx)(`span`,{className:`tt-mobile-gate-emoji`,children:`🕹️`}),(0,C.jsx)(`p`,{className:`tt-mobile-gate-tag`,children:`复古掌机`}),(0,C.jsx)(`h3`,{children:`键盘手感更佳`}),(0,C.jsx)(`p`,{className:`tt-mobile-gate-desc`,children:`手机上可以畅玩：机身自带手柄按键，棋盘会自动缩放到一屏显示。电脑键盘操作更顺手。`}),(0,C.jsxs)(`div`,{className:`tt-mobile-gate-actions`,children:[(0,C.jsx)(`a`,{className:`tt-mobile-gate-primary`,href:`/games/`,children:`返回选择游戏`}),(0,C.jsx)(`button`,{type:`button`,className:`tt-mobile-gate-continue`,onClick:y,children:`用手机继续玩`})]})]})})]})]})}export{L as default};