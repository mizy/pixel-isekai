import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

// The fixture isolates inventory feedback. The natural route comparison is in next-stage-goals.
const dir = '.verify/ear-material';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [[568, 320], [844, 390], [960, 540]]) {
    const mouse = width === 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: !mouse, isMobile: !mouse });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', r => errors.push(r.url()));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2, true);
      g.debugGiveWeapon('apprentice_sword');
      g.inventory.grant({ ear: 4, coin: 32, gel: 4 });
      g.fadeIn = 0;
      g.debugPanel(0);
    });
    const box = await page.locator('canvas').first().boundingBox();
    await tapPanel(page, box, 171, 65, mouse);
    await page.waitForFunction(() => window.__pixelIsekai.game.buildInventory().filter === 3);
    const index = await page.evaluate(() =>
      window.__pixelIsekai.game.buildInventory().grid.findIndex(i => i.name === '哥布林耳'));
    assert.ok(index >= 0 && index < 5);
    await tapPanel(page, box, 34 + 46 * index, 108, mouse);
    await page.waitForFunction(i => window.__pixelIsekai.game.buildInventory().cursor === i, index);
    const read = () => page.evaluate(() => {
      const v = window.__pixelIsekai.game.buildInventory();
      return v.grid[v.cursor];
    });
    assert.match((await read()).desc, /两件都做还差 1 耳/);
    await page.screenshot({path: dir + '/' + width + '-before.png'});
    await page.evaluate(() => window.__pixelIsekai.game.transact({kind: 'forge', id: 'iron_sword'}));
    const after = await read();
    assert.equal(after.count, 1);
    assert.match(after.desc, /刻名碑需 2 耳\n还差 1 耳/);
    assert.doesNotMatch(after.desc, /锻铁剑/);
    await page.waitForTimeout(150);
    await page.screenshot({path: dir + '/' + width + '-after.png'});
    console.log(width, '4 ears → iron sword → 1 ear, stone short by 1');
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
