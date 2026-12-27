import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const url = process.argv[2] || 'http://localhost:5183/';
  const samples = [];
  for (const fallback of [false, true]) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    if (fallback) await page.route('**/web/paving.webp', (r) => r.abort());
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('body[data-ready]');
    const info = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(0, true);
      const world = g.world;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 384;
      const c = canvas.getContext('2d');
      c.scale(3, 3);
      // 以分块交点为中心。跨缓存重绘不应改变静态路面。
      const paint = (x, z) => {
        c.clearRect(0, 0, 128, 128);
        world.drawStatic(c, x, z, 128, 128);
        return canvas.toDataURL();
      };
      const initial = paint(2496, 2496);
      const pixels = c.getImageData(0, 0, 384, 384).data;
      const holes = pixels.some((value, i) => i % 4 === 3 && value !== 255);
      let hash = 1;
      for (let i = 0; i < pixels.length; i += 16) hash = (Math.imul(hash, 31) + pixels[i]) >>> 0;
      for (let i = 0; i < 16; i++) paint(1024 + i * 256, 2048);
      const stable = initial === paint(2496, 2496);
      c.clearRect(0, 0, 128, 128);
      g.drawHeroSprite(c, g.player.x - 64, g.player.y - 100);
      const rgba = c.getImageData(0, 0, 384, 384).data;
      const rows = new Set();
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] > 155) rows.add(Math.floor(i / (384 * 4)));
      return { active: !!g.assets.paving, stable, holes, hash, heroPixels: rows.size, cache: world.cachedChunks };
    });
    console.log(info);
    assert.equal(info.active, !fallback);
    assert(info.stable && !info.holes && info.cache <= 12);
    assert(info.heroPixels >= 75 && info.heroPixels <= 86);
    samples.push(info.hash);
    const start = await page.evaluate(() => window.__pixelIsekai.game.player.y);
    assert.ok(start < 174 * 16);
    const timeout = Math.ceil((174 * 16 - start) / 24 * 1000) + 2500;
    await page.keyboard.down('s');
    await page.waitForFunction(() => window.__pixelIsekai.game.player.y > 174 * 16, null, { timeout });
    await page.keyboard.up('s');
    assert.deepEqual(errors, []);
    await page.close();
  }
  assert.notEqual(...samples);
} finally {
  await browser.close();
}
