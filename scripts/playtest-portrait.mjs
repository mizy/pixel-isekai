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
await page.addInitScript(() => {
  window.bootSteps = [];
  new MutationObserver(() => {
    const bar = document.querySelector('#progress');
    if (!bar) return;
    const percent = Number(bar.getAttribute('aria-valuenow'));
    if (percent !== window.bootSteps.at(-1)) window.bootSteps.push(percent);
  }).observe(document, { subtree: true, childList: true, attributeFilter: ['aria-valuenow'] });
});
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().includes('net::ERR_FAILED')) errors.push(m.text());
});
page.on('requestfailed', (r) => errors.push(r.url()));
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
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
    await page.waitForFunction(() => Number(document.querySelector('#progress').getAttribute('aria-valuenow')) > 5);
    await page.waitForTimeout(350);
    const value = Number(await page.locator('#progress').getAttribute('aria-valuenow'));
    assert(value > 5 && value < 65);
    assert(await page.locator('#meter').isVisible());
    assert.equal(await page.locator('#percent').textContent(), value + '%');
    assert.match(await page.locator('#status').textContent(), /场景/);
    await shot('loading');
    release();
    await page.waitForSelector('#retry:visible', { timeout: 5000 });
    assert(await page.locator('#meter').isHidden());
    assert(errors.every((error) => error.includes('panel.png')));
    errors.length = 0;
    await page.unroute('**/ui/panel.png');
    await tap('重新加载');
  } else await page.goto(url, { waitUntil: 'commit' });
  await mode('title');
  console.log('menu ready ms', await page.evaluate(() => performance.now()));
  const steps = await page.evaluate(() => window.bootSteps);
  assert.equal(steps[0], 0);
  assert.equal(steps.at(-1), 100);
  assert(steps.some((value) => value > 65 && value < 90));
  assert.deepEqual(steps, [...steps].sort((a, b) => a - b));
  assert(await page.locator('#meter').isHidden());
  await shot('title');
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await tap('全屏');
    await page.waitForFunction(() => !!document.fullscreenElement || document.querySelector('#fullscreen').hidden);
    if (await page.evaluate(() => !!document.fullscreenElement)) {
      await tap('退出全屏');
      await page.waitForFunction(() => !document.fullscreenElement);
    } else console.log('Fullscreen API denied, testing full viewport fallback');
  }
  await tap('新游戏');
  await mode('slots');
  await shot('slots');
  await tap('确认');
  await mode('prologue');
  await page.waitForTimeout(300);
  await shot('intro');
  await page.touchscreen.tap(190, 350);
  await page.waitForTimeout(250);
  await tap('切换物件');
  await page.waitForTimeout(250);
  await shot('focus');
  await page.touchscreen.tap(230, 640);
  await page.waitForFunction(
    () => window.__pixelIsekai.game.prologue.visited.note && window.__pixelIsekai.game.prologue.dlg !== null,
  );
  await page.waitForTimeout(200);
  await page.waitForSelector('#journal:visible');
  await shot('speech');
  await tap('跳过看摘要');
  await page.waitForTimeout(650);
  await tap('继续');
  await mode('play');
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__pixelIsekai.game.debugWarp(161, 156.3));
  await page.waitForTimeout(350);
  await page.keyboard.press('e');
  await mode('dialogue');
  await page.waitForTimeout(900);
  await shot('town-dialogue');
  assert(await page.locator('#journal').isHidden(), 'duplicate portrait speech');
  for (let i = 0; i < 16 && await page.locator('body[data-game-mode="dialogue"]').count(); i++) {
    await tap('继续');
    await page.waitForTimeout(150);
  }
  await mode('play');
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [784, 360],
    [360, 784],
    [844, 390],
    [412, 915],
  ]) {
    const rotate = (page.viewportSize().width > page.viewportSize().height) !== (width > height);
    if (rotate) {
      const stick = await page.locator('#joystick').boundingBox();
      await page.mouse.move(stick.x + stick.width * .8, stick.y + stick.height / 2);
      await page.mouse.down();
      assert(await page.locator('#joystick.active').count());
    }
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(850);
    if (rotate) {
      assert.equal(await page.locator('#joystick.active').count(), 0);
      await page.mouse.up();
    }
    if (width > height) continue;
    await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
    const box = await page.locator('#game-canvas-webgpu').boundingBox();
    assert.deepEqual(await page.locator('#game-hud-overlay').boundingBox(), box);
    assert.deepEqual(box, { x: 0, y: 0, width, height });
    const { viewW, viewH } = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return { viewW: g.viewW, viewH: g.viewH };
    });
    assert(viewH > viewW && Math.abs(viewW / viewH - width / height) < 0.002);
    const rects = await page
      .locator('.tbtn,#joystick')
      .evaluateAll((nodes) => nodes.map((el) => el.getBoundingClientRect().toJSON()));
    assert(rects.length >= 9);
    for (const [i, r] of rects.entries()) {
      assert(
        r.left >= 0 &&
          r.right <= width &&
          r.bottom <= height &&
          (r.top >= height * 0.62 || r.bottom <= height * 0.23),
      );
      for (const b of rects.slice(i + 1))
        assert(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom);
    }
    await shot('play-' + width);
  }
  const stick = await page.locator('#joystick').boundingBox();
  const x = stick.x + stick.width / 2,
    y = stick.y + stick.height / 2;
  const startX = await page.evaluate(() => window.__pixelIsekai.game.player.x);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 36, y);
  await page.waitForTimeout(350);
  await page.mouse.up();
  assert((await page.evaluate(() => window.__pixelIsekai.game.player.x)) > startX);
  await page.evaluate(() => window.__pixelIsekai.game.debugEnterDungeon());
  await page.waitForTimeout(550);
  await shot('dungeon');
  await page.evaluate(() => window.__pixelIsekai.game.debugExitDungeon());
  await page.waitForTimeout(350);
  await page.locator('.tbtn.pause').tap();
  await mode('pause');
  await page.touchscreen.tap(206, 425);
  await mode('play');
  await page.reload();
  await mode('title');
  await tap('继续游戏');
  await mode('play');
  assert.deepEqual(errors, []);
  console.log('portrait OK');
} finally {
  await browser.close();
}
