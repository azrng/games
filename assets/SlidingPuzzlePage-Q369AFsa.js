import{t as e}from"./GameShell-p3HhYPoB.js";import{D as t,_ as n,s as r,u as i,v as a,w as o}from"./index-CqW4aOJ5.js";var s=`sliding-puzzle`,c={3:{label:`3×3 入门`,shuffleMoves:24},4:{label:`4×4 经典`,shuffleMoves:90},5:{label:`5×5 挑战`,shuffleMoves:170}},l=2e3;function u(e){return c[e]??c[4]}function d(e){let t=e*e;return Array.from({length:t},(e,n)=>(n+1)%t)}function f(e){for(let t=0;t<e.length-1;t+=1)if(e[t]!==t+1)return!1;return e[e.length-1]===0}function p(e,t){return Math.floor(e/t)}function m(e,t){return e%t}function h(e,t,n){return Math.abs(p(e,n)-p(t,n))+Math.abs(m(e,n)-m(t,n))===1}function g(e,t,n){let r=e.indexOf(t),i=e.indexOf(0);return r>=0&&h(r,i,n)}function _(e,t,n){if(!g(e,t,n))return e.slice();let r=e.slice(),i=r.indexOf(t),a=r.indexOf(0);return r[a]=t,r[i]=0,r}function v(e,t,n){let r=e.indexOf(0),i=[],a=p(r,t),o=m(r,t);return[[-1,0],[1,0],[0,-1],[0,1]].forEach(([r,s])=>{let c=a+r,l=o+s;if(c<0||c>=t||l<0||l>=t)return;let u=e[c*t+l];u!==n&&i.push(u)}),i}function y(e,t,n=Math.random){let r=d(e),i=t;for(;f(r);){let t=-1;for(let a=0;a<i;a+=1){let i=v(r,e,t),a=i[Math.floor(n()*i.length)];r=_(r,a,e),t=a}i+=1}return r}function b(e,t){let n=0;for(let r=0;r<e.length;r+=1){let i=e[r];if(i===0)continue;let a=i-1;n+=Math.abs(p(r,t)-p(a,t)),n+=Math.abs(m(r,t)-m(a,t))}return n}function x(e,t){let n=0,r=e=>{let t=e.slice();for(;;){let e=-1,r=0;for(let n=0;n<t.length;n+=1){let i=0;for(let e=0;e<t.length;e+=1){let r=n<e?t[n]>t[e]:t[e]>t[n];n!==e&&r&&(i+=1)}i>r&&(r=i,e=n)}if(e<0)return;t.splice(e,1),n+=2}};for(let n=0;n<t;n+=1){let i=[];for(let r=n*t;r<n*t+t;r+=1){let a=e[r];a!==0&&p(a-1,t)===n&&i.push(m(a-1,t))}r(i)}for(let n=0;n<t;n+=1){let i=[];for(let r=n;r<e.length;r+=t){let a=e[r];a!==0&&m(a-1,t)===n&&i.push(p(a-1,t))}r(i)}return n}function S(e,t){return b(e,t)+x(e,t)}var C=-1;function w(e,t,n,r,i,a,o,s,c){if(s.nodes+=1,s.nodes>c.nodeBudget||s.nodes%64==0&&Date.now()-c.startTime>c.timeBudget)return s.busted=!0,1/0;let l=S(e,t);if(r+l>i)return r+l;if(l===0)return C;let u=1/0,d=p(n,t),f=m(n,t),h=[[-1,0],[1,0],[0,-1],[0,1]];for(let l=0;l<h.length;l+=1){let p=d+h[l][0],m=f+h[l][1];if(p<0||p>=t||m<0||m>=t)continue;let g=p*t+m;if(g===a)continue;if(s.busted)return 1/0;let _=e[g];e[g]=0,e[n]=_,o.push(_);let v=w(e,t,g,r+1,i,n,o,s,c);if(v===C)return C;if(o.pop(),e[n]=0,e[g]=_,s.busted)return 1/0;v<u&&(u=v)}return u}function T(e,t,n,r){let i=e.slice();if(f(i))return null;let a={nodes:0,busted:!1},o={nodeBudget:n,timeBudget:r,startTime:Date.now()},s=[],c=S(i,t);for(;;){let n=w(i,t,i.indexOf(0),0,c,-1,s,a,o);if(a.busted)return null;if(n===C)return E(e,t,s[0]);if(n===1/0)return null;c=n}}function E(e,t,n){let r=e.indexOf(n),i=e.indexOf(0),a=p(i,t)-p(r,t),o=m(i,t)-m(r,t),s=a===-1?`up`:a===1?`down`:o===-1?`left`:`right`;return{tile:n,row:p(r,t),col:m(r,t),direction:s}}function D(e){let t=[];for(let n=0;n<=e-3;n+=1){for(let r=0;r<=e-3;r+=1)t.push(n*e+r);t.push(n*e+e-2),t.push(n*e+e-1)}for(let n=0;n<=e-3;n+=1)t.push((e-2)*e+n),t.push((e-1)*e+n);return t}function O(e,t){let n=D(t),r=[],i=0;for(;i<n.length;){let a=n[i],o=p(a,t),s=m(a,t);if((o<=t-3&&s===t-2||o===t-2&&s<=t-3)&&i+1<n.length){if(e[a]===a+1&&e[n[i+1]]===n[i+1]+1){r.push(a,n[i+1]),i+=2;continue}break}if(e[a]!==a+1)break;r.push(a),i+=1}return r}function k(e,t,n,r,i,a,o,s){let c=r>0,l=e.indexOf(n),u=c?e.indexOf(r):-1,d=e.indexOf(0),f=(e,t,n)=>`${e}|${t}|${n}`,h=(e,t,n)=>e===i&&(!c||t===a)&&(o<0||n===o),g=[{a:l,b:u,empty:d,path:[]}],_=new Set([f(l,u,d)]);for(;g.length>0;){let n=g.shift();if(!n)return null;if(h(n.a,n.b,n.empty))return n.path;let r=p(n.empty,t),i=m(n.empty,t),a=[[-1,0],[1,0],[0,-1],[0,1]];for(let o=0;o<a.length;o+=1){let c=r+a[o][0],l=i+a[o][1];if(c<0||c>=t||l<0||l>=t)continue;let u=c*t+l;if(s.has(u))continue;let d=u===n.a?n.empty:n.a,p=u===n.b?n.empty:n.b,m=f(d,p,u);_.has(m)||(_.add(m),g.push({a:d,b:p,empty:u,path:n.path.concat(e[u])}))}}return null}function A(e,t,n){return e[n.setupA]===n.aTile&&e[n.setupB]===n.bTile&&e[n.setupEmpty]===0?E(e,t,n.aTile):e[n.setupA]===0&&e[n.setupB]===n.bTile&&e[n.setupEmpty]===n.aTile?E(e,t,n.bTile):null}function ee(e,t){let n=[(t-2)*t+(t-2),(t-2)*t+(t-1),(t-1)*t+(t-2),(t-1)*t+(t-1)],r=[n[0]+1,n[1]+1,n[2]+1,0].join(`,`),i=[[1,2],[0,3],[0,3],[1,2]],a=n.map(t=>e[t]),o=[{slice:a,path:[]}],s=new Set([a.join(`,`)]);for(;o.length>0;){let n=o.shift();if(!n)return null;if(n.slice.join(`,`)===r)return n.path.length>0?E(e,t,n.path[0]):null;let a=n.slice.indexOf(0);for(let e=0;e<i[a].length;e+=1){let t=i[a][e],r=n.slice.slice();r[a]=r[t],r[t]=0;let c=r.join(`,`);s.has(c)||(s.add(c),o.push({slice:r,path:n.path.concat(r[a])}))}}return null}function te(e,t){if(f(e))return null;let n=D(t),r=O(e,t),i=new Set(r);if(r.length<n.length){let a=n[r.length],o=p(a,t),s=m(a,t);if(o<=t-3&&s<=t-3){let n=k(e,t,a+1,-1,a,-1,-1,i);return!n||n.length===0?null:E(e,t,n[0])}if(o<=t-3){let n=a+1,r=a+2,s=o*t+(t-1),c=(o+1)*t+(t-1),l=o*t+(t-2);return A(e,t,{aTile:n,bTile:r,setupA:s,setupB:c,setupEmpty:l})||E(e,t,(k(e,t,n,r,s,c,l,i)??[])[0])}let c=a+1,l=a+1+t,u=(t-1)*t+s,d=(t-1)*t+s+1,f=(t-2)*t+s;return A(e,t,{aTile:c,bTile:l,setupA:u,setupB:d,setupEmpty:f})||E(e,t,(k(e,t,c,l,u,d,f,i)??[])[0])}return ee(e,t)}function ne(e,t){return f(e)?null:t===3?T(e,t,1/0,1/0):T(e,t,2e5,200)??te(e,t)}function j(e){let t=Math.floor(e/60),n=e%60;return`${String(t).padStart(2,`0`)}:${String(n).padStart(2,`0`)}`}function M(e,t){return`${s}-${e}-${t}`}function N(e){let t=Number.parseInt(e??`0`,10);return Number.isFinite(t)?t:0}function P(e,t,n){let r=3;return t>0&&e>t&&(r=e<=Math.ceil(t*1.5)?2:1),n?Math.max(1,r-1):r}var F=t(o()),I=[`#2957c8`,`#f59e0b`,`#dc3545`,`#148f80`,`#6b8ff0`];function L(e){return{bestSteps:N(r(M(e,`best-steps`))),bestTime:N(r(M(e,`best-time`)))}}function R(e,t){let n=L(e),r=n.bestSteps===0?t.steps:Math.min(n.bestSteps,t.steps),a=n.bestTime===0?t.seconds:Math.min(n.bestTime,t.seconds);return i(M(e,`best-steps`),String(r)),i(M(e,`best-time`),String(a)),{bestSteps:r,bestTime:a}}function z(){return typeof window.matchMedia==`function`&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches}function B(){if(z())return[];let e=[];for(let t=0;t<30;t+=1)e.push({x:(Math.random()*100).toFixed(1),delay:(Math.random()*.6).toFixed(2),dur:(1.6+Math.random()*1.4).toFixed(2),rot:Math.round(360+Math.random()*540),color:I[t%I.length]});return e}function V(e,t){return{size:e,board:d(e),steps:0,seconds:0,started:!1,solved:!1,history:[],hintsLeft:3,usedHint:!1,hintTile:null,lastMove:null,serial:t,sizePanelOpen:!0,resultOpen:!1,resultStars:0,resultBestSteps:0,resultBestTime:0,...L(e),confetti:[]}}function H(){let[e,t]=(0,F.useState)(()=>V(4,0)),n=(0,F.useRef)(e);n.current=e;let r=(0,F.useRef)(null),i=(0,F.useRef)(null),a=(0,F.useCallback)(e=>{n.current=e,t(e)},[]),o=(0,F.useCallback)(()=>{r.current!==null&&(clearTimeout(r.current),r.current=null)},[]);(0,F.useEffect)(()=>()=>{r.current!==null&&(clearTimeout(r.current),r.current=null)},[]),(0,F.useEffect)(()=>{if(!e.started||e.solved)return;let n=setInterval(()=>{t(e=>e.started&&!e.solved?{...e,seconds:e.seconds+1}:e)},1e3);return()=>clearInterval(n)},[e.started,e.solved]);let s=(0,F.useCallback)(e=>{let t=L(e.size),n=P(e.steps,t.bestSteps,e.usedHint),r=R(e.size,{steps:e.steps,seconds:e.seconds});a({...e,solved:!0,lastMove:null,resultOpen:!0,resultStars:n,resultBestSteps:r.bestSteps,resultBestTime:r.bestTime,bestSteps:r.bestSteps,bestTime:r.bestTime,confetti:B(),serial:e.serial+1})},[a]),c=(0,F.useCallback)(e=>{let t=n.current;if(t.solved||!g(t.board,e,t.size))return;let r=t.board,i=_(t.board,e,t.size),o=r.indexOf(e),c=i.indexOf(e),l={tile:e,dx:m(o,t.size)-m(c,t.size),dy:p(o,t.size)-p(c,t.size)},u={...t,board:i,lastMove:l,history:[...t.history,r],steps:t.steps+1,started:!0,serial:t.serial+1};f(i)?s(u):a(u)},[a,s]),d=(0,F.useCallback)((e,t)=>{let n=e.changedTouches[0];n&&(i.current={x:n.clientX,y:n.clientY,tile:t})},[]),h=(0,F.useCallback)((e,t)=>{let n=i.current;if(!n||n.tile!==t)return;let r=e.changedTouches[0];if(!r)return;let a=r.clientX-n.x,o=r.clientY-n.y;i.current=null,Math.max(Math.abs(a),Math.abs(o))<18||(e.preventDefault(),c(t))},[c]),v=(0,F.useCallback)(()=>{let e=n.current;if(e.solved||e.hintsLeft<=0)return;let t=ne(e.board,e.size);t&&(o(),a({...e,hintsLeft:e.hintsLeft-1,usedHint:!0,hintTile:t.tile}),r.current=setTimeout(()=>{r.current=null,a({...n.current,hintTile:null})},l))},[o,a]),b=(0,F.useCallback)(()=>{let e=n.current;if(e.history.length===0||e.solved)return;o();let t=e.history.slice(),r=t.pop();r&&a({...e,board:r,history:t,steps:Math.max(0,e.steps-1),hintsLeft:3,usedHint:!1,hintTile:null,lastMove:null})},[o,a]),x=(0,F.useCallback)(e=>{o();let t=u(e),r=n.current;i.current=null,a({...V(e,r.serial+1),board:y(e,t.shuffleMoves),sizePanelOpen:!1})},[o,a]);return{state:e,moveByTile:c,handleTouchStart:d,handleTouchEnd:h,undo:b,requestHint:v,shuffle:(0,F.useCallback)(()=>{x(n.current.size)},[x]),resetToSizePanel:(0,F.useCallback)(()=>{let e=n.current;e.steps>0&&!window.confirm(`确定要重置当前棋盘吗？`)||(o(),a({...e,started:!1,solved:!1,steps:0,seconds:0,history:[],hintsLeft:3,usedHint:!1,hintTile:null,lastMove:null,resultOpen:!1,sizePanelOpen:!0,confetti:[]}))},[o,a]),startGame:x,playAgain:(0,F.useCallback)(()=>{x(n.current.size)},[x]),changeSize:(0,F.useCallback)(()=>{let e=n.current;a({...e,resultOpen:!1,sizePanelOpen:!0})},[a]),openSizePanel:(0,F.useCallback)(()=>{let e=n.current;a({...e,sizePanelOpen:!0})},[a])}}var U=n(),W=`
@keyframes spStatBump {
  40% { transform: scale(1.3); color: #2957c8; }
}
@keyframes spTileSlide {
  from {
    transform: translate(
      calc(var(--slide-x, 0) * (100% + var(--gap, 8px))),
      calc(var(--slide-y, 0) * (100% + var(--gap, 8px)))
    );
  }
  to { transform: translate(0, 0); }
}
@keyframes spSolvedPulse {
  35% {
    transform: translateY(-7%) scale(1.05);
    box-shadow: 0 16px 28px rgba(20, 143, 128, 0.38), inset 0 2px 0 rgba(255, 255, 255, 0.32);
  }
}
@keyframes spHintPulse {
  50% { transform: scale(1.05); }
}
@keyframes spOverlayFade {
  from { opacity: 0; }
}
@keyframes spSheetUp {
  from { opacity: 0; transform: translateY(48px); }
}
@keyframes spConfettiFall {
  0% { opacity: 1; transform: translateY(0) rotate(0deg); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translateY(110vh) rotate(var(--rot, 540deg)); }
}

.sp-board {
  gap: var(--gap, 8px);
  background: linear-gradient(160deg, #ffffff 0%, #eef2fa 100%);
  box-shadow: 0 18px 40px rgba(31, 50, 81, 0.12), inset 0 2px 6px rgba(31, 50, 81, 0.06);
}
.sp-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: clamp(10px, 3vw, 18px);
  background: linear-gradient(160deg, #5a7fe0 0%, #2957c8 55%, #1e46ab 100%);
  color: #ffffff;
  text-shadow: 0 2px 3px rgba(15, 35, 90, 0.4);
  box-shadow:
    0 10px 22px rgba(41, 87, 200, 0.22),
    inset 0 2px 0 rgba(255, 255, 255, 0.32),
    inset 0 -3px 6px rgba(15, 35, 90, 0.3);
  user-select: none;
  touch-action: none;
  transition: transform 140ms ease, box-shadow 140ms ease, background-color 140ms ease;
}
.sp-tile:active {
  transform: scale(0.96);
}
/* 已归位的方块：沉静蓝绿 + 角落对勾（色弱玩家可辨） */
.sp-tile-placed {
  background: linear-gradient(160deg, #25948e 0%, #0f786f 55%, #075a52 100%);
  box-shadow:
    0 10px 22px rgba(20, 143, 128, 0.22),
    inset 0 2px 0 rgba(255, 255, 255, 0.28),
    inset 0 -3px 6px rgba(8, 78, 70, 0.3);
  text-shadow: 0 2px 3px rgba(8, 78, 70, 0.4);
}
.sp-tile-placed::after {
  content: '';
  position: absolute;
  right: 10%;
  bottom: 13%;
  width: 18%;
  height: 10%;
  border-left: 2px solid #e1fff7;
  border-bottom: 2px solid #e1fff7;
  transform: rotate(-45deg);
}
.sp-empty-tile {
  border-radius: clamp(10px, 3vw, 18px);
  background: #e0e8f6;
  box-shadow: inset 0 3px 7px #243e6d30;
  outline: 2px dashed #acbbd4;
  outline-offset: -5px;
}
/* 提示高亮：琥珀色描边 + 轻微脉冲，2 秒后由脚本清状态 */
.sp-tile-hint {
  box-shadow:
    0 0 0 3px #f59e0b,
    0 10px 22px rgba(245, 158, 11, 0.35),
    inset 0 2px 0 rgba(255, 255, 255, 0.32);
  animation: spHintPulse 0.8s ease-in-out 2;
}
/* 每步移动都换 key 重挂载棋盘，滑入动画在新节点插入时必然播放：
   从上一格的偏移(--slide-x/--slide-y × 格宽+间距)滑到原位 */
.sp-tile-sliding {
  animation: spTileSlide 150ms cubic-bezier(0.22, 0.61, 0.36, 1);
}
/* 通关波浪：全部方块按格序错峰弹跳 */
.sp-board-solved .sp-tile {
  animation: spSolvedPulse 0.7s cubic-bezier(0.34, 1.56, 0.64, 1);
  animation-delay: calc(var(--cell-index, 0) * 35ms);
}
.sp-bump {
  animation: spStatBump 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sp-overlay-in {
  animation: spOverlayFade 0.22s ease-out;
}
.sp-sheet-card {
  animation: spSheetUp 0.38s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.sp-confetti-piece {
  position: absolute;
  top: -16px;
  left: var(--x, 50%);
  width: 8px;
  height: 14px;
  border-radius: 2px;
  background: var(--clr, #2957c8);
  opacity: 0;
  animation: spConfettiFall var(--dur, 2s) ease-in var(--delay, 0s) forwards;
}

@media (prefers-reduced-motion: reduce) {
  .sp-tile-sliding,
  .sp-board-solved .sp-tile,
  .sp-bump,
  .sp-tile-hint,
  .sp-overlay-in,
  .sp-sheet-card,
  .sp-confetti-piece {
    animation: none;
  }
  .sp-tile {
    transition: none;
  }
}
`,G={backgroundImage:`radial-gradient(circle at 12% 6%, rgba(41, 87, 200, 0.16), transparent 42%), radial-gradient(circle at 92% 14%, rgba(245, 158, 11, 0.10), transparent 38%), radial-gradient(circle at 50% 100%, rgba(20, 143, 128, 0.08), transparent 44%), linear-gradient(180deg, #f7f9fc 0%, #eff3f8 100%)`},K=`m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#5d6880]`,q=`shadow-[0_10px_24px_rgba(31,50,81,0.08)]`,J=a(`border border-[rgba(215,222,234,0.9)] bg-[rgba(255,255,255,0.92)]`,q),Y=a(`cursor-pointer rounded-[16px] text-[15px] font-extrabold`,`transition-[transform,box-shadow] duration-[120ms]`,`active:translate-y-[2px] active:scale-[0.98] active:shadow-[0_4px_10px_rgba(31,50,81,0.1)]`,`disabled:cursor-not-allowed disabled:opacity-[0.45] disabled:shadow-none`),X=a(Y,`min-h-[50px] bg-white text-[#172033]`,q),Z=a(Y,`min-h-[50px] bg-[linear-gradient(160deg,#4a71dd_0%,#2957c8_100%)] text-white shadow-[0_10px_22px_rgba(41,87,200,0.28)]`),re=a(Y,`min-h-[50px] bg-[linear-gradient(160deg,#e35563_0%,#dc3545_100%)] text-white shadow-[0_10px_22px_rgba(220,53,69,0.22)]`),Q=`sp-overlay-in fixed inset-0 z-20 flex items-end justify-center bg-[rgba(23,32,51,0.42)] px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]`,$=`sp-sheet-card w-[min(100%,460px)] rounded-[28px] border border-[rgba(215,222,234,0.9)] bg-white p-6 shadow-[0_30px_70px_rgba(31,50,81,0.24)]`,ie=[{size:3,title:`3×3 入门`,desc:`8 个方块，轻松上手`,featured:!1},{size:4,title:`4×4 经典`,desc:`15 个方块，经典挑战`,featured:!0},{size:5,title:`5×5 挑战`,desc:`24 个方块，终极考验`,featured:!1}];function ae(){let{state:t,moveByTile:n,handleTouchStart:r,handleTouchEnd:i,undo:o,requestHint:s,shuffle:c,resetToSizePanel:l,startGame:u,playAgain:d,changeSize:f,openSizePanel:p}=H(),m=t.history.length===0||t.solved,h=t.hintsLeft<=0||t.solved;return(0,U.jsxs)(e,{title:`数字华容道 - 游戏平台`,children:[(0,U.jsx)(`style`,{children:W}),(0,U.jsxs)(`div`,{className:`min-h-[100dvh] touch-manipulation text-[#172033] [-webkit-tap-highlight-color:transparent]`,style:G,children:[(0,U.jsxs)(`main`,{"aria-label":`数字华容道`,className:`mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col gap-3 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(14px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] max-[360px]:px-2.5`,children:[(0,U.jsxs)(`header`,{className:`flex items-start justify-between gap-3.5`,children:[(0,U.jsxs)(`div`,{children:[(0,U.jsx)(`p`,{className:K,children:`Sliding Puzzle`}),(0,U.jsx)(`h1`,{className:`mt-1 mb-0 bg-[linear-gradient(120deg,#172033_0%,#2957c8_80%)] bg-clip-text text-[29px] leading-[1.08] text-transparent [-webkit-text-fill-color:transparent]`,children:`数字华容道`})]}),(0,U.jsx)(`button`,{type:`button`,onClick:p,className:`min-h-[44px] min-w-[68px] cursor-pointer rounded-full bg-[#e8efff] px-[15px] font-extrabold text-[#2957c8]`,children:`规格`})]}),(0,U.jsxs)(`section`,{"aria-label":`游戏状态`,className:`grid grid-cols-3 gap-2`,children:[(0,U.jsxs)(`article`,{className:a(J,`min-h-[68px] rounded-[16px] p-[10px]`),children:[(0,U.jsx)(`span`,{className:a(K,`block`),children:`规格`}),(0,U.jsxs)(`strong`,{className:`mt-[6px] block text-[20px] leading-none`,children:[t.size,`×`,t.size]})]}),(0,U.jsxs)(`article`,{className:a(J,`min-h-[68px] rounded-[16px] p-[10px]`),children:[(0,U.jsx)(`span`,{className:a(K,`block`),children:`步数`}),(0,U.jsx)(`strong`,{className:a(`mt-[6px] block text-[20px] leading-none`,t.steps>0&&`sp-bump`),children:t.steps},t.steps)]}),(0,U.jsxs)(`article`,{className:a(J,`min-h-[68px] rounded-[16px] p-[10px]`),children:[(0,U.jsx)(`span`,{className:a(K,`block`),children:`时间`}),(0,U.jsx)(`strong`,{className:`mt-[6px] block text-[20px] leading-none`,children:j(t.seconds)})]})]}),(0,U.jsxs)(`section`,{"aria-label":`历史最优`,className:a(J,`flex min-h-[42px] items-center justify-between gap-3 rounded-[16px] px-[13px] text-[13px] text-[#5d6880]`),children:[(0,U.jsxs)(`span`,{children:[`🏆 最少步数：`,(0,U.jsx)(`strong`,{className:`text-[#172033]`,children:t.bestSteps>0?String(t.bestSteps):`--`})]}),(0,U.jsxs)(`span`,{children:[`⏱️ 最短用时：`,(0,U.jsx)(`strong`,{className:`text-[#172033]`,children:t.bestTime>0?j(t.bestTime):`--`})]})]}),(0,U.jsx)(`section`,{"aria-label":`拼图棋盘`,className:`flex min-h-0 flex-1 items-center justify-center`,children:(0,U.jsx)(`div`,{className:a(`sp-board grid aspect-square w-[min(100%,calc(100dvh-300px))] min-w-[288px] max-w-[488px] rounded-[24px] p-[clamp(10px,3vw,16px)]`,`max-[360px]:min-w-[270px]`,t.solved&&`sp-board-solved`),style:{"--gap":`clamp(7px, 2vw, 10px)`,gridTemplateColumns:`repeat(${t.size}, minmax(0, 1fr))`},children:t.board.map((e,o)=>{if(e===0)return(0,U.jsx)(`div`,{className:`sp-empty-tile`},o);let s=e===o+1,c=t.hintTile===e,l=t.lastMove!==null&&t.lastMove.tile===e;return(0,U.jsx)(`button`,{type:`button`,"aria-label":`移动 ${e}`,"aria-description":s?`已归位`:void 0,onClick:()=>n(e),onTouchStart:t=>r(t,e),onTouchEnd:t=>i(t,e),style:{"--cell-index":o,"--slide-x":l?t.lastMove?.dx:0,"--slide-y":l?t.lastMove?.dy:0},className:a(`sp-tile min-h-0 min-w-0 cursor-pointer border-0 p-0 font-black`,t.size===5?`text-[clamp(20px,7vw,32px)]`:`text-[clamp(23px,9vw,42px)]`,s&&`sp-tile-placed`,c&&`sp-tile-hint`,l&&`sp-tile-sliding`),children:e},o)})},t.serial)}),(0,U.jsxs)(`nav`,{"aria-label":`游戏操作`,className:`grid grid-cols-4 gap-2`,children:[(0,U.jsx)(`button`,{type:`button`,onClick:o,disabled:m,className:X,children:`撤销`}),(0,U.jsxs)(`button`,{type:`button`,onClick:s,disabled:h,className:X,children:[`提示`,(0,U.jsxs)(`span`,{className:`ml-[2px] text-xs font-bold opacity-[0.72]`,children:[`(`,t.hintsLeft,`)`]})]}),(0,U.jsx)(`button`,{type:`button`,onClick:c,className:Z,children:`打乱`}),(0,U.jsx)(`button`,{type:`button`,onClick:l,className:re,children:`重置`})]})]}),t.sizePanelOpen&&(0,U.jsx)(`section`,{className:Q,children:(0,U.jsxs)(`div`,{role:`dialog`,"aria-modal":`true`,"aria-labelledby":`sp-size-title`,className:$,children:[(0,U.jsx)(`p`,{className:K,children:`选择难度`}),(0,U.jsx)(`h2`,{id:`sp-size-title`,className:`mt-1 mb-0 text-[28px] leading-[1.08]`,children:`数字华容道`}),ie.map(e=>(0,U.jsxs)(`button`,{type:`button`,onClick:()=>u(e.size),className:a(`mt-[10px] flex min-h-[74px] w-full cursor-pointer flex-col items-start gap-[5px] rounded-[16px] p-[15px] text-left transition-transform duration-[120ms] active:scale-[0.97]`,`bg-[#f6f8fb] text-[#172033]`,e.featured&&`bg-[#e8efff] shadow-[inset_0_0_0_2px_rgba(41,87,200,0.35)]`),children:[(0,U.jsx)(`span`,{className:`text-[18px] font-black`,children:e.title}),(0,U.jsx)(`small`,{className:`text-[#5d6880]`,children:e.desc})]},e.size))]})}),t.resultOpen&&(0,U.jsxs)(`section`,{className:Q,children:[t.confetti.length>0&&(0,U.jsx)(`div`,{"aria-hidden":!0,className:`pointer-events-none absolute inset-0 overflow-hidden`,children:t.confetti.map((e,t)=>(0,U.jsx)(`span`,{className:`sp-confetti-piece`,style:{"--x":`${e.x}%`,"--delay":`${e.delay}s`,"--dur":`${e.dur}s`,"--rot":`${e.rot}deg`,"--clr":e.color}},t))}),(0,U.jsxs)(`div`,{role:`dialog`,"aria-modal":`true`,"aria-labelledby":`sp-result-title`,className:$,children:[(0,U.jsx)(`p`,{className:K,children:`Puzzle Solved`}),(0,U.jsx)(`h2`,{id:`sp-result-title`,className:`mt-1 mb-0 text-[28px] leading-[1.08]`,children:`通关成功`}),(0,U.jsx)(`p`,{"aria-label":`${t.resultStars} 星`,className:`mt-2.5 mb-0 text-[30px] leading-none tracking-[0.2em] text-[#2957c8]`,children:[0,1,2].map(e=>(0,U.jsx)(`span`,{className:e>=t.resultStars?`text-[rgba(93,104,128,0.28)]`:void 0,children:`★`},e))}),(0,U.jsx)(`div`,{className:`mt-[18px] grid grid-cols-2 gap-2.5`,children:[{label:`规格`,value:`${t.size}×${t.size}`},{label:`步数`,value:String(t.steps)},{label:`用时`,value:j(t.seconds)},{label:`最少步数`,value:t.resultBestSteps>0?String(t.resultBestSteps):`--`},{label:`最短用时`,value:t.resultBestTime>0?j(t.resultBestTime):`--`}].map(e=>(0,U.jsxs)(`div`,{className:`rounded-[16px] border border-[rgba(215,222,234,0.86)] bg-[#f6f8fb] p-[14px]`,children:[(0,U.jsx)(`span`,{className:a(K,`block`),children:e.label}),(0,U.jsx)(`strong`,{className:`mt-[6px] block text-[20px]`,children:e.value})]},e.label))}),(0,U.jsxs)(`div`,{className:`mt-[18px] grid grid-cols-2 gap-2`,children:[(0,U.jsx)(`button`,{type:`button`,onClick:d,className:Z,children:`再来一局`}),(0,U.jsx)(`button`,{type:`button`,onClick:f,className:X,children:`换个规格`})]})]})]})]})]})}export{ae as default};