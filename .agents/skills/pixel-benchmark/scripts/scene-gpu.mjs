import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { measureCrowd, summarize } from './crowd-browser.mjs';
import { check, hash } from './scene-metrics.mjs';

export async function gpuProbe(buffers, out, {atlas=false,atlasImage}={}) {
  const unique = new Map(buffers.map((b) => [hash(b), b]));
  const images = [...unique.values()].map((b) => 'data:image/png;base64,' + b.toString('base64'));
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
    logLevel: 'error',
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome' });
    const rows = [];
    for (const count of [Math.max(12, images.length), 1000]) {
      const page = await browser.newPage({ viewport: { width: 844, height: 390 }, serviceWorkers: 'block' });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' || m.text().includes('ValidationError')) errors.push(m.text());
      });
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      await page.route('**/src/main.ts*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export {}' }));
      await page.route('**/scene-stage.js', (r) =>
        r.fulfill({
          contentType: 'text/javascript',
          path: fileURLToPath(new URL('./scene-stage.mjs', import.meta.url)),
        }),
      );
      await page.goto(server.resolvedUrls.local[0]);
      const raw = await page.evaluate(measureCrowd, {
        count: 1,
        width: 844,
        height: 390,
        frames: 40,
        warmup: 10,
        gpuTime: true,
        scenery: { images, count, atlas, atlasImage },
      });
      if (errors.length) throw Error(errors.slice(0, 3).join('\n'));
      for (const f of raw.sceneProbe.frames) {
        const bytes = Buffer.from(f.png.split(',')[1], 'base64');
        delete f.png;
        f.hash = hash(bytes);
        if (out) writeFileSync(out + '/gpu-' + count + '-' + f.hours + '.png', bytes);
      }
      const result = summarize(raw, 40);
      rows.push({ count, adapter: raw.adapter, summary: result, probe: raw.sceneProbe, samples: raw.samples });
      await page.close();
    }
    return { chrome: browser.version(), rows, metric: gpuMetric(rows) };
  } finally {
    await browser?.close();
    await server.close();
  }
}
export function gpuMetric(rows) {
  const samples = rows.flatMap((r) => r.samples);
  const duplicate = rows.some((r) => r.probe.uploads.some((n) => n > 1));
  const budget = rows.every((r) => r.probe.bytes <= 64 * 1024 * 1024);
  if (
    !duplicate &&
    budget &&
    (rows.some((r) => r.probe.uploads.some((n) => !n)) ||
      !samples.every((s) => Number.isFinite(s.gpuPassMs) && s.gpuPassMs >= 0))
  )
    return null;
  const p95 = (key) =>
    Math.max(
      ...rows.map(
        (r) => r.samples.map((s) => s[key]).sort((a, b) => a - b)[Math.ceil(r.samples.length * 0.95) - 1],
      ),
    );
  const ms = p95('gpuPassMs'),
    draws = p95('draws');
  if (!ms && !duplicate && budget) return null;
  const ok = !duplicate && budget && ms <= 8 && draws <= 32;
  return check(
    Number(ok),
    ok,
    { duplicate, budget, ms, draws },
    'GPU p95 ≤8ms, draws p95 ≤32, unique RGBA8 ≤64MiB, each upload once',
    '复用纹理并检查图集和绘制批次',
  );
}
