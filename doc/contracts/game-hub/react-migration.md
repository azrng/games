---
doc_id: CON-GH002
doc_type: contract
module: game-hub
status: draft
last_updated: 2026-12-02
related:
  - doc/design/game-hub/react-migration.md
  - doc/requirements/game-hub/react-migration.md
---

# React 线与静态线数据兼容契约（CON-GH002）

## 用途

约束 react 分支（React 线）与 master 分支（静态线）之间共享的浏览器本地数据：同一浏览器内切换线路时，筛选偏好与游戏进度不丢失。两线必须读写同一批键名与同构的数据形状。

## 契约内容

### 1. 大厅筛选偏好

| 键 | 形状 | 写入方 | 兼容规则 |
| --- | --- | --- | --- |
| `app_game_hub_filters` | JSON `{ age, device, scrollY }`；`age` ∈ all/kids/adult，`device` ∈ all/desktop/mobile，`scrollY` 为整数像素 | 两线大厅 | 字段缺省或非法值一律按 `all` 兜底；React 线不得新增必填字段 |

### 2. 试点游戏存档键（React 线沿用，不新造键）

| 游戏 | 键 | 形状 | 最终事实来源（落地后） |
| --- | --- | --- | --- |
| 2048 | `app_game_2048_best_score`（旧键 `app_bestScore` 兼容读） | 字符串数字 | `app/lib/storage.ts` 与 `app/games/game2048` 类型定义 |
| 2048 | `app_game_2048_game_state` | JSON：局内状态（棋盘、分数、可撤销历史），字段随静态版 `src/2048/script.js` 保存结构对齐 | 同上 |
| 贪吃蛇 | `snake-best` | 字符串数字 | `app/games/snake` 类型定义 |

## 变更规则

- 键名与形状变更属破坏性兼容变更：必须先修订本契约并同步两条线的读写实现，禁止单线悄悄改键。
- 后续批次转换的游戏，接入时在 §2 追加该游戏的存档键行，并保持与静态版键名一致。
