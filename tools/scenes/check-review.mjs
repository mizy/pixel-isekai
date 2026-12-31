import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const run = (...args) => JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' }));
const { batch, count } = run('tools/scenes/build.mjs');
const demo = run('tools/maps/build-layout.mjs', batch);
const auto = run('tools/maps/build-layout.mjs', batch, 'tools/maps/riverside.json');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 200));
});
page.on('pageerror', (m) => errors.push(m.message));
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
page.setDefaultTimeout(12000);
const host = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219);
const shot = (name) => page.screenshot({ path: '.verify/scene-v2/' + name + '.png' });
try {
  await page.goto(host + '/scene');
  await page.waitForSelector('#big[data-ready]');
  await page.selectOption('#sceneBatch', batch);
  await page.waitForSelector('#scenePng[href*="' + batch + '"]');
  const buttons = page.locator('#library [data-source=batch]');
  assert.equal(await buttons.count(), count);
  await shot('assets');
  const keys = await buttons.evaluateAll((list) => list.map((el) => el.dataset.key));
  for (const key of keys) {
    await page.fill('#filter', key);
    await page.locator('#library button[data-key="' + key + '"]').click();
    await page.waitForFunction(
      (id) => document.querySelector('#scenePng')?.href.endsWith('/' + id + '.png'),
      key.slice(6),
    );
  }
  await page.goto(host + '/map');
  await page.frameLocator('iframe').locator('#rooms[href]').click();
  await page.waitForSelector('#layoutPng');
  async function pick(id) {
    await page.selectOption('#sceneBatch', id);
    await page.waitForSelector('#layoutPng[href$="' + id + '/street.png"]');
  }
  await pick(auto.layout);
  await shot('riverside');
  await page.locator('#library button[data-key=layout-home]').click();
  await page.waitForSelector('#layoutPng[href$="home.png"]');
  await shot('reading');
  await pick(demo.layout);
  await shot('overview');
  const canvas = page.locator('#big');
  await canvas.scrollIntoViewIfNeeded();
  const b = await canvas.boundingBox(),
    k = Math.min(525 / 49, 325 / 26);
  await page.mouse.click(
    b.x + (b.width * (270 + (18 - 24.5) * k)) / 540,
    b.y + (b.height * (170 + (10 - 13) * k)) / 340,
  );
  await page.waitForSelector('#layoutPng[href$="miller.png"]');
  await shot('room');
  const back = page.getByText('返回街区', { exact: true });
  await back.click();
  for (const name of ['glen', 'inn', 'sage', 'miller']) {
    await page.locator('#library button[data-key=layout-' + name + ']').click();
    await page.waitForSelector('#layoutPng[href$="' + name + '.png"]');
  }
  const night = page.getByText('夜色', { exact: true });
  await night.click();
  await night.click();
  await page.getByText('通行图', { exact: true }).click();
  await shot('mask');
  await back.click();
  await page.waitForSelector('#layoutPng[href$="street.png"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    await shot('mobile' + width);
    const rect = await page.locator('#big').boundingBox();
    assert.ok(
      rect.width > 0 && rect.height > 0 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1,
    );
  }
  assert.deepEqual(errors, []);
  console.log({ batch, count, street: demo.layout, riverside: auto.layout });
} finally {
  console.log(errors);
  await browser.close();
}
