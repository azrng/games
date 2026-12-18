import{_ as e,c as t,d as n,k as r,w as i}from"./index-6aD9jpId.js";import{t as a}from"./GameShell-Bb_L2H2R.js";var o=r(i()),s=[[3,3],[3,7],[3,11],[7,3],[7,7],[7,11],[11,3],[11,7],[11,11]],c={classic:{bg:`#e9c396`,line:`#333`},wood:{bg:`#d2a679`,line:`#5c3a1e`},modern:{bg:`#f0f0f0`,line:`#555`}},l=3e3;function u(){let e=[];for(let t=0;t<15;t++)e.push(Array(15).fill(0));return e}function d(e,t,n,r,i){let a=e[t][n],o=1,s=1;for(;;){let c=t+s*r,l=n+s*i;if(c<0||c>=15||l<0||l>=15||e[c][l]!==a)break;o++,s++}for(s=1;;){let c=t-s*r,l=n-s*i;if(c<0||c>=15||l<0||l>=15||e[c][l]!==a)break;o++,s++}return o}function f(e,t,n,r,i){let a=1,o=0,s=1,c=!1;for(;;){let o=t+s*r,l=n+s*i;if(o<0||o>=15||l<0||l>=15)break;if(e[o][l]===1)a++;else if(e[o][l]===0){c=!0;break}else break;s++}s=1;let l=!1;for(;;){let o=t-s*r,c=n-s*i;if(o<0||o>=15||c<0||c>=15)break;if(e[o][c]===1)a++;else if(e[o][c]===0){l=!0;break}else break;s++}return c&&o++,l&&o++,a===3&&o===2}function p(e,t,n,r,i){let a=1,o=0,s=1,c=!1;for(;;){let o=t+s*r,l=n+s*i;if(o<0||o>=15||l<0||l>=15)break;if(e[o][l]===1)a++;else if(e[o][l]===0){c=!0;break}else break;s++}s=1;let l=!1;for(;;){let o=t-s*r,c=n-s*i;if(o<0||o>=15||c<0||c>=15)break;if(e[o][c]===1)a++;else if(e[o][c]===0){l=!0;break}else break;s++}return c&&o++,l&&o++,a===4&&o>=1}function m(e,t,n){e[t][n]=1;let r=d(e,t,n,1,0)>5||d(e,t,n,0,1)>5||d(e,t,n,1,1)>5||d(e,t,n,1,-1)>5,i=0;f(e,t,n,1,0)&&i++,f(e,t,n,0,1)&&i++,f(e,t,n,1,1)&&i++,f(e,t,n,1,-1)&&i++;let a=0;return p(e,t,n,1,0)&&a++,p(e,t,n,0,1)&&a++,p(e,t,n,1,1)&&a++,p(e,t,n,1,-1)&&a++,e[t][n]=0,r||i>=2||a>=2}var h=`gomoku_save_v1`,g={aiFirst:!0,depth:4,theme:`classic`,forbiddenMoves:!1};function _(){return{version:1,settings:null,stats:{wins:0,losses:0},game:null}}function v(e){if(!e||typeof e!=`object`)return!1;let t=e;if(!c[t.theme])return!1;let n=parseInt(String(t.depth),10);return isNaN(n)||n<2||n>8?!1:typeof t.aiFirst==`boolean`&&typeof t.forbiddenMoves==`boolean`}function y(e){if(!e||typeof e!=`object`)return!1;let t=e,n=t.history;if(!Array.isArray(n)||n.length===0||t.winner!==0)return!1;let r=u();for(let e of n){if(!e||typeof e!=`object`)return!1;let t=e,n=t.i,i=t.j,a=t.role;if(!isFinite(n)||!isFinite(i)||(n=Math.round(n),i=Math.round(i),n<0||n>=15||i<0||i>=15)||a!==1&&a!==-1||r[n][i]!==0)return!1;r[n][i]=a}return!(typeof t.hints!=`number`||t.hints<0)}function b(e){let t=_();if(!e||typeof e!=`object`)return t;let n=e;if(n.version!==1)return t;if(n.stats&&typeof n.stats==`object`){let e=n.stats;t.stats.wins=Number(e.wins)||0,t.stats.losses=Number(e.losses)||0}return t.settings=v(n.settings)?n.settings:null,t.game=y(n.game)?n.game:null,t}function x(e,t,n,r,i,a){return e!==`gaming`||t!==0||n.length===0?null:{board:r.map(e=>e.slice()),currentPlayer:i,history:n.map(e=>({i:e.i,j:e.j,role:e.role})),hints:a,winner:0,playerRole:i}}var S=`点击“开始”进入游戏`;function C(){let e=b(t(h));return{save:e,settings:e.settings?{...e.settings}:{...g},stats:{...e.stats}}}function w(){return{board:u(),currentPlayer:0,history:[],winner:0,status:`idle`,loading:!1,hints:3,hintMove:null,statusText:S,resultOpen:!1,resultMessage:``,resultSteps:``}}function T(){let e=(0,o.useRef)(null);e.current===null&&(e.current=C());let[t,r]=(0,o.useState)(w),[i,a]=(0,o.useState)(()=>({...e.current.settings})),[s,c]=(0,o.useState)(()=>({...e.current.stats})),u=(0,o.useRef)(t);u.current=t;let d=(0,o.useRef)(i);d.current=i;let f=(0,o.useRef)(e.current.save),p=(0,o.useRef)(null),g=(0,o.useRef)(null),_=(0,o.useRef)(null),v=(0,o.useCallback)(()=>{n(h,f.current)},[]),y=(0,o.useCallback)(e=>{let t={...u.current,...e};e.statusText===void 0&&(t.status===`idle`&&t.history.length===0?t.statusText=S:t.status===`gaming`&&(t.statusText=`当前回合：`+(t.currentPlayer===1?`黑棋`:`白棋`))),u.current=t,r(t)},[]),b=(0,o.useCallback)(e=>{y({board:e.board,winner:e.winner,currentPlayer:e.current_player,history:e.history})},[y]),T=(0,o.useCallback)((e,t)=>new Promise(n=>{let r=p.current;r&&(r.onmessage=t=>{let r=t.data;r.action===e&&n(r.payload)},r.postMessage({action:e,payload:t}))}),[]),E=(0,o.useCallback)(e=>{let t=f.current.game?.playerRole||(d.current.aiFirst?-1:1),n={...f.current.stats};e===t?n.wins++:e===-t&&n.losses++,f.current.stats=n,f.current.game=null,v(),c({...n})},[v]),D=(0,o.useCallback)(()=>{let e=u.current;f.current.game=x(e.status,e.winner,e.history,e.board,e.currentPlayer,e.hints),v()},[v]),O=(0,o.useCallback)(()=>{let e=u.current,t=e.winner===1?`黑棋获胜`:e.winner===-1?`白棋获胜`:`平局`;y({resultOpen:!0,resultMessage:t,resultSteps:`总步数：${e.history.length}`})},[y]),k=(0,o.useCallback)(()=>{let e=u.current;e.winner===0?D():(y({status:`idle`}),E(e.winner),_.current!==null&&clearTimeout(_.current),_.current=setTimeout(()=>{_.current=null,O()},300))},[y,E,D,O]);(0,o.useEffect)(()=>{let e=new Worker(new URL(`/games/assets/aiWorker-kGMdxr_v.js`,``+import.meta.url),{type:`module`});p.current=e;let t=f.current.game;return t&&T(`restore`,{size:15,history:t.history}).then(e=>{b(e),y({status:`gaming`,loading:!1,hints:t.hints}),D()}),()=>{e.terminate(),p.current=null,g.current!==null&&clearTimeout(g.current),_.current!==null&&clearTimeout(_.current)}},[T,b,y,D]);let A=(0,o.useCallback)(()=>{let e=d.current;y({hints:3,loading:!0,resultOpen:!1}),T(`start`,{board_size:15,aiFirst:e.aiFirst,depth:e.depth}).then(e=>{b(e),y({status:`gaming`,loading:!1}),k()})},[y,b,T,k]);return{state:t,settings:i,stats:s,startGame:A,place:(0,o.useCallback)((e,t)=>{let n=u.current;n.loading||n.status!==`gaming`||e<0||e>=15||t<0||t>=15||n.board[e][t]===0&&(d.current.forbiddenMoves&&n.currentPlayer===1&&m(n.board,e,t)?y({statusText:`禁手位置，当前不能落子`}):(y({hintMove:null,loading:!0}),T(`move`,{position:[e,t],depth:d.current.depth}).then(e=>{b(e),y({loading:!1}),k()})))},[y,b,T,k]),undoMove:(0,o.useCallback)(()=>{let e=u.current;e.loading||e.history.length<2||(y({loading:!0}),T(`undo`).then(e=>{b(e),y({loading:!1,hintMove:null}),D()}))},[y,b,T,D]),resign:(0,o.useCallback)(()=>{let e=u.current;if(e.status!==`gaming`)return;let t=-e.currentPlayer;y({winner:t,status:`idle`}),E(t),O()},[y,E,O]),showHint:(0,o.useCallback)(()=>{let e=u.current;e.loading||e.status!==`gaming`||e.hints<=0||(y({hints:e.hints-1,loading:!0}),D(),T(`hint`,{depth:Math.min(d.current.depth,4)}).then(e=>{y({loading:!1}),e.move&&(y({hintMove:e.move}),g.current!==null&&clearTimeout(g.current),g.current=setTimeout(()=>{g.current=null,y({hintMove:null})},l))}))},[y,T,D]),playAgain:(0,o.useCallback)(()=>{y({resultOpen:!1}),A()},[y,A]),closeModal:(0,o.useCallback)(()=>{y({resultOpen:!1})},[y]),updateSettings:(0,o.useCallback)(e=>{let t={...d.current,...e};d.current=t,a(t),f.current.settings={...t},v()},[v])}}var E=e(),D=`
.gm-root {
  min-height: 100vh;
  font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
  background:
    radial-gradient(circle at top left, rgba(65, 111, 218, 0.12), transparent 28%),
    linear-gradient(180deg, #f6f7fb 0%, #eef1f6 100%);
  color: #1f2937;
}

.gm-root button,
.gm-root select,
.gm-root canvas {
  font: inherit;
}

.gm-container {
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px;
}

.gm-page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  margin-bottom: 14px;
  padding: 14px 20px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(214, 221, 234, 0.95);
  border-radius: 24px;
  box-shadow: 0 18px 40px rgba(31, 50, 81, 0.12);
}

.gm-eyebrow,
.gm-info-label {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #65728b;
}

.gm-page-header h1 {
  margin: 2px 0 0;
  font-size: 24px;
  line-height: 1.2;
  color: #14264d;
}

.gm-game-info {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.gm-info-card {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 14px;
  background: #f8faff;
  border: 1px solid #dce4f2;
  border-radius: 999px;
}

.gm-info-value {
  font-size: 15px;
  font-weight: 700;
  color: #1f2937;
}

.gm-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.gm-board-panel,
.gm-panel-card {
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid rgba(214, 221, 234, 0.95);
  border-radius: 24px;
  box-shadow: 0 16px 36px rgba(31, 50, 81, 0.1);
}

.gm-board-panel {
  padding: 24px;
}

.gm-board-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 16px;
  margin-bottom: 18px;
}

.gm-board-header h2,
.gm-panel-card h2 {
  margin: 0;
  font-size: 22px;
  color: #1f2937;
}

.gm-board-header p {
  margin: 0;
  font-size: 14px;
  color: #6b7280;
}

.gm-board-stage {
  position: relative;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 16px;
  background: linear-gradient(145deg, #f8efe4, #f0dcc1);
  border-radius: 24px;
  box-shadow: inset 0 0 0 1px rgba(141, 98, 53, 0.08);
}

.gm-board-canvas {
  display: block;
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  border-radius: 18px;
  box-shadow: 0 10px 26px rgba(84, 58, 23, 0.18);
  cursor: pointer;
  touch-action: none;
}

.gm-control-panel {
  display: grid;
  gap: 16px;
}

.gm-panel-card {
  padding: 20px;
}

.gm-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 16px;
}

.gm-actions button,
.gm-modal-buttons button {
  border: none;
  border-radius: 14px;
  padding: 12px 14px;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.18s ease, background 0.18s ease, opacity 0.18s ease;
}

.gm-actions button:hover:not(:disabled),
.gm-modal-buttons button:hover {
  transform: translateY(-1px);
}

.gm-actions button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  transform: none;
}

.gm-start {
  background: #2f9e44;
  color: #fff;
}

.gm-undo {
  background: #f59f00;
  color: #fff;
}

.gm-resign {
  background: #e8590c;
  color: #fff;
}

.gm-hint {
  background: #1c7ed6;
  color: #fff;
}

.gm-settings {
  display: grid;
  gap: 14px;
  margin-top: 16px;
}

.gm-setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.gm-setting-row label {
  font-size: 15px;
  font-weight: 600;
  color: #374151;
}

.gm-setting-row select {
  min-width: 140px;
  padding: 9px 12px;
  border: 1px solid #d6dce8;
  border-radius: 12px;
  background: #fff;
  color: #1f2937;
  font-size: 14px;
}

.gm-toggle {
  position: relative;
  display: inline-block;
  width: 46px;
  height: 26px;
  flex-shrink: 0;
}

.gm-toggle input {
  position: absolute;
  inset: 0;
  opacity: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  cursor: pointer;
  z-index: 2;
}

.gm-toggle-slider {
  position: absolute;
  inset: 0;
  cursor: pointer;
  background-color: #cfd5df;
  transition: 0.25s ease;
  border-radius: 999px;
}

.gm-toggle-slider::before {
  content: "";
  position: absolute;
  width: 20px;
  height: 20px;
  left: 3px;
  top: 3px;
  background: #fff;
  border-radius: 50%;
  transition: 0.25s ease;
  box-shadow: 0 2px 6px rgba(17, 24, 39, 0.18);
}

.gm-toggle input:checked + .gm-toggle-slider {
  background-color: #37b24d;
}

.gm-toggle input:checked + .gm-toggle-slider::before {
  transform: translateX(20px);
}

.gm-loading {
  position: absolute;
  inset: 16px;
  background: rgba(17, 24, 39, 0.34);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 700;
  border-radius: 18px;
  z-index: 10;
  backdrop-filter: blur(3px);
}

.gm-result-modal {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(17, 24, 39, 0.48);
  z-index: 100;
}

.gm-modal-content {
  width: min(100%, 360px);
  padding: 28px 24px;
  border-radius: 24px;
  background: #fff;
  text-align: center;
  box-shadow: 0 18px 40px rgba(17, 24, 39, 0.24);
}

.gm-modal-content h2 {
  margin: 0;
  font-size: 24px;
  color: #1f2937;
}

.gm-modal-content p {
  margin: 10px 0 0;
  color: #6b7280;
  line-height: 1.6;
}

.gm-modal-buttons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 20px;
}

.gm-play-again {
  background: #2f9e44;
  color: #fff;
}

.gm-close-modal {
  background: #eceff4;
  color: #4b5563;
}

@media (max-width: 1339px) {
  /* 窄屏下容器左缘进入固定返回按钮区域，顶部留出避让空间 */
  .gm-container {
    padding-top: 64px;
  }
}

@media (max-width: 920px) {
  .gm-page-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .gm-game-info {
    width: 100%;
  }

  .gm-layout {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .gm-actions {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
    margin-top: 8px;
  }

  .gm-actions button {
    min-height: 44px;
    padding: 8px 2px;
    font-size: 14px;
  }
}

@media (max-width: 640px) {
  .gm-container {
    /* 顶部 64px 为固定返回按钮留出避让空间 */
    padding: 64px 12px 12px;
  }

  .gm-page-header,
  .gm-board-panel,
  .gm-panel-card {
    padding: 12px;
    border-radius: 20px;
  }

  .gm-game-info {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .gm-info-card {
    justify-content: space-between;
    padding: 5px 8px;
  }

  .gm-info-card:first-child {
    grid-column: 1 / -1;
  }

  .gm-board-header {
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 8px;
  }

  .gm-board-stage {
    padding: 6px;
    border-radius: 20px;
  }

  .gm-board-header h2,
  .gm-panel-card h2 {
    font-size: 17px;
  }

  .gm-board-header p {
    font-size: 12px;
  }

  .gm-modal-buttons {
    grid-template-columns: 1fr;
  }

  .gm-setting-row {
    align-items: flex-start;
  }

  .gm-setting-row select {
    min-width: 132px;
  }

  .gm-loading {
    inset: 6px;
    font-size: 16px;
  }
}
`;function O(e){let t=e.getBoundingClientRect();return Math.min(t.width,t.height)||parseFloat(e.style.width)}function k(e,t,n,r,i,a){if(typeof e.roundRect==`function`){e.roundRect(t,n,r,i,a);return}let o=Math.min(a,r/2,i/2);e.moveTo(t+o,n),e.lineTo(t+r-o,n),e.quadraticCurveTo(t+r,n,t+r,n+o),e.lineTo(t+r,n+i-o),e.quadraticCurveTo(t+r,n+i,t+r-o,n+i),e.lineTo(t+o,n+i),e.quadraticCurveTo(t,n+i,t,n+i-o),e.lineTo(t,n+o),e.quadraticCurveTo(t,n,t+o,n)}function A(e,t,n,r,i){let a=(n+1)*i,o=(t+1)*i,s=i*.42;if(e.save(),r===1){let t=e.createRadialGradient(a-s*.3,o-s*.3,s*.1,a,o,s);t.addColorStop(0,`#666`),t.addColorStop(1,`#000`),e.fillStyle=t}else{let t=e.createRadialGradient(a-s*.3,o-s*.3,s*.1,a,o,s);t.addColorStop(0,`#fff`),t.addColorStop(1,`#ccc`),e.fillStyle=t}e.beginPath(),e.arc(a,o,s,0,Math.PI*2),e.fill(),e.shadowColor=`rgba(0,0,0,0.3)`,e.shadowBlur=3,e.shadowOffsetX=1,e.shadowOffsetY=1,e.restore()}function j(){let{state:e,settings:t,stats:n,startGame:r,place:i,undoMove:l,resign:u,showHint:d,playAgain:f,closeModal:p,updateSettings:h}=T(),g=(0,o.useRef)(null),_=(0,o.useCallback)(()=>{let n=g.current;if(!n)return;let r=n.getContext(`2d`);if(!r)return;let i=O(n),a=i/16,o=c[t.theme],l=e.board;r.clearRect(0,0,i,i),r.fillStyle=o.bg,r.beginPath(),k(r,0,0,i,i,8),r.fill(),r.strokeStyle=o.line,r.lineWidth=1;for(let e=0;e<15;e++){let t=(e+1)*a;r.beginPath(),r.moveTo(a,t),r.lineTo(a*15,t),r.stroke(),r.beginPath(),r.moveTo(t,a),r.lineTo(t,a*15),r.stroke()}r.fillStyle=o.line;for(let e of s)r.beginPath(),r.arc((e[1]+1)*a,(e[0]+1)*a,3,0,Math.PI*2),r.fill();if(t.forbiddenMoves&&e.status===`gaming`&&e.currentPlayer===1){for(let e=0;e<15;e++)for(let t=0;t<15;t++)if(l[e][t]===0&&m(l,e,t)){let n=(t+1)*a,i=(e+1)*a;r.strokeStyle=`#ff0000`,r.lineWidth=1.5;let o=a*.15;r.beginPath(),r.moveTo(n-o,i-o),r.lineTo(n+o,i+o),r.moveTo(n+o,i-o),r.lineTo(n-o,i+o),r.stroke()}}for(let e=0;e<15;e++)for(let t=0;t<15;t++)l[e][t]!==0&&A(r,e,t,l[e][t],a);if(e.history.length>0){let t=e.history[e.history.length-1],n=(t.j+1)*a,i=(t.i+1)*a;r.fillStyle=t.role===1?`#fff`:`#000`,r.beginPath(),r.arc(n,i,a*.08,0,Math.PI*2),r.fill()}if(e.hintMove){let t=(e.hintMove[1]+1)*a,n=(e.hintMove[0]+1)*a;r.fillStyle=`rgba(255, 200, 0, 0.5)`,r.beginPath(),r.arc(t,n,a*.38,0,Math.PI*2),r.fill(),r.strokeStyle=`rgba(255, 150, 0, 0.8)`,r.lineWidth=2,r.stroke()}},[t.theme,t.forbiddenMoves,e.status,e.currentPlayer,e.board,e.history,e.hintMove]),v=(0,o.useRef)(_);v.current=_;let y=(0,o.useCallback)(()=>{let e=g.current;if(!e)return;let t=e.parentElement;if(!t)return;let n=window.getComputedStyle(t),r=parseFloat(n.paddingLeft)+parseFloat(n.paddingRight),i=(t.clientWidth||600)-r,a=window.innerWidth<=920?440:310,o=Math.min(i||600,600,Math.max(300,window.innerHeight-a)),s=window.devicePixelRatio||1;e.width=o*s,e.height=o*s,e.style.width=o+`px`,e.style.height=o+`px`,e.getContext(`2d`)?.setTransform(s,0,0,s,0,0),v.current()},[]);(0,o.useEffect)(()=>(y(),window.addEventListener(`resize`,y),()=>window.removeEventListener(`resize`,y)),[y]),(0,o.useEffect)(()=>{_()},[_]),(0,o.useEffect)(()=>{let e=g.current;if(!e)return;let t=t=>{let n=e.getBoundingClientRect(),r=`changedTouches`in t?t.changedTouches[0]:t instanceof TouchEvent?t.touches[0]:t;if(!r)return;let a=O(e),o=a/n.width,s=a/n.height,c=(r.clientX-n.left)*o,l=(r.clientY-n.top)*s,u=a/16,d=Math.round(c/u-1),f=Math.round(l/u-1);i(f,d)},n=e=>{t(e)},r=e=>{e.preventDefault(),t(e)};return e.addEventListener(`click`,n),e.addEventListener(`touchstart`,r,{passive:!1}),()=>{e.removeEventListener(`click`,n),e.removeEventListener(`touchstart`,r)}},[i]);let b=e.loading||e.status!==`gaming`||e.history.length<2,x=e.loading||e.status!==`gaming`,S=e.loading||e.status!==`gaming`||e.hints<=0;return(0,E.jsxs)(a,{title:`五子棋 - 游戏平台`,children:[(0,E.jsx)(`style`,{children:D}),(0,E.jsxs)(`div`,{className:`gm-root`,children:[(0,E.jsxs)(`div`,{className:`gm-container`,children:[(0,E.jsxs)(`header`,{className:`gm-page-header`,children:[(0,E.jsxs)(`div`,{children:[(0,E.jsx)(`p`,{className:`gm-eyebrow`,children:`智能对局`}),(0,E.jsx)(`h1`,{children:`五子棋`})]}),(0,E.jsxs)(`div`,{className:`gm-game-info`,children:[(0,E.jsxs)(`div`,{className:`gm-info-card`,children:[(0,E.jsx)(`span`,{className:`gm-info-label`,children:`当前状态`}),(0,E.jsx)(`span`,{"aria-live":`polite`,className:`gm-info-value`,children:e.statusText})]}),(0,E.jsxs)(`div`,{className:`gm-info-card`,children:[(0,E.jsx)(`span`,{className:`gm-info-label`,children:`步数`}),(0,E.jsx)(`span`,{className:`gm-info-value`,children:e.history.length})]}),(0,E.jsxs)(`div`,{className:`gm-info-card`,children:[(0,E.jsx)(`span`,{className:`gm-info-label`,children:`战绩`}),(0,E.jsxs)(`span`,{className:`gm-info-value`,children:[n.wins,`胜 `,n.losses,`负`]})]})]})]}),(0,E.jsxs)(`main`,{className:`gm-layout`,children:[(0,E.jsxs)(`section`,{className:`gm-board-panel`,children:[(0,E.jsxs)(`div`,{className:`gm-board-header`,children:[(0,E.jsx)(`h2`,{children:`棋盘`}),(0,E.jsx)(`p`,{children:`轻触棋盘即可落子，支持移动端操作。`})]}),(0,E.jsxs)(`div`,{className:`gm-board-stage`,children:[(0,E.jsx)(`canvas`,{ref:g,className:`gm-board-canvas`}),e.loading&&(0,E.jsx)(`div`,{className:`gm-loading`,children:`AI 思考中...`})]})]}),(0,E.jsxs)(`aside`,{className:`gm-control-panel`,children:[(0,E.jsxs)(`section`,{className:`gm-panel-card`,children:[(0,E.jsx)(`h2`,{children:`对局操作`}),(0,E.jsxs)(`div`,{className:`gm-actions`,children:[(0,E.jsx)(`button`,{type:`button`,className:`gm-start`,onClick:r,disabled:e.loading,children:`开始`}),(0,E.jsx)(`button`,{type:`button`,className:`gm-undo`,onClick:l,disabled:b,children:`悔棋`}),(0,E.jsx)(`button`,{type:`button`,className:`gm-resign`,onClick:u,disabled:x,children:`认输`}),(0,E.jsxs)(`button`,{type:`button`,className:`gm-hint`,onClick:d,disabled:S,children:[`提示 (`,e.hints,`)`]})]})]}),(0,E.jsxs)(`section`,{className:`gm-panel-card`,children:[(0,E.jsx)(`h2`,{children:`对局设置`}),(0,E.jsxs)(`div`,{className:`gm-settings`,children:[(0,E.jsxs)(`div`,{className:`gm-setting-row`,children:[(0,E.jsx)(`label`,{htmlFor:`gm-ai-first`,children:`电脑先手`}),(0,E.jsxs)(`div`,{className:`gm-toggle`,children:[(0,E.jsx)(`input`,{type:`checkbox`,id:`gm-ai-first`,checked:t.aiFirst,onChange:e=>h({aiFirst:e.target.checked})}),(0,E.jsx)(`span`,{className:`gm-toggle-slider`})]})]}),(0,E.jsxs)(`div`,{className:`gm-setting-row`,children:[(0,E.jsx)(`label`,{htmlFor:`gm-difficulty`,children:`难度`}),(0,E.jsxs)(`select`,{id:`gm-difficulty`,value:String(t.depth),onChange:e=>{let t=parseInt(e.target.value,10);isNaN(t)||h({depth:t})},children:[(0,E.jsx)(`option`,{value:`2`,children:`入门 (2 层)`}),(0,E.jsx)(`option`,{value:`4`,children:`简单 (4 层)`}),(0,E.jsx)(`option`,{value:`6`,children:`标准 (6 层)`}),(0,E.jsx)(`option`,{value:`8`,children:`困难 (8 层)`})]})]}),(0,E.jsxs)(`div`,{className:`gm-setting-row`,children:[(0,E.jsx)(`label`,{htmlFor:`gm-theme`,children:`棋盘主题`}),(0,E.jsxs)(`select`,{id:`gm-theme`,value:t.theme,onChange:e=>h({theme:e.target.value}),children:[(0,E.jsx)(`option`,{value:`classic`,children:`经典`}),(0,E.jsx)(`option`,{value:`wood`,children:`木纹`}),(0,E.jsx)(`option`,{value:`modern`,children:`现代`})]})]}),(0,E.jsxs)(`div`,{className:`gm-setting-row`,children:[(0,E.jsx)(`label`,{htmlFor:`gm-forbidden-toggle`,children:`禁手规则`}),(0,E.jsxs)(`div`,{className:`gm-toggle`,children:[(0,E.jsx)(`input`,{type:`checkbox`,id:`gm-forbidden-toggle`,checked:t.forbiddenMoves,onChange:e=>h({forbiddenMoves:e.target.checked})}),(0,E.jsx)(`span`,{className:`gm-toggle-slider`})]})]})]})]})]})]})]}),e.resultOpen&&(0,E.jsx)(`div`,{className:`gm-result-modal`,children:(0,E.jsxs)(`div`,{className:`gm-modal-content`,children:[(0,E.jsx)(`h2`,{children:e.resultMessage}),(0,E.jsx)(`p`,{children:e.resultSteps}),(0,E.jsxs)(`div`,{className:`gm-modal-buttons`,children:[(0,E.jsx)(`button`,{type:`button`,className:`gm-play-again`,onClick:f,children:`再来一局`}),(0,E.jsx)(`button`,{type:`button`,className:`gm-close-modal`,onClick:p,children:`关闭`})]})]})})]})]})}export{j as default};