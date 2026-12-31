import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { mkdtempSync } from 'node:fs';
import { history } from './run.mjs';
import { asset } from './catalog.mjs';

const out = mkdtempSync(resolve('.verify/workbench/practice-'));
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219);
console.log(out);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [width, height] of [
    [1280, 850],
    [844, 390],
    [568, 320],
  ]) {
    const touch = width < 1000;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (e) => {
      console.log(e.stack);
      errors.push(e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('request', (r) => {
      if (/\/practice$|:5231|\/src\/application|\/assets\/web\/title/.test(r.url())) errors.push(r.url());
    });
    const rows = history().filter((r) => r.id === 'actor' && r.ok);
    const keys = new Set(rows.map((r) => asset(r).key));
    await page.goto(url + '/actor');
    const stage = page.locator('#stageCanvas');
    const ready = () => page.waitForSelector('#big[data-ready]');
    await ready();
    for (const key of keys)
      assert.equal(await page.locator('#library button[data-key="' + key + '"]').count(), 1);
    assert.equal(await page.locator('#library button').filter({ hasText: '主角' }).count(), 1);
    assert.equal(
      await page.locator('#runs button').count(),
      rows.filter((r) => asset(r).key === 'hero').length,
    );
    if (!touch) await page.screenshot({ path: join(out, 'library.png') });
    const state = async (action) =>
      page.waitForFunction((a) => document.querySelector('#stageCanvas').dataset.action === a, action, {
        timeout: 2500,
      });
    for (const value of touch ? ['hero-four'] : [...new Set(rows.map((r) => r.value))]) {
      const row = rows.find((r) => r.value === value);
      await page.locator('#library button[data-key="' + asset(row).key + '"]').click();
      await ready();
      if (await page.locator('#groups').isVisible()) await page.selectOption('#groups', value);
      await ready();
      await page.click('#practice');
      await page.waitForFunction(
        (key) => document.querySelector('#stageCanvas').dataset.actor === key,
        asset(row).key,
      );
      assert.equal(page.frames().length, 1);
      await state('idle');
      if (touch) {
        const stick = await page.locator('#stick').boundingBox();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ id: 1, x: stick.x + stick.width * 0.74, y: stick.y + stick.height * 0.74 }],
        });
        await state('run');
        assert.equal(await stage.getAttribute('data-direction'), 'se');
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const j = page.locator('[data-key=j]');
        assert((await j.boundingBox()).width >= 44);
        await j.tap();
        await state('cut0');
      } else {
        await page.keyboard.down('d');
        await page.keyboard.down('s');
        if (['hero-four', 'hero-sword'].includes(value)) {
          await state('run');
          await page.keyboard.down('Shift');
          await state('walk');
          await page.keyboard.up('Shift');
          await state('run');
        } else await state('walk');
        await page.keyboard.up('d');
        await page.keyboard.up('s');
        await state('idle');
        await page.keyboard.press('j');
        if (['hero-four', 'hero-sword'].includes(value)) {
          await state('cut0');
          await page.keyboard.press('j');
          await page.keyboard.press('j');
          await state('cut1');
          await state('cut2');
          await page.click('#reset');
          await page.keyboard.down('l');
          await state('guard');
          await page.keyboard.up('l');
          await page.keyboard.press('k');
          await state('jump');
        } else
          await state(
            row.value === 'stride' || row.value === 'hero' || row.value === 'mira' ? 'walk' : 'attack',
          );
      }
      await page.screenshot({ path: join(out, value + '-' + width + '.png') });
      await page.click('#reset');
      await state('idle');
      await page.click('#practice');
      await ready();
      assert.equal(await page.locator('#big').getAttribute('data-ready'), row.run);
      console.log(value, width);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
