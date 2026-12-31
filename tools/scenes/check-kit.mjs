import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const run = (...args) => JSON.parse(execFileSync(process.execPath, args, { encoding: 'utf8' }));
const { batch } = run('tools/scenes/build.mjs', 'tools/scenes/library.json');
const { layout } = run('tools/maps/build-layout.mjs', batch, 'tools/maps/kit-street.json');
const host = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
const errors = [];
const partitions = [];
page.on('request', (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith('/scene-data/spaces/' + layout + '/space-')) partitions.push(path.split('/').pop());
});
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (err) => errors.push(err.message));
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
page.setDefaultTimeout(9000);
const root = '.verify/scene-v2/';
const shot = (key) => page.screenshot({ path: root + 'kit-' + key + '.png' });
try {
  await page.goto(host + '/scene-v2#' + batch + '/atom');
  await page.waitForSelector('#scenePng[href$="kit-tile.png"]');
  assert.equal(new URL(page.url()).pathname, '/scene');
  assert.equal(await page.locator('#library button[data-key=batch-kit-tile]').count(), 1);
  assert.ok(await page.locator('#library button[data-source=game]').count());
  assert.equal(await page.locator('a[href^="/scene-v2"]').count(), 0);
  await shot('atoms');
  async function pick(term, id) {
    await page.fill('#filter', term);
    await page.locator('#library [data-key="batch-kit-' + id + '"]').click();
    await page.waitForFunction((id) => document.querySelector('#big').dataset.ready?.endsWith('/kit-' + id), id);
    await page.fill('#filter', '');
  }
  await pick('石砌门厅', 'stone-front');
  await page.locator('#sceneLayers summary').first().click();
  await page.locator('#sceneLayers input').first().waitFor();
  await shot('module');
  await pick('双窗旅店', 'lodge');
  const png = page.locator('#scenePng');
  await page.waitForSelector('#scenePng[href^="data:"]');
  const initial = await png.getAttribute('href');
  await shot('building');
  await page.getByText('重新组合', { exact: true }).click();
  const changed = (old) => document.querySelector('#scenePng').href !== old;
  await page.waitForFunction(changed, initial);
  const plan = JSON.parse(
    decodeURIComponent((await page.locator('#sceneLayers a').getAttribute('href')).split(',')[1]),
  );
  writeFileSync(root + 'rebuild.json', JSON.stringify(plan));
  const next = run('tools/scenes/build.mjs', root + 'rebuild.json');
  assert.notEqual(next.batch, batch);
  await shot('replacement');
  await page.getByText('复原', { exact: true }).click();
  await page.waitForFunction((old) => document.querySelector('#scenePng').href === old, initial);
  await page.locator('#sceneLayers summary').first().click();
  await page.locator('#sceneLayers input').first().click();
  await page.waitForFunction(changed, initial);
  await pick('连续山脉', 'range');
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('range');
  for (const [width, height] of [
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(180);
    await shot('width' + width);
    const b = await page.locator('#big').boundingBox();
    assert.ok(b.width > 0 && b.height > 0 && b.y + b.height <= height + 1);
  }
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.getByText('室内外布局', { exact: true }).click();
  await page.waitForSelector('#layoutPng[href$="street.png"]');
  assert.equal(new URL(page.url()).pathname, '/map');
  assert.ok(page.url().includes(layout));
  assert.deepEqual(partitions, ['space-street.json']);
  await shot('map');
  await page.getByText('通行图', { exact: true }).click();
  await shot('walk');
  await page.locator('#library button').filter({ hasText: /grain/ }).click();
  await page.waitForSelector('#layoutPng[href$="grain.png"]');
  assert.deepEqual(partitions, ['space-street.json', 'space-grain.json']);
  await shot('room');
  await page.getByText('场景资产', { exact: true }).click();
  await page.waitForSelector('#scenePng');
  assert.ok(page.url().includes('/scene#scene-batch/' + batch));
  await page.locator('#library [data-key=game-room-moon-deer-tavern]').click();
  await page.waitForSelector('#big[data-ready="scene-game-room-moon-deer-tavern"]');
  assert.equal(await page.locator('#sceneLayers').count(), 0);
  assert.deepEqual(errors, []);
  console.log({ batch, layout, rebuilt: next.batch });
} finally {
  console.log(errors);
  await browser.close();
}
