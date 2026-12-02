---
doc_id: DES-ARCH001
doc_type: design
module: global
status: approved
last_updated: 2026-12-02
related:
  - doc/requirements/game-hub/react-migration.md
  - doc/design/game-hub/react-migration.md
---

# 跨模块架构：React 线（DES-ARCH001）

> 约束范围：仅 `react` 分支的技术线。master 静态线维持「无构建、CDN 引入、原生 JS」现状，不受本文档任何决策影响。

## 1. 线路定位与迁移策略

- `react` 是长期并行分支：与 master 各自独立演进，待 React 线功能覆盖完整后再由用户决定去留。
- 迁移按批次推进，每批一个任务、独立验收：
  1. **本批（T077）**：工程脚手架 + 大厅 + 试点游戏（2048、贪吃蛇）。
  2. 后续批次：按「A 组（简单 DOM 类）→ B 组（中量级）→ C 组（复杂长流程）」分批转换，每批 3~6 款。
  3. binghuo-shenmiao 已是 React 构建产物，仅需保持静态目录形态，不在转换范围。
- 转换后的游戏：静态版目录（`src/<game>/`）**保留不删**，静态版页面继续可直链访问（smoke 测试与 audit 因此不受影响）；React 线大厅入口切换到 React 路由页。

## 2. 技术栈（对齐 frontend-AGENTS.md 新栈声明）

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 框架 | React + TypeScript + Vite | 版本以仓库锁定（package.json）为准 |
| 样式 | Tailwind CSS 4（CSS-first `@theme`） | 主题 token 集中在 `app/styles/globals.css` |
| 组件库 | shadcn/ui + cva + clsx / tailwind-merge | 组件源码复制进 `app/components/ui/`，CLI 拉取后按需定制 |
| 图标 | lucide-react | 游戏卡片 emoji 图标属于内容数据，不换图标库 |
| 路由 | React Router（`createBrowserRouter`） | 大厅 `/`、游戏页 `/play/:slug` |
| 全局状态 | Zustand（+ immer 中间件） | 仅大厅筛选等跨页面状态；游戏内部状态用 `useReducer` |
| 数据来源 | 本地静态模块 + localStorage | 无后端；不走 Axios |

## 3. 目录结构

React 源码放仓库根 `app/` 目录（frontend-AGENTS 推荐布局的 `src/` 在本仓库被 35 个静态游戏目录占用，按「仓库已有实现以现状为准」原则调整，其余子路径与推荐布局一一对应）：

```text
（仓库根）
├── index.html              # Vite 入口：挂载 React 大厅（react 线重写，静态大厅退场）
├── app/                    # React 线源码（≈ 规则推荐布局的 src/）
│   ├── main.tsx
│   ├── App.tsx
│   ├── router/routes.tsx   # 路由定义
│   ├── pages/              # LobbyPage、play/PlayPage
│   ├── components/ui/      # shadcn/ui 复制组件
│   ├── components/common/  # GameCard、FilterTabs 等业务组件
│   ├── games/              # 每款已转换游戏一个目录（game2048/、snake/…）
│   ├── stores/             # Zustand（useHubFilterStore 等）
│   ├── hooks/              # 自定义 Hook（useRafLoop、useSwipe 等）
│   ├── lib/                # storage.ts（localStorage 封装）、catalog.ts（目录加载）
│   ├── types/              # 领域类型（GameEntry、存档形状）
│   └── styles/globals.css  # Tailwind @theme + shadcn CSS 变量
├── src/                    # 【不动】35 款静态游戏 + 共享脚本/样式/清单（静态区）
├── vite.config.ts          # root=仓库根；base=/games/；publicDir 关闭，构建时插件拷贝 src/
├── package.json / tsconfig.json / components.json
└── dist/                   # 构建产物（gitignore）
```

## 4. 双形态共存与数据流

### 静态区服务（关键机制）

- 开发：Vite dev server 直接服务仓库根下文件，`/src/<game>/index.html` 原样可访问。
- 构建：`publicDir` 关闭（避免测试文件混入产物），由 vite.config 内约 20 行的拷贝插件把 `src/**`（排除 `*.test.js`）复制到 `dist/src/`。相对引用（`../js/game-back.js` 等）在 dev 与产物下均保持原样可用。
- 大厅卡片打开未转换游戏：`<a href="{BASE_URL}src/<game>/index.html">` 真实跳转，与现静态线行为一致；`mobilePath` 特例（五子棋 ≤640px）沿用。
- 已转换游戏：卡片为 Router `<Link to="/play/<slug>">`。

### 游戏注册表

- 事实源仍是 `src/data/games.js`（35 条清单，静态线同源，master 合入即生效）。`app/lib/catalog.ts` 静态导入并类型化它，同时合并现散落在大厅 `app.js` 的 `gameMeta`（emoji 图标、分类标签）与 custom.css 中按 slug 硬编码的 banner 渐变 / 标签配色——三者收敛为一份带视觉元数据的目录数据，视觉不变、实现去重。
- `/play/:slug` 路由按「已转换注册表」分发：已转换 → 对应 React 游戏；未转换 → 重定向到静态页路径（兜底，正常入口不走此路径）。

### 本地存储

- `app/lib/storage.ts` 移植 `src/js/store.js` 的键名约定（`app_game_<slug>_<field>`）与 legacy 兼容读取；页面组件禁止直接操作 localStorage。
- 键名兼容契约见 CON-GH002；大厅筛选偏好经 Zustand persist 中间件写 `app_game_hub_filters`，与静态线同键同形状。

### 游戏内部模式（后续批次复用）

- 状态：`useReducer` 持有游戏状态机；存档读写集中在 reducer 附近的存储模块。
- 渲染：DOM 类游戏直接 JSX；canvas 类游戏保留 `<canvas>` 元素，由 `useRafLoop` Hook 驱动逐帧绘制（canvas 属命令式渲染面，React 管状态与 UI 壳）。
- 输入：键盘经 `useEffect` 挂监听并清理；触屏滑动经 `useSwipe`。
- 页面状态：loading / empty / error 必须处理；无权限模型（no-permission 不适用）。

## 5. 构建与部署

- 本地：`npm run dev`（默认 5173 端口，路径含 `/games/` 前缀与线上一致）；`npm run build` → `dist/`；`npm run preview` 本地验证产物。
- Vite `base: '/games/'`：GitHub Pages 项目页子路径（https://azrng.github.io/games/）。路由 basename 取 `import.meta.env.BASE_URL`。
- CI：master 现有 `deploy-docs.yml`（push 自动部署整仓）**不动**；新增 `deploy-react.yml`——仅 `workflow_dispatch` 手动触发，构建 react 分支后把 `dist/` 发布到 Pages（复用同一 Pages 环境与 concurrency 组）。两线共用一个站点地址，react 预览属临时覆盖，验证后随下次 master push 自动还原。
- 验证链路（infra-AGENTS 口径）：每次改构建或部署脚本后，至少跑一次 `npm run build` + `npm run preview` 核心链路检查。

## 6. 设计系统重建

- `design-system.yaml` 当前 meta.tech_stack 为 Bootstrap CDN 基线，与新栈不符（过期基线）：本批按定制流程重建——从现有 `src/css/variables.css` / `custom.css` 反向提炼产品 token（品牌蓝 #2957c8、面板 / 边框 / 文字灰阶、圆角 12/16/24、间距、阴影、220ms 过渡），写入 Tailwind+shadcn 主题映射，`meta.status` 置「已定制」。颜色 / 间距 / 圆角 / 阴影取值不变（视觉基线延续），仅实现载体从 CSS 变量换为 `@theme` token。
- master 线继续用现有 `src/css/variables.css`，两线各按自己的实现资源引用同一套取值。

## 7. 测试策略

- 未转换游戏（33 款）+ 大厅旧脚本：现有 33 个 `node` smoke 测试原样保留、原样通过（静态区未动）。
- 已转换游戏与 React 大厅：按 frontend-AGENTS「前端暂不考虑单元测试」，以手动 smoke test 为准——dev server 起服务后用浏览器自动化走查核心闭环（筛选、跳转、两款试点游戏完整玩法、刷新持久化），不引入 vitest / Playwright 落库测试。
- 提交前回归：`node tools/run-all-smoke.js` 全绿 + `node tools/audit-games.js` 0 错误 + `npm run build` 成功。

## 8. 双线合并注意事项（长期并行期间每次 merge master 必核对）

- **全局主题统一**：视觉 token 的唯一事实源是根 `design-system.yaml`；两条线的实现资源（master 侧 `src/css/variables.css`、react 侧 `app/styles/globals.css`）取值必须与它一致。改视觉 token 的固定顺序：先改 design-system.yaml，再同步两线实现资源；任何一侧单独改值都视为未完成。
- **master 新增游戏**：`src/data/games.js` 清单与静态目录 merge 后 React 大厅自动可见（卡片兜底 🎮/游戏）；须在 `app/lib/catalog.ts` 补该 slug 的 gameMeta（emoji/分类）与按 slug 卡片配色——以 master 侧 `src/css/custom.css` 中该游戏的 banner/tag 配色为准，两线视觉保持一致。
- **master 改既有游戏视觉**：涉及卡片配色或共享样式的，同上一条同步进 catalog.ts / globals.css；纯游戏内部样式（`src/<game>/style.css`）随 merge 自动生效，无需 React 侧动作。
- **根 `index.html` 冲突**：两线形态不同（React 入口 vs 静态大厅），冲突恒取 react 侧；master 侧若新增了全局脚本引用（如新共享 JS），评估改挂到 React 入口后再落。
- **`package.json` / `app/` / `vite.config.ts`**：master 侧不存在，无冲突；react 侧新增依赖须更新 lockfile 并说明。
- **`TASK.md` / 文档**：常规按行合并；`doc/design/architecture.md`、`doc/*/game-hub/react-migration.md` 仅 react 侧维护。

## 9. 已知取舍与风险

- **dist 体积**：静态区整体随产物发布（图片资源 27MB 主体与现状一致，无增量恶化）；smoke 测试文件已被排除。
- **双线共用 Pages 站点**：react 手动部署会临时覆盖线上站点（下次 master push 自动还原）；不可接受时再拆独立环境，本批从简。
- **React 线期间 master 的游戏改动**：游戏在 `src/` 内自包含，`git merge master` 即可吸收；根 `index.html` 两线形态不同，合并时以 react 线为准（该文件冲突恒取 ours，写入合并说明）。
- **app.js 的 Clarity 埋点**：静态大厅有 Microsoft Clarity 脚本；React 线大厅在入口处保留同 ID 埋点加载，行为对齐。
