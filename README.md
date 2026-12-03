# 游戏平台

## 项目简介

这是一个以静态页面为主的小游戏合集仓库，当前入口页使用统一游戏清单驱动，支持在首页中切换并加载不同子游戏。

仓库存在两条并行技术线：

- **master 静态线**：无构建、原生 JS 多页站，GitHub Pages 随 push 自动部署（现状主线）
- **react 分支 React 线**：React + TypeScript + Vite 单页应用逐步承接大厅与各游戏，其余游戏仍为静态页直跳；构建产物经手动触发 workflow 部署预览

游戏目录 `src/<game>/` 为两线共用：React 线未转换的游戏直接跳静态页，已转换的游戏在 `app/games/<slug>/` 承载（静态版保留，存档互通）。

## 技术组成

- 静态线：HTML、CSS、JavaScript（无构建、零 npm 依赖）
- React 线（react 分支）：React 19、TypeScript、Vite、Tailwind CSS 4、shadcn/ui、Zustand、React Router

## 本地开发（React 线）

```bash
npm install
npm run dev        # http://localhost:5173/games/（路径含 /games/ 前缀，与线上一致）
npm run typecheck  # TypeScript 检查
npm run build      # 产物输出 dist/（含 src/ 静态区拷贝，排除 *.test.js）
npm run preview    # 本地预览构建产物
```

## 当前游戏

- 2048
- 五子棋
- 俄罗斯方块
- 迷宫冒险
- 色觉挑战
- 数字华容道
- 找猫咪
- 一笔画
- 动物翻翻棋
- 转管道
- 点灯
- 扫雷
- 单词大炮
- 数学小勇士
- 点字成诗

## 新增游戏接入规范

新增游戏时，优先遵循以下目录结构（所有游戏目录统一放在 `src/` 下）：

```text
src/<game>/
├── index.html      # 必选，游戏入口页
├── cover.*         # 可选，封面图
├── readme.md       # 可选，游戏说明
└── meta.json       # 可选，扩展元数据
```

接入步骤：

1. 在 `src/` 下新建游戏目录，并确保入口文件是 `src/<game>/index.html`
2. 在 `src/data/games.js` 中新增一条游戏清单记录（React 线大厅读取同一清单，合入后自动出现新卡片）
3. 如果游戏需要持久化数据，统一使用 `src/js/store.js`
4. 游戏页返回首页按钮统一引入 `src/js/game-back.js`（按钮样式随脚本注入，无需额外引入 CSS）
5. localStorage 键名统一使用 `app_game_<slug>_<field>` 格式
6. （react 分支）若该游戏 React 化：按 `app/games/<slug>/` 三件套实现（logic / useXxx / 页面），并在 `app/pages/play/PlayPage.tsx` 的 `GAME_PAGES` 与 `app/lib/catalog.ts` 的 `CONVERTED_GAMES` 登记；卡片配色同步 `app/lib/catalog.ts`

## 统一清单字段

`src/data/games.js` 中每个游戏对象当前维护以下字段：

- `slug`
- `title`
- `path`
- `icon`
- `desc`

## 编码约定

- 仓库内新增和修改的文本文件统一使用 UTF-8
- 本次整理中检查过的核心页面与脚本文件均为 UTF-8
