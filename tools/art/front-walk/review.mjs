// Exercise the exported files via the game's public presentation boundary.
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";

import { chromium } from "playwright-core";
import { createServer } from "vite";

const root = resolve(process.argv[2]);
const dest = mkdtempSync(join(root, "review-"));
console.log(dest);
function serve(req, res, next) {
  if (req.url === "/fixture") {
    res.setHeader("Content-Type", "text/html");
    return res.end(
      '<!doctype html><link rel="icon" href="data:,"><style>body{margin:0;background:#192638}</style>',
    );
  }
  if (["/pixel-isekai.mjs", "/atlas.mjs"].includes(req.url)) {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(readFileSync(join(root, "hero", "atlas", req.url.slice(1))));
  }
  const match = /^\/(hero|mira)\/(atlas.png|frames.json)$/.exec(req.url);
  if (!match) return next();
  res.setHeader(
    "Content-Type",
    match[2] === "atlas.png" ? "image/png" : "application/json",
  );
  res.end(readFileSync(join(root, match[1], "atlas", match[2])));
}
const server = await createServer({
  configFile: false,
  server: { host: "127.0.0.1", port: 0, hmr: false },
  plugins: [
    {
      name: "renderer-fixture",
      configureServer(s) {
        s.middlewares.use(serve);
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1200, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (r) => {
    if (!r.ok() && r.status() >= 400) errors.push(r.url());
  });
  page.on("requestfailed", (r) => errors.push(r.url()));
  await page.goto(server.resolvedUrls.local[0] + "fixture");
  const status = await page.evaluate(async () => {
    const { WebGpuRendererHost } = await import("/src/graphics/index.ts");
    const { createPixelIsekaiAtlas } = await import("/pixel-isekai.mjs");
    const actors = await Promise.all(
      ["hero", "mira"].map(async (id) => {
        const source = new Image();
        source.src = "/" + id + "/atlas.png";
        await source.decode();
        return createPixelIsekaiAtlas(
          await (await fetch("/" + id + "/frames.json")).json(),
          source,
        );
      }),
    );
    const scene = {
      time: 0,
      viewport: { logicalWidth: 1200, logicalHeight: 960 },
      camera: { x: 0, y: 0 },
      ground: [],
      sprites: [],
      background: 0x152338,
    };
    const host = WebGpuRendererHost({
      container: document.body,
      width: 1200,
      height: 960,
      sceneProvider: () => scene,
    });
    window.finish = () => host.destroy();
    window.frame = (ms) => {
      scene.time = ms / 1000;
      const clip = "walk",
        t = ms;
      scene.sprites = actors.map((actor, i) =>
        actor.sprite(clip, t, {
          id: "pair-" + i,
          x: 300 + i * 600,
          y: 920,
          width: 592,
          height: 915,
          anchorX: 0.5,
          anchorY: 1041 / 1088,
        }),
      );
      host.render(scene);
      if (!host.isReady) throw Error(host.status.reason);
    };
    return host.start();
  });
  assert.equal(status.actualBackend, "webgpu", JSON.stringify(status));
  const screen = page.locator("#game-canvas-webgpu");
  const captures = [];
  for (let i = 0; i < 21; i++) {
    await page.evaluate((t) => window.frame(t), i * 40);
    const shot = await screen.screenshot({
      path: join(dest, String(i).padStart(3, "0") + ".png"),
    });
    if ([0, 5, 10, 20].includes(i)) captures.push(shot);
  }
  assert(!captures[0].equals(captures[1]) && !captures[1].equals(captures[2]));
  assert(captures[0].equals(captures[3]), "loop mismatch");
  await page.evaluate(() => window.finish());
  assert.equal(await screen.count(), 0);
  assert.deepEqual(errors, []);
  console.log("WebGPU: two animated WorldSprites, clean teardown", dest);
} finally {
  await browser?.close();
  await server.close();
}
