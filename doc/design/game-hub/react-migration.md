---
doc_id: DES-GH004
doc_type: design
module: game-hub
status: approved
last_updated: 2026-12-02
related:
  - doc/requirements/game-hub/react-migration.md
  - doc/design/architecture.md
  - doc/contracts/game-hub/react-migration.md
---

# 平台大厅与试点游戏 React 化设计（DES-GH004）

## 需求追溯

- 关联 REQ-GH004（平台 React 线大厅与试点游戏迁移）。
- 本设计覆盖：大厅页面、2048 React 化、贪吃蛇 React 化、双形态跳转与存档互通。
- 不覆盖：其余 33 款游戏转换（后续批次）、静态线改动。

## 契约引用

- CON-GH002（draft）：双线数据兼容——大厅筛选键 `app_game_hub_filters`、2048 存档键 `app_game_2048_best` / `app_game_2048_game_state`（含旧键 `app_bestScore` 兼容读）、贪吃蛇 `snake-best`。落地后最终事实来源为 `app/lib/storage.ts` 与 `app/games/*` 的类型定义，本契约转 `superseded`。

## 技术设计

### 模块职责

```text
app/
├── lib/catalog.ts          # 导入 src/data/games.js 清单 + gameMeta(emoji/分类) + banner 配色，
│                           # 收敛为 GameEntry[]；筛选归一化（normalizeAge/normalizeDevice）
├── lib/storage.ts          # localStorage 封装：buildGameKey、get/set(JSON)、legacy 兼容读
├── stores/hubFilter.ts     # Zustand + persist：age/device/scrollY → app_game_hub_filters
├── router/routes.tsx       # / → LobbyPage；/play/:slug → PlayPage；* → 重定向 /
├── pages/LobbyPage.tsx     # 品牌区 + FilterTabs + 卡片网格；空态 / 错误态
├── pages/play/PlayPage.tsx # 按 slug 分发已转换游戏；未转换重定向静态页（兜底）
├── components/common/      # GameCard、FilterTabs、PageError、GameShell(返回栏/标题)
└── games/
    ├── game2048/           # useReducer 状态机 + Board/Tile/ScorePanel/Overlay 组件
    └── snake/              # useReducer + useRafLoop 驱动 canvas + 触屏滑动
```

### 数据流向与状态变化

- **目录**：`games.js`（静态导入，构建期打包）→ `catalog.ts` 归一化 → LobbyPage 渲染。同步导入无网络环节，error 态仅由渲染异常兜底（ErrorBoundary → PageError + 重试 = 刷新）。
- **筛选**：`useHubFilterStore`（age/device）→ 派生 `filteredGames` 与各 Tab 计数（useMemo）→ Tab 徽标与网格。包含式匹配语义沿用 DES-GH001/GH002（kids/adult 展示 all，desktop/mobile 展示 all；非法值归 all）。scrollY 在离开大厅时写入 store（persist 同步落 localStorage）。
- **打开游戏**：已转换 slug → `<Link>`；未转换 → `<a href>` 整页跳转。返回：静态游戏走现有 `game-back.js`（history.back，bfcache 恢复）；React 游戏走 GameShell 返回按钮（`navigate(-1)`）。
- **2048 状态机**（对齐静态版 `src/2048/script.js` 行为）：`{ grid, score, best, undoStack, status: playing|over|won }`；动作 move(dir)/undo/newGame/keepPlaying；每次成功移动后压栈撤销历史并持久化 `game_state`；结束 / 达成 2048 时显示遮罩（over→再试一次，won→继续游戏 + 再试一次）。
- **贪吃蛇状态机**（对齐静态版 `src/snake/script.js` 行为）：`{ snake, dir, pendingDir, food, score, best, status: idle|running|paused|over }`；`useRafLoop` 按当前速度档节拍 tick；canvas 绘制在 rAF 帧内读取 reducer 状态；转向输入先进 pendingDir 防同帧反向自噬；开始 / 暂停 / 重开按钮与空格键等价。

### 存档互通

读写全部经 `storage.ts`，键名与形状按 CON-GH002：2048 沿用 `AppStore` 键约定（best 含 `app_bestScore` legacy 读）；贪吃蛇沿用裸键 `snake-best`。损坏数据处理沿用静态版兜底（解析失败按无存档）。

## 界面原型

沉淀型真栈原型：以下页面在正式工程内实现（即视觉与交互基线），确认时点为页面可运行、关键状态可切换演示时。`no-permission` 状态不适用（无权限模型）。

### 大厅（默认态）

```text
┌──────────────────────────────────────────────────────────────┐
│                        [icon]  GAME HUB                       │
│                         游戏平台                               │
│                     选择一款游戏开始游玩                        │
│                                                              │
│   (全部 35)(儿童 13)(成人 1)      (全部 35)(桌面 2)(移动 0)     │ ← 两组胶囊 Tab，
│   ─────────选中项实心品牌蓝，未选灰底描边；徽标=当前筛选计数──────   │   窄屏整组换行
│                                                              │
│  ┌─────────┐┌─────────┐┌─────────┐┌─────────┐┌─────────┐     │
│  │ 渐变banner│ │ banner │ │ banner │ │ banner │ │ banner │     │ ← auto-fill ≥215px，
│  │   🎨 40px │ │  🔢    │ │  🐍    │ │  …     │ │  …     │     │   桌面一行 5 张
│  ├─────────┤├─────────┤├─────────┤├─────────┤├─────────┤     │
│  │ 2048     │ │ 五子棋  │ │ 贪吃蛇  │ │ …       │ │ …      │     │
│  │ 描述文字  │ │ 描述    │ │ 描述    │ │         │ │        │     │
│  │ [休闲]   │ │ [策略]  │ │ [休闲]  │ │         │ │        │     │ ← 标签色随 slug
│  └─────────┘└─────────┘└─────────┘└─────────┘└─────────┘     │   hover 上浮 2px+阴影
└──────────────────────────────────────────────────────────────┘
窄屏(≤640px)：两列卡片、标签隐藏；≤360px：单列。
```

### 大厅（关键状态）

```text
空态(empty)：       ┌──────────────────────────────┐        错误(error)：  ┌──────────────────────┐
                    │   （该筛选下无卡片）           │                             │ 游戏目录加载失败       │
                    │  该筛选条件下暂无游戏           │                             │ [刷新重试]            │
                    └──────────────────────────────┘                             └──────────────────────┘
loading：首帧卡片骨架占位（灰色 banner + 两行文本条）。目录为同步导入，正常不出现；保留态定义以覆盖构建异常场景。
```

### 2048（进行中 / 结束）

```text
┌────────────────────────────────┐      遮罩态（覆盖棋盘区，半透明白底）：
│ [←返回]   炫酷 2048             │      ┌────────────────────────┐
│        ┌──────┬──────┐         │      │   游戏结束！/ 你得到了 2048！│
│ 分数 N  │ 最高 M │ [新游戏][撤销] │      │  [再试一次] [继续游戏](仅胜利) │
├────────┴──────┴──────┴─────────┤      └────────────────────────┘
│ ┌────┬────┬────┬────┐          │
│ │  2 │  4 │    │  8 │  4×4 网格 │      移动：方向键 / 滑动；撤销回退一步
│ ├────┼────┼────┼────┤          │      （撤销栈空时按钮无效）。
│ │ …  │ …  │ …  │ …  │          │
│ └────┴────┴────┴────┘          │
└────────────────────────────────┘
视觉以静态版（tile 配色、动画时长）为基线重表达。
```

### 贪吃蛇（待开局 / 进行中 / 结束）

```text
┌────────────────────────────────┐
│ Snake  贪吃蛇        [最佳 N]   │
│ ┌─────┬─────┬─────┐            │
│ │得分 N│长度 M│最高 K│ 计分卡三枚  │
│ ├─────┴─────┴─────┴──────────┤ │
│ │        canvas 480×480      │ │  待开局/暂停/结束: 棋盘上方遮罩文案
│ │   （蛇身/食物逐帧绘制）       │ │  「点开始或按空格 / 已暂停 / 游戏结束」
│ └────────────────────────────┘ │
│ 提示文案一行                     │
│ [开始] [暂停] [重开]            │  ← 按状态启停（未开局时暂停/重开禁用）
└────────────────────────────────┘
方向键 / WASD / 棋盘滑动转向；空格等价开始/暂停。
```

## 交互与异常

### 操作流程

1. **大厅筛选**：点 Tab → store 更新 → 网格与徽标同步重渲染；无动画延迟要求（同步过滤）。
2. **打开已转换游戏**：卡片 → `/play/<slug>` → 挂载游戏组件（2048 先读存档恢复局内状态；贪吃蛇进入待开局态并读最高分）。
3. **打开未转换游戏**：整页跳转静态页；返回经 history.back 回大厅 → store persist 恢复筛选，组件挂载后恢复滚动位置。
4. **2048 撤销**：弹出当前局面栈顶恢复；撤销不改变 best。
5. **贪吃蛇节奏**：吃食物提速沿用静态版速度表；暂停时 rAF 停拍、遮罩显示已暂停。

### 状态流转与边界

- 2048：无可动方向 → over 遮罩；达成 2048 → won 遮罩（继续游戏不重置棋盘）；刷新恢复 `game_state`，解析失败开新局；best 只增不减。
- 贪吃蛇：idle（待开局）→ running ⇄ paused → over →（重开）running；页面不可见（visibilitychange）自动暂停，防切页掉帧连撞。
- 双端：键盘操作在触屏端不可用，两游戏保留滑动等价操作；窄屏下 canvas 480px 以 CSS 缩放适配（坐标换算随静态版口径）。

### 错误处理

- 存档读写失败（隐私模式 / 配额）：静默降级为内存态，不中断游戏（与静态版兜底一致）。
- 目录数据异常：条目级兜底（age/device 归 all）；整链异常走 ErrorBoundary 错误态。
- 路由未匹配 slug：重定向回 `/`，不显示 404 页（`not-found` 态由重定向承接）。

### 验证方式

- 手动 smoke（浏览器自动化走查 + 截图）：大厅筛选语义与徽标数、两条打开路径、返回恢复；2048 十步操作含撤销与结束；贪吃蛇开局→进食→暂停→结束→重开；刷新持久化；桌面 + 375px 窄屏双视口。
- 回归：`node tools/run-all-smoke.js`（33 款未转换游戏与旧大厅脚本不受影响，应全绿）；`node tools/audit-games.js` 0 错误；`npm run build` 成功。
