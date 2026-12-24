import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
mkdirSync('.shots', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const url = process.argv[2] || 'http://localhost:5183/';
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  serviceWorkers: 'block',
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const shot = (name) => page.screenshot({ path: '.shots/portrait-' + name + '.png', scale: 'css' });
const mode = (name) => page.waitForSelector('body[data-ready][data-game-mode="' + name + '"]', { timeout: 25000 });
const tap = (label) => page.getByRole('button', { name: label, exact: true }).tap({ timeout: 5000 });
try {
  if (url.startsWith('http://localhost')) {
    let release;
    const wait = new Promise((resolve) => {
      release = resolve;
    });
    await page.route('**/ui/panel.png', async (route) => {
      await wait;
      await route.abort();
    });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#status');
    assert(!(await page.locator('#joystick').isVisible()));
    await page.waitForTimeout(350);
    await shot('loading');
    release();
    await page.waitForSelector('#retry:visible', { timeout: 5000 });
    await page.unroute('**/ui/panel.png');
    await tap('重新加载');
  } else await page.goto(url, { waitUntil: 'commit' });
  await mode('title');
  console.log('menu ready ms', await page.evaluate(() => performance.now()));
  await shot('title');
  await tap('新游戏');
  await mode('slots');
  await shot('slots');
  await tap('确认');
  await mode('prologue');
  await shot('intro');
  await tap('跳过序章');
  await page.waitForTimeout(650);
  await tap('互动 / 继续');
  await mode('play');
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [412, 915],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    if (width > height) continue;
    const box = await page.locator('#game-canvas').boundingBox();
    assert(box.x >= 0 && box.x + box.width <= width);
    const rects = await page
      .locator('.tbtn,#joystick')
      .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().toJSON()));
    assert(rects.length >= 9);
    for (const [i, r] of rects.entries()) {
      assert(
        r.left >= 0 &&
          r.right <= width &&
          r.bottom <= height &&
          (r.top >= box.y + box.height || r.bottom <= box.y),
      );
      for (const b of rects.slice(i + 1))
        assert(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom);
    }
    await shot('play-' + width);
  }
  await page.locator('.tbtn.pause').tap();
  await mode('pause');
  await page.reload();
  await mode('title');
  await tap('继续游戏');
  await mode('play');
  assert.deepEqual(errors, []);
  console.log('portrait OK');
} finally {
  await browser.close();
}
