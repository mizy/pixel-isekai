import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { join, resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = resolve(process.argv[2]),
  read = (p) => readFileSync(join(root, p));
const data = JSON.parse(read('side/runtime/runtime.json'));
const textures = Object.fromEntries(
  data.parts.map(({ id }) => [id, 'data:image/png;base64,' + read('side/' + id + '.png').toString('base64')]),
);
const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [
    {
      name: 'stride',
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url === '/test') {
            res.setHeader('Content-Type', 'text/html');
            return res.end('<link rel="icon" href="data:,"><style>body{margin:0}</style>');
          }
          if (req.url === '/player.mjs') {
            res.setHeader('Content-Type', 'text/javascript');
            return res.end(read('side/runtime/player.mjs'));
          }
          next();
        });
      },
    },
  ],
});
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', (r) => errors.push(r.url()));
  await page.goto(server.resolvedUrls.local[0] + 'test');
  const report = await page.evaluate(
    async ({ data, textures, positions }) => {
      const { sample, draw } = await import('/player.mjs');
      const { WebGpuRendererHost } = await import('/src/graphics/index.ts');
      const images = {};
      for (const [key, src] of Object.entries(textures)) {
        const image = new Image();
        image.src = src;
        await image.decode();
        images[key] = image;
      }
      const scene = {
        time: 0,
        viewport: { logicalWidth: 960, logicalHeight: 540 },
        camera: { x: 0, y: 0 },
        ground: [],
        sprites: [],
        background: 0x162738,
      };
      const host = WebGpuRendererHost({
        container: document.body,
        width: 960,
        height: 540,
        sceneProvider: () => scene,
      });
      await host.start();
      const pins = [],
        scale = 0.36;
      for (const { i, x, y, id } of positions.filter((p) => !p.row)) {
        const pose = sample(data, 'walk', (i % 20) * 40);
        const boot = pose.layers.find((l) => l.id === id);
        const [bx, by, angle] = boot.m,
          theta = (angle * Math.PI) / 180;
        const dx = 53 - boot.px,
          dy = 190 - boot.py;
        const pinX = x + bx + dx * Math.cos(theta) - dy * Math.sin(theta);
        const pinY = y + by + dx * Math.sin(theta) + dy * Math.cos(theta);
        pins.push([pinX * scale, pinY * scale]);
        const source = document.createElement('canvas');
        source.width = data.width;
        source.height = data.height;
        draw(source.getContext('2d'), data, images, pose);
        scene.time = i * 0.04;
        scene.sprites = [
          {
            id: 'hero',
            texture: { source, frame: { x: 0, y: 0, width: data.width, height: data.height } },
            x: 30 + x * scale,
            y: y * scale,
            width: data.width * scale,
            height: data.height * scale,
            anchorX: 0,
            anchorY: 0,
          },
        ];
        host.render(scene);
        if (!host.isReady) throw Error(host.status.reason);
        await new Promise(requestAnimationFrame);
      }
      window.finish = () => host.destroy();
      return {
        pins,
        slip: Math.max(
          ...pins.map(([x, y], i) => Math.hypot(x - pins[i - (i % 10)][0], y - pins[i - (i % 10)][1])),
        ),
      };
    },
    { data, textures, positions: JSON.parse(read('stride.json')).positions },
  );
  await page.screenshot({ path: join(root, 'webgpu.png') });
  await page.evaluate(() => window.finish());
  assert.deepEqual(errors, []);
  assert(report.slip < 0.1 && report.pins.length === 40);
  writeFileSync(join(root, 'foot-test.json'), JSON.stringify(report));
  console.log(report.slip);
} finally {
  await browser.close();
  await server.close();
}
