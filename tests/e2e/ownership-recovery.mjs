// Controlled new saves. Exercise the real panel and browser storage in isolated contexts.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

const dir = '.verify/ownership-recovery';
await mkdir(dir, { recursive: true });
const server = await preview({
  build: { outDir: process.argv[2] || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
const errors = [], results = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [[844, 390], [568, 320]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    page.on('requestfailed', r => errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    const ready = () => page.waitForSelector('body[data-ready="1"]');
    await ready();
    const tap = async (x, y) => {
      await tapPanel(page, await page.locator('canvas').first().boundingBox(), x, y);
      await page.waitForTimeout(280);
    };
    const read = () => page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      return { weapon: g.equipment.weapon, serial: g.equipment.copies?.selected, sets: g.equipment.loadouts,
        skills: g.progression.read().skillSlots, msg: g.panelMsg };
    });
    const setup = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(0, true);
      g.debugPlay();
      g.debugSetStage(8);
      g.story.learnFire();
      ['fire', 'parry', 'dodge'].forEach((id, i) => g.debugSetSlot(i, id));
      g.debugGiveWeapon('apprentice_sword');
      g.inventory.grant({ coin: 100 });
      const hit = g.physics.trace({ x: 3070, y: 2662 }, { x: 3130, y: 2662 });
      if (!hit || !g.physics.projectile(hit, { kind: 'arrow' }, { vx: 360, vy: 0 }, { owner: 1 }))
        throw Error('Missing jar');
      if (!g.saveNow()) throw Error('Missing initial save');
      g.transact({ kind: 'buy', id: 'reed_shortbow' });
      const key = 'pixel-isekai-save-slot-0';
      const primary = JSON.parse(localStorage.getItem(key));
      const previous = localStorage.getItem(key + '-previous');
      g.debugPanel(2);
      return { previous, coin: primary.items.coin, props: primary.worldProps };
    });
    const original = JSON.parse(setup.previous);
    assert.equal(original.items.coin - setup.coin, 20);
    assert.deepEqual(setup.props, [{ id: 'jar@3100,2670', gone: true }]);
    const panel = async () => { await tap(80, 78); await tap(304, 232); };
    const choose = async (x, y) => { await tap(x, y); await tap(350, 126); return read(); };
    await panel();
    assert.equal((await choose(305, 185)).sets.A.base, true);
    const id = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      const copy = g.gear.collectHunt('reed_shortbow', 'elite', () => 0);
      g.gear.cycleWeapon(0);
      g.gear.setLocked(copy.serial, true);
      g.gear.selectKit(8);
      return copy.serial;
    });
    assert.equal((await choose(405, 185)).sets.B.serial, id);
    await page.reload();
    await ready();
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      if (!g.debugLoadSlot(0)) throw Error('Cannot resume');
      g.debugPanel(2);
    });
    await panel();
    const a = await choose(300, 232);
    assert.equal(a.weapon, 'reed_shortbow');
    assert.equal(a.serial, undefined);
    assert.deepEqual(a.skills, a.sets.A.skills);
    const b = await choose(405, 232);
    assert.equal(b.serial, id);
    assert.deepEqual(b.skills, b.sets.B.skills);
    assert.ok(await page.evaluate(id => window.__pixelIsekai.game.gear.isLocked(id), id));
    await page.screenshot({ path: dir + '/' + width + '-bow.png' });

    // Fault after the outgoing page's autosave and before the incoming game's first read.
    await page.addInitScript(raw => {
      const key = 'pixel-isekai-save-slot-0';
      localStorage.setItem(key + '-previous', raw);
      localStorage.setItem(key, '{');
    }, setup.previous);
    await page.reload();
    await ready();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__pixelIsekai.game.mode === 'play');
    const recovered = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      if (!g.saveNow()) throw Error('Cannot repair save');
      return { coin: g.items.coin, jar: g.physics.read().some(x => x.appearance === 'jar'),
        props: JSON.parse(localStorage.getItem('pixel-isekai-save-slot-0')).worldProps };
    });
    assert.deepEqual(recovered, { coin: original.items.coin, jar: false, props: setup.props });
    results.push({ width, a, b, recovered });
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(dir + '/receipt.json', JSON.stringify({ results, errors }, null, 2));
  await browser?.close();
  await server.close();
}
