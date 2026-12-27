// Production Chrome with local fixtures for enemy selection, real input for swaps and combat.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const output = '.verify/elite-spears';
await mkdir(output, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 844, height: 390 } : { width: 960, height: 540 };
    const page = await browser.newPage({ viewport, hasTouch: touch });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', r => errors.push(r.url()));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const first = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2, true);
      g.debugGiveWeapon('apprentice_sword');
      const elite = g.monsters.filter(m => m.elite);
      g.killMonster(g.monsters.find(m => !m.elite && m.role !== 'guard'));
      if (g.equipment.finds) throw Error('Ordinary enemy gave elite loot');
      g.killMonster(elite[0]);
      g.killMonster(elite[0]);
      if (g.equipment.finds?.rolls.length !== 1) throw Error('Expected one drop per defeat');
      g.killMonster(elite[1]);
      if (g.equipment.finds.rolls.length !== 2) throw Error('Missing second drop');
      g.fadeIn = 0;
      g.debugPanel(2);
      g.skillSel = 0;
      return g.nextWeapon().name;
    });
    async function equip(name) {
      if (touch) {
        const box = await page.locator('canvas').first().boundingBox();
        await page.touchscreen.tap(box.x + box.width * 34 / 480, box.y + box.height * 159 / 270);
        await page.waitForTimeout(180);
        await page.touchscreen.tap(box.x + box.width * 356 / 480, box.y + box.height * 235 / 270);
      } else await page.keyboard.press('Enter', { delay: 90 });
      await page.waitForFunction(n => window.__pixelIsekai.game.weaponDef()?.name === n, name, { timeout: 5000 });
    }
    await equip(first);
    const [second, row] = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return [g.nextWeapon().name, g.buildInventory().equips[0]];
    });
    assert.notEqual(first, second);
    assert.ok(row.name.includes(first) && row.name.includes(second) && row.name.includes('切换'));
    await page.screenshot({ path: output + (touch ? '/touch.png' : '/desktop.png') });
    await equip(second);
    const restored = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      if (!g.debugLoadSlot(2)) throw Error('Load failed');
      return g.weaponDef().name;
    });
    assert.equal(restored, second);
    if (!touch) {
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.debugPlay();
        g.fadeIn = 0;
        window.targetDummy = g.debugSpawnMonster('goblin', 0, 28, 40);
      });
      await page.keyboard.press('j', { delay: 100 });
      await page.waitForFunction(() => window.targetDummy.hp < 40, null, { timeout: 4000 });
      console.log('Spear hit', second, await page.evaluate(() => 40 - window.targetDummy.hp));
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Elite spears passed on desktop and touch');
} finally {
  await browser?.close();
  await server.close();
}
