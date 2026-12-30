// Run after pnpm simulate physics. Open just the local replay viewer.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { firstDifference } from '../../scripts/simulation/evidence.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';

const dir = '.verify/stone-impact';
await mkdir(dir, { recursive: true });
const record = JSON.parse(await readFile('.verify/simulation/physics/000.replay.json', 'utf8'));
const replay = createSimulator().run(record.spec, { replay: true }).replay;
assert.equal(firstDifference(record, JSON.parse(JSON.stringify(replay))), null);
const hits = record.events.filter((e) => e.kind === 'physical'),
  errors = [],
  checks = [];
assert.equal(hits.length, 3);
assert.deepEqual(
  hits.map((e) => e.value.part),
  ['head', 'head', 'head'],
);
assert.deepEqual(
  record.events.filter((e) => e.kind === 'hit').map((e) => e.value),
  [12, 12, 13],
);
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, open: false, hmr: false },
  logLevel: 'error',
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    try {
      await page.goto(server.resolvedUrls.local[0] + 'tools/replay/?example=physics');
      await page.waitForFunction((n) => +document.querySelector('#bar').max === n, record.result.ticks, {
        timeout: 15000,
      });
      const seek = async (t) =>
        page.evaluate((tick) => {
          const bar = document.querySelector('#bar');
          bar.value = String(tick);
          bar.dispatchEvent(new Event('input'));
          const c = document.querySelector('canvas');
          // Read from a disposable surface. Repeated reads on the live
          // canvas switch Chromium's acceleration policy mid-comparison.
          const ctx = new OffscreenCanvas(c.width, c.height).getContext('2d', { willReadFrequently: true });
          ctx.drawImage(c, 0, 0);
          const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
          let core = 0,
            hash = 0;
          for (let i = 0; i < rgba.length; i += 4) {
            if (rgba[i] === 183 && rgba[i + 1] === 142 && rgba[i + 2] === 104) core++;
            hash = (Math.imul(hash, 31) + rgba[i] + 3 * rgba[i + 1] + 7 * rgba[i + 2]) | 0;
          }
          return { tick: +bar.value, core, hash, clock: document.querySelector('time').textContent };
        }, t);
      for (const [i, h] of hits.entries()) {
        await page.selectOption('#camera', String(h.actor));
        const t = h.tick - 7,
          active = await seek(t);
        assert.equal(active.tick, t);
        assert.ok(active.core > 0, 'stone texture must be painted');
        await page.screenshot({ path: dir + '/' + width + '-replay-' + i + '.png' });
        const contact = await seek(h.tick + 2);
        assert.notEqual(active.hash, contact.hash);
        assert.deepEqual(await seek(t), active);
        checks.push({ width, action: ['stone', 'kick', 'throw'][i], active, contact });
      }
      await page.locator('#back').tap();
      await page.locator('#play').tap();
      await page.waitForFunction(() => +document.querySelector('#bar').value > 20);
      await page.locator('#play').tap();
      console.log(width, 'physical replay draw, touch and backward seek passed');
    } catch (error) {
      await page.screenshot({ path: dir + '/' + width + '-replay-error.png' });
      console.error(errors, await page.locator('#status').textContent());
      throw error;
    } finally {
      await page.close();
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(dir + '/replay-screen.json', JSON.stringify({ errors, checks }, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
