# 游戏合集（打包产物仓库）

**本项目只存放打包后的静态产物，不存放源码。**

- 源码仓库：`D:\GitHub\game-code`（本地开发）
- 产物由源码仓库构建后同步到此目录，用于托管与部署（GitHub Pages）
- 请勿直接修改本目录中的任何文件，所有改动都应在源码仓库中进行并重新构建同步

## 部署

推送本仓库 `master` 分支即触发 `.github/workflows/deploy-docs.yml` 部署到 GitHub Pages。

## 更新流程（在源码仓库执行）

```bash
npm run sync   # 构建并同步 dist 到本仓库，然后在本仓库提交推送
```
