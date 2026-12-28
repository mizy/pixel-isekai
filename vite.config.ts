import { existsSync } from "node:fs";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { serviceWorkerPlugin } from "./scripts/build/offline";

// GitHub Pages 项目站点部署在 /<repo>/ 子路径下，由 CI 通过 BASE_PATH 注入
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  define: {
    __FIELD_BOSS_SHEETS__: JSON.stringify(["slime_king", "stone_guardian", "moon_water_demon"].filter(id =>
      existsSync(new URL(`./public/assets/monsters/${id}.png`, import.meta.url)))),
  },
  build: {
    rollupOptions: {
      input: {
        game: fileURLToPath(new URL("./index.html", import.meta.url)),
        studio: fileURLToPath(new URL("./tools/skeleton/studio/index.html", import.meta.url)),
      },
    },
  },
  plugins: [serviceWorkerPlugin()],
});
