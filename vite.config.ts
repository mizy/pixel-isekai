import { defineConfig } from "vite";

// GitHub Pages 项目站点部署在 /<repo>/ 子路径下，由 CI 通过 BASE_PATH 注入
export default defineConfig({
  base: process.env.BASE_PATH || "/",
});
