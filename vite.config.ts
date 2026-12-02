import path from "node:path";
import fs from "node:fs";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/* GitHub Pages 项目页子路径，本地 dev 与线上产物路径一致 */
const BASE = "/games/";

/*
 * 构建时把 src/ 静态游戏区整体拷入 dist/src（排除 smoke 测试）：
 * 未转换游戏保持静态页形态，相对引用（../js/game-back.js 等）原样可用。
 * publicDir 关闭，避免把测试文件与目录结构原样混进产物。
 */
function copyStaticGames(): Plugin {
  return {
    name: "copy-static-games",
    apply: "build",
    closeBundle() {
      fs.cpSync(path.resolve(import.meta.dirname, "src"), path.resolve(import.meta.dirname, "dist", "src"), {
        recursive: true,
        filter: (source) => !source.endsWith(".test.js"),
      });
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [react(), tailwindcss(), copyStaticGames()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "app") },
  },
  server: { port: 5173 },
});
