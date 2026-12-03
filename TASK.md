# 任务清单（TASK）

> 本文件只维护当前仍需关注的任务与最近 5 条已完成任务。
> 规则解释与阶段门控仍以 `AGENTS.md` 为准。

---

## 最近完成

| 任务 ID | 任务名称 | 任务状态 | 最近更新时间 |
| ------- | -------- | -------- | ------------ |
| T076 | 找猫咪画册风格与操作优化（八种猫咪姿势、六个插画场景、界面与拖拽操作） | DONE | 2026-12-02 |
| T075 | 像素鸟/飞机大战 PC 端适配与缺陷修复（用户实测 T074 两游戏反馈：像素鸟打开什么都没有、飞机大战界面不美观；拍板「适配 PC 端」而非下架，因两款键盘操作已齐备且平台含 desktop 游戏）：①flappy-bird style.css 素材路径误写 `../assets/`（解析到不存在的 src/assets）致鸟/管道/开始画面全部隐形——全量改为 `assets/`；PC 布局：游戏列收窄 480px 居中 + overflow hidden（管道 900px 生成点落在列外，宽屏不再屏幕中间突然出现）+ 阴影描边，大分数/开始画面/结算面板/重开按钮随列居中（scoreboard/replay 用负边距，避免与脚本 translateY 内联 transform 冲突）；②plane-battle 画布固定 480×720 无缩放，矮窗口/窄屏被 overflow 裁切——canvas 改 `width:min(100vw, calc((100dvh - 24px) * 2 / 3))` 等比缩放（触屏坐标脚本本就按显示尺寸映射），body 100vh→100dvh；③大厅 custom.css 补两卡 banner 渐变 + 标签配色（休闲=青色系、射击=天蓝系），修复标签裸文字无底色；④smoke 补回归：flappy 校验 style.css 全部 url() 素材存在（防路径回归）、plane 校验画布宽度受视口 min() 约束；⑤验证：全仓 smoke 33/33 + audit 0 错误 + 浏览器实测 ⑥index.html 样式/脚本引用加 ?v=20261014-1（防客户端缓存旧版坏资源，沿用 tetris 惯例）；smoke 补三组回归：flappy 样式表 url() 素材存在性、plane 画布视口 min() 约束、提示条 absolute 覆盖；验证：全仓 smoke 33/33 + audit 0 错误（17 警告均为存量）+ 浏览器实测（大厅标签 computed 样式断言、素材 fetch 全 200、480px 列精确居中、死亡→结算→重开闭环、replay 兜底触发、480×620 矮窗画布 397×596 等比不裁、开局/移动/射击正常）+ 图片识别子代理两轮视觉验收（10+3 张截图全 pass） | DONE | 2026-10-14 |
| T074 | WinForms 游戏复刻迁移两款入库（Recreation 目录 C# 项目 → HTML5）：①flappy-bird 像素鸟——移植 MIT 开源 nebez/floppybird 并原生化（jQuery/jquery.transit/buzz 全部移除：DOM 原生 API + CSS transition 过渡、Web Audio 解码 ogg 音效、cookie 换 localStorage 存档键 flappy-bird-best），物理参数/碰撞盒/奖牌档位与上游一致，保留 footer 上游署名与 LICENSE；②plane-battle 飞机大战——适配原生 JS 开源单文件版为仓库规范结构（拆 index/style/script、全中文注释、四类敌机/等级成长/三道具、开局/受击/护盾三档无敌帧、最高分键 plane-battle-best），导出纯函数（rectsCollide/enemyStats/pickEnemyType/spawnInterval/rollPowerUp 等）供测试；③games.js 注册两卡（device all）+ app.js gameMeta 图标（🐦 休闲 / ✈️ 射击）；④各配 smoke.test.js：flappy 覆盖 stepPhysics 天花板钳制/rotationFromVelocity/birdBox 收缩/isDead 管道缺口与触地/passedPipe/缺口高度边界（200 组随机）/奖牌档位/存档含坏数据与不可用兜底，plane 覆盖矩形碰撞边界/子弹包围盒/敌机成长表（坦克每 3 级 +1 血）/等级解锁随机分布/生成间隔钳制/15% 掉落率大样本校验/存档兜底；⑤验证：全仓 smoke 33/33 + audit 0 错误（新增两游戏 0 告警）+ 浏览器实测（大厅卡片跳转、像素鸟开局→过管计分→死亡结算→replay 重开→最高分写入 localStorage 闭环、飞机大战开局→计分 400→阵亡→最佳分落档→空格重开，两游戏 0 JS 报错）；⑥源目录 D:/Work/gitee/ConvertToMoney/Recreation 已清空（两个 WinForms 项目与两个临时克隆全删） | DONE | 2026-10-14 |
| T073 | 单词大炮朗读时机精调 + 暂停 P 恢复（用户实测反馈三轮收口）：①朗读时机改为「打完最后一个字母立即读」——出词/进视野不再自动朗读（听写卡保留：先听后拼是玩法本身），speakWord 只在 speaking/pending 时才 cancel（空队列 cancel 在部分平台造成可感知启动延迟，拖慢即时性）；②暂停界面「按 P 继续」此前无对应按键处理（仅 F1 可切换），typingKey 补 p/P 恢复分支（playing 态字母键不进该分支，不与打字冲突）；③音色下拉按本地/云端排序标注（⚡·本地零延迟 / ☁️ Online 云端天然 1~2 秒合成延迟，即用户反馈『打完好几秒才读』的根因之一）；④smoke 更新：testSpeechPipeline 改断言（copy 词 spawn/进视野零朗读、打完立即 1 次、静音不读、听写卡保留出词朗读、音色记忆/过滤/降级），新增 testPauseResume（F1 暂停→p/P 恢复→playing 态 p 不切换）；浏览器实测：出词 0 朗读、打完 quickly 同步触发（-0.1ms）、F1 暂停→p 恢复、听写卡 agenda 出词仍读、本地音色排序标注正确（Zira/David⚡前排、Aria☁️靠后）；全仓 31/31 smoke、audit 0 错误 | DONE | 2026-10-13 |
| T048 | 拼音打字乐园内容精化第二批（T046 首批收口）：挑战档 583 条（含双字词 20）+ 进阶档 440 条全部精配插图与例词，e/w 双 100%——9 个子代理分片精配（R1 遇 429 限流重发一次），按既有口径「例词 2-3 字含本字、插图单个常见 emoji（允许 ZWJ 组合）」逐字校验合并（合并脚本试跑先校验、清单全覆盖断言通过才写回）；样式对齐首批（炉→🔥火炉、值→🧹值日、计→🧮计算），管道 loadCurated 保证重生成不丢；smoke 31/31 全绿 + audit 0 错误 + 浏览器实测挑战/进阶档开局渲染、判键、星级连击正常；设计文档决策 6 同步 | DONE | 2026-10-13 |

---

## 当前任务

| 任务 ID | 任务名称 | 任务状态 | 最近更新时间 |
| ------- | -------- | -------- | ------------ |
| T072 | 冰火神庙（森林冰火人 web 版）接入平台（REVIEW 待用户验收；已提交 bc9a9f6 带已知 bug 先行上架，用户后续报障后修复再按同步流程重打）：fw-temples 新增 vite.web.config.ts（root=src/renderer/base=./）+ web-ipc.ts（IpcSdk 的 localStorage 实现，合并/解锁/重置/信封语义对齐桌面版，音量缺省 60/80 修正 CON-BH001 失真）+ main.tsx 无桥装桥分支 + build:web 脚本；GameSelectPage 增 web 宿主专属「返回大厅」按钮（UA 判定，桌面不渲染）；产物 20MB 拷入 src/binghuo-shenmiao + games.js 注册（device desktop）；DES-BH001 补桌面版更新同步流程；验证：typecheck 0 错误 + 源仓 vitest 48/48 + audit 0 错误 + 全仓 smoke 31/31 + 浏览器实测（大厅卡片→游戏选择页→返回大厅回跳、forest-A01 渲染/按键/计时、页面内 ipc 语义逐项断言：合并取最小/钻石并集/解锁不覆盖/历史前插截断20/越界 INVALID_ARGUMENT/损坏键重建/重置保设置、四包选关页装载抽样 + crystal-P02 谜题关画布零错误、刷新进度持久） | REVIEW | 2026-10-13 |
| T077 | React 迁移：大厅+试点+A 组六款+B 组五款+第四批十款（minesweeper/nonogram/pattern-quest/code-robot/sliding-puzzle/math-hero/tetris/breakout/maze/zh-poem）+react 部署 workflow（react 分支已转换 23 款，交接与已知限制见 tasks/T077.md） | DOING | 2026-12-03 |

