import{_ as e,d as t,k as n,s as r,v as i,w as a}from"./index-6aD9jpId.js";import{t as o}from"./GameShell-Bb_L2H2R.js";import{t as s}from"./GameSprite-wZ-YUZ1f.js";import{n as c,r as l,t as u}from"./GameTipBar-BNI3-sss.js";var d=n(a()),f=`/games/assets/portraits-0wdlPznW.webp`,p={elephant:{name:`象`,rank:8,icon:`🐘`},lion:{name:`狮`,rank:7,icon:`🦁`},tiger:{name:`虎`,rank:6,icon:`🐯`},leopard:{name:`豹`,rank:5,icon:`🐆`},wolf:{name:`狼`,rank:4,icon:`🐺`},dog:{name:`狗`,rank:3,icon:`🐶`},cat:{name:`猫`,rank:2,icon:`🐱`},rat:{name:`鼠`,rank:1,icon:`🐭`}},m=Object.keys(p),h=1300,g=2500,_=1100,v=1250,y=1500,b=[[-1,0],[1,0],[0,-1],[0,1]];function x(e,t){return e===t||e===`rat`&&t===`elephant`?!0:e===`elephant`&&t===`rat`?!1:p[e].rank>=p[t].rank}function S(e,t){let n=0;for(let r=0;r<4;r++)for(let i=0;i<4;i++)e[r][i].owner===t&&!e[r][i].captured&&n++;return n}function C(e,t,n={}){if(n.includeFlips!==!1){for(let t=0;t<4;t++)for(let n=0;n<4;n++)if(!e[t][n].flipped&&!e[t][n].captured)return!0}for(let n=0;n<4;n++)for(let r=0;r<4;r++){let i=e[n][r];if(i.owner===t&&!i.captured&&i.flipped)for(let[a,o]of b){let s=n+a,c=r+o;if(s<0||s>=4||c<0||c>=4)continue;let l=e[s][c];if(l.captured||l.flipped&&l.owner!==t&&x(i.animal,l.animal))return!0}}return!1}function w(e,t,n,r,i){let a=Math.abs(r-n.row),o=Math.abs(i-n.col);if(!(a===1&&o===0||a===0&&o===1))return!1;let s=e[n.row][n.col],c=e[r][i];return c.owner===t&&c.flipped&&!c.captured?!1:c.captured?!0:c.flipped?x(s.animal,c.animal):!1}function T(e,t,n,r,i){let a=e[n.row][n.col],o=e[r][i];return o.flipped&&!o.captured&&o.owner!==null&&o.owner!==t&&a.animal===o.animal}function ee(e,t,n){return`empty-${e}-${t}-${n}`}function E(e,t){let n=e.slice();for(let e=n.length-1;e>0;e--){let r=Math.floor(t()*(e+1)),i=n[e];n[e]=n[r],n[r]=i}return n}function D(e){let t=[];for(let e of m)t.push({id:`a-${e}`,animal:e,owner:`a`,flipped:!1,captured:!1}),t.push({id:`b-${e}`,animal:e,owner:`b`,flipped:!1,captured:!1});let n=E(t,e),r=[];for(let e=0;e<4;e++)r.push(n.slice(e*4,e*4+4));return{board:r,currentPlayer:e()<.5?`a`:`b`}}function te(e,t,n){let r=e.map(e=>e.slice());return r[t][n]={...r[t][n],flipped:!0},r}function ne(e,t,n,r,i,a,o){let s=e[n][r],c=e[i][a],l=c.owner!==null&&c.owner!==t&&c.flipped,u=l&&s.animal===c.animal,d=e.map(e=>e.slice());return u?(d[n][r]={id:o(n,r),animal:s.animal,owner:null,flipped:!0,captured:!0},d[i][a]={id:o(i,a),animal:c.animal,owner:null,flipped:!0,captured:!0}):(d[i][a]={...s},d[n][r]={id:o(n,r),animal:s.animal,owner:null,flipped:!0,captured:!0}),{board:d,isCapture:l,isCancelOut:u}}function O(e,t){let n=S(e,`a`),r=S(e,`b`);if(n===0&&r===0)return{winner:null,reason:`双方最后的棋子同归于尽`};if(n===0)return{winner:`b`,reason:`你的棋子全部被吃掉`};if(r===0)return{winner:`a`,reason:`电脑的棋子全部被吃掉`};let i=t===`a`?`b`:`a`;return C(e,i)?null:{winner:t,reason:`${i===`a`?`你`:`电脑`}无可用操作`}}var k=`flip_chess_save_v1`;function A(){return{version:1,stats:{wins:0,losses:0,draws:0},game:null}}function j(e){return e.phase===`play`?{board:e.board.map(e=>e.map(e=>({...e}))),currentPlayer:e.currentPlayer,phase:`play`}:null}function M(e){if(!e||typeof e!=`object`)return!1;let t=e;if(t.phase!==`play`||t.currentPlayer!==`a`&&t.currentPlayer!==`b`)return!1;let n=t.board;if(!Array.isArray(n)||n.length!==4)return!1;let r=0;for(let e=0;e<4;e++){if(!Array.isArray(n[e])||n[e].length!==4)return!1;for(let t=0;t<4;t++){let i=n[e][t];if(!i||typeof i!=`object`||typeof i.animal!=`string`||!m.includes(i.animal)||typeof i.id!=`string`||i.id===``||typeof i.flipped!=`boolean`||typeof i.captured!=`boolean`)return!1;if(i.captured){if(i.owner!==null||!i.flipped)return!1}else{if(i.owner!==`a`&&i.owner!==`b`)return!1;r++}}}return r>=2}function N(e){let t=A();if(!e)return t;let n;try{n=JSON.parse(e)}catch{return t}if(!n||typeof n!=`object`||n.version!==1)return t;let r=n;if(r.stats&&typeof r.stats==`object`){let e=r.stats;t.stats.wins=Number(e.wins)||0,t.stats.losses=Number(e.losses)||0,t.stats.draws=Number(e.draws)||0}return t.game=M(r.game)?r.game:null,t}function re(e,t){return{board:e.map(e=>e.map(e=>({animal:e.animal,owner:e.owner,flipped:e.flipped,captured:e.captured}))),currentPlayer:t}}function P(e,t){let n=0;for(let r=0;r<4;r++)for(let i=0;i<4;i++)e.board[r][i].owner===t&&!e.board[r][i].captured&&n++;return n}function F(e,t){for(let t=0;t<4;t++)for(let n=0;n<4;n++)if(!e.board[t][n].flipped&&!e.board[t][n].captured)return!0;for(let n=0;n<4;n++)for(let r=0;r<4;r++){let i=e.board[n][r];if(i.owner===t&&!i.captured&&i.flipped)for(let[a,o]of b){let s=n+a,c=r+o;if(s<0||s>=4||c<0||c>=4)continue;let l=e.board[s][c];if(l.captured||l.flipped&&l.owner!==null&&l.owner!==t&&x(i.animal,l.animal))return!0}}return!1}function I(e){return P(e,e.currentPlayer)===0||!F(e,e.currentPlayer)}function L(e){let t=[],n=e.currentPlayer;for(let r=0;r<4;r++)for(let i=0;i<4;i++){let a=e.board[r][i];if(!a.flipped&&!a.captured&&t.push({type:`flip`,row:r,col:i}),a.owner===n&&!a.captured&&a.flipped)for(let[o,s]of b){let c=r+o,l=i+s;if(c<0||c>=4||l<0||l>=4)continue;let u=e.board[c][l];(u.captured||u.flipped&&u.owner!==null&&u.owner!==n&&x(a.animal,u.animal))&&t.push({type:`move`,fromRow:r,fromCol:i,toRow:c,toCol:l})}}return t}function R(e){let t=[],n=e.currentPlayer;for(let r=0;r<4;r++)for(let i=0;i<4;i++){let a=e.board[r][i];if(a.owner===n&&!a.captured&&a.flipped)for(let[o,s]of b){let c=r+o,l=i+s;if(c<0||c>=4||l<0||l>=4)continue;let u=e.board[c][l];(u.captured||u.flipped&&u.owner!==null&&u.owner!==n&&x(a.animal,u.animal))&&t.push({type:`move`,fromRow:r,fromCol:i,toRow:c,toCol:l})}}return t}function z(e,t){let n={board:e.board.map(e=>e.map(e=>({...e}))),currentPlayer:e.currentPlayer};if(t.type===`flip`)return n.board[t.row][t.col].flipped=!0,n.currentPlayer=e.currentPlayer===`a`?`b`:`a`,n;let r=n.board[t.fromRow][t.fromCol],i=n.board[t.toRow][t.toCol];return i.owner!==null&&i.owner!==e.currentPlayer&&i.flipped&&r.animal===i.animal?(n.board[t.fromRow][t.fromCol]={animal:r.animal,owner:null,flipped:!0,captured:!0},n.board[t.toRow][t.toCol]={animal:i.animal,owner:null,flipped:!0,captured:!0}):(n.board[t.toRow][t.toCol]={animal:r.animal,owner:r.owner,flipped:!0,captured:!1},n.board[t.fromRow][t.fromCol]={animal:r.animal,owner:null,flipped:!0,captured:!0}),n.currentPlayer=e.currentPlayer===`a`?`b`:`a`,n}function B(e,t){let n=t=>{if(t.type!==`move`)return 0;let n=e.board[t.toRow][t.toCol];return+(n.owner!==null&&n.owner!==e.currentPlayer)};return t.slice().sort((e,t)=>n(t)-n(e))}function V(e){let t=0,n=0,r=0,i=0,a=[],o=[];for(let s=0;s<4;s++)for(let c=0;c<4;c++){let l=e.board[s][c];if(l.captured||!l.owner)continue;let u=p[l.animal].rank;l.owner===`b`?(t+=u,r++,l.flipped&&a.push({r:s,c,animal:l.animal})):(n+=u,i++,l.flipped&&o.push({r:s,c,animal:l.animal}))}let s=(t-n)*10+(r-i)*50,c=0,l=0;for(let t of a)for(let[n,r]of b){let i=t.r+n,a=t.c+r;if(i<0||i>=4||a<0||a>=4)continue;let o=e.board[i][a];(o.captured||o.owner===`a`&&o.flipped&&!o.captured&&x(t.animal,o.animal))&&c++}for(let t of o)for(let[n,r]of b){let i=t.r+n,a=t.c+r;if(i<0||i>=4||a<0||a>=4)continue;let o=e.board[i][a];(o.captured||o.owner===`b`&&o.flipped&&!o.captured&&x(t.animal,o.animal))&&l++}s+=(c-l)*3;let u=0,d=0;for(let t of a)for(let[n,r]of b){let i=t.r+n,a=t.c+r;if(i<0||i>=4||a<0||a>=4)continue;let o=e.board[i][a];o.owner===`a`&&o.flipped&&!o.captured&&x(o.animal,t.animal)&&(u+=p[o.animal].rank)}for(let t of o)for(let[n,r]of b){let i=t.r+n,a=t.c+r;if(i<0||i>=4||a<0||a>=4)continue;let o=e.board[i][a];o.owner===`b`&&o.flipped&&!o.captured&&x(o.animal,t.animal)&&(d+=p[o.animal].rank)}if(s+=(d-u)*8,I(e)){if(r===0&&i===0)return 0;s+=e.currentPlayer===`a`?1e4:-1e4}return s}function H(e,t,n,r,i){if(t===0||I(e))return V(e);let a=B(e,R(e));if(a.length===0)return V(e);if(i){let i=-1/0;for(let o of a){let a=H(z(e,o),t-1,n,r,!1);if(i=Math.max(i,a),n=Math.max(n,a),r<=n)break}return i}let o=1/0;for(let i of a){let a=H(z(e,i),t-1,n,r,!0);if(o=Math.min(o,a),r=Math.min(r,a),r<=n)break}return o}function U(e,t,n){let r=0,i=1.5,a=Math.abs(t-i)+Math.abs(n-i);r+=(4-a)*2;let o=0;for(let[r,i]of b){let a=t+r,s=n+i;if(a<0||a>=4||s<0||s>=4)continue;let c=e.board[a][s];c.flipped&&!c.captured&&c.owner===`a`&&(o+=p[c.animal].rank)}return r-=o*3,r+=(t*4+n)*.01,r}function ie(e){let t=L(e);if(t.length===0)return null;let n=t.filter(e=>e.type===`move`),r=t.filter(e=>e.type===`flip`),i=null,a=-1/0,o=-1/0;for(let t of B(e,n)){let n=H(z(e,t),3,o,1/0,!1);n>a&&(a=n,i=t),o=Math.max(o,n)}let s=null,c=-1/0;for(let t of r){let n=U(e,t.row,t.col);n>c&&(c=n,s=t)}return i!==null&&(a>=c||s===null)&&i!==null?i:s}var W=[`#e67e22`,`#f39c12`,`#e74c3c`,`#3498db`,`#4a6741`],G=32;function K(){return typeof window.matchMedia==`function`&&window.matchMedia(`(prefers-reduced-motion: reduce)`).matches}function q(){if(K())return[];let e=[];for(let t=0;t<G;t++)e.push({x:Number((Math.random()*100).toFixed(1)),delay:Number((Math.random()*.6).toFixed(2)),dur:Number((1.6+Math.random()*1.4).toFixed(2)),rot:Math.round(360+Math.random()*540),clr:W[t%W.length]});return e}function J(e,t,n){return{board:e,currentPlayer:t,phase:`play`,selected:null,openingTurn:!0,aiThinking:!1,stats:n,result:null,headerTip:null,hintOverride:null,flipAnimatingIds:[],dealing:!1,moveAnim:null,bumpA:!1,bumpAToken:0,bumpB:!1,bumpBToken:0,restartArmed:!1,confettiPieces:[]}}function ae(e){let t=N(r(k));if(t.game&&M(t.game))return{ui:{...J(t.game.board,t.game.currentPlayer,t.stats),openingTurn:!1,dealing:!1},save:t,emptyIdCounter:1e3};let n=D(e);return{ui:{...J(n.board,n.currentPlayer,t.stats),dealing:!0},save:{...t,game:null},emptyIdCounter:0}}function Y(e=Math.random){let[n]=(0,d.useState)(()=>ae(e)),[r,i]=(0,d.useState)(n.ui),a=(0,d.useRef)(r);a.current=r;let o=(0,d.useRef)(n.save),s=(0,d.useRef)(n.emptyIdCounter),c=(0,d.useRef)(!1),l=(0,d.useRef)(0),u=(0,d.useRef)(0),f=(0,d.useRef)({a:null,b:null}),m=(0,d.useRef)(null),b=(0,d.useRef)(null),x=(0,d.useRef)(null),C=(0,d.useRef)(null),w=(0,d.useRef)(null),T=(0,d.useRef)({a:null,b:null}),E=(0,d.useRef)(new Map),A=e=>{a.current=e,i(e)},M=e=>(e!==null&&clearTimeout(e),null),N=()=>{m.current=M(m.current),b.current=M(b.current),x.current=M(x.current),C.current=M(C.current),w.current=M(w.current),T.current.a=M(T.current.a),T.current.b=M(T.current.b);for(let e of E.current.values())clearTimeout(e);E.current=new Map};(0,d.useEffect)(()=>()=>{N()},[]);let P=(e,n)=>{let r=j({board:e,currentPlayer:n,phase:`play`});o.current={...o.current,game:r},t(k,o.current)},F=e=>{let n={...o.current.stats};return e===`a`?n.wins++:e===`b`?n.losses++:n.draws++,o.current={...o.current,stats:n,game:null},t(k,o.current),n},I=e=>{x.current=M(x.current),A({...a.current,hintOverride:e}),x.current=setTimeout(()=>{x.current=null,A({...a.current,hintOverride:null})},y)},L=()=>{x.current=M(x.current),a.current.hintOverride!==null&&A({...a.current,hintOverride:null})},R=e=>{C.current=M(C.current),u.current++,A({...a.current,headerTip:{message:e,token:u.current}}),C.current=setTimeout(()=>{C.current=null,A({...a.current,headerTip:null})},v)},z=()=>{C.current=M(C.current),a.current.headerTip!==null&&A({...a.current,headerTip:null})},B=e=>{let t=E.current.get(e);t&&clearTimeout(t);let n=setTimeout(()=>{E.current.delete(e);let t=a.current;t.flipAnimatingIds.includes(e)&&A({...t,flipAnimatingIds:t.flipAnimatingIds.filter(t=>t!==e)})},880);E.current.set(e,n)},V=()=>{for(let e of E.current.values())clearTimeout(e);E.current=new Map},H=(e,t)=>{let n=a.current;c.current=!1,b.current=M(b.current);let r=F(e);A({...n,phase:`end`,aiThinking:!1,isAnimatingMove_placeholder:void 0,selected:null,moveAnim:null,flipAnimatingIds:[],headerTip:null,hintOverride:null,restartArmed:!1,stats:r,result:{winner:e,reason:t},confettiPieces:e===`a`?q():[]})},U=(e,t)=>{let n=O(e,t);return n?(H(n.winner,n.reason),!0):!1},W=()=>{A({...a.current,aiThinking:!0});let e=l.current;m.current=setTimeout(()=>{m.current=null,l.current===e&&Z()},h)},G=()=>{let e=a.current,t=e.currentPlayer===`a`?`b`:`a`;A({...e,currentPlayer:t,selected:null,openingTurn:!1}),P(e.board,t),t===`b`&&a.current.phase===`play`&&W()},K=(e,t)=>{let n=a.current,r=n.board[e][t];if(r.flipped)return;let i=te(n.board,e,t);A({...n,board:i,selected:null,flipAnimatingIds:[...n.flipAnimatingIds,r.id]}),B(r.id),U(i,n.currentPlayer)||(R(`${n.currentPlayer===`a`?`你`:`电脑`}翻开了${p[r.animal].name}`),G())},Y=(e,t,n,r)=>{let i=a.current,o=i.currentPlayer,l=i.board[e][t],u=i.board[n][r],d=ne(i.board,o,e,t,n,r,(e,t)=>ee(e,t,++s.current));c.current=!0;let f=(i.moveAnim?.token??0)+1;if(A({...i,board:d.board,selected:null,moveAnim:{fromRow:e,fromCol:t,toRow:n,toCol:r,capture:d.isCapture,cancelOut:d.isCancelOut,token:f}}),b.current=M(b.current),b.current=setTimeout(()=>{b.current=null,c.current=!1;let e=a.current;e.moveAnim!==null&&e.moveAnim.token===f&&A({...e,moveAnim:null})},450),U(d.board,o))return;let m=o===`a`?`你`:`电脑`,h=p[l.animal].name,g=d.isCancelOut&&u.owner!==null?`${m}和${u.owner===`a`?`你`:`电脑`}的${h}抵消了`:d.isCapture?`${m}用${h}吃子`:`${m}移动${h}`;R(g),G()},X=(e,t)=>{let n=a.current;if(n.phase===`end`||n.currentPlayer===`b`||n.aiThinking||c.current)return;let r=n.board[e][t];if(!r.flipped&&!r.captured){K(e,t);return}let i=n.selected;if(i&&i.row===e&&i.col===t){A({...n,selected:null}),I(`已取消选择`);return}if(r.owner===n.currentPlayer&&r.flipped&&!r.captured){let r=i!==null&&(i.row!==e||i.col!==t);A({...n,selected:{row:e,col:t}}),I(r?`已切换选择，点相邻高亮格移动或吃子`:`请选择相邻可吃的牌或空格`);return}if(!i){I(`请先选择你的棋子`);return}let{isValidMoveTarget:o,isCancelOutTarget:s}=oe;o(n.board,n.currentPlayer,i,e,t)?Y(i.row,i.col,e,t):I(`无法移动到该位置，可点其他高亮格或再点当前棋子取消`)},Z=()=>{let e=a.current;if(e.phase!==`play`||e.currentPlayer!==`b`)return;let t=ie(re(e.board,`b`));t===null?H(`a`,`电脑无可用操作`):(A({...a.current,aiThinking:!1}),t.type===`move`?Y(t.fromRow,t.fromCol,t.toRow,t.toCol):K(t.row,t.col))},Q=()=>{w.current=M(w.current),a.current.restartArmed&&A({...a.current,restartArmed:!1})},$=()=>{l.current++,N(),c.current=!1,s.current=0,f.current={a:null,b:null};let t=D(e);A({...J(t.board,t.currentPlayer,o.current.stats),dealing:!0}),P(t.board,t.currentPlayer),t.currentPlayer===`b`&&W()};return(0,d.useEffect)(()=>{if(!r.dealing)return;let e=setTimeout(()=>{A({...a.current,dealing:!1})},_);return()=>clearTimeout(e)},[r.dealing]),(0,d.useEffect)(()=>{r.phase===`play`&&r.currentPlayer===`b`&&W()},[]),(0,d.useEffect)(()=>()=>{L(),z(),V()},[]),(0,d.useEffect)(()=>{let e=S(r.board,`a`),t=S(r.board,`b`),n=f.current;n.a!==null&&n.a!==e&&(T.current.a=M(T.current.a),A({...a.current,bumpA:!0,bumpAToken:a.current.bumpAToken+1}),T.current.a=setTimeout(()=>{T.current.a=null,A({...a.current,bumpA:!1})},450)),n.b!==null&&n.b!==t&&(T.current.b=M(T.current.b),A({...a.current,bumpB:!0,bumpBToken:a.current.bumpBToken+1}),T.current.b=setTimeout(()=>{T.current.b=null,A({...a.current,bumpB:!1})},450)),f.current={a:e,b:t}},[r.board]),{state:r,boardSize:4,onCardClick:X,handleRestartClick:()=>{let e=a.current;e.phase===`end`?$():e.restartArmed?(Q(),$()):(w.current=M(w.current),A({...e,restartArmed:!0}),I(`再点一次↻以重新开始`),w.current=setTimeout(()=>{w.current=null,A({...a.current,restartArmed:!1})},g))},playAgain:()=>{$()}}}var oe={isValidMoveTarget:w,isCancelOutTarget:T},X=e(),Z={src:f,columns:8},Q={elephant:0,lion:1,tiger:2,leopard:3,wolf:4,dog:5,cat:6,rat:7},$=`
/* 调色板与页面底色：静态线 :root 变量收拢到本页根节点，不污染全局 */
.af-page {
  --bg: #f5f0e8;
  --card-bg: #fff;
  --card-back: #4a6741;
  --card-back-pattern: #3d5636;
  --text: #2c2c2c;
  --text-light: #666;
  --accent: #e67e22;
  --accent-light: #f39c12;
  --player-a: #e74c3c;
  --player-a-soft: #fce4e4;
  --player-a-tint: #fff5f5;
  --player-a-strong: #b53a2f;
  --player-b: #3498db;
  --player-b-soft: #dceafc;
  --player-b-tint: #f0f7ff;
  --player-b-strong: #1f6fa8;
  --border: #ddd;
  --shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  --radius: 12px;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  color: var(--text);
  background-color: var(--bg);
  /* 三团柔和的光晕（阵营红/蓝 + 丛林绿），给纯色底加一点氛围 */
  background-image:
    radial-gradient(circle at 15% 10%, rgba(231, 76, 60, 0.08), transparent 42%),
    radial-gradient(circle at 88% 18%, rgba(52, 152, 219, 0.08), transparent 40%),
    radial-gradient(circle at 50% 96%, rgba(74, 103, 65, 0.12), transparent 46%);
  background-attachment: fixed;
}

/* Eyebrow 小标：静态线 .eyebrow */
.af-eyebrow {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-light);
  margin-bottom: 2px;
}

/* 页头标题渐变字：静态线 .game-header h1 */
.af-title {
  font-size: 1.5rem;
  font-weight: 700;
  background: linear-gradient(120deg, var(--card-back) 0%, var(--accent) 70%, var(--accent-light) 100%);
  -webkit-background-clip: text;
  background-clip: text;
  -webkit-text-fill-color: transparent;
}

/* 重开按钮：静态线 .restart-btn；armed 为二次确认布防态 */
.af-restart-btn {
  width: 44px;
  height: 44px;
  border: none;
  background: var(--card-bg);
  border-radius: 50%;
  font-size: 1.5rem;
  cursor: pointer;
  box-shadow: var(--shadow);
  transition: transform 0.15s;
}
.af-restart-btn:active {
  transform: scale(0.92);
}
.af-restart-btn.af-armed {
  background: var(--accent);
  color: #fff;
  animation: afRestartPulse 1s ease-in-out infinite;
}
@keyframes gameTipFadeIn {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes afRestartPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(230, 126, 34, 0.45); }
  50% { box-shadow: 0 0 0 6px rgba(230, 126, 34, 0); }
}

/* 页头动作提示气泡：静态线 .header-tip；挂载即播放入场动画（token 变化重挂重放） */
.af-header-tip {
  position: absolute;
  left: 50%;
  top: calc(100% + 8px);
  z-index: 10;
  max-width: min(260px, calc(100vw - 96px));
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--text);
  color: #fff;
  box-shadow: 0 8px 18px rgba(44, 44, 44, 0.18);
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
  transform: translate(-50%, -6px);
  opacity: 0;
  animation: afHeaderTipPop 1.25s ease both;
}
@keyframes afHeaderTipPop {
  0% {
    opacity: 0;
    transform: translate(-50%, -6px) scale(0.96);
  }
  15%, 78% {
    opacity: 1;
    transform: translate(-50%, 0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -4px) scale(0.98);
  }
}

/* 玩家卡片：静态线 .player-card / .active / .player-a.active / .player-b.active */
.af-player-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px;
  border-radius: var(--radius);
  background: var(--card-bg);
  box-shadow: var(--shadow);
  transition: all 0.2s;
}
.af-player-card.af-active {
  box-shadow: 0 0 0 3px var(--accent), var(--shadow);
}
.af-player-card.af-player-a.af-active {
  box-shadow: 0 0 0 3px var(--player-a), var(--shadow);
}
.af-player-card.af-player-b.af-active {
  box-shadow: 0 0 0 3px var(--player-b), var(--shadow);
}
.af-player-label {
  font-size: 0.8rem;
  color: var(--text-light);
}
.af-player-pieces {
  font-size: 1.5rem;
  font-weight: 700;
}
/* 棋子数变化时跳动提醒（token 重挂重放） */
.af-player-pieces.af-bump {
  animation: afCountBump 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes afCountBump {
  35% {
    transform: scale(1.45);
    color: var(--accent);
  }
}

/* 回合指示器：静态线 .turn-indicator；电脑回合切蓝色阵营色 */
.af-turn-indicator {
  padding: 6px 14px;
  background: var(--accent);
  color: #fff;
  border-radius: 20px;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background-color 0.3s ease;
}
.af-turn-indicator.af-turn-b {
  background: var(--player-b);
}
.af-thinking-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.af-thinking-dots .dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fff;
  opacity: 0.4;
  animation: afThinkingBounce 1s ease-in-out infinite;
}
.af-thinking-dots .dot:nth-child(2) { animation-delay: 0.15s; }
.af-thinking-dots .dot:nth-child(3) { animation-delay: 0.3s; }
@keyframes afThinkingBounce {
  0%, 80%, 100% { opacity: 0.4; transform: scale(0.8); }
  40% { opacity: 1; transform: scale(1.1); }
}

/* 棋盘：静态线 .game-board */
.af-board {
  display: grid;
  gap: 8px;
  width: 100%;
  max-width: 360px;
  aspect-ratio: 1;
  padding: 10px;
  border-radius: 18px;
  background: linear-gradient(155deg, #efe5d3 0%, #e5d7bf 100%);
  box-shadow:
    inset 0 2px 6px rgba(0, 0, 0, 0.08),
    inset 0 -1px 0 rgba(255, 255, 255, 0.6),
    0 12px 28px rgba(74, 103, 65, 0.14);
}
/* 开局发牌：整盘牌从下方逐张浮入，延迟由 --cell-index 逐格递增 */
.af-board.af-dealing .af-card {
  animation: afDealIn 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) backwards;
  animation-delay: calc(var(--cell-index, 0) * 40ms);
}
@keyframes afDealIn {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.86);
  }
}

/* 卡片：静态线 .card；按钮占位 + 内层 3D 翻转 */
.af-card {
  position: relative;
  aspect-ratio: 1;
  perspective: 600px;
  cursor: pointer;
  border-radius: var(--radius);
  touch-action: manipulation;
  border: none;
  padding: 0;
  background: transparent;
  font: inherit;
}
/* 按钮内容模型只允许短语内容，内层用 span 并补 display:block（静态线为 div） */
.af-card-inner {
  display: block;
  position: relative;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
}
/* 翻牌动效：动画在选择器命中时必然播放（与静态线同款 keyframes 思路），
   效果：抬起放大 → 翻转 → 落回 */
.af-card.af-flip-animating .af-card-inner {
  animation: afFlipReveal 0.62s cubic-bezier(0.32, 0.72, 0.24, 1) both;
}
/* 终态兜底：reduced-motion 关闭动画后也要停在正面 */
.af-card.af-flip-animating.af-flipped .af-card-inner {
  transform: rotateY(180deg);
}
@keyframes afFlipReveal {
  0%   { transform: rotateY(0deg) scale(1); }
  45%  { transform: rotateY(96deg) scale(1.14); }
  100% { transform: rotateY(180deg) scale(1); }
}
/* 翻开后的高光从左向右扫过新亮出的正面 */
.af-card.af-flip-animating .af-card-front::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(115deg, transparent 30%, rgba(255, 255, 255, 0.65) 50%, transparent 70%);
  transform: translateX(-130%);
  animation: afRevealShine 0.5s ease-out 0.34s forwards;
  pointer-events: none;
}
@keyframes afRevealShine {
  to { transform: translateX(130%); }
}
/* 按归属阵营扩散一圈光环：用 ::before 避免与可吃/同归角标的 ::after 冲突 */
.af-card.af-flip-animating::before {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: var(--radius);
  pointer-events: none;
  z-index: 2;
  opacity: 0;
  animation: afRevealRing 0.5s ease-out 0.32s;
}
.af-card.af-flip-animating.af-player-a::before {
  box-shadow: 0 0 0 3px var(--player-a), 0 0 22px rgba(231, 76, 60, 0.5);
}
.af-card.af-flip-animating.af-player-b::before {
  box-shadow: 0 0 0 3px var(--player-b), 0 0 22px rgba(52, 152, 219, 0.5);
}
@keyframes afRevealRing {
  0% { opacity: 0; transform: scale(0.92); }
  35% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.1); }
}
/* 翻牌动画播完后：藏背面、正面回到 0 度 */
.af-card.af-flipped:not(.af-flip-animating) .af-card-back {
  display: none;
}
.af-card.af-flipped:not(.af-flip-animating) .af-card-front {
  transform: none;
}
.af-card-face {
  position: absolute;
  width: 100%;
  height: 100%;
  backface-visibility: hidden;
  border-radius: var(--radius);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 2rem;
  font-weight: 700;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.af-card-back {
  background: var(--card-back);
  background-image:
    repeating-linear-gradient(45deg, transparent, transparent 8px, var(--card-back-pattern) 8px, var(--card-back-pattern) 10px),
    repeating-linear-gradient(-45deg, transparent, transparent 8px, var(--card-back-pattern) 8px, var(--card-back-pattern) 10px);
  color: #fff;
  /* 浮雕感：顶部亮边 + 底部暗边 */
  box-shadow:
    var(--shadow),
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    inset 0 -3px 6px rgba(0, 0, 0, 0.22);
}
/* 桌面端：可翻的背面牌悬停时轻轻抬起 */
@media (hover: hover) and (pointer: fine) {
  .af-card:not(:disabled):not(.af-flipped):not(.af-captured):hover .af-card-inner {
    transform: translateY(-3px);
    transition: transform 0.15s ease-out;
  }
}
.af-card-back::after {
  content: '?';
  font-size: 1.8rem;
  font-weight: 700;
  opacity: 0.6;
}
.af-card-front {
  transform: rotateY(180deg);
  background: var(--card-bg);
  flex-direction: column;
  gap: 2px;
  border: 2px solid transparent;
}
.af-card-front .af-animal-icon {
  width: min(60%, calc(100% - 32px));
  margin-top: 14px;
  aspect-ratio: 1;
  font-size: 1.7rem;
  line-height: 1;
}
.af-card-front .af-animal-name {
  font-size: 0.75rem;
  line-height: 1;
  color: var(--text);
}
.af-owner-badge {
  position: absolute;
  top: 2px;
  left: 3px;
  min-width: 22px;
  padding: 1px 4px;
  border-radius: 999px;
  color: #fff;
  font-size: 0.58rem;
  font-weight: 800;
  line-height: 1.2;
}
.af-empty-label {
  color: var(--text-light);
  font-size: 0.75rem;
  font-weight: 700;
}
/* 选中态：描边 + 呼吸 */
.af-card.af-selected .af-card-front {
  box-shadow: 0 0 0 4px var(--accent), 0 10px 20px rgba(230, 126, 34, 0.25);
  transform: translateY(-3px);
  animation: afSelectedPulse 1.6s ease-in-out infinite;
}
/* 选中呼吸：只动 box-shadow，不覆盖 translateY */
@keyframes afSelectedPulse {
  0%, 100% { box-shadow: 0 0 0 4px var(--accent), 0 10px 20px rgba(230, 126, 34, 0.25); }
  50% { box-shadow: 0 0 0 5px var(--accent), 0 12px 26px rgba(230, 126, 34, 0.5); }
}
.af-card.af-flip-animating.af-selected .af-card-front {
  transform: rotateY(180deg) translateY(-3px);
}
/* 阵营配色正面 */
.af-card.af-player-a .af-card-front {
  background: linear-gradient(145deg, var(--player-a-tint) 0%, var(--player-a-soft) 100%);
  border-color: var(--player-a);
}
.af-card.af-player-a .af-owner-badge {
  background: var(--player-a-strong);
}
.af-card.af-player-b .af-card-front {
  background: linear-gradient(145deg, var(--player-b-tint) 0%, var(--player-b-soft) 100%);
  border-color: var(--player-b);
}
.af-card.af-player-b .af-owner-badge {
  background: var(--player-b-strong);
}
/* 空格纹理 */
.af-card.af-captured .af-card-front {
  background: repeating-linear-gradient(135deg, #f4f4f4 0, #f4f4f4 8px, #e8e8e8 8px, #e8e8e8 16px);
  border: 2px dashed var(--border);
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.03);
}
.af-card.af-flip-animating.af-captured .af-card-inner {
  transform: rotateY(180deg);
}
/* 走子滑入（FLIP）：起始位移由页面在布局提交后以内联样式定格，再过渡回 0 */
.af-card.af-move-entering .af-card-front {
  transition: transform 0.26s cubic-bezier(0.22, 0.61, 0.36, 1);
}
/* 吃子光环 */
.af-card.af-capture-flash::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: var(--radius);
  border: 3px solid var(--player-a-strong);
  box-shadow: 0 0 14px rgba(181, 58, 47, 0.5);
  pointer-events: none;
  z-index: 3;
  animation: afCaptureFlash 0.4s ease-out forwards;
}
@keyframes afCaptureFlash {
  0% { opacity: 1; transform: scale(1.05); }
  100% { opacity: 0; transform: scale(0.92); }
}
/* 吃子落定后的冲击缩放：前 55% 保持不动，等滑入(0.26s)结束再弹一下 */
.af-card.af-capture-flash .af-card-inner {
  animation: afCaptureImpact 0.46s ease-out;
}
@keyframes afCaptureImpact {
  0%, 55% { transform: scale(1); }
  72% { transform: scale(1.1); }
  88% { transform: scale(0.97); }
  100% { transform: scale(1); }
}
/* 吃子粒子迸发：八颗橙色碎粒从格子中心向外扩散 */
.af-card.af-capture-flash::after {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 4;
  pointer-events: none;
  background-image:
    radial-gradient(circle, var(--accent-light) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--accent-light) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--accent) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent-light) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--accent) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--accent-light) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--accent) 0 2.5px, transparent 3px);
  background-repeat: no-repeat;
  background-size: 10px 10px;
  background-position: 8% 12%, 50% 2%, 92% 14%, 96% 52%, 88% 90%, 50% 97%, 10% 88%, 3% 50%;
  opacity: 0;
  animation: afParticleBurst 0.42s ease-out 0.24s forwards;
}
@keyframes afParticleBurst {
  0% { opacity: 1; transform: scale(0.25); }
  70% { opacity: 1; }
  100% { opacity: 0; transform: scale(1.4); }
}
/* 同归于尽：闪光 + 抖动 + 两格各自迸出红色碎粒（与吃子的橙色区分） */
.af-card.af-cancel-out-flash .af-card-front {
  animation: afCancelOutFlash 0.3s ease-out;
}
.af-card.af-cancel-out-flash .af-card-inner {
  animation: afCancelOutShake 0.3s ease-out;
}
@keyframes afCancelOutFlash {
  0% { box-shadow: 0 0 0 3px var(--player-a-strong), 0 0 18px rgba(181, 58, 47, 0.6); }
  100% { box-shadow: none; }
}
@keyframes afCancelOutShake {
  0%, 100% { transform: none; }
  25% { transform: scale(0.94) rotate(-2deg); }
  75% { transform: scale(0.94) rotate(2deg); }
}
.af-card.af-cancel-out-flash::after {
  content: '';
  position: absolute;
  inset: -6px;
  z-index: 4;
  pointer-events: none;
  background-image:
    radial-gradient(circle, var(--player-a-strong) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--player-a) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--player-a-strong) 0 2.5px, transparent 3px),
    radial-gradient(circle, var(--player-a) 0 3px, transparent 3.5px),
    radial-gradient(circle, var(--player-a-strong) 0 2px, transparent 2.5px),
    radial-gradient(circle, var(--player-a) 0 2px, transparent 2.5px);
  background-repeat: no-repeat;
  background-size: 10px 10px;
  background-position: 10% 10%, 50% 2%, 90% 12%, 92% 88%, 50% 96%, 8% 90%;
  opacity: 0;
  animation: afParticleBurst 0.4s ease-out 0.05s forwards;
}
/* 可吃 / 可走高亮：橙色呼吸 + 角标 */
.af-card.af-valid-move {
  box-shadow: 0 0 0 3px var(--accent-light), 0 8px 18px rgba(243, 156, 18, 0.25);
  animation: afValidPulse 1.3s ease-in-out infinite;
}
@keyframes afValidPulse {
  0%, 100% { box-shadow: 0 0 0 3px var(--accent-light), 0 8px 18px rgba(243, 156, 18, 0.25); }
  50% { box-shadow: 0 0 0 4px var(--accent-light), 0 8px 24px rgba(243, 156, 18, 0.55); }
}
.af-card.af-valid-move::after {
  content: '可吃';
  position: absolute;
  right: 5px;
  bottom: 5px;
  z-index: 2;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--accent-light);
  color: #fff;
  font-size: 0.56rem;
  font-weight: 800;
}
.af-card.af-valid-move.af-captured::after {
  content: '可走';
}
/* 同级敌子：红色警示同归于尽 */
.af-card.af-valid-cancel {
  box-shadow: 0 0 0 3px var(--player-a-strong), 0 8px 18px rgba(181, 58, 47, 0.3);
  animation: afCancelPulse 1.3s ease-in-out infinite;
}
@keyframes afCancelPulse {
  0%, 100% { box-shadow: 0 0 0 3px var(--player-a-strong), 0 8px 18px rgba(181, 58, 47, 0.3); }
  50% { box-shadow: 0 0 0 4px var(--player-a-strong), 0 8px 24px rgba(181, 58, 47, 0.6); }
}
/* 目标角标（可吃/可走/同归）弹入 */
.af-card.af-valid-move::after,
.af-card.af-valid-cancel::after {
  animation-name: afBadgePop;
  animation-duration: 0.25s;
  animation-timing-function: cubic-bezier(0.34, 1.56, 0.64, 1);
  animation-fill-mode: backwards;
}
@keyframes afBadgePop {
  from {
    transform: scale(0.4);
    opacity: 0;
  }
}
.af-card.af-valid-cancel::after {
  content: '同归';
  position: absolute;
  right: 5px;
  bottom: 5px;
  z-index: 2;
  padding: 2px 5px;
  border-radius: 999px;
  background: var(--player-a-strong);
  color: #fff;
  font-size: 0.56rem;
  font-weight: 800;
}
/* 你的回合可操作项轻微提饱和 */
.af-card.af-actionable:not(.af-selected):not(.af-valid-move):not(.af-valid-cancel) .af-card-inner {
  filter: saturate(1.05);
}
.af-card:disabled {
  cursor: default;
}
.af-card:focus-visible {
  outline: 3px solid var(--accent-light);
  outline-offset: 3px;
}
/* 按下反馈：静态线 .pressing 由 touchstart 驱动，React 线用 :active 等价映射 */
.af-card:active .af-card-inner {
  transform: scale(0.92);
  transition: transform 0.1s ease-out;
}
.af-card.af-flipped:active .af-card-inner {
  transform: rotateY(180deg) scale(0.92);
}

/* 底部提示与战绩行：静态线 .hint-text / .record-line */
.af-hint-text {
  text-align: center;
  font-size: 0.8rem;
  color: var(--text-light);
  padding-bottom: env(safe-area-inset-bottom, 0);
}
.af-record-line {
  text-align: center;
  font-size: 0.75rem;
  color: var(--text-light);
  opacity: 0.85;
  margin-top: 4px;
  padding-bottom: env(safe-area-inset-bottom, 0);
}

/* 结算弹窗：静态线 .modal / .modal-card；入场背景淡入 + 卡片带回弹上浮 */
.af-modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 20px;
  animation: afModalFade 0.25s ease-out;
}
@keyframes afModalFade {
  from { opacity: 0; }
}
@keyframes afModalPop {
  from {
    opacity: 0;
    transform: translateY(26px) scale(0.9);
  }
}
.af-modal-card {
  background: var(--card-bg);
  border-radius: 16px;
  padding: 32px 24px;
  text-align: center;
  max-width: 340px;
  width: 100%;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
  animation: afModalPop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.af-modal-card h2 {
  font-size: 1.4rem;
  font-weight: 700;
  margin-bottom: 8px;
}
/* 结果主题色：胜=橙、负=蓝、平=灰 */
.af-modal-card.af-result-win h2 { color: var(--accent); }
.af-modal-card.af-result-lose h2 { color: var(--player-b-strong); }
.af-modal-card.af-result-draw h2 { color: var(--text-light); }
.af-result-desc {
  font-size: 0.95rem;
  color: var(--text-light);
  margin-bottom: 20px;
}
.af-result-grid {
  display: flex;
  justify-content: center;
  gap: 32px;
  margin-bottom: 24px;
}
.af-result-grid > div {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.af-result-grid .label {
  font-size: 0.8rem;
  color: var(--text-light);
}
.af-result-grid strong {
  font-size: 1.8rem;
}
.af-primary-btn {
  width: 100%;
  padding: 14px;
  border: none;
  background: var(--accent);
  color: #fff;
  border-radius: var(--radius);
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}
.af-primary-btn:active {
  transform: scale(0.97);
}
/* 胜利彩带：彩纸片参数由 hook 生成，这里只负责飘落动画 */
.af-confetti {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.af-confetti span {
  position: absolute;
  top: -16px;
  left: var(--x, 50%);
  width: 8px;
  height: 14px;
  border-radius: 2px;
  background: var(--clr, var(--accent));
  opacity: 0;
  animation: afConfettiFall var(--dur, 2s) ease-in var(--delay, 0s) forwards;
}
@keyframes afConfettiFall {
  0% { opacity: 1; transform: translateY(0) rotate(0deg); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translateY(110vh) rotate(var(--rot, 540deg)); }
}

/* 桌面端棋盘放宽：静态线 min-width 768px */
@media (min-width: 768px) {
  .af-board {
    max-width: 400px;
  }
}
/* 横屏矮窗：静态线同款布局切换 */
@media (orientation: landscape) and (max-height: 500px) {
  .af-shell {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: flex-start;
  }
  .af-header,
  .af-player-info {
    width: 100%;
  }
  .af-board-section {
    flex: none;
    width: 50%;
  }
  .af-hint-text {
    width: 50%;
    align-self: center;
  }
}
/* 减少动态效果偏好：与静态线逐一对应，关闭装饰动画、保留功能状态 */
@media (prefers-reduced-motion: reduce) {
  .af-restart-btn.af-armed { animation: none; }
  .af-header-tip { animation-duration: 1ms; }
  .af-thinking-dots .dot { animation: none; opacity: 0.7; }
  .af-card.af-flip-animating .af-card-inner { animation: none; }
  .af-card.af-flip-animating .af-card-front::after,
  .af-card.af-flip-animating::before { animation: none; content: none; }
  .af-card.af-move-entering .af-card-front { transition: none; }
  .af-card.af-capture-flash::before { animation: none; opacity: 0; }
  .af-card.af-cancel-out-flash .af-card-front,
  .af-card.af-cancel-out-flash .af-card-inner { animation: none; }
  .af-board.af-dealing .af-card,
  .af-card.af-selected .af-card-front,
  .af-card.af-valid-move,
  .af-card.af-valid-cancel,
  .af-card.af-valid-move::after,
  .af-card.af-valid-cancel::after,
  .af-card.af-capture-flash .af-card-inner,
  .af-card.af-capture-flash::after,
  .af-card.af-cancel-out-flash::after,
  .af-modal,
  .af-modal .af-modal-card,
  .af-player-pieces.af-bump { animation: none; }
  .af-card.af-capture-flash::after,
  .af-card.af-cancel-out-flash::after { content: none; }
  .af-confetti { display: none; }
}
`;function se(e,t,n,r,i){return n===null||!w(e,t,n,r,i)?`none`:T(e,t,n,r,i)?`cancel`:`move`}function ce(e,t,n){let r=`${t+1}行${n+1}列`;return e.captured?`${r}，空格`:e.flipped?`${r}，${e.owner===`a`?`你的`:`电脑的`}${p[e.animal].name}`:`${r}，未翻开的牌`}function le({card:e,row:t,col:n,cellIndex:r,flipAnimating:a,selected:o,valid:c,actionable:l,disabled:u,moveClass:d,onCardClick:f}){let m=e.flipped||e.captured,h=e.flipped&&e.owner!==null?e.owner===`a`?`你`:`电脑`:``;return(0,X.jsx)(`button`,{type:`button`,"data-cell":`${t}-${n}`,style:{"--cell-index":r},disabled:u,onClick:()=>f(t,n),"aria-label":ce(e,t,n),className:i(`af-card`,m&&`af-flipped`,e.captured&&`af-captured`,a&&`af-flip-animating`,m&&e.owner===`a`&&`af-player-a`,m&&e.owner===`b`&&`af-player-b`,l&&`af-actionable`,o&&`af-selected`,c===`move`&&`af-valid-move`,c===`cancel`&&`af-valid-cancel`,d!==``&&d),children:(0,X.jsxs)(`span`,{className:`af-card-inner`,"aria-hidden":!0,children:[(0,X.jsx)(`span`,{className:`af-card-face af-card-back`}),(0,X.jsxs)(`span`,{className:`af-card-face af-card-front`,children:[h!==``&&(0,X.jsx)(`span`,{className:`af-owner-badge`,children:h}),e.captured?(0,X.jsx)(`span`,{className:`af-empty-label`,children:`空`}):(0,X.jsxs)(X.Fragment,{children:[(0,X.jsx)(s,{sheet:Z,index:Q[e.animal],className:`af-animal-icon`,fallback:p[e.animal].icon}),(0,X.jsx)(`span`,{className:`af-animal-name`,children:p[e.animal].name})]})]})]})})}function ue(){let{state:e,boardSize:t,onCardClick:n,handleRestartClick:r,playAgain:a}=Y(),s=(0,d.useRef)(null),f=e.moveAnim,p=l(`animal-flip-chess`);(0,d.useLayoutEffect)(()=>{if(!f||f.cancelOut)return;let e=s.current;if(!e)return;let t=e.querySelector(`[data-cell="${f.toRow}-${f.toCol}"]`);if(!t)return;let n=t.querySelector(`.af-card-front`);if(!n)return;let r=e.querySelector(`[data-cell="${f.fromRow}-${f.fromCol}"]`),i=t.getBoundingClientRect(),a=r===null?i:r.getBoundingClientRect(),o=a.left+a.width/2-(i.left+i.width/2),c=a.top+a.height/2-(i.top+i.height/2);n.style.transition=`none`,n.style.transform=`translate(${o}px, ${c}px)`,t.offsetWidth,n.style.transition=``,n.style.transform=``},[f?.token]);let m=S(e.board,`a`),h=S(e.board,`b`),g=e.phase===`end`?`游戏结束`:e.aiThinking?e.openingTurn?`电脑先手`:`电脑思考中`:e.currentPlayer===`a`?e.openingTurn?`你先手`:`你的回合`:`电脑回合`,_=e.hintOverride===null?e.phase===`end`?`本局结束，可以重新开始。`:e.aiThinking||e.currentPlayer===`b`?e.openingTurn?`电脑先手：正在思考第一步。`:`电脑回合：正在思考下一步。`:e.selected===null?e.openingTurn?`你先手：点背面牌翻开，或选择你的棋子移动吃子。`:`轮到你：点背面牌翻开，或选择你的棋子移动吃子。`:`轮到你：点相邻高亮格移动或吃子。`:e.hintOverride,v=e.phase===`play`&&e.currentPlayer===`a`&&!e.aiThinking,y=e.phase===`end`||e.currentPlayer===`b`||e.aiThinking;return(0,X.jsxs)(o,{title:`动物翻翻棋 - 游戏平台`,children:[(0,X.jsx)(`style`,{children:$}),(0,X.jsxs)(`main`,{className:`af-page min-h-[100dvh] overflow-x-hidden [-webkit-tap-highlight-color:transparent]`,children:[(0,X.jsxs)(`div`,{className:`af-shell mx-auto flex min-h-[100dvh] w-full max-w-[428px] flex-col gap-4 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] max-[680px]:pt-[calc(max(16px,env(safe-area-inset-top))+44px)] md:max-w-[480px]`,children:[(0,X.jsxs)(`header`,{className:`af-header relative flex items-center justify-between`,children:[(0,X.jsxs)(`div`,{children:[(0,X.jsx)(`p`,{className:`af-eyebrow`,children:`Animal Chess`}),(0,X.jsx)(`h1`,{className:`af-title`,children:`动物翻翻棋`})]}),e.headerTip!==null&&(0,X.jsx)(`div`,{className:`af-header-tip`,role:`status`,"aria-live":`polite`,children:e.headerTip.message},e.headerTip.token),(0,X.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,X.jsx)(`button`,{type:`button`,onClick:r,"aria-label":`重新开始`,className:i(`af-restart-btn`,e.restartArmed&&`af-armed`),children:`↻`}),(0,X.jsx)(`button`,{type:`button`,"aria-label":`查看玩法说明`,"aria-expanded":p.tipVisible,className:c,onClick:p.showTip,children:`?`})]})]}),p.tipVisible&&(0,X.jsx)(u,{text:`点暗棋把它翻开，棋子走相邻格吃对方；大吃小、老鼠吃大象、同级同归于尽，吃光对方就赢。`,onDismiss:p.dismissTip}),(0,X.jsxs)(`section`,{className:`af-player-info flex items-center justify-between gap-3`,"aria-label":`玩家信息`,children:[(0,X.jsxs)(`article`,{className:i(`af-player-card af-player-a`,e.phase===`play`&&e.currentPlayer===`a`&&`af-active`),children:[(0,X.jsx)(`span`,{className:`af-player-label`,children:`你`}),(0,X.jsx)(`span`,{className:i(`af-player-pieces`,e.bumpA&&`af-bump`),children:m},`a-${e.bumpAToken}`)]}),(0,X.jsxs)(`div`,{className:i(`af-turn-indicator`,e.phase===`play`&&e.currentPlayer===`b`&&`af-turn-b`),children:[(0,X.jsx)(`span`,{children:g}),e.phase===`play`&&e.aiThinking&&(0,X.jsxs)(`span`,{className:`af-thinking-dots`,"aria-hidden":!0,children:[(0,X.jsx)(`span`,{className:`dot`}),(0,X.jsx)(`span`,{className:`dot`}),(0,X.jsx)(`span`,{className:`dot`})]})]}),(0,X.jsxs)(`article`,{className:i(`af-player-card af-player-b`,e.phase===`play`&&e.currentPlayer===`b`&&`af-active`),children:[(0,X.jsx)(`span`,{className:`af-player-label`,children:`电脑`}),(0,X.jsx)(`span`,{className:i(`af-player-pieces`,e.bumpB&&`af-bump`),children:h},`b-${e.bumpBToken}`)]})]}),(0,X.jsx)(`section`,{className:`af-board-section flex flex-1 items-center justify-center`,"aria-label":`游戏棋盘`,children:(0,X.jsx)(`div`,{ref:s,className:i(`af-board`,e.dealing&&`af-dealing`),style:{gridTemplateColumns:`repeat(${t}, 1fr)`},children:e.board.flatMap((r,i)=>r.map((r,a)=>{let o=``;if(f!==null){let e=i===f.fromRow&&a===f.fromCol,t=i===f.toRow&&a===f.toCol;f.cancelOut?(e||t)&&(o=`af-cancel-out-flash`):t&&(o=f.capture?`af-move-entering af-capture-flash`:`af-move-entering`)}return(0,X.jsx)(le,{card:r,row:i,col:a,cellIndex:i*t+a,flipAnimating:e.flipAnimatingIds.includes(r.id),selected:e.selected!==null&&e.selected.row===i&&e.selected.col===a,valid:se(e.board,e.currentPlayer,e.selected,i,a),actionable:v&&!r.captured&&(!r.flipped||r.owner===`a`),disabled:y,moveClass:o,onCardClick:n},r.id)}))})}),(0,X.jsx)(`p`,{className:`af-hint-text`,style:e.hintOverride===null?void 0:{color:`var(--accent)`},children:_}),(0,X.jsx)(`p`,{className:`af-record-line`,"aria-label":`战绩`,children:`战绩 ${e.stats.wins}胜 ${e.stats.losses}负 ${e.stats.draws}平`})]}),e.phase===`end`&&e.result!==null&&(0,X.jsxs)(`section`,{className:`af-modal`,"aria-label":`游戏结果`,children:[e.confettiPieces.length>0&&(0,X.jsx)(`div`,{className:`af-confetti`,"aria-hidden":!0,children:e.confettiPieces.map((e,t)=>(0,X.jsx)(`span`,{style:{"--x":`${e.x}%`,"--delay":`${e.delay}s`,"--dur":`${e.dur}s`,"--rot":`${e.rot}deg`,"--clr":e.clr}},t))}),(0,X.jsxs)(`div`,{role:`dialog`,"aria-modal":`true`,className:i(`af-modal-card`,e.result.winner===`a`&&`af-result-win`,e.result.winner===`b`&&`af-result-lose`,e.result.winner===null&&`af-result-draw`),children:[(0,X.jsx)(`p`,{className:`af-eyebrow`,children:`Game Over`}),(0,X.jsx)(`h2`,{children:e.result.winner===null?`平局`:`${e.result.winner===`a`?`你`:`电脑`}获胜！`}),(0,X.jsx)(`p`,{className:`af-result-desc`,children:e.result.reason}),(0,X.jsxs)(`div`,{className:`af-result-grid`,children:[(0,X.jsxs)(`div`,{children:[(0,X.jsx)(`span`,{className:`label`,children:`你`}),(0,X.jsx)(`strong`,{children:m})]}),(0,X.jsxs)(`div`,{children:[(0,X.jsx)(`span`,{className:`label`,children:`电脑`}),(0,X.jsx)(`strong`,{children:h})]})]}),(0,X.jsx)(`button`,{type:`button`,autoFocus:!0,onClick:a,className:`af-primary-btn`,children:`再来一局`})]})]})]})]})}export{ue as default};