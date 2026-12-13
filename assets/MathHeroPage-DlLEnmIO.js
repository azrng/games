import{D as e,_ as t,d as n,s as r,v as i,w as a}from"./index-CqW4aOJ5.js";import{t as o}from"./GameShell-p3HhYPoB.js";import{t as s}from"./GameSprite-DL5PCMjJ.js";var c=e(a()),l=`/games/assets/adventure-Bxhw0EMs.webp`,u=`/games/assets/creatures-BjrD7Kwk.webp`;function d(e,t){return Math.floor(Math.random()*(t-e+1))+e}function f(e){return e[d(0,e.length-1)]}function p(e,t,n){return Math.max(t,Math.min(n,e))}function m(){let e=d(1,9),t=d(1,10-e);return{text:`${e} + ${t}`,ans:e+t}}function h(){let e=d(1,10),t=d(1,e);return{text:`${e} − ${t}`,ans:e-t}}function g(){return Math.random()<.5?m():h()}function _(){if(Math.random()<.6){let e=d(3,9),t=d(11-e,20-e);return{text:`${e} + ${t}`,ans:e+t}}let e=d(2,9),t=d(2,20-e);return{text:`${e} + ${t}`,ans:e+t}}function v(){let e=d(11,18),t=d(e-9,9);return{text:`${e} − ${t}`,ans:e-t}}function y(){return Math.random()<.5?_():v()}function b(){let e=d(2,5),t=d(2,9);return{text:`${e} × ${t}`,ans:e*t}}function x(){let e=d(6,9),t=d(2,9);return{text:`${e} × ${t}`,ans:e*t}}function S(){let e=d(2,9),t=d(2,9);return{text:`${e*t} ÷ ${e}`,ans:t}}function C(){let e=d(11,79),t=d(11,100-e);return{text:`${e} + ${t}`,ans:e+t}}function w(){let e=d(31,99),t=d(11,e-10);return{text:`${e} − ${t}`,ans:e-t}}function T(){let e=Math.random();if(e<.35){let e=d(2,9),t=d(2,9),n=d(2,30);return{text:`${e} × ${t} + ${n}`,ans:e*t+n}}if(e<.6){let e=d(2,9),t=d(2,9),n=d(2,e*t-1);return{text:`${e} × ${t} − ${n}`,ans:e*t-n}}if(e<.8){let e=d(11,49),t=d(11,49),n=d(2,20);return{text:`${e} + ${t} − ${n}`,ans:e+t-n}}let t=d(21,60),n=d(2,20),r=d(2,20);return{text:`${t} − ${n} + ${r}`,ans:t-n+r}}var E=[{name:`10以内加法`,icon:`➕`,count:3,speed:7,goal:8,gen:m},{name:`10以内减法`,icon:`➖`,count:3,speed:7,goal:8,gen:h},{name:`10以内混合`,icon:`🎈`,count:3,speed:7.5,goal:8,gen:g},{name:`20以内加法`,icon:`🧮`,count:3,speed:8,goal:9,gen:_},{name:`20以内减法`,icon:`🪄`,count:3,speed:8,goal:9,gen:v},{name:`20以内混合`,icon:`⚡`,count:4,speed:8.5,goal:9,gen:y},{name:`乘法口诀1~5`,icon:`✖️`,count:3,speed:8.5,goal:10,gen:b},{name:`乘法口诀6~9`,icon:`🔥`,count:4,speed:9,goal:10,gen:x},{name:`表内除法`,icon:`🍎`,count:4,speed:9,goal:10,gen:S},{name:`两位数加法`,icon:`🚀`,count:3,speed:9.5,goal:10,gen:C},{name:`两位数减法`,icon:`🎯`,count:3,speed:9.5,goal:10,gen:w},{name:`混合大挑战`,icon:`👑`,count:4,speed:10.5,goal:12,gen:T}],D=E.length,O=D*3,k=[[0,`🌱 入门（第1~3关）`],[3,`🚀 进阶（第4~6关）`],[6,`✖️ 乘除法（第7~9关）`],[9,`🏆 大挑战（第10~12关）`]],A=[`🐡`,`🍄`,`🦇`,`❄️`],j=[`👾`,`🐙`,`👻`,`🤖`,`👹`,`🐸`,`🦊`,`🐷`,`🐲`,`🦖`,`🐵`,`🦉`,...A];function ee(e=new Date){return`${e.getFullYear()}-${String(e.getMonth()+1).padStart(2,`0`)}-${String(e.getDate()).padStart(2,`0`)}`}var te=`mathHeroSaveV1`;function M(){return{stars:{},sound:!0,speech:!1,seenTip:!1,daily:{}}}function N(e){return typeof e==`object`&&!!e&&!Array.isArray(e)}function P(e){if(!N(e))return{};let t={};for(let[n,r]of Object.entries(e))typeof r==`number`&&Number.isFinite(r)&&(t[n]=r);return t}function ne(e){let t=M(),n=null;try{n=JSON.parse(e??`null`)}catch{n=null}if(!N(n))return t;let r={...t,...n};return{...r,stars:P(r.stars),sound:typeof r.sound==`boolean`?r.sound:t.sound,speech:typeof r.speech==`boolean`?r.speech:t.speech,seenTip:typeof r.seenTip==`boolean`?r.seenTip:t.seenTip,daily:P(r.daily)}}function F(e,t){let n=e.stars[String(t)];return typeof n==`number`&&Number.isFinite(n)?n:0}function I(e,t){return t===0||F(e,t-1)>0}function L(e){let t=0;for(let n of Object.values(e.stars))typeof n==`number`&&Number.isFinite(n)&&n>0&&(t+=n);return t}function re(e,t,n){let r=p(Math.round(n),0,3),i=Math.max(F(e,t),r);return{...e,stars:{...e.stars,[String(t)]:i}}}function R(e,t){let n=e.daily[t];return typeof n==`number`&&Number.isFinite(n)&&n>0?n:0}function ie(e,t,n){let r=Math.max(R(e,t),n);return{...e,daily:{...e.daily,[t]:r}}}function ae(e){return{...e,stars:{},daily:{}}}function z(e){return E.filter((t,n)=>I(e,n)).map(e=>e.gen)}function oe(e){let t=z(e);return{name:`每日挑战`,icon:`🎁`,count:4,speed:9,goal:1/0,gen:()=>f(t)()}}function se(e,t,n){let r=null;if(n.length>0&&Math.random()<.3){let e=n.filter(e=>!t.slice(-3).includes(e.text));e.length>0&&(r=f(e))}if(!r){for(let n=0;n<15;n++){let n=e.gen();if(!t.includes(n.text)){r=n;break}}r||=e.gen()}let i=[...t,r.text];return i.length>10&&i.shift(),{q:r,lastTexts:i}}function ce(e,t){if(e.includes(t))return e;let n=[...e,t];return n.length>6&&n.shift(),n}function le(e,t){return e!==``&&Number(e)===t}function ue(e){return 10+Math.min(e-1,8)*2}var de=.8,fe=1.8;function pe(e,t){return p(e+t,de,fe)}function me(e){return p(e,0,3)}function he(){return{leftPct:d(25,75),startY:-(12+d(0,10)),jitter:d(-10,10)/100,emoji:f(j)}}function ge(){return{screen:`home`,phase:`idle`,mode:`level`,levelIdx:0,goal:0,hearts:3,score:0,solved:0,input:``,locked:!1,waveActive:!1,answer:{text:`？`,cls:``,nonce:0},comboPop:null,monsters:[],fireballs:[],effects:[],shakeOn:!1,heartsPulseOn:!1,throwNonce:0,modal:null,result:null}}function _e(e){let t=null,n=()=>{if(!t)try{let e=window.AudioContext??window.webkitAudioContext;t=e?new e:null}catch{t=null}t&&t.state===`suspended`&&t.resume().catch(()=>void 0)},r=(n,r,i={})=>{if(!e()||!t)return;let{type:a=`sine`,delay:o=0,vol:s=.22,slide:c=null}=i;try{let e=t.currentTime+o,i=t.createOscillator(),l=t.createGain();i.type=a,i.frequency.setValueAtTime(n,e),c!==null&&i.frequency.exponentialRampToValueAtTime(c,e+r),l.gain.setValueAtTime(1e-4,e),l.gain.exponentialRampToValueAtTime(s,e+.02),l.gain.exponentialRampToValueAtTime(1e-4,e+r),i.connect(l),l.connect(t.destination),i.start(e),i.stop(e+r+.05)}catch{}};return{init:n,click:()=>r(520,.06,{type:`triangle`,vol:.12}),correct:()=>{r(660,.12),r(880,.16,{delay:.09})},combo:()=>{r(784,.1),r(988,.1,{delay:.08}),r(1319,.18,{delay:.16})},wrong:()=>r(160,.2,{type:`square`,vol:.13}),fire:()=>r(900,.16,{type:`sawtooth`,vol:.1,slide:220}),boom:()=>{r(120,.3,{type:`sawtooth`,vol:.28,slide:40}),r(60,.35,{type:`square`,vol:.18,slide:30,delay:.02})},heart:()=>{r(392,.15,{type:`triangle`,vol:.25}),r(262,.3,{type:`triangle`,vol:.25,delay:.13})},win:()=>{[523,659,784,1046].forEach((e,t)=>r(e,.18,{delay:t*.13}))},lose:()=>{r(392,.2),r(330,.2,{delay:.18}),r(262,.38,{delay:.36})}}}function ve(e,t){if(t&&`speechSynthesis`in window)try{window.speechSynthesis.cancel();let t=e.replace(/×/g,` 乘 `).replace(/÷/g,` 除以 `).replace(/\+/g,` 加 `).replace(/−/g,` 减 `)+` 等于几？`,n=new SpeechSynthesisUtterance(t);n.lang=`zh-CN`,n.rate=.95;let r=window.speechSynthesis.getVoices().find(e=>e.lang&&e.lang.toLowerCase().startsWith(`zh`));r&&(n.voice=r),window.speechSynthesis.speak(n)}catch{}}function B(){let[e,t]=(0,c.useState)(()=>ne(r(te))),[i,a]=(0,c.useState)(ge),o=(0,c.useRef)(i);o.current=i;let s=(0,c.useRef)(e);s.current=e;let l=(0,c.useCallback)(e=>{o.current=e,a(e)},[]),u=(0,c.useCallback)(e=>{let r=e(s.current);s.current=r,t(r),n(te,r)},[]),d=(0,c.useRef)(new Set),m=(0,c.useCallback)((e,t)=>{let n=window.setTimeout(()=>{d.current.delete(n),e()},t);return d.current.add(n),n},[]),h=(0,c.useCallback)(e=>{e!==null&&(window.clearTimeout(e),d.current.delete(e))},[]),g=(0,c.useRef)(null);g.current||=_e(()=>s.current.sound);let _=g.current,v=(0,c.useRef)(null),y=(0,c.useRef)(null),b=(0,c.useRef)(null),x=(0,c.useRef)({w:0,h:0,wallTop:0}),S=(0,c.useCallback)(()=>{let e=v.current,t=y.current;e&&t&&(x.current={w:e.clientWidth,h:e.clientHeight,wallTop:t.offsetTop})},[]),C=(0,c.useRef)({...E[0]}),w=(0,c.useRef)(null),T=(0,c.useRef)([]),O=(0,c.useRef)([]),k=(0,c.useRef)(0),A=(0,c.useRef)(0),j=(0,c.useRef)(0),M=(0,c.useRef)(1),N=(0,c.useRef)(0),P=(0,c.useRef)(0),F=(0,c.useRef)(new Map),I=(0,c.useRef)(new Map),L=(0,c.useRef)(null),z=(0,c.useRef)(null),de=(0,c.useCallback)((e,t)=>{let n=F.current.get(e);n&&(n.el=t,t&&n.h===0&&(n.h=t.offsetHeight))},[]),fe=(0,c.useCallback)((e,t)=>{let n=I.current.get(e);n&&(n.el=t)},[]),B=(0,c.useCallback)(e=>{let t=w.current;t&&l({...o.current,answer:{text:(e?`✔ `:`✗ 答案 `)+t.ans,cls:e?`ok`:`no`,nonce:++P.current}})},[l]),V=(0,c.useCallback)((e,t)=>{l({...o.current,effects:[...o.current.effects,e]}),m(()=>{l({...o.current,effects:o.current.effects.filter(t=>t.id!==e.id)})},t)},[l,m]),H=(0,c.useCallback)((e,t)=>{m(()=>{F.current.delete(e),l({...o.current,monsters:o.current.monsters.filter(t=>t.id!==e)})},t)},[l,m]),U=(0,c.useCallback)(e=>{I.current.delete(e),l({...o.current,fireballs:o.current.fireballs.filter(t=>t.id!==e)})},[l]),W=(0,c.useCallback)(()=>{I.current.clear(),o.current.fireballs.length>0&&l({...o.current,fireballs:[]})},[l]),G=(0,c.useCallback)(()=>{let e=o.current;if(e.phase!==`playing`||e.waveActive)return;if(!x.current.h&&(S(),!x.current.h)){h(L.current),L.current=m(()=>G(),100);return}let t=se(C.current,T.current,O.current);T.current=t.lastTexts,w.current=t.q,j.current+=1;let n=he(),r=++N.current;F.current.set(r,{id:r,mx:n.leftPct/100*x.current.w,y:n.startY,jitter:n.jitter,alive:!0,defeated:!1,h:0,el:null}),ve(t.q.text,s.current.speech),l({...e,waveActive:!0,input:``,locked:!1,answer:{text:`？`,cls:``,nonce:++P.current},monsters:[...e.monsters,{id:r,text:t.q.text,emoji:n.emoji,leftPct:n.leftPct,startY:n.startY,status:`falling`}]})},[h,l,m,S]),K=(0,c.useCallback)(e=>{h(L.current),L.current=m(()=>{L.current=null,o.current.phase===`playing`&&!o.current.waveActive&&G()},e)},[h,m,G]),q=(0,c.useCallback)(e=>{let t=o.current,n=t.mode===`daily`,r;if(n){let e=ee();u(n=>ie(n,e,t.solved)),r={kind:`daily`,win:!1,emoji:`🎁`,title:`挑战结束！`,stars:0,showNext:!1,solved:t.solved,bestCombo:A.current,score:t.score,dailyBest:R(s.current,e)}}else if(e){let e=me(t.hearts);u(n=>re(n,t.levelIdx,e));let n=t.levelIdx===D-1;r={kind:`level`,win:!0,stars:e,emoji:n?`👑`:`🏆`,title:n?`全部通关！你是数学大英雄！`:f([`太棒了！`,`你真厉害！`,`无敌小勇士！`]),showNext:!n,solved:t.solved,bestCombo:A.current,score:t.score,dailyBest:0}}else r={kind:`level`,win:!1,stars:0,emoji:`💪`,title:`怪兽进城啦，别灰心！`,showNext:!1,solved:t.solved,bestCombo:A.current,score:t.score,dailyBest:0};z.current=m(()=>{z.current=null,e||n&&t.solved>0?_.win():_.lose(),l({...o.current,phase:`over`,screen:`result`,modal:null,result:r})},1e3)},[l,u,m,_]),J=(0,c.useCallback)(e=>{if(e.defeated)return;e.defeated=!0,e.alive=!1;let t=w.current;if(!t)return;let n=o.current,r=e.y/100*x.current.h+e.h/2;V({id:++N.current,kind:`explosion`,x:e.mx,y:r},520),_.boom(),B(!0),l({...o.current,monsters:o.current.monsters.map(t=>t.id===e.id?{...t,status:`dead`}:t)}),k.current+=1,A.current=Math.max(A.current,k.current);let i=ue(k.current),a=n.score+i;M.current=pe(M.current,.05),V({id:++N.current,kind:`float`,x:e.mx,y:e.y/100*x.current.h-6,text:`+${i}`,color:`#2a9d8f`},980);let s=O.current.indexOf(t);if(s>=0){let e=O.current.slice();e.splice(s,1),O.current=e}let c=n.solved+1,u=n.mode===`level`&&c>=C.current.goal;l({...o.current,score:a,solved:c,locked:!0,waveActive:!1,phase:u?`ending`:o.current.phase,comboPop:k.current>=2?{text:`${k.current} 连对！`,nonce:++P.current}:o.current.comboPop}),k.current%5==0&&_.combo(),H(e.id,300),u?q(!0):K(850)},[l,q,V,H,B,K,_]),Y=(0,c.useCallback)(e=>{e.alive=!1;let t=w.current;if(!t)return;let n=o.current.hearts-1;k.current=0,M.current=pe(M.current,-.2),O.current=ce(O.current,t),_.wrong(),_.heart(),B(!1),l({...o.current,hearts:n,locked:!0,waveActive:!1,shakeOn:!0,heartsPulseOn:!0,phase:n<=0?`ending`:o.current.phase,monsters:o.current.monsters.map(t=>t.id===e.id?{...t,status:`breach`}:t)}),W(),H(e.id,420),m(()=>l({...o.current,shakeOn:!1}),450),m(()=>l({...o.current,heartsPulseOn:!1}),400),n<=0?q(!1):K(950)},[W,l,q,m,H,B,K,_]),ye=(0,c.useCallback)(e=>{let t=v.current,n=b.current;if(!t||!n)return;let r=t.getBoundingClientRect(),i=n.getBoundingClientRect(),a=i.left-r.left+i.width/2,s=i.top-r.top+4,c=++N.current;I.current.set(c,{id:c,x:a,y:s,speed:1e3,targetId:e.id,el:null}),l({...o.current,fireballs:[...o.current.fireballs,{id:c,x:a,y:s}],throwNonce:o.current.throwNonce+1}),_.fire()},[l,_]),be=(0,c.useCallback)(e=>{let t=x.current;for(let n of[...I.current.values()]){let r=F.current.get(n.targetId);if(!r||!r.el||!r.el.isConnected){U(n.id);continue}let i=r.mx,a=r.y/100*t.h+r.h*.35,o=i-n.x,s=a-n.y,c=Math.hypot(o,s)||1,l=n.speed*e;c<=l+16?(U(n.id),J(r)):(n.x+=o/c*l,n.y+=s/c*l,n.el&&(n.el.style.left=n.x+`px`,n.el.style.top=n.y+`px`,n.el.style.transform=`translate(-50%,-50%) rotate(${Math.atan2(s,o)+Math.PI/4}rad)`))}},[J,U]),X=(0,c.useCallback)(e=>{let t=o.current;if(t.phase!==`playing`||!t.waveActive||t.locked||t.input.length>=3)return;let n=t.input+e;l({...t,input:n,answer:{text:n,cls:``,nonce:t.answer.nonce}})},[l]),Z=(0,c.useCallback)(()=>{let e=o.current;if(e.phase!==`playing`||!e.waveActive||e.locked)return;let t=e.input.slice(0,-1);l({...e,input:t,answer:{text:t===``?`？`:t,cls:``,nonce:e.answer.nonce}})},[l]),Q=(0,c.useCallback)(()=>{let e=o.current;if(e.phase!==`playing`||!e.waveActive||e.locked)return;if(e.input===``){l({...e,answer:{...e.answer,cls:`no`,nonce:++P.current}}),_.wrong();return}let t;for(let e of F.current.values())if(e.alive){t=e;break}let n=w.current;t&&n&&(l({...o.current,locked:!0}),le(e.input,n.ans)?(t.alive=!1,ye(t)):Y(t))},[Y,l,ye,_]),$=(0,c.useCallback)((e,t=0)=>{h(L.current),L.current=null,h(z.current),z.current=null,F.current.clear(),I.current.clear(),C.current=e===`level`?{...E[t]}:oe(s.current),w.current=null,T.current=[],O.current=[],k.current=0,A.current=0,j.current=0,M.current=1,l({...o.current,screen:`game`,phase:`playing`,mode:e,levelIdx:t,goal:C.current.goal,hearts:3,score:0,solved:0,input:``,locked:!1,waveActive:!1,answer:{text:`？`,cls:``,nonce:++P.current},comboPop:null,monsters:[],fireballs:[],effects:[],shakeOn:!1,heartsPulseOn:!1,modal:null,result:null}),!s.current.seenTip&&e===`level`&&t===0?(u(e=>({...e,seenTip:!0})),l({...o.current,phase:`paused`,modal:`tip`})):K(600)},[h,l,u,K]),xe=(0,c.useCallback)(()=>{let e=o.current;e.phase===`playing`&&l({...e,phase:`paused`})},[l]),Se=(0,c.useCallback)(()=>{l({...o.current,phase:`playing`,modal:null}),o.current.waveActive||K(300)},[l,K]),Ce=(0,c.useCallback)(()=>{h(L.current),L.current=null,h(z.current),z.current=null,F.current.clear(),I.current.clear(),l({...o.current,screen:`home`,phase:`idle`,monsters:[],fireballs:[],effects:[],waveActive:!1,shakeOn:!1,heartsPulseOn:!1,modal:null})},[h,l]),we=(0,c.useCallback)(e=>{_.click(),$(`level`,e)},[_,$]),Te=(0,c.useCallback)(()=>{_.click(),$(`daily`)},[_,$]),Ee=(0,c.useCallback)(()=>{_.click(),$(`level`,o.current.levelIdx+1)},[_,$]),De=(0,c.useCallback)(()=>{_.click(),$(o.current.mode,o.current.levelIdx)},[_,$]),Oe=(0,c.useCallback)(()=>{u(e=>({...e,sound:!e.sound}))},[u]),ke=(0,c.useCallback)(()=>{u(e=>({...e,speech:!e.speech}))},[u]),Ae=(0,c.useCallback)(()=>{l({...o.current,modal:`reset`})},[l]),je=(0,c.useCallback)(()=>{l({...o.current,modal:null})},[l]),Me=(0,c.useCallback)(()=>{u(ae),l({...o.current,modal:null})},[l,u]);return(0,c.useEffect)(()=>{let e=0,t=0,n=r=>{if(e=requestAnimationFrame(n),o.current.phase!==`playing`){t=r;return}let i=p((r-t)/1e3,0,.05);if(t=r,x.current.h||S(),x.current.h){for(let e of[...F.current.values()]){if(!e.alive||!e.el)continue;let t=C.current.speed*M.current*(1+e.jitter)*(s.current.speech?.85:1);e.y+=t*i;let n=(x.current.wallTop-e.h)/x.current.h*100;if(e.y>=n){let t=!1;for(let n of I.current.values())if(n.targetId===e.id){t=!0;break}if(t)e.y=n;else{Y(e);continue}}e.el.style.top=e.y+`%`}be(i)}};return e=requestAnimationFrame(n),()=>cancelAnimationFrame(e)},[Y,S,be]),(0,c.useEffect)(()=>{i.screen===`game`&&S()},[S,i.screen]),(0,c.useEffect)(()=>(window.addEventListener(`resize`,S),()=>window.removeEventListener(`resize`,S)),[S]),(0,c.useEffect)(()=>{let e=()=>_.init();return document.addEventListener(`pointerdown`,e),()=>document.removeEventListener(`pointerdown`,e)},[_]),(0,c.useEffect)(()=>{let e=e=>{o.current.phase===`playing`&&o.current.waveActive&&(/^[0-9]$/.test(e.key)?(e.preventDefault(),X(e.key)):e.key===`Backspace`?(e.preventDefault(),Z()):e.key===`Enter`&&(e.preventDefault(),Q()))};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[Z,X,Q]),(0,c.useEffect)(()=>{let e=()=>{o.current.phase===`playing`&&xe()};return window.addEventListener(`blur`,e),()=>window.removeEventListener(`blur`,e)},[xe]),(0,c.useEffect)(()=>()=>{d.current.forEach(e=>window.clearTimeout(e)),d.current.clear()},[]),{save:e,state:i,areaRef:v,wallRef:y,heroRef:b,registerMonsterEl:de,registerFireballEl:fe,startLevel:we,startDaily:Te,nextLevel:Ee,retry:De,quitToHome:Ce,pauseGame:xe,resumeGame:Se,pressDigit:X,pressBackspace:Z,submit:Q,toggleSound:Oe,toggleSpeech:ke,openResetModal:Ae,closeModal:je,confirmReset:Me}}var V=`data:image/svg+xml,%3csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%20620%20180'%20fill='none'%3e%3cdefs%3e%3cg%20id='tower'%3e%3cpath%20fill='%23f5f4e7'%20d='M-14%200h28v77h-28z'/%3e%3cpath%20fill='%23bccfda'%20d='M4%200h10v77H4z'/%3e%3cpath%20fill='%236593ba'%20d='M-19%201%200-38%2019%201ZM-4%2028v-9a4%204%200%200%201%208%200v9Z'/%3e%3cpath%20fill='%23ee946a'%20d='M0-37v-17l20%206-18%204v7Z'/%3e%3c/g%3e%3cg%20id='castle'%3e%3cpath%20fill='%23dce3dc'%20d='M0%2090V40h16V25h48v15h16v50Z'/%3e%3cuse%20href='%23tower'%20transform='translate(40)%20scale(1.2)'/%3e%3cuse%20href='%23tower'%20transform='translate(0%2033)%20scale(.78)'/%3e%3cuse%20href='%23tower'%20transform='translate(80%2033)%20scale(.78)'/%3e%3cpath%20fill='%2384a6ba'%20d='M30%2090V65a10%2010%200%200%201%2020%200v25Z'/%3e%3c/g%3e%3c/defs%3e%3cpath%20fill='%23fff'%20opacity='.65'%20d='M15%2067a18%2018%200%200%201%2023-17%2025%2025%200%200%201%2047%207%2014%2014%200%200%201%2018%2010ZM372%2045a23%2023%200%200%201%2029-14%2031%2031%200%200%201%2058%204%2018%2018%200%200%201%2021%2010Z'/%3e%3cpath%20fill='%238ec4ce'%20d='M0%20129Q75%20130%20148%2098T305%20114T485%20107T620%20129v51H0Z'/%3e%3cuse%20href='%23castle'%20transform='translate(134%2071)'/%3e%3cuse%20href='%23castle'%20transform='translate(487%2096)%20scale(.65)'/%3e%3cpath%20fill='%236fb7a7'%20d='M0%20158Q89%20116%20170%20139T339%20152T486%20142T620%20158v22H0Z'/%3e%3cpath%20fill='%2393cf79'%20d='M0%20159Q79%20180%20143%20155T343%20159T495%20163T620%20159v21H0Z'/%3e%3c/svg%3e`,H=t(),U={src:l,columns:14},W={src:u,columns:2,rows:2},G=[`👾`,`🐙`,`👻`,`🤖`,`👹`,`🐸`,`🦊`,`🐷`,`🐲`,`🦖`,`🐵`,`🦉`],K=`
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
/* 窄屏下避开左上角返回键，优先给暂停键保留完整点击区域。 */
@media (max-width: 760px) {
  .m-top { padding-left: 52px; }
}
@media (max-width: 460px) {
  .mh-hud { padding: 6px 8px 6px 68px; gap: 4px; }
  .mh-hud .m-pill { padding-inline: clamp(4px, 8vw - 21px, 12px); font-size: clamp(12px, 3.5vw, 14px); }
  .mh-hud .m-icon-btn { flex: none; height: 42px; }
  .mh-hud .m-spacer { display: none; }
  .mh-hud .m-spacer + .m-pill { margin-left: auto; }
}
.mh-hearts.pulse { animation: mPulse .4s; }
@keyframes mPulse { 50% { transform: scale(1.35); } }
.mh-area { position: relative; flex: 1; overflow: hidden; }
.mh-area::before {
  content: ""; position: absolute; inset: 0 0 92px; pointer-events: none;
  background: url("${V}") repeat-x center bottom / auto min(70%, 200px);
  opacity: .78;
}
.mh-area.shake { animation: mShake .45s; }
@keyframes mShake {
  0%, 100% { transform: none; } 20% { transform: translate(-9px, 3px); }
  40% { transform: translate(8px, -3px); } 60% { transform: translate(-6px, 2px); }
  80% { transform: translate(4px, 0); } }
.m-monster { position: absolute; transform: translateX(-50%); z-index: 5;
  display: flex; flex-direction: column; align-items: center; }
.m-monster:not(.breach) { z-index: 8; }
.m-monster .m-in { display: flex; flex-direction: column; align-items: center;
  animation: mBob 1.6s ease-in-out infinite alternate; }
@keyframes mBob { from { margin-top: 0; } to { margin-top: -8px; } }
.m-monster .m-bubble { position: relative; z-index: 1; background: #fff; border: 3px solid #2b3a67; border-radius: 13px;
  padding: 2px 12px; font-size: clamp(19px, 4.5vw, 28px); font-weight: bold; color: #22315a;
  box-shadow: 0 3px 0 rgba(0,0,0,.18); white-space: nowrap; }
/* 保留题签与怪物的合计高度，碰墙时机按此测量。 */
.m-monster .m-body { font-size: clamp(34px, 8.5vw, 52px); width: 1em; height: 1em; line-height: 1; margin-top: -6px; transform: translateY(6px);
  filter: drop-shadow(0 3px 3px rgba(0,0,0,.25)); }
.m-monster.dead { transition: transform .25s, opacity .25s;
  transform: translateX(-50%) scale(0); opacity: 0; }
.m-monster.breach { transition: transform .38s ease-in, opacity .38s;
  transform: translateX(-50%) translateY(46px) scale(.5); opacity: 0; }
.m-fireball { position: absolute; z-index: 7; pointer-events: none;
  transform: translate(-50%,-50%) rotate(-45deg); filter: drop-shadow(0 0 5px #ff9f1c); }
/* 原图指向右上，尾迹从火球中心沿左下方延展，和图集一起转向目标。 */
.m-fireball::before {
  content: ""; position: absolute; top: 50%; right: 50%; width: 60px; height: 14px;
  transform-origin: right center; transform: translateY(-50%) rotate(-45deg);
  background: linear-gradient(90deg, transparent, #ff8628 55%, #fff3a0);
  clip-path: polygon(0 38%, 56% 26%, 27% 0, 100% 8%, 100% 94%, 25% 90%, 62% 62%);
}
.m-explosion { position: absolute; width: 66px; height: 66px; z-index: 9; pointer-events: none;
  border-radius: 50%; border: 3px solid #fff9cf; box-shadow: 0 0 12px #ff9827, inset 0 0 16px #ffc629;
  transform: translate(-50%, -50%); animation: mBoom .48s ease-out forwards; }
.m-explosion::before, .m-explosion::after {
  content: ""; position: absolute; inset: -20%; background: #ffbd25;
  clip-path: polygon(50% 0, 60% 35%, 90% 10%, 66% 40%, 100% 50%, 66% 60%, 90% 90%, 60% 65%, 50% 100%, 40% 65%, 10% 90%, 34% 60%, 0 50%, 34% 40%, 10% 10%, 40% 35%);
}
.m-explosion::after { inset: 4%; background: #fffbd9; }
@keyframes mBoom {
  0% { transform: translate(-50%, -50%) scale(.3); }
  50% { opacity: 1; }
  100% { transform: translate(-50%, -50%) scale(1.45); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .m-fireball::before, .m-explosion { display: none; }
  .m-monster .m-in { animation: none; }
}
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
`;function q(e){let t=A.indexOf(e.emoji);return(0,H.jsx)(`div`,{ref:t=>{e.registerEl(e.id,t)},className:i(`m-monster`,e.status===`dead`&&`dead`,e.status===`breach`&&`breach`),style:{left:`${e.leftPct}%`,top:`${e.startY}%`},children:(0,H.jsxs)(`div`,{className:`m-in`,children:[(0,H.jsxs)(`div`,{className:`m-bubble`,children:[e.text,` = ?`]}),(0,H.jsx)(s,{sheet:t>=0?W:U,index:t>=0?t:G.indexOf(e.emoji),className:`m-body`,fallback:e.emoji})]})})}function J(e){return(0,H.jsx)(`section`,{className:`mh-screen mh-home`,"aria-label":`数学小勇士选关`,children:(0,H.jsxs)(`div`,{className:`m-inner`,children:[(0,H.jsx)(`span`,{className:`m-deco m-sun`,"aria-hidden":!0,children:`☀️`}),(0,H.jsx)(`span`,{className:`m-deco m-cloud1`,"aria-hidden":!0,children:`☁️`}),(0,H.jsx)(`span`,{className:`m-deco m-cloud2`,"aria-hidden":!0,children:`☁️`}),(0,H.jsx)(`span`,{className:`m-deco m-deco2`,"aria-hidden":!0,children:`🌈`}),(0,H.jsxs)(`div`,{className:`m-top`,children:[(0,H.jsxs)(`div`,{className:`m-pill`,"aria-label":`已获星星 ${e.total} / ${O}`,children:[`⭐ `,e.total,`/`,O]}),(0,H.jsxs)(`div`,{className:`m-topBtns`,children:[(0,H.jsx)(`button`,{type:`button`,className:`m-icon-btn`,"aria-label":`音效开关`,onClick:e.onToggleSound,children:e.sound?`🔊`:`🔇`}),(0,H.jsxs)(`button`,{type:`button`,className:`m-icon-btn wide`,"aria-label":`读题开关`,onClick:e.onToggleSpeech,children:[`🗣️读题:`,e.speech?`开`:`关`]})]})]}),(0,H.jsx)(`h1`,{className:`m-title`,children:`🛡️ 数学小勇士`}),(0,H.jsx)(`p`,{className:`m-sub`,children:`心算答案，炮轰怪兽，守护城堡！`}),(0,H.jsxs)(`button`,{type:`button`,className:`m-btn m-daily`,onClick:e.onStartDaily,children:[`🎁 每日挑战`,(0,H.jsx)(`span`,{children:e.dailyBest>0?`最佳${e.dailyBest}题`:``})]}),(0,H.jsx)(`div`,{className:`mh-grid`,children:k.map(([t,n])=>(0,H.jsxs)(c.Fragment,{children:[(0,H.jsx)(`div`,{className:`m-group-label`,children:n}),(0,H.jsx)(`div`,{className:`m-level-row`,children:E.slice(t,t+3).map((n,r)=>{let i=t+r,a=e.stars[i],o=!e.unlocked[i];return(0,H.jsxs)(`button`,{type:`button`,className:`m-level-card`,disabled:o,onClick:()=>e.onStartLevel(i),"aria-label":`第 ${i+1} 关 ${n.name}${o?`，未解锁`:`，${a} 星`}`,children:[(0,H.jsx)(`span`,{className:`m-lc-icon`,children:o?`🔒`:n.icon}),(0,H.jsxs)(`span`,{className:`m-lc-name`,children:[i+1,`.`,n.name]}),(0,H.jsx)(`span`,{className:`m-lc-stars`,"aria-hidden":!0,children:[0,1,2].map(e=>(0,H.jsx)(`i`,{className:e<a?`on`:``,children:`⭐`},e))})]},i)})})]},t))}),(0,H.jsx)(`button`,{type:`button`,className:`m-link`,onClick:e.onOpenReset,children:`🗑️ 重置进度`})]})})}function Y(){let{save:e,state:t,areaRef:n,wallRef:r,heroRef:a,registerMonsterEl:c,registerFireballEl:l,startLevel:u,startDaily:d,nextLevel:f,retry:p,quitToHome:m,pauseGame:h,resumeGame:g,pressDigit:_,pressBackspace:v,submit:y,toggleSound:b,toggleSpeech:x,openResetModal:S,closeModal:C,confirmReset:w}=B(),T=E.map((t,n)=>F(e,n)),D=E.map((t,n)=>I(e,n)),O=R(e,ee()),k=t.result;return(0,H.jsxs)(o,{title:`数学小勇士 - 游戏平台`,children:[(0,H.jsx)(`style`,{children:K}),(0,H.jsxs)(`div`,{className:`mh-app`,children:[t.screen===`home`&&(0,H.jsx)(J,{total:L(e),sound:e.sound,speech:e.speech,dailyBest:O,stars:T,unlocked:D,onToggleSound:b,onToggleSpeech:x,onStartLevel:u,onStartDaily:d,onOpenReset:S}),t.screen===`game`&&(0,H.jsxs)(`section`,{className:`mh-screen`,"aria-label":`数学小勇士对局`,children:[(0,H.jsxs)(`div`,{className:`mh-hud`,children:[(0,H.jsxs)(`span`,{className:i(`m-pill`,`mh-hearts`,t.heartsPulseOn&&`pulse`),"aria-label":`剩余生命 ${t.hearts} 颗心`,children:[`❤️`.repeat(t.hearts),`🤍`.repeat(Math.max(0,3-t.hearts))]}),(0,H.jsx)(`span`,{className:`m-pill`,"aria-live":`polite`,children:t.mode===`level`?`🎯 ${t.solved}/${t.goal}`:`🎯 答对 ${t.solved}`}),(0,H.jsx)(`div`,{className:`m-spacer`}),(0,H.jsxs)(`span`,{className:`m-pill`,children:[t.score,` 分`]}),(0,H.jsx)(`button`,{type:`button`,className:`m-icon-btn`,"aria-label":`暂停`,onClick:h,children:`⏸️`})]}),(0,H.jsxs)(`div`,{ref:n,className:i(`mh-area`,t.shakeOn&&`shake`),onContextMenu:e=>e.preventDefault(),children:[(0,H.jsx)(`div`,{className:i(`mh-combo`,t.comboPop&&`pop`),children:t.comboPop?.text},t.comboPop?.nonce??0),(0,H.jsx)(`div`,{ref:r,className:`mh-wall`,children:(0,H.jsx)(`span`,{ref:a,className:i(`mh-hero`,t.throwNonce>0&&`throw`),children:(0,H.jsx)(s,{sheet:U,index:12,className:`size-[clamp(56px,14vw,76px)] drop-shadow-md`,fallback:`🦸`})},t.throwNonce)}),t.monsters.map(e=>(0,H.jsx)(q,{registerEl:c,...e},e.id)),t.fireballs.map(e=>(0,H.jsx)(`div`,{ref:t=>{l(e.id,t)},className:`m-fireball`,style:{left:e.x,top:e.y},children:(0,H.jsx)(s,{sheet:U,index:13,className:`size-8`,fallback:`🔥`})},e.id)),t.effects.map(e=>e.kind===`explosion`?(0,H.jsx)(`div`,{"aria-hidden":!0,className:`m-explosion`,style:{left:e.x,top:e.y}},e.id):(0,H.jsx)(`div`,{className:`m-float-text`,style:{left:e.x,top:e.y,color:e.color},children:e.text},e.id))]}),(0,H.jsx)(`div`,{className:`mh-answer-bar`,children:(0,H.jsx)(`div`,{className:i(`mh-answer`,t.answer.cls!==``&&t.answer.cls),children:t.answer.text},t.answer.nonce)}),(0,H.jsx)(`div`,{className:`mh-keypad`,children:(0,H.jsxs)(`div`,{className:`m-kp-grid`,children:[[1,2,3,4,5,6,7,8,9].map(e=>(0,H.jsx)(`button`,{type:`button`,className:`m-kp`,onClick:()=>_(String(e)),children:e},e)),(0,H.jsx)(`button`,{type:`button`,className:`m-kp del`,"aria-label":`退格`,onClick:v,children:`⌫`}),(0,H.jsx)(`button`,{type:`button`,className:`m-kp`,onClick:()=>_(`0`),children:`0`}),(0,H.jsx)(`button`,{type:`button`,className:`m-kp ok`,"aria-label":`确认答案`,onClick:y,children:`✔️`})]})}),t.phase===`paused`&&t.modal===null&&(0,H.jsx)(`div`,{className:`m-overlay`,children:(0,H.jsxs)(`div`,{className:`m-card`,role:`dialog`,"aria-modal":`true`,"aria-label":`暂停中`,children:[(0,H.jsx)(`h2`,{children:`⏸️ 暂停中`}),(0,H.jsx)(`button`,{type:`button`,className:`m-btn green`,onClick:g,children:`继续游戏`}),(0,H.jsx)(`button`,{type:`button`,className:`m-btn blue`,onClick:m,children:`返回选关`})]})})]}),t.screen===`result`&&k&&(0,H.jsx)(`section`,{className:`mh-screen mh-result`,"aria-label":`结算`,children:(0,H.jsxs)(`div`,{className:`m-card`,children:[(0,H.jsx)(`div`,{className:`m-rEmoji`,"aria-hidden":!0,children:k.emoji}),(0,H.jsx)(`h2`,{className:`mh-r-title`,children:k.title}),(0,H.jsx)(`div`,{className:`m-rStars`,"aria-label":k.kind===`level`?`${k.stars} 星`:`每日挑战`,children:k.kind===`level`&&[0,1,2].map(e=>(0,H.jsx)(`i`,{className:e<k.stars?`on`:`off`,style:{animationDelay:`${(.15+e*.3).toFixed(2)}s`},children:e<k.stars?`⭐`:`☆`},e))}),(0,H.jsxs)(`div`,{className:`m-rStats`,children:[(0,H.jsxs)(`div`,{className:`m-stat`,children:[(0,H.jsx)(`span`,{children:`答对`}),(0,H.jsxs)(`b`,{children:[k.solved,` 题`]})]}),(0,H.jsxs)(`div`,{className:`m-stat`,children:[(0,H.jsx)(`span`,{children:`最高连击`}),(0,H.jsxs)(`b`,{children:[`x`,k.bestCombo]})]}),(0,H.jsxs)(`div`,{className:`m-stat`,children:[(0,H.jsx)(`span`,{children:`得分`}),(0,H.jsxs)(`b`,{children:[k.score,` 分`]})]}),k.kind===`daily`&&(0,H.jsxs)(`div`,{className:`m-stat`,children:[(0,H.jsx)(`span`,{children:`今日最佳`}),(0,H.jsxs)(`b`,{children:[k.dailyBest,` 题`]})]})]}),(0,H.jsxs)(`div`,{className:`m-rBtns`,children:[k.showNext&&(0,H.jsx)(`button`,{type:`button`,className:`m-btn green`,onClick:f,children:`下一关 ▶`}),(0,H.jsx)(`button`,{type:`button`,className:`m-btn`,onClick:p,children:`再玩一次`}),(0,H.jsx)(`button`,{type:`button`,className:`m-btn blue`,onClick:m,children:`返回选关`})]})]})}),t.modal===`tip`&&(0,H.jsx)(`div`,{className:`m-overlay`,children:(0,H.jsxs)(`div`,{className:`m-card`,role:`dialog`,"aria-modal":`true`,"aria-label":`怎么玩`,children:[(0,H.jsxs)(`div`,{className:`m-modal-text`,children:[(0,H.jsx)(`h3`,{children:`🎮 怎么玩`}),(0,H.jsxs)(`p`,{children:[`一只小怪兽举着`,(0,H.jsx)(`b`,{children:`算式`}),`从天而降。`,(0,H.jsx)(`br`,{}),`心算答案，在下方键盘`,(0,H.jsx)(`b`,{children:`输入数字`}),`，`,(0,H.jsx)(`br`,{}),`按 `,(0,H.jsx)(`b`,{children:`✔️`}),` 或回车键开炮！`]}),(0,H.jsxs)(`p`,{children:[(0,H.jsx)(`b`,{children:`每题只有一次机会！`}),(0,H.jsx)(`br`,{}),`打错或来不及，怪兽就会撞进城堡，`,(0,H.jsx)(`br`,{}),`丢一颗心 ❤️`]}),(0,H.jsxs)(`p`,{children:[`守住 3 颗心、答完题目，`,(0,H.jsx)(`br`,{}),`就能拿满 3 颗星 ⭐`]})]}),(0,H.jsx)(`div`,{className:`m-modal-btns`,children:(0,H.jsx)(`button`,{type:`button`,className:`m-btn sm`,onClick:g,children:`开始冒险！`})})]})}),t.modal===`reset`&&(0,H.jsx)(`div`,{className:`m-overlay`,children:(0,H.jsxs)(`div`,{className:`m-card`,role:`dialog`,"aria-modal":`true`,"aria-label":`重置进度`,children:[(0,H.jsxs)(`div`,{className:`m-modal-text`,children:[(0,H.jsx)(`h3`,{children:`🗑️ 重置进度`}),(0,H.jsx)(`p`,{children:`确定要清空全部星星和每日记录吗？`})]}),(0,H.jsxs)(`div`,{className:`m-modal-btns`,children:[(0,H.jsx)(`button`,{type:`button`,className:`m-btn blue sm`,onClick:C,children:`取消`}),(0,H.jsx)(`button`,{type:`button`,className:`m-btn sm`,onClick:w,children:`清空`})]})]})})]})]})}export{Y as default};