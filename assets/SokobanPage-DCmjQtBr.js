import{D as e,_ as t,s as n,u as r,w as i}from"./index-CqW4aOJ5.js";import{t as a}from"./GameShell-p3HhYPoB.js";import{t as o}from"./GameSprite-DL5PCMjJ.js";var s=e(i()),c=`/games/assets/warehouse-BE4XAhwf.webp`,l=[{name:`入门`,from:1,to:20},{name:`进阶`,from:21,to:40},{name:`挑战`,from:41,to:60}],u={up:{dx:0,dy:-1},down:{dx:0,dy:1},left:{dx:-1,dy:0},right:{dx:1,dy:0}};function d(e,t){return t*100+e}function f(e){let t=e.replace(/\r/g,``).split(`
`),n=t.length,r=0;t.forEach(e=>{r=Math.max(r,e.length)});let i=new Set,a=new Set,o=new Set,s=null;if(t.forEach((e,t)=>{for(let n=0;n<e.length;n+=1){let r=d(n,t),c=e[n];c===`#`?i.add(r):c===`@`?s={x:n,y:t}:c===`+`?(s={x:n,y:t},a.add(r)):c===`$`?o.add(r):c===`*`?(o.add(r),a.add(r)):c===`.`&&a.add(r)}}),!s)throw Error(`关卡缺少玩家起点`);if(o.size===0)throw Error(`关卡缺少箱子`);if(o.size!==a.size)throw Error(`箱子数与目标点数不一致`);return{width:r,height:n,walls:i,goals:a,boxes:o,player:s}}function p(e){return{player:{x:e.player.x,y:e.player.y},boxes:new Set(e.boxes),moves:0,pushes:0,history:[]}}function m(e,t,n){let r=u[n];if(!r)return{moved:!1,pushed:!1,game:e};let i=e.player.x+r.dx,a=e.player.y+r.dy,o=d(i,a);if(t.walls.has(o))return{moved:!1,pushed:!1,game:e};let s=e.boxes,c=!1,l=null,f=null;if(e.boxes.has(o)){if(f=d(i+r.dx,a+r.dy),t.walls.has(f)||e.boxes.has(f))return{moved:!1,pushed:!1,game:e};c=!0,l=o,s=new Set(e.boxes),s.delete(o),s.add(f)}return{moved:!0,pushed:c,game:{player:{x:i,y:a},boxes:s,moves:e.moves+1,pushes:e.pushes+ +!!c,history:e.history.concat([{player:e.player,boxFrom:l,boxTo:f}])}}}function h(e){if(e.history.length===0)return{moved:!1,pushed:!1,game:e};let t=e.history[e.history.length-1],n=new Set(e.boxes);return t.boxFrom!==null&&t.boxTo!==null&&(n.delete(t.boxTo),n.add(t.boxFrom)),{moved:!0,pushed:!1,game:{player:{x:t.player.x,y:t.player.y},boxes:n,moves:e.moves-1,pushes:e.pushes-+(t.boxFrom!==null&&t.boxTo!==null),history:e.history.slice(0,-1)}}}function g(e,t){for(let n of t.goals)if(!e.boxes.has(n))return!1;return!0}function _(e,t){let n=[];for(let r of e.boxes){if(t.goals.has(r))continue;let e=r%100,i=Math.floor(r/100),a=t.walls.has(d(e,i-1))||t.walls.has(d(e,i+1)),o=t.walls.has(d(e-1,i))||t.walls.has(d(e+1,i));a&&o&&n.push(r)}return n}function v(e){let t=l.find(t=>e>=t.from&&e<=t.to);return t?t.name:`挑战`}function y(e,t){let n=Number.parseInt(e??``,10);return Number.isFinite(n)&&n>0?n:t}function b(e,t){return Math.min(y(e,1),Math.max(t,1))}function x(e,t){return e>0&&e<=t?null:t}var S=`####
# .#
#  ###
#*@  #
#  $ #
#  ###
####,######
#    #
# #@ #
# $* #
# .* #
#    #
######,  ####
###  ####
#     $ #
# #  #$ #
# . .#@ #
#########,########
#      #
# .**$@#
#      #
#####  #
    ####, #######
 #     #
 # .$. #
## $@$ #
#  .$. #
#      #
########,###### #####
#    ###   #
# $$     #@#
# $ #...   #
#   ########
#####,#######
#     #
# .$. #
# $.$ #
# .$. #
# $.$ #
#  @  #
#######,  ######
  # ..@#
  # $$ #
  ## ###
   # #
   # #
#### #
#    ##
# #   #
#   # #
###   #
  #####,#####
#.  ##
#@$$ #
##   #
 ##  #
  ##.#
   ###,      #####
      #.  #
      #.# #
#######.# #
# @ $ $ $ #
# # # # ###
#       #
#########,  ######
  #    #
  # ##@##
### # $ #
# ..# $ #
#       #
#  ######
####,#####
#   ##
# $  #
## $ ####
 ###@.  #
  #  .# #
  #     #
  #######,####
#. ##
#.@ #
#. $#
##$ ###
 # $  #
 #    #
 #  ###
 ####,#######
#     #
# # # #
#. $*@#
#   ###
#####,     ###
######@##
#    .* #
#   #   #
#####$# #
    #   #
    #####, ####
 #  ####
 #     ##
## ##   #
#. .# @$##
#   # $$ #
#  .#    #
##########,#####
# @ #
#...#
#$$$##
#    #
#    #
######,#######
#     #
#. .  #
# ## ##
#  $ #
###$ #
  #@ #
  #  #
  ####,########
#   .. #
#  @$$ #
##### ##
   #  #
   #  #
   #  #
   ####,#######
#     ###
#  @$$..#
#### ## #
  #     #
  #  ####
  #  #
  ####,####
#  ####
# . . #
# $$#@#
##    #
 ######,#####
#   ###
#. .  #
#   # #
## #  #
 #@$$ #
 #    #
 #  ###
 ####,#######
#  *  #
#     #
## # ##
 #$@.#
 #   #
 #####,# #####
  #   #
###$$@#
#   ###
#     #
# . . #
#######, ####
 #  ###
 # $$ #
##... #
#  @$ #
#   ###
#####, #####
 # @ #
 #   #
###$ #
# ...#
# $$ #
###  #
  ####,######
#   .#
# ## ##
#  $$@#
# #   #
#.  ###
#####,#####
#   #
# @ #
# $$###
##. . #
 #    #
 ######,     #####
     #   ##
     #    #
 ######   #
##     #. #
# $ $ @  ##
# ######.#
#        #
##########,####
#  ###
# $$ #
#... #
# @$ #
#   ##
#####,  ####
 ##  #
##@$.##
# $$  #
# . . #
###   #
  #####, ####
##  ###
#     #
#.**$@#
#   ###
##  #
 ####,#######
#. #  #
#  $  #
#. $#@#
#  $  #
#. #  #
#######,  ####
###  ####
#       #
#@$***. #
#       #
#########,  ####
 ##  #
 #. $#
 #.$ #
 #.$ #
 #.$ #
 #. $##
 #   @#
 ##   #
  #####,####
#  ############
# $ $ $ $ $ @ #
# .....       #
###############,      ###
##### #.#
#   ###.#
#   $ #.#
# $  $  #
#####@# #
    #   #
    #####,##########
#        #
# ##.### #
# # $$ . #
# . @$## #
#####    #
    ######,#####
#   ####
# # # .#
#    $ ###
### #$.  #
#   #@   #
# # ######
#   #
#####, #####
 #   #
##   ##
# $$$ #
# .+. #
#######,#######
#     #
#@$$$ ##
#  #...#
##    ##
 ######,   ####
   #  #
   #@ #
####$.#
#   $.#
# # $.#
#    ##
######,     ####
     # @#
     #  #
###### .#
#   $  .#
#  $$# .#
#    ####
###  #
  ####,'Duh!'
#####
#@$.#
#####,######
#... #
#  $ #
# #$##
#  $ #
#  @ #
######, ######
##    #
#  ## #
# # $ #
#  * .#
## #@##
 #   #
 #####,  #######
###     #
# $ $   #
# ### #####
# @ . .   #
#   ###   #
##### #####,######
#  @ #
#  # ##
# .#  ##
# .$$$ #
# .#   #
####   #
   #####,######
# @  #
# $# #
# $  #
# $ ##
### ####
 #  #  #
 #...  #
 #     #
 #######,  ####
###  #####
#  $  @..#
# $    # #
### #### #
  #      #
  ########,####
#  ###
#    ###
#  $*@ #
### .# #
  #    #
  ######,  ####
### @#
#  $ #
#  *.#
#  *.#
#  $ #
###  #
  ####, #####
##. .##
# * * #
#  #  #
# $ $ #
## @ ##
 #####,      ######
      #    #
  ##### .  #
###  ###.  #
# $  $  . ##
# @$$ # . #
##    #####
 ######,########
# @ #  #
#      #
#####$ #
    #  ###
 ## #$ ..#
 ## #  ###
    ####,#####
#   ###
#  $  #
##* . #
 #   @#
 ######,  ####
  #  #
  #@ #
  #  #
### ####
#    * #
#  $   #
#####. #
    ####,####
#  ####
#.*$  #
# .$# #
## @  #
 #   ##
 #####,############
#          #
# ####### @##
# #         #
# #  $   #  #
# $$ #####  #
###  # # ...#
  #### #    #
       ######, #########
 #       #
##@##### #
#  #   # #
#  #   $.#
#  ##$##.#
##$##  #.#
#   $  #.#
#   #  ###
########`.split(`,`);function C(){return S.length}var w=`sokoban-unlocked-level`,T=`sokoban-current-level`,E=`sokoban-best-`,D={ArrowUp:`up`,ArrowDown:`down`,ArrowLeft:`left`,ArrowRight:`right`,w:`up`,s:`down`,a:`left`,d:`right`,W:`up`,S:`down`,A:`left`,D:`right`},O=24;function k(e){return E+e}function A(){return b(n(w),C())}function j(e){return y(n(k(e)),0)}function M(e,t){let n=x(j(e),t);return n!==null&&(r(k(e),String(n)),!0)}function N(e){r(T,String(e))}function P(e){let t=f(S[e-1]);return{level:e,levelData:t,game:p(t),best:j(e),winOpen:!1,levelsOpen:!1,winTitle:`全部归位！`,resultMoves:0,resultPushes:0,resultBest:0,showNext:!0,unlocked:1}}function F(){return{...P(Math.min(Math.max(y(n(T),1),1),Math.max(A(),1),Math.max(C(),1))),unlocked:A()}}function I(){let[e,t]=(0,s.useState)(F),n=(0,s.useRef)(e);n.current=e;let i=(0,s.useRef)(null),a=(0,s.useCallback)(e=>{n.current=e,t(e)},[]),o=(0,s.useCallback)(e=>{e<1||e>C()||(N(e),a(P(e)))},[a]),c=(0,s.useCallback)((e,t)=>{let n=M(e.level,t.moves),i=A();e.level>=i&&r(w,String(e.level+1));let o=j(e.level);a({...e,game:t,winOpen:!0,winTitle:n?`新纪录！全部归位！`:`全部归位！`,resultMoves:t.moves,resultPushes:t.pushes,resultBest:o,showNext:!(C()>0&&e.level>=C())})},[a]),l=(0,s.useCallback)(e=>{let t=n.current,r=m(t.game,t.levelData,e);r.moved&&(g(r.game,t.levelData)?c(t,r.game):a({...t,game:r.game}))},[a,c]),u=(0,s.useCallback)(()=>{let e=n.current,t=h(e.game);t.moved&&a({...e,game:t.game})},[a]),d=(0,s.useCallback)(()=>{o(n.current.level)},[o]),f=(0,s.useCallback)(()=>{a({...n.current,unlocked:A(),levelsOpen:!0})},[a]),p=(0,s.useCallback)(()=>{a({...n.current,levelsOpen:!1})},[a]),v=(0,s.useCallback)(e=>{o(e)},[o]);return(0,s.useEffect)(()=>{let e=e=>{let t=n.current;if(t.winOpen||t.levelsOpen)return;let r=D[e.key];r?(e.preventDefault(),l(r)):(e.key===`Backspace`||e.key===`z`||e.key===`Z`)&&(e.preventDefault(),u())};return window.addEventListener(`keydown`,e),()=>window.removeEventListener(`keydown`,e)},[l,u]),(0,s.useEffect)(()=>{let e=i.current;if(!e)return;let t=0,n=0,r=!1,a=!1,o=e=>{let i=e.touches[0];i&&(t=i.clientX,n=i.clientY,r=!0,a=!1)},s=e=>{if(!r||a){r=!1;return}let i=e.changedTouches[0];if(!i)return;let o=i.clientX-t,s=i.clientY-n;r=!1,Math.max(Math.abs(o),Math.abs(s))<O||(a=!0,l(Math.abs(o)>Math.abs(s)?o>0?`right`:`left`:s>0?`down`:`up`))};return e.addEventListener(`touchstart`,o),e.addEventListener(`touchend`,s),()=>{e.removeEventListener(`touchstart`,o),e.removeEventListener(`touchend`,s)}},[l]),(0,s.useEffect)(()=>{N(n.current.level)},[]),{state:e,boardRef:i,deadBoxes:(0,s.useMemo)(()=>_(e.game,e.levelData),[e.game,e.levelData]),solved:(0,s.useMemo)(()=>g(e.game,e.levelData),[e.game,e.levelData]),move:l,undo:u,restart:d,openLevels:f,closeLevels:p,selectLevel:v}}var L=t(),R={src:c,columns:3},z={backgroundImage:`radial-gradient(circle at 20% 8%, rgba(245, 158, 66, 0.1), transparent 44%), radial-gradient(circle at 84% 90%, rgba(120, 90, 40, 0.16), transparent 46%), linear-gradient(180deg, #1d1913 0%, #171410 100%)`},B=`
.sk-page {
  --sk-bg: #171410;
  --sk-panel: #252017;
  --sk-panel-muted: #1d1913;
  --sk-border: #3e3628;
  --sk-text: #f6f1e6;
  --sk-muted: #a99c85;
  --sk-primary: #f59e42;
  --sk-primary-soft: rgba(245, 158, 66, 0.16);
  --sk-wall: #675143;
  --sk-wall-edge: #ad8d6c;
  --sk-goal: #f5b942;
  --sk-box: #c98b3f;
  --sk-box-goal: #34d399;
  --sk-shadow: 0 18px 40px rgba(10, 7, 3, 0.55);
  --sk-shadow-soft: 0 10px 24px rgba(10, 7, 3, 0.4);
  --sk-radius-lg: 24px;
  --sk-radius-md: 16px;
  min-height: 100dvh;
  color: var(--sk-text);
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.sk-shell {
  width: min(100%, 560px);
  height: 100dvh;
  margin: 0 auto;
  padding: max(16px, env(safe-area-inset-top)) 16px max(18px, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sk-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sk-eyebrow,
.sk-label {
  margin: 0;
  color: var(--sk-muted);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sk-title {
  margin: 4px 0 0;
  line-height: 1.08;
  color: var(--sk-text);
  /* 静态线标题为 UA 默认粗体，Tailwind preflight 会重置为 inherit，这里显式补回 */
  font-weight: 700;
}
.sk-title-main { font-size: 30px; }
.sk-title-modal { font-size: 26px; }
.sk-level-pill {
  min-width: 84px;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--sk-primary-soft);
  color: var(--sk-primary);
  font-weight: 800;
}
.sk-scoreboard {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.sk-score-card {
  min-width: 0;
  min-height: 64px;
  padding: 10px 9px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  box-shadow: var(--sk-shadow-soft);
}
.sk-score-card strong {
  display: block;
  margin-top: 6px;
  font-size: 20px;
  line-height: 1;
}
.sk-board-section {
  /* 棋盘按剩余高度和行列比缩放，短屏保留最低可玩高度。 */
  container-type: size;
  flex: 1;
  min-height: 246px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.sk-board {
  width: min(100%, 460px, calc(100cqh * var(--sk-cols) / var(--sk-rows)));
  aspect-ratio: calc(var(--sk-cols, 8) / var(--sk-rows, 6));
  display: grid;
  grid-template-columns: repeat(var(--sk-cols, 8), minmax(0, 1fr));
  grid-template-rows: repeat(var(--sk-rows, 6), minmax(0, 1fr));
  gap: clamp(2px, 0.7vw, 4px);
  padding: clamp(10px, 2.6vw, 16px);
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-lg);
  background: rgba(29, 25, 19, 0.88);
  box-shadow: var(--sk-shadow);
  touch-action: none;
}
.sk-cell {
  min-width: 0;
  min-height: 0;
  position: relative;
  border-radius: clamp(3px, 1vw, 7px);
}
/* 室内铺木板，墙外空格透出底色。 */
.sk-floor {
  background:
    linear-gradient(90deg, transparent 48%, #1b130a55 49% 51%, transparent 52%),
    repeating-linear-gradient(90deg, #fff1c506 0 2%, transparent 3% 17%),
    linear-gradient(135deg, #503723, #392719);
  box-shadow: inset 0 1px #f4b57326, inset 0 -2px #1d110c44;
}
.sk-floor:nth-child(odd) { background-position: 85% 0; background-size: 145% 100%, 76% 100%, 100% 100%; }
.sk-cell.sk-wall {
  background:
    linear-gradient(transparent 44%, #443022 45% 50%, #f3d29c77 51% 54%, transparent 55%),
    linear-gradient(90deg, transparent 47%, #443022 48% 52%, #dabc9477 53% 55%, transparent 56%) bottom / 100% 50% no-repeat,
    linear-gradient(135deg, var(--sk-wall-edge), var(--sk-wall));
  box-shadow: inset 0 2px #f9deb874, inset 0 -3px #37271a8c, inset 1px 0 #fad69b35;
}
.sk-wall:nth-child(3n) { --sk-wall-edge: #9c8069; }
@media (prefers-reduced-motion: no-preference) {
  .sk-player > span { animation: sk-step 140ms ease-out; }
  .sk-player.sk-push > span { animation: sk-heave 180ms ease-out; }
  .sk-arrived > span { animation: sk-settle 240ms ease-out; }
}
@keyframes sk-step { 50% { transform: translateY(-8%) rotate(-5deg); } }
@keyframes sk-heave { 45% { transform: scale(1.08,.9) translateY(5%); } }
@keyframes sk-settle { 45% { transform: scale(.85); } 80% { transform: scale(1.04); } }
.sk-cell.sk-goal::before {
  content: "";
  position: absolute;
  inset: 19%;
  border: 2px dashed var(--sk-goal);
  border-radius: 50%;
  background: radial-gradient(circle, #fff1ac 0 23%, #ffc444 24% 31%, #372215 33% 100%);
  box-shadow: 0 0 8px #f5b94244;
}
.sk-cell.sk-player.sk-goal::before,
.sk-cell.sk-box.sk-goal::before {
  inset: 0;
  border-style: solid;
  border-radius: inherit;
  background: transparent;
}
.sk-cell.sk-box.sk-goal::before {
  border-color: #8dffce;
}
.sk-cell.sk-box {
  background: var(--sk-box);
  box-shadow: inset 0 0 0 1px rgba(255, 224, 170, 0.55), 0 2px 6px rgba(10, 7, 3, 0.4);
}
.sk-cell.sk-box.sk-goal {
  background: var(--sk-box-goal);
  box-shadow: inset 0 0 0 1px rgba(209, 250, 229, 0.6), 0 0 14px rgba(52, 211, 153, 0.35);
}
/* 死角死箱：暗红警示并轻抖一下，提示这条推动已无解 */
.sk-cell.sk-box.sk-dead {
  background: linear-gradient(150deg, #c2604f 0%, #8f3a2c 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 190, 178, 0.5), 0 2px 6px rgba(10, 7, 3, 0.4);
  animation: sk-dead-nudge 420ms ease;
}
@keyframes sk-dead-nudge {
  0%, 100% { transform: translateX(0); }
  30% { transform: translateX(-2px); }
  70% { transform: translateX(2px); }
}
.sk-cell.sk-dead > span {
  filter: hue-rotate(-35deg) saturate(1.6);
}
.sk-cell.sk-dead::after {
  content: "!";
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: white;
  font-weight: 900;
  text-shadow: 0 1px 3px #630b00;
}
/* 死角温和提示条：引导撤销或重开，不阻断操作 */
.sk-deadlock-hint {
  margin: 0;
  padding: 10px 14px;
  border: 1px solid rgba(229, 138, 122, 0.55);
  border-radius: var(--sk-radius-md);
  background: rgba(143, 58, 44, 0.22);
  color: #f0b3a6;
  font-size: 14px;
  font-weight: 700;
  text-align: center;
}
.sk-dpad {
  display: grid;
  grid-template-columns: repeat(3, minmax(72px, 96px));
  grid-template-rows: repeat(2, minmax(46px, auto));
  gap: 8px;
  justify-content: center;
}
.sk-dpad-btn {
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  color: var(--sk-text);
  font: inherit;
  font-size: 22px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: var(--sk-shadow-soft);
  transition: transform 100ms ease;
}
.sk-dpad-btn:active {
  transform: scale(0.94);
}
.sk-hint-text {
  margin: 0;
  color: var(--sk-muted);
  font-size: 13px;
  line-height: 1.55;
  text-align: center;
}
.sk-action-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.sk-ghost-btn {
  min-height: 48px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: rgba(37, 32, 23, 0.85);
  color: var(--sk-text);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--sk-shadow-soft);
  transition: transform 120ms ease, opacity 120ms ease;
}
.sk-ghost-btn:active {
  transform: scale(0.97);
}
.sk-ghost-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.sk-overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: 16px 16px max(16px, env(safe-area-inset-bottom));
  background: rgba(8, 6, 3, 0.6);
  backdrop-filter: blur(8px);
}
.sk-modal-card {
  width: min(100%, 460px);
  padding: 24px;
  border: 1px solid var(--sk-border);
  border-radius: 28px;
  background: #282219;
  box-shadow: 0 30px 70px rgba(10, 7, 3, 0.65);
}
.sk-result-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.sk-result-grid > div {
  padding: 12px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: var(--sk-panel-muted);
}
.sk-result-grid strong {
  display: block;
  margin-top: 6px;
  font-size: 20px;
}
.sk-modal-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 18px;
}
.sk-modal-actions .sk-primary-btn:only-child {
  grid-column: 1 / -1;
}
.sk-primary-btn {
  min-height: 52px;
  border: 0;
  border-radius: var(--sk-radius-md);
  background: var(--sk-primary);
  color: #2a1a06;
  font: inherit;
  font-size: 16px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 14px 28px rgba(245, 158, 66, 0.25);
  transition: transform 120ms ease;
}
.sk-primary-btn:active {
  transform: scale(0.97);
}
.sk-level-groups {
  margin-top: 16px;
  max-height: 44vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sk-level-group-title {
  margin: 0;
  color: var(--sk-muted);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sk-level-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-top: 8px;
}
.sk-level-item {
  min-height: 48px;
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-radius-md);
  background: var(--sk-panel-muted);
  color: var(--sk-text);
  font: inherit;
  font-weight: 800;
  cursor: pointer;
}
.sk-level-item.sk-current {
  background: var(--sk-primary);
  color: #2a1a06;
  border-color: var(--sk-primary);
}
.sk-level-item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.sk-level-credit {
  margin: 14px 0 0;
  color: var(--sk-muted);
  font-size: 12px;
  text-align: center;
}
/* 移动端顶部为悬浮返回按钮预留安全区，避免页头标题被遮挡 */
@media (max-width: 680px) {
  .sk-header { padding-left: 60px; align-items: center; }
}
@media (max-height: 710px) {
  .sk-shell { gap: 7px; padding-bottom: max(10px, env(safe-area-inset-bottom)); }
}
@media (max-width: 360px) {
  .sk-shell {
    padding-left: 10px;
    padding-right: 10px;
  }
}
`;function V(e){let t=new Set,n=[e.player];for(;n.length;){let{x:r,y:i}=n.pop(),a=d(r,i);r<0||i<0||r>=e.width||i>=e.height||e.walls.has(a)||t.has(a)||(t.add(a),n.push({x:r-1,y:i},{x:r+1,y:i},{x:r,y:i-1},{x:r,y:i+1}))}return t}function H(){let{state:e,boardRef:t,deadBoxes:n,solved:r,move:i,undo:c,restart:u,openLevels:f,closeLevels:p,selectLevel:m}=I(),{levelData:h,game:g}=e,_=(0,s.useMemo)(()=>V(h),[h]),y=g.history[g.history.length-1],b=(0,s.useMemo)(()=>new Set(n),[n]),x=n.length===0||r,S=[];for(let e=0;e<h.height;e+=1)for(let t=0;t<h.width;t+=1){let n=d(t,e),r=[`sk-cell`];h.walls.has(n)?r.push(`sk-wall`):_.has(n)&&r.push(`sk-floor`);let i=h.goals.has(n),a=g.boxes.has(n),s=g.player.x===t&&g.player.y===e;i&&r.push(`sk-goal`),a&&(r.push(`sk-box`),i&&y?.boxTo===n&&r.push(`sk-arrived`),b.has(n)&&r.push(`sk-dead`)),s&&r.push(`sk-player`),s&&y?.boxFrom===n&&r.push(`sk-push`),S.push((0,L.jsxs)(`div`,{className:r.join(` `),children:[s&&(0,L.jsx)(o,{sheet:R,index:0,className:`size-full drop-shadow-md`,fallback:`👷`}),a&&(0,L.jsx)(o,{sheet:R,index:i?2:1,className:`size-full`,fallback:i?`✅`:`📦`})]},n))}let C={"--sk-cols":String(h.width),"--sk-rows":String(h.height)};return(0,L.jsxs)(a,{title:`推箱子 - 游戏平台`,children:[(0,L.jsx)(`style`,{children:B}),(0,L.jsxs)(`div`,{className:`sk-page`,style:z,children:[(0,L.jsxs)(`main`,{className:`sk-shell`,"aria-label":`推箱子`,inert:e.levelsOpen||e.winOpen,children:[(0,L.jsxs)(`header`,{className:`sk-header`,children:[(0,L.jsxs)(`div`,{children:[(0,L.jsx)(`p`,{className:`sk-eyebrow`,children:`Sokoban`}),(0,L.jsx)(`h1`,{className:`sk-title sk-title-main`,children:`推箱子`})]}),(0,L.jsx)(`div`,{className:`sk-level-pill`,"aria-label":`当前关卡`,children:(0,L.jsxs)(`span`,{children:[v(e.level),` · 第 `,e.level,` 关`]})})]}),(0,L.jsxs)(`section`,{"aria-label":`本局状态`,className:`sk-scoreboard`,children:[(0,L.jsxs)(`article`,{className:`sk-score-card`,children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`步数`}),(0,L.jsx)(`strong`,{children:g.moves})]}),(0,L.jsxs)(`article`,{className:`sk-score-card`,children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`推数`}),(0,L.jsx)(`strong`,{children:g.pushes})]}),(0,L.jsxs)(`article`,{className:`sk-score-card`,children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`本关最少步`}),(0,L.jsx)(`strong`,{children:e.best>0?e.best:`--`})]})]}),(0,L.jsx)(`section`,{className:`sk-board-section`,"aria-label":`仓库`,children:(0,L.jsx)(`div`,{ref:t,className:`sk-board`,"aria-live":`polite`,style:C,children:S})}),!x&&(0,L.jsx)(`p`,{className:`sk-deadlock-hint`,children:`有个箱子卡在角落推不动啦，点「撤销」退一步，或「重开」再来一次～`}),(0,L.jsxs)(`section`,{"aria-label":`方向控制`,className:`sk-dpad`,children:[(0,L.jsx)(`span`,{}),(0,L.jsx)(`button`,{type:`button`,"aria-label":`上`,onClick:()=>i(`up`),className:`sk-dpad-btn`,children:`↑`}),(0,L.jsx)(`span`,{}),(0,L.jsx)(`button`,{type:`button`,"aria-label":`左`,onClick:()=>i(`left`),className:`sk-dpad-btn`,children:`←`}),(0,L.jsx)(`button`,{type:`button`,"aria-label":`下`,onClick:()=>i(`down`),className:`sk-dpad-btn`,children:`↓`}),(0,L.jsx)(`button`,{type:`button`,"aria-label":`右`,onClick:()=>i(`right`),className:`sk-dpad-btn`,children:`→`})]}),(0,L.jsx)(`p`,{className:`sk-hint-text`,children:`把所有箱子推到目标点上：箱子只能推不能拉；滑动棋盘、方向键或十字键移动。`}),(0,L.jsxs)(`footer`,{className:`sk-action-bar`,children:[(0,L.jsx)(`button`,{type:`button`,onClick:c,className:`sk-ghost-btn`,children:`撤销`}),(0,L.jsx)(`button`,{type:`button`,onClick:u,className:`sk-ghost-btn`,children:`重开`}),(0,L.jsx)(`button`,{type:`button`,onClick:f,className:`sk-ghost-btn`,children:`选关`})]})]}),e.winOpen&&(0,L.jsx)(`section`,{className:`sk-overlay`,children:(0,L.jsxs)(`div`,{className:`sk-modal-card`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`sk-win-title`,children:[(0,L.jsx)(`p`,{className:`sk-eyebrow`,children:`Level Clear`}),(0,L.jsx)(`h2`,{id:`sk-win-title`,className:`sk-title sk-title-modal`,children:e.winTitle}),(0,L.jsxs)(`div`,{className:`sk-result-grid`,children:[(0,L.jsxs)(`div`,{children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`本关步数`}),(0,L.jsx)(`strong`,{children:e.resultMoves})]}),(0,L.jsxs)(`div`,{children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`本关推数`}),(0,L.jsx)(`strong`,{children:e.resultPushes})]}),(0,L.jsxs)(`div`,{children:[(0,L.jsx)(`span`,{className:`sk-label`,children:`历史最少步`}),(0,L.jsx)(`strong`,{children:e.resultBest>0?e.resultBest:`--`})]})]}),(0,L.jsxs)(`div`,{className:`sk-modal-actions`,children:[(0,L.jsx)(`button`,{type:`button`,onClick:u,className:`sk-ghost-btn`,children:`再打一遍`}),e.showNext&&(0,L.jsx)(`button`,{type:`button`,onClick:()=>m(e.level+1),className:`sk-primary-btn`,children:`下一关`})]})]})}),e.levelsOpen&&(0,L.jsx)(`section`,{className:`sk-overlay`,children:(0,L.jsxs)(`div`,{className:`sk-modal-card`,role:`dialog`,"aria-modal":`true`,"aria-labelledby":`sk-levels-title`,children:[(0,L.jsx)(`p`,{className:`sk-eyebrow`,children:`Levels`}),(0,L.jsx)(`h2`,{id:`sk-levels-title`,className:`sk-title sk-title-modal`,children:`选择关卡`}),(0,L.jsx)(`div`,{className:`sk-level-groups`,children:l.map(t=>(0,L.jsxs)(s.Fragment,{children:[(0,L.jsxs)(`p`,{className:`sk-level-group-title`,children:[t.name,`（`,t.from,`-`,t.to,`）`]}),(0,L.jsx)(`div`,{className:`sk-level-grid`,children:Array.from({length:t.to-t.from+1},(e,n)=>t.from+n).map(t=>{let n=t>Math.max(e.unlocked,e.level);return(0,L.jsx)(`button`,{type:`button`,disabled:n,onClick:()=>m(t),className:`sk-level-item`+(t===e.level?` sk-current`:``),children:t},t)})})]},t.name))}),(0,L.jsx)(`p`,{className:`sk-level-credit`,children:`关卡：Microban © David W. Skinner`}),(0,L.jsx)(`div`,{className:`sk-modal-actions`,children:(0,L.jsx)(`button`,{type:`button`,onClick:p,className:`sk-primary-btn`,children:`返回游戏`})})]})})]})]})}export{H as default};