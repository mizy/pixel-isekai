import type { Plugin } from "vite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative, resolve, sep } from "node:path";
import { gameFiles } from "./game-files.mjs";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

/** 列出 public/ 下所有文件（相对 public 的 POSIX 路径），跳过编辑器与目录占位文件。 */
function walkPublic(dir: string, root = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".DS_Store" || entry.name === ".gitkeep") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkPublic(full, root));
    else if (entry.isFile()) out.push(relative(root, full).split(sep).join("/"));
  }
  return out;
}

/** 构建后把真实产物清单注入 src/sw.js，离线打开游戏不靠网络。 */
export function serviceWorkerPlugin(): Plugin {
  const version = JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8")).version;
  return {
    name: "pixel-isekai-service-worker",
    apply: "build",
    transformIndexHtml(_, ctx) {
      const tags: import("vite").HtmlTagDescriptor[] = [];
      if (ctx.path === "/index.html") tags.push({
        tag: "span", attrs: { id: "game-version" }, children: "v" + version, injectTo: "body",
      });
      const sha = process.env.GITHUB_SHA;
      if (sha && /^[0-9a-f]{40}$/.test(sha))
        tags.push({ tag: "meta", attrs: { name: "pixel-build", content: sha }, injectTo: "head" });
      return tags;
    },
    generateBundle(_options, bundle) {
      const emitted = gameFiles(bundle).filter(
        (file) => !file.endsWith(".map") && file !== "sw.js",
      );
      // 原始 PNG 留作美术源文件，离线包仅缓存用到的 WebP。
      const publicFiles = walkPublic(resolve(projectRoot, "public")).filter(
        file => !file.startsWith('assets/ai/sprites/') &&
          !/^assets\/ai\/portraits-hd\/(?!scene-)/.test(file) &&
          !/^assets\/ai\/(modern\/(keyart|phone|canvas|window)|env\/title)\.png$/.test(file),
      );
      const precache = Array.from(
        new Set([
          "./",
          "./index.html",
          ...emitted.map((file) => `./${file}`),
          ...publicFiles.map((file) => `./${file}`),
        ]),
      );

      let sw = readFileSync(resolve(projectRoot, "src/sw.js"), "utf8");
      const replacements: Record<string, string> = {
        __PRECACHE_MANIFEST__: JSON.stringify(precache, null, 2),
        __BUILD_VERSION__: `${version}-${Date.now().toString(36)}`,
      };
      for (const [token, value] of Object.entries(replacements)) {
        if (!sw.includes(token)) {
          this.error(`src/sw.js 缺少构建占位符 ${token}`);
          continue;
        }
        sw = sw.replace(token, () => value);
      }
      this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
    },
  };
}
