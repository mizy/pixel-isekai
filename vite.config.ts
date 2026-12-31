import {ironWorkshop} from "./tools/art/factory/local.mjs";
import { readdirSync } from "node:fs";
import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { serviceWorkerPlugin } from "./scripts/build/offline";

// GitHub Pages 项目站点部署在 /<repo>/ 子路径下，由 CI 通过 BASE_PATH 注入
export default defineConfig({
  base: process.env.BASE_PATH || "/",
  define: {
    __FIELD_BOSS_SHEETS__: JSON.stringify(
      readdirSync(new URL("./public/assets/monsters/", import.meta.url))
        .filter(name => name.endsWith(".png")).map(name => name.slice(0, -4))),
  },
  build: {
    rollupOptions: {
      output: {
        // Stable cache key for the rig registry across changes in motion code.
        manualChunks(id) {
          if (id.endsWith("/src/assets/atlases/creatures.json")) return "creature-rigs";
        },
      },
      input: {
        game: fileURLToPath(new URL("./index.html", import.meta.url)),
        studio: fileURLToPath(new URL("./tools/skeleton/studio/index.html", import.meta.url)),
      },
    },
  },
  plugins: [ironWorkshop(),serviceWorkerPlugin()],
});
