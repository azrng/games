import{_ as e,k as t,s as n,u as r,w as i}from"./index-6aD9jpId.js";import{t as a}from"./GameShell-Bb_L2H2R.js";var o=t(i()),s=`flappy-bird-best`,c=.25,l=-4.6,u=1e3/60,d=1e3/7500*u,f=2e3,p=1e3,m=1e3,h=3e3;function g(e,t){let n=e+c,r=t+n,i=n;return r<0&&(r=0,i=0),{velocity:i,position:r}}function _(e){return Math.min(e/10*90,90)}function v(e,t){let n=34-Math.sin(Math.abs(t)/90)*8,r=(24+e.height)/2,i=(e.width-n)/2+e.left,a=(e.height-r)/2+e.top;return{left:i,top:a,right:i+n,bottom:a+r}}function y(e,t){return v({left:60,top:e,width:34,height:24},t)}function b(e,t,n){return e.bottom>=t?!0:n?e.right>n.left&&(e.top<=n.top||e.bottom>=n.bottom):!1}function x(e,t){return t!==null&&e.left>t.right}function S(e,t,n){let r=e-t-160,i=Math.floor(n()*r+80);return{topheight:i,bottomheight:e-t-i}}function C(e){return e<10?``:e>=40?`platinum`:e>=30?`gold`:e>=20?`silver`:`bronze`}function w(e,t){return 900-(t-e.spawnTick)*d}function T(e,t){let n=w(e,t)+-2;return{left:n,top:e.topheight,bottom:e.topheight+90,right:n+52}}function E(e){return Math.max(0,420-(e+34))}function D(e){let t=Number.parseInt(e??``,10);return Number.isFinite(t)?t:0}function O(e,t){return t>e}function k(){return D(n(s))}function A(){return{phase:`splash`,velocity:0,position:180,rotation:0,dropY:0,score:0,highscore:k(),pipes:[],tick:0,nextPipeId:1,medal:``,panelReady:!1}}function j(e){return{phase:e.phase,position:e.position,rotation:e.rotation,dropY:e.dropY,score:e.score,highscore:e.highscore,pipes:e.pipes.map(t=>({id:t.id,x:w(t,e.tick),topheight:t.topheight,bottomheight:t.bottomheight})),medal:e.medal,panelReady:e.panelReady}}function M(){let e=(0,o.useRef)(null);e.current===null&&(e.current=A());let t=e.current,[n,i]=(0,o.useState)(()=>j(t)),a=(0,o.useRef)(!0),c=(0,o.useRef)(new Set),d=(0,o.useRef)(null),f=(0,o.useRef)({}),m=(0,o.useCallback)(()=>{let t=e.current;t!==null&&i(j(t))},[]),v=(0,o.useCallback)((e,t)=>{let n=window.setTimeout(()=>{c.current.delete(n),e()},t);c.current.add(n)},[]),D=(0,o.useCallback)((e,t)=>{let n=d.current,r=f.current[e];if(!n||!r)t?.();else try{let e=n.createBufferSource();e.buffer=r,t&&(e.onended=()=>t()),e.connect(n.destination),e.start()}catch{t?.()}},[]),M=(0,o.useCallback)(()=>{let e=d.current;e&&e.state===`suspended`&&e.resume().catch(()=>{})},[]),N=(0,o.useCallback)(()=>{let t=e.current;t!==null&&(t.velocity=l,D(`jump`))},[D]),P=(0,o.useCallback)(()=>{let t=e.current;t!==null&&a.current&&t.phase===`dying`&&(t.phase=`score`,t.score>t.highscore&&(t.highscore=t.score,O(k(),t.score)&&r(s,String(t.score))),t.medal=C(t.score),t.panelReady=!1,D(`swoosh`),v(()=>{let t=e.current;t!==null&&t.phase===`score`&&(t.panelReady=!0,D(`swoosh`),m())},600),m())},[D,v,m]),F=(0,o.useCallback)(()=>{let t=e.current;t!==null&&(t.phase=`dying`,t.dropY=E(t.position),D(`hit`,()=>D(`die`,()=>P())),v(()=>P(),h))},[D,v,P]),I=(0,o.useCallback)(()=>{let t=e.current;if(t===null)return;t.tick+=1;let n=g(t.velocity,t.position);if(t.velocity=n.velocity,t.position=n.position,t.rotation=_(t.velocity),t.tick%84==0){let e=S(420,90,Math.random);t.pipes.push({id:t.nextPipeId,spawnTick:t.tick,topheight:e.topheight,bottomheight:e.bottomheight}),t.nextPipeId+=1}t.pipes.length>0&&w(t.pipes[0],t.tick)<=-52&&t.pipes.shift();let r=y(t.position,t.rotation);if(b(r,420,null)){F();return}if(r.top<=0&&(t.position=0),t.pipes.length===0)return;let i=T(t.pipes[0],t.tick);b(r,420,i)?F():x(r,i)&&(t.pipes.shift(),t.score+=1,D(`score`))},[F,D]),L=(0,o.useCallback)(()=>{let t=e.current;t!==null&&t.phase===`splash`&&(t.phase=`playing`,t.tick=0,N(),m())},[N,m]),R=(0,o.useCallback)(()=>{let t=e.current;t!==null&&t.phase===`score`&&(D(`swoosh`),t.phase=`restarting`,m(),v(()=>{let t=e.current;t!==null&&a.current&&t.phase===`restarting`&&(t.phase=`splash`,t.velocity=0,t.position=180,t.rotation=0,t.dropY=0,t.score=0,t.pipes=[],t.tick=0,t.medal=``,t.panelReady=!1,D(`swoosh`),m())},p))},[D,v,m]),z=(0,o.useCallback)(()=>{let t=e.current;t!==null&&(M(),t.phase===`playing`?N():t.phase===`splash`&&L())},[N,M,L]),B=(0,o.useCallback)(t=>{let n=e.current;n!==null&&((n.phase===`playing`||n.phase===`splash`)&&t.preventDefault(),z())},[z]),V=n.phase===`playing`;(0,o.useEffect)(()=>{if(!V)return;let t=0,n=performance.now(),r=0,i=a=>{t=requestAnimationFrame(i);let o=Math.min(50,Math.max(0,a-n));n=a,r+=o;let s=0;for(;r>=16.666666666666668&&s<5&&(r-=u,s+=1,I(),e.current!==null&&e.current.phase===`playing`););r>16.666666666666668&&(r=0),m()};return t=requestAnimationFrame(i),()=>cancelAnimationFrame(t)},[I,V,m]),(0,o.useEffect)(()=>{let t=t=>{if(t.code!==`Space`)return;t.preventDefault();let n=e.current;n!==null&&(M(),n.phase===`score`?R():z())};return document.addEventListener(`keydown`,t),()=>document.removeEventListener(`keydown`,t)},[z,R,M]),(0,o.useEffect)(()=>{let e=null;try{let t=window.AudioContext??window.webkitAudioContext;if(!t)return;e=new t,d.current=e;let n={jump:`sfx_wing.ogg`,score:`sfx_point.ogg`,hit:`sfx_hit.ogg`,die:`sfx_die.ogg`,swoosh:`sfx_swooshing.ogg`};Object.keys(n).forEach(t=>{let r=`/games/games/flappy-bird/assets/sounds/${n[t]}`;fetch(r).then(e=>e.arrayBuffer()).then(t=>e?.decodeAudioData(t)).then(e=>{e&&(f.current[t]=e)}).catch(()=>{})})}catch{d.current=null}return()=>{d.current=null,e&&e.close().catch(()=>{})}},[]),(0,o.useEffect)(()=>(a.current=!0,()=>{a.current=!1,c.current.forEach(e=>window.clearTimeout(e)),c.current.clear()}),[]);let[H,U]=(0,o.useState)(!1);return(0,o.useEffect)(()=>{if(n.phase!==`splash`){U(!1);return}let e=requestAnimationFrame(()=>U(!0));return()=>cancelAnimationFrame(e)},[n.phase]),{ui:n,splashIn:H,primaryPress:z,handleTouchStart:B,replay:R}}var N=e(),P=`/games/games/flappy-bird/assets/`;function F({value:e,prefix:t}){return(0,N.jsx)(N.Fragment,{children:String(e).split(``).map((e,n)=>(0,N.jsx)(`img`,{src:`${P}${t}_${e}.png`,alt:e},`${n}-${e}`))})}var I=`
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
  background-image: url('${P}sky.png');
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
  background-image: url('${P}ceiling.png');
  background-repeat: repeat-x;
  animation: fbCeiling 481ms linear infinite;
}

.fb-land {
  position: absolute;
  bottom: 0;
  width: 100%;
  height: 20%;
  background-image: url('${P}land.png');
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
  background-image: url('${P}bird.png');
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
  background-image: url('${P}pipe.png');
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
  background-image: url('${P}pipe-down.png');
}

.fb-pipe-lower {
  position: absolute;
  bottom: 0;
  width: 52px;
  background-image: url('${P}pipe.png');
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
  background-image: url('${P}pipe-up.png');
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
  background-image: url('${P}splash.png');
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
  background-image: url('${P}scoreboard.png');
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

.fb-currentscore,
.fb-highscore {
  position: absolute;
  right: 25px;
  display: flex;
  justify-content: flex-end;
  gap: 2px;
  width: 104px;
  height: 14px;
}
.fb-currentscore { top: 105px; }
.fb-highscore { top: 147px; }
.fb-gamecontainer img, .fb-gamescreen { image-rendering: pixelated; }

.fb-replay {
  position: absolute;
  top: 205px;
  left: 50%;
  transform: translateX(-50%);
  width: 115px;
  height: 70px;
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}
/* 原图为 115 × 70，按固有比例显示。 */
.fb-replay img {
  display: block;
  width: 100%;
  height: auto;
}

.fb-footer {
  position: absolute;
  bottom: max(6px, env(safe-area-inset-bottom));
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 16px);
  padding: 4px 10px;
  text-align: center;
  background: #413a2b;
  border-radius: 6px;
  box-shadow: 0 2px 0 #766438;
  font-size: clamp(11px, 3vw, 12px);
  line-height: 1.35;
}
.fb-footer a {
  display: block;
  padding: 2px;
  text-decoration: none;
  color: #fff5d4;
}
.fb-footer a:hover, .fb-footer a:focus-visible {
  color: white;
  text-decoration: underline;
}
`;function L(){let{ui:e,splashIn:t,primaryPress:n,handleTouchStart:r,replay:i}=M(),s=(0,o.useRef)(null);(0,o.useEffect)(()=>{let e=s.current;if(e!==null)return e.addEventListener(`mousedown`,n),e.addEventListener(`touchstart`,r,{passive:!1}),()=>{e.removeEventListener(`mousedown`,n),e.removeEventListener(`touchstart`,r)}},[n,r]);let c=e.phase===`splash`||e.phase===`playing`?`running`:`paused`,l=e.phase===`dying`||e.phase===`score`||e.phase===`restarting`,u=e.phase===`score`||e.phase===`restarting`;return(0,N.jsxs)(a,{title:`像素鸟 - 游戏平台`,children:[(0,N.jsx)(`style`,{children:I}),(0,N.jsx)(`div`,{className:`fb-page`,children:(0,N.jsxs)(`main`,{className:`fb-gamecontainer`,"aria-label":`像素鸟`,children:[(0,N.jsxs)(`div`,{ref:s,className:`fb-gamescreen`,children:[(0,N.jsx)(`div`,{className:`fb-sky`,style:{animationPlayState:c},children:(0,N.jsxs)(`div`,{className:`fb-flyarea`,children:[(0,N.jsx)(`div`,{className:`fb-ceiling`,style:{animationPlayState:c}}),e.pipes.map(e=>(0,N.jsxs)(`div`,{className:`fb-pipe`,style:{left:`${e.x}px`},children:[(0,N.jsx)(`div`,{className:`fb-pipe-upper`,style:{height:`${e.topheight}px`}}),(0,N.jsx)(`div`,{className:`fb-pipe-lower`,style:{height:`${e.bottomheight}px`}})]},e.id)),(0,N.jsx)(`div`,{className:`fb-bird`,style:{top:`${e.position}px`,transform:l?`translateY(${e.dropY}px) rotate(90deg)`:`rotate(${e.rotation}deg)`,transition:e.phase===`dying`?`transform ${m}ms ease-in-out`:void 0,animationPlayState:c}}),(e.phase===`playing`||e.phase===`dying`)&&(0,N.jsx)(`div`,{className:`fb-bigscore`,"aria-label":`得分 ${e.score}`,children:(0,N.jsx)(F,{value:e.score,prefix:`font_big`})}),(0,N.jsx)(`div`,{className:`fb-splash`,style:{opacity:+!!t,transition:`opacity ${e.phase===`splash`?f:500}ms ease`}}),(0,N.jsx)(`div`,{className:`fb-scoreboard`,style:{opacity:+(e.phase===`score`),transform:u?`translateY(40px)`:`none`,transition:e.phase===`restarting`?`opacity ${p}ms ease`:`opacity 600ms ease, transform 600ms ease`},children:u&&(0,N.jsxs)(N.Fragment,{children:[e.panelReady&&e.medal!==``&&(0,N.jsx)(`div`,{className:`fb-medal`,children:(0,N.jsx)(`img`,{src:`${P}medal_${e.medal}.png`,alt:e.medal})}),(0,N.jsx)(`div`,{className:`fb-currentscore`,children:(0,N.jsx)(F,{value:e.score,prefix:`font_small`})}),(0,N.jsx)(`div`,{className:`fb-highscore`,children:(0,N.jsx)(F,{value:e.highscore,prefix:`font_small`})}),e.panelReady&&(0,N.jsx)(`button`,{type:`button`,className:`fb-replay`,onClick:i,"aria-label":`重新开始`,children:(0,N.jsx)(`img`,{src:`${P}replay.png`,alt:``})})]})})]})}),(0,N.jsx)(`div`,{className:`fb-land`,style:{animationPlayState:c}})]}),(0,N.jsxs)(`footer`,{className:`fb-footer`,children:[(0,N.jsx)(`a`,{href:`https://www.dotgears.com/`,children:`original game/concept/art by dong nguyen`}),(0,N.jsx)(`a`,{href:`https://nebezb.com/`,children:`recreated by nebez briefkani`}),(0,N.jsx)(`a`,{href:`https://github.com/nebez/floppybird/`,children:`upstream: nebez/floppybird`})]})]})})]})}export{L as default};