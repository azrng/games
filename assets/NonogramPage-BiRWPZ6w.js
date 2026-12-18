import{_ as e,k as t,s as n,u as r,v as i,w as a}from"./index-6aD9jpId.js";import{t as o}from"./GameShell-Bb_L2H2R.js";import{n as s,r as c,t as l}from"./GameTipBar-BNI3-sss.js";var u=t(a()),d=20261010,f=104729,p=2e3,m={5:3e4,10:15e4,15:42e4};function h(e){let t=e>>>0;return function(){t+=0x6d2b79f5;let e=t;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}function g(e){return e<=8?5:e<=20?10:15}function _(e){let t=[],n=0;for(let r=0;r<e.length;r+=1)e[r]===1?n+=1:n>0&&(t.push(n),n=0);return n>0&&t.push(n),t.length>0?t:[0]}function v(e,t){let n=t.length;if(e.length===1&&e[0]===0){for(let e=0;e<n;e+=1)if(t[e]===1)return null;return{fill:[],empty:t.map((e,t)=>t).filter(e=>t[e]===-1)}}let r=e.length,i=Array(r).fill(0),a=0,o=0,s=0;function c(l,u){if(l===r){let c=0,l=0,u=0;for(let n=0;n<r;n+=1){for(;u<i[n];u+=1){if(t[u]===1)return;t[u]===-1&&(l|=1<<u)}for(let r=0;r<e[n];r+=1,u+=1){if(t[u]===0)return;t[u]===-1&&(c|=1<<u)}if(n<r-1){if(t[u]===1)return;t[u]===-1&&(l|=1<<u),u+=1}}for(;u<n;u+=1){if(t[u]===1)return;t[u]===-1&&(l|=1<<u)}s+=1,s===1?(a=c,o=l):(a&=c,o&=l);return}let d=0;for(let t=l;t<r;t+=1)d+=e[t]+1;--d;for(let t=u;t+d<=n;t+=1)i[l]=t,c(l+1,t+e[l]+1)}if(c(0,0),s===0)return null;let l=[],u=[];for(let e=0;e<n;e+=1)a&1<<e&&l.push(e),o&1<<e&&u.push(e);return{fill:l,empty:u}}function y(e){let t=e.length,n=Array.from({length:t},()=>Array(t).fill(-1)),r=e.map(_),i=[];for(let n=0;n<t;n+=1)i.push(_(e.map(e=>e[n])));for(let e=0;e<200;e+=1){let e=!1;for(let i=0;i<t;i+=1){let t=v(r[i],n[i]);if(!t)return`contradiction`;t.fill.forEach(t=>{n[i][t]===-1&&(n[i][t]=1,e=!0)}),t.empty.forEach(t=>{n[i][t]===-1&&(n[i][t]=0,e=!0)})}for(let r=0;r<t;r+=1){let t=n.map(e=>e[r]),a=v(i[r],t);if(!a)return`contradiction`;a.fill.forEach(t=>{n[t][r]===-1&&(n[t][r]=1,e=!0)}),a.empty.forEach(t=>{n[t][r]===-1&&(n[t][r]=0,e=!0)})}if(!e)break}return n.every(e=>e.every(e=>e!==-1))?`solved`:`stuck`}function b(e){let t=g(e),n=t>=15?.65:.62,r=d+e*f>>>0;for(let e=0;e<p;e+=1){let i=h(r+e*7919>>>0),a=[];for(let e=0;e<t;e+=1){let e=[];for(let r=0;r<t;r+=1)e.push(+(i()<n));a.push(e)}if(y(a)!==`solved`)continue;let o=a.map(_),s=[];for(let e=0;e<t;e+=1)s.push(_(a.map(t=>t[e])));return{size:t,solution:a,clues:{rows:o,cols:s}}}let i=Array.from({length:t},(e,n)=>Array.from({length:t},(e,t)=>+(n===t))),a=i.map(_),o=[];for(let e=0;e<t;e+=1)o.push(_(i.map(t=>t[e])));return{size:t,solution:i,clues:{rows:a,cols:o}}}function x(e){return e.map(e=>+(e===1||e===3))}function S(e,t){if(e.length!==t.length)return!1;for(let n=0;n<e.length;n+=1)if(e[n]!==t[n])return!1;return!0}function C(e,t){let n=t.rows.length;for(let r=0;r<n;r+=1)if(!S(_(x(e[r])),t.rows[r]))return!1;for(let r=0;r<n;r+=1)if(!S(_(x(e.map(e=>e[r]))),t.cols[r]))return!1;return!0}function w(e,t){return S(_(e),t)}function T(e,t,n){let r=g(e);return n===0&&t<=m[r]?3:n===0?2:1}function E(e){let t=Math.floor(e/1e3),n=Math.floor(t/60),r=t%60;return(n<10?`0`:``)+n+`:`+(r<10?`0`:``)+r}function D(e,t){let n=Number.parseInt(e??``,10);return Number.isFinite(n)&&n>0?n:t}var O=`nonogram-unlocked-level`,k=`nonogram-current-level`,ee=`nonogram-best-`,A=`nonogram-stars-`,j=200,te=350;function M(e){return ee+e}function N(e){return A+e}function P(){return D(n(O),1)}function F(){return Math.min(D(n(k),1),Math.max(P(),1))}function I(e){r(k,String(e))}function L(e){let t=Number.parseInt(n(M(e))??``,10);return Number.isFinite(t)&&t>0?t:null}function R(e,t){let n=L(e);return n!==null&&n<=t?!1:(r(M(e),String(t)),!0)}function z(e){return D(n(N(e)),0)}function B(e,t){t<=z(e)||r(N(e),String(t))}function V(e,t){let n=[...e,t.map(e=>e.slice())];return n.length>j&&n.shift(),n}function H(e,t){let n=b(e);return{runId:t,level:e,size:n.size,solution:n.solution,clues:n.clues,cells:Array.from({length:n.size},()=>Array(n.size).fill(0)),hintsLeft:3,history:[],elapsed:0,timerRunning:!1,finished:!1,winOpen:!1,isRecord:!1,resultStars:0,resultTimeMs:0,resultBestMs:0,resultHints:0,bestMs:L(e)??0,levelsOpen:!1}}function U(){let e=F();return I(e),H(e,0)}function W(){let[e,t]=(0,u.useState)(U),[n,i]=(0,u.useState)(1),a=(0,u.useRef)(e);a.current=e;let o=(0,u.useRef)({timer:null,longPressDone:!1,touchActive:!1}),s=(0,u.useCallback)(e=>{a.current=e,t(e)},[]),c=(0,u.useCallback)(()=>{o.current.timer!==null&&(clearTimeout(o.current.timer),o.current.timer=null)},[]);(0,u.useEffect)(()=>()=>{o.current.timer!==null&&clearTimeout(o.current.timer)},[]),(0,u.useEffect)(()=>{if(!e.timerRunning||e.finished)return;let t=a.current.elapsed,n=Date.now(),r=setInterval(()=>{s({...a.current,elapsed:t+(Date.now()-n)})},250);return()=>clearInterval(r)},[s,e.runId,e.timerRunning,e.finished]);let l=(0,u.useCallback)(e=>{let t=P();e.level>=t&&r(O,String(e.level+1));let n=R(e.level,e.elapsed),i=T(e.level,e.elapsed,3-e.hintsLeft);B(e.level,i),s({...e,finished:!0,timerRunning:!1,winOpen:!0,isRecord:n,resultStars:i,resultTimeMs:e.elapsed,resultBestMs:L(e.level)??e.elapsed,resultHints:3-e.hintsLeft})},[s]),d=(0,u.useCallback)((e,t,n)=>{let r=a.current;if(r.finished)return;let i=r.cells[e][t];if(i===3)return;let o=n?i===2?0:2:(i+1)%3;if(o===i)return;let c=r.cells.map((t,n)=>n===e?t.slice():t);c[e][t]=o;let u={...r,cells:c,history:V(r.history,r.cells),timerRunning:!0};C(c,r.clues)?l(u):s(u)},[l,s]),f=(0,u.useCallback)((e,t)=>{o.current.longPressDone?o.current.longPressDone=!1:d(e,t,!1)},[d]),p=(0,u.useCallback)((e,t)=>{o.current.touchActive&&o.current.longPressDone||(o.current.longPressDone=!1,d(e,t,!0))},[d]),m=(0,u.useCallback)((e,t)=>{o.current.longPressDone=!1,o.current.touchActive=!0,o.current.timer=setTimeout(()=>{o.current.longPressDone=!0,d(e,t,!0)},te)},[d]),h=(0,u.useCallback)(()=>{c(),o.current.touchActive=!1},[c]),g=c,_=h,v=(0,u.useCallback)(()=>{let e=a.current;if(e.finished||e.history.length===0)return;let t=e.history.slice(),n=t.pop();n&&s({...e,cells:n,history:t})},[s]),y=(0,u.useCallback)(()=>{let e=a.current;if(e.finished||e.hintsLeft<=0)return;let t=[];for(let n=0;n<e.size;n+=1)for(let r=0;r<e.size;r+=1){let i=e.cells[n][r];e.solution[n][r]===1&&i!==1&&i!==3&&t.push([n,r])}if(t.length===0)return;let n=t[Math.floor(Math.random()*t.length)],r=e.cells.map(e=>e.slice());r[n[0]][n[1]]=3;let i={...e,cells:r,history:V(e.history,e.cells),hintsLeft:e.hintsLeft-1,timerRunning:!0};C(r,e.clues)?l(i):s(i)},[l,s]),b=(0,u.useCallback)(e=>{c(),o.current.longPressDone=!1,o.current.touchActive=!1,I(e),s(H(e,a.current.runId+1))},[c,s]);return{state:e,pickerMax:n,handleCellClick:f,handleCellContextMenu:p,handleCellTouchStart:m,handleCellTouchEnd:h,handleCellTouchMove:g,handleCellTouchCancel:_,undo:v,revealHint:y,restart:(0,u.useCallback)(()=>{b(a.current.level)},[b]),nextLevel:(0,u.useCallback)(()=>{b(a.current.level+1)},[b]),openLevels:(0,u.useCallback)(()=>{i(Math.max(P(),a.current.level)),s({...a.current,levelsOpen:!0})},[s]),closeLevels:(0,u.useCallback)(()=>{s({...a.current,levelsOpen:!1})},[s]),selectLevel:(0,u.useCallback)(e=>{e<1||e>Math.max(P(),a.current.level)||b(e)},[b])}}var G=e(),ne=`按行首和列顶的数字提示点格涂色，长按可以标记确定为空的格子；全部填对就显现底图。`,re=`
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
/* 棋盘网格：第 1 行为列提示、第 1 列为行提示，其余为格子（--ng-size 由组件按关卡注入） */
.nono-board {
  width: min(100%, calc(100dvh - 330px));
  max-width: 480px;
  min-width: 280px;
  aspect-ratio: 1;
  display: grid;
  grid-template-columns: max-content repeat(var(--ng-size, 5), minmax(0, 1fr));
  grid-template-rows: max-content repeat(var(--ng-size, 5), minmax(0, 1fr));
  gap: clamp(2px, 0.8vw, 5px);
  padding: clamp(10px, 2.6vw, 16px);
  border: 1px solid #33305c;
  border-radius: 24px;
  background: rgba(25, 22, 49, 0.88);
  box-shadow: 0 18px 40px rgba(5, 6, 18, 0.55);
}
.corner {
  grid-row: 1;
  grid-column: 1;
}
/* 让密集关卡把空间留给格子，行列提示仍能逐字辨认。 */
.nono-board.is-dense {
  gap: 2px;
  padding: clamp(5px, 1.6vw, 10px);
  border-radius: 14px;
}
.col-clue, .row-clue {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  color: #d6d9ff;
  font-size: clamp(14px, 3.8vw, 18px);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.08;
  white-space: nowrap;
  border-radius: 4px;
}
.col-clue { grid-row: 1; flex-direction: column; padding-bottom: 3px; }
.row-clue { grid-column: 1; padding-right: 3px; }
.is-dense .col-clue, .is-dense .row-clue { font-size: clamp(11px, 3vw, 15px); gap: 1px; }
.is-dense .row-clue { gap: clamp(3px, 1vw, 5px); }
.col-clue.is-current, .row-clue.is-current { color: white; background: #594991; }
.col-clue.is-done, .row-clue.is-done { color: #aaa8cc; text-decoration: line-through; }
.nono-cell.is-guide { background: #403973; }
.nono-cell.is-current { outline: 2px solid #ffe194; outline-offset: -2px; }
.nono-cell.ng-group-x::before, .nono-cell.ng-group-y::after {
  content: "";
  position: absolute;
  background: #9794c6;
  pointer-events: none;
}
.nono-cell.ng-group-x::before { right: -2px; top: -1px; bottom: -1px; width: 2px; }
.nono-cell.ng-group-y::after { bottom: -2px; left: -1px; right: -1px; height: 2px; }
.nono-cell {
  position: relative;
  min-width: 0;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: clamp(3px, 1vw, 7px);
  background: #191631;
  box-shadow: inset 0 0 0 1px rgba(112, 106, 165, 0.76);
  cursor: pointer;
  font: inherit;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 160ms ease, transform 100ms ease;
}
.nono-cell:active {
  transform: scale(0.9);
}
.nono-cell.is-fill {
  background: linear-gradient(150deg, #c4b5fd 0%, #8b5cf6 100%);
  box-shadow: inset 0 0 0 1px rgba(196, 181, 253, 0.6);
}
.nono-cell.is-mark {
  color: #eeeaff;
  font-size: clamp(12px, 3vw, 16px);
  font-weight: 800;
  line-height: 1;
}
.nono-cell.is-locked {
  background: linear-gradient(150deg, #c4b5fd 0%, #8b5cf6 100%);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.55);
}
/* 过关后底图发光：跨后代选择器，Tailwind 工具类无法表达 */
.nono-board.is-solved .nono-cell.is-fill,
.nono-board.is-solved .nono-cell.is-locked {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.4), 0 0 14px rgba(167, 139, 250, 0.35);
}
@media (max-width: 360px) {
  .nono-board {
    min-width: 258px;
  }
}
`,ie={backgroundImage:`radial-gradient(circle at 18% 10%, rgba(167, 139, 250, 0.14), transparent 44%), radial-gradient(circle at 85% 88%, rgba(96, 118, 232, 0.14), transparent 46%), linear-gradient(180deg, #191632 0%, #141126 100%)`},K=`m-0 text-xs font-extrabold tracking-[0.08em] uppercase text-[#8f93bb]`,q=`shadow-[0_10px_24px_rgba(5,6,18,0.4)]`,J=i(`min-h-12 cursor-pointer rounded-[16px] border border-[#33305c] bg-[rgba(30,26,56,0.85)] font-bold text-[#eef1fb]`,q,`transition-[transform,opacity] duration-[120ms] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45`),Y=`min-h-[52px] cursor-pointer rounded-[16px] bg-[#a78bfa] text-base font-extrabold text-[#221446] shadow-[0_14px_28px_rgba(167,139,250,0.25)] transition-transform duration-[120ms] active:scale-[0.97]`,ae=`inline-flex min-h-11 min-w-[84px] items-center justify-center rounded-full bg-[rgba(167,139,250,0.16)] px-4 font-extrabold text-[#a78bfa]`,oe=i(`min-h-[64px] min-w-0 rounded-[16px] border border-[#33305c] bg-[rgba(30,26,56,0.85)] px-[9px] py-[10px]`,q),X=`fixed inset-0 z-20 flex items-end justify-center bg-[rgba(5,6,18,0.6)] p-4 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-[8px]`,Z=`w-[min(100%,460px)] rounded-[28px] border border-[#33305c] bg-[#201c3d] p-6 shadow-[0_30px_70px_rgba(5,6,18,0.65)]`,Q=`rounded-[16px] border border-[#33305c] bg-[#191631] p-3`,se=`min-h-[52px] cursor-pointer rounded-[16px] border border-[#33305c] bg-[#191631] font-extrabold text-[#eef1fb]`;function ce({stars:e}){return(0,G.jsx)(`p`,{"aria-label":`星级评价`,className:`mt-2.5 text-[30px] leading-none tracking-[0.2em] text-[#a78bfa]`,children:[0,1,2].map(t=>(0,G.jsx)(`span`,{className:t<e?void 0:`text-[rgba(143,147,187,0.3)]`,children:t<e?`★`:`☆`},t))})}function $({label:e,value:t}){return(0,G.jsxs)(`article`,{className:oe,children:[(0,G.jsx)(`span`,{className:i(K,`block`),children:e}),(0,G.jsx)(`strong`,{className:`mt-1.5 block text-[20px] leading-none`,children:t})]})}function le(){let{state:e,pickerMax:t,handleCellClick:n,handleCellContextMenu:r,handleCellTouchStart:a,handleCellTouchEnd:d,handleCellTouchMove:f,handleCellTouchCancel:p,undo:m,revealHint:h,restart:_,nextLevel:v,openLevels:y,closeLevels:b,selectLevel:S}=W(),C=c(`nonogram`),[T,D]=(0,u.useState)(null),O=e.clues.rows.map((t,n)=>w(x(e.cells[n]),t)),k=e.clues.cols.map((t,n)=>w(x(e.cells.map(e=>e[n])),t));return(0,G.jsxs)(o,{title:`数织 - 游戏平台`,children:[(0,G.jsx)(`style`,{children:re}),(0,G.jsxs)(`div`,{className:`min-h-[100dvh] touch-manipulation text-[#eef1fb] [-webkit-tap-highlight-color:transparent]`,style:ie,children:[(0,G.jsxs)(`main`,{"aria-label":`数织`,className:`mx-auto flex min-h-[100dvh] w-full max-w-[620px] flex-col gap-3.5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(18px,env(safe-area-inset-bottom))] max-[360px]:px-2.5 max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)]`,children:[(0,G.jsxs)(`header`,{className:`flex items-start justify-between gap-3`,children:[(0,G.jsxs)(`div`,{children:[(0,G.jsx)(`p`,{className:K,children:`Nonogram`}),(0,G.jsx)(`h1`,{className:`mt-1 mb-0 text-[30px] leading-[1.08]`,children:`数织`})]}),(0,G.jsxs)(`div`,{className:`flex shrink-0 items-center gap-2`,children:[(0,G.jsxs)(`div`,{"aria-label":`当前关卡`,className:ae,children:[e.size,`×`,e.size,` · 第 `,e.level,` 关`]}),(0,G.jsx)(`button`,{type:`button`,className:s,"aria-label":`查看玩法说明`,onClick:C.showTip,children:`?`})]})]}),C.tipVisible&&(0,G.jsx)(l,{text:ne,onDismiss:C.dismissTip}),(0,G.jsxs)(`section`,{"aria-label":`本局状态`,className:`grid grid-cols-3 gap-2`,children:[(0,G.jsx)($,{label:`用时`,value:E(e.elapsed)}),(0,G.jsx)($,{label:`提示`,value:`(${e.hintsLeft})`}),(0,G.jsx)($,{label:`本关最快`,value:e.bestMs>0?E(e.bestMs):`--`})]}),(0,G.jsx)(`section`,{"aria-label":`数织棋盘`,className:`flex min-h-0 flex-1 items-center justify-center`,children:(0,G.jsxs)(`div`,{"aria-live":`polite`,className:i(`nono-board`,e.size>=10&&`is-dense`,e.finished&&`is-solved`),onPointerLeave:e=>{e.pointerType===`mouse`&&D(null)},onBlur:e=>{e.currentTarget.contains(e.relatedTarget)||D(null)},style:{"--ng-size":e.size},children:[(0,G.jsx)(`div`,{className:`corner`}),e.clues.cols.map((e,t)=>(0,G.jsx)(`div`,{className:i(`col-clue`,T?.col===t&&`is-current`,k[t]&&`is-done`),children:e.map((e,t)=>(0,G.jsx)(`span`,{children:e},t))},`col-${t}`)),e.cells.map((t,o)=>(0,G.jsxs)(u.Fragment,{children:[(0,G.jsx)(`div`,{className:i(`row-clue`,T?.row===o&&`is-current`,O[o]&&`is-done`),children:e.clues.rows[o].map((e,t)=>(0,G.jsx)(`span`,{children:e},t))}),t.map((t,s)=>(0,G.jsx)(`button`,{type:`button`,"aria-label":`第 ${o+1} 行 第 ${s+1} 列`,className:i(`nono-cell`,(T?.row===o||T?.col===s)&&`is-guide`,T?.row===o&&T.col===s&&`is-current`,(s+1)%5==0&&s+1<e.size&&`ng-group-x`,(o+1)%5==0&&o+1<e.size&&`ng-group-y`,t===1&&`is-fill`,t===2&&`is-mark`,t===3&&`is-locked`),onPointerEnter:()=>D({row:o,col:s}),onFocus:()=>D({row:o,col:s}),onClick:()=>n(o,s),onContextMenu:e=>{e.preventDefault(),r(o,s)},onTouchStart:()=>a(o,s),onTouchEnd:d,onTouchMove:f,onTouchCancel:p,children:t===2?`×`:null},s))]},`row-${o}`))]})}),(0,G.jsx)(`p`,{className:`m-0 text-center text-[13px] leading-[1.55] text-[#8f93bb]`,children:`数字是每行每列连续填格的长度：点按三态切换（空→填→叉），右键或长按直接标叉。`}),(0,G.jsxs)(`footer`,{className:`grid grid-cols-4 gap-2.5`,children:[(0,G.jsx)(`button`,{type:`button`,onClick:m,className:J,children:`撤销`}),(0,G.jsx)(`button`,{type:`button`,onClick:_,className:J,children:`重开`}),(0,G.jsxs)(`button`,{type:`button`,onClick:h,disabled:e.hintsLeft===0,className:J,children:[`提示`,(0,G.jsxs)(`span`,{className:`ml-[2px] text-xs text-[#8f93bb]`,children:[`(`,e.hintsLeft,`)`]})]}),(0,G.jsx)(`button`,{type:`button`,onClick:y,className:J,children:`关卡`})]})]}),e.winOpen&&(0,G.jsx)(`section`,{className:X,children:(0,G.jsxs)(`div`,{role:`dialog`,"aria-modal":`true`,"aria-labelledby":`nonogram-win-title`,className:Z,children:[(0,G.jsx)(`p`,{className:K,children:`Picture Done`}),(0,G.jsx)(`h2`,{id:`nonogram-win-title`,className:`mt-1 mb-0 text-[26px] leading-[1.08]`,children:e.isRecord?`新纪录！底图显现！`:`底图显现！`}),(0,G.jsx)(ce,{stars:e.resultStars}),(0,G.jsxs)(`div`,{className:`mt-[18px] grid grid-cols-3 gap-2.5`,children:[(0,G.jsxs)(`div`,{className:Q,children:[(0,G.jsx)(`span`,{className:i(K,`block`),children:`本关用时`}),(0,G.jsx)(`strong`,{className:`mt-1.5 block text-[20px]`,children:E(e.resultTimeMs)})]}),(0,G.jsxs)(`div`,{className:Q,children:[(0,G.jsx)(`span`,{className:i(K,`block`),children:`历史最快`}),(0,G.jsx)(`strong`,{className:`mt-1.5 block text-[20px]`,children:E(e.resultBestMs)})]}),(0,G.jsxs)(`div`,{className:Q,children:[(0,G.jsx)(`span`,{className:i(K,`block`),children:`提示`}),(0,G.jsx)(`strong`,{className:`mt-1.5 block text-[20px]`,children:e.resultHints})]})]}),(0,G.jsxs)(`div`,{className:`mt-[18px] grid grid-cols-2 gap-2.5`,children:[(0,G.jsx)(`button`,{type:`button`,onClick:_,className:J,children:`再玩一次`}),(0,G.jsx)(`button`,{type:`button`,onClick:v,className:Y,children:`下一关`})]})]})}),e.levelsOpen&&(0,G.jsx)(`section`,{className:X,children:(0,G.jsxs)(`div`,{role:`dialog`,"aria-modal":`true`,"aria-labelledby":`nonogram-level-title`,className:Z,children:[(0,G.jsx)(`p`,{className:K,children:`Levels`}),(0,G.jsx)(`h2`,{id:`nonogram-level-title`,className:`mt-1 mb-0 text-[26px] leading-[1.08]`,children:`选择关卡`}),(0,G.jsx)(`div`,{className:`mt-4 grid max-h-[46vh] grid-cols-5 gap-2 overflow-y-auto`,children:Array.from({length:t},(e,t)=>t+1).map(t=>(0,G.jsx)(`button`,{type:`button`,onClick:()=>S(t),title:`${g(t)}×${g(t)}`,"aria-label":`第 ${t} 关，${g(t)}×${g(t)}`,className:i(se,t===e.level&&`border-[#a78bfa] bg-[#a78bfa] text-[#221446]`),children:t},t))}),(0,G.jsx)(`div`,{className:`mt-[18px] grid grid-cols-1`,children:(0,G.jsx)(`button`,{type:`button`,onClick:b,className:Y,children:`返回游戏`})})]})})]})]})}export{le as default};