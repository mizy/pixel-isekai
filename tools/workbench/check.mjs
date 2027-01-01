import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { catalog, asset } from './catalog.mjs';
import { load } from './frames.mjs';
import { history } from './run.mjs';
const { WEAPONS, OUTFITS, KIT_STYLES, clothingName, ACTIVE_SKILLS, POIS, ST } = await load('data');
const { creatureIds, residentLooks } = await load('assets');
const expected = {
  actor: ['hero', ...residentLooks.map((r) => r.actorId), ...creatureIds],
  weapon: WEAPONS.map((w) => w.id),
  skill: ACTIVE_SKILLS.map((s) => 'game-' + s.id),
  map: POIS.map((p) => 'game-' + p.id),
  quest: Object.keys(ST).map((k) => 'game-' + k),
  balance: WEAPONS.map((w) => 'game-' + w.id),
  arena: ['game-hero-four', ...creatureIds.map((k) => 'game-' + k)],
};
const out = mkdtempSync(resolve('.verify/workbench/check-'));
console.log(out);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', (r) => errors.push(r.url()));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on('request', (r) => {
    if (r.method() !== 'GET' || /\/result\/|\.mp4|\.webm|\/output.json/.test(r.url())) errors.push(r.url());
  });
  const local = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219);
  const offline = pathToFileURL(resolve(process.argv[2])).href;
  const ready = async (run) => {
    await page.waitForFunction(
      (run) => {
        const c = document.querySelector('#big');
        return c?.dataset.ready && (!run || run === c.dataset.ready);
      },
      run,
      { timeout: 8000 },
    );
    assert(
      await page.evaluate(() =>
        document
          .querySelector('#big')
          .getContext('2d')
          .getImageData(0, 0, 1080, 680)
          .data.some((v, i) => i % 4 === 3 && v > 0),
      ),
    );
  };
  for (const base of [offline, local]) {
    const file = base === offline;
    await page.goto(base);
    await page.waitForSelector('.tile', { timeout: 8000 });
    assert.equal(await page.locator('.tile').count(), 9);
    await page.fill('#filter', '技能');
    assert.equal(await page.locator('.tile:visible').count(), 1);
    await page.fill('#filter', '');
    await page.screenshot({ path: join(out, file ? 'offline.png' : 'home.png') });
    for (const f of catalog) {
      await page.goto(base + (file ? '#' : '/') + f.id + (!file && f.id==='map'?'#assets':''));
      await page.waitForFunction((s) => document.querySelector('h1').textContent === s, f.label + '工厂', {
        timeout: 8000,
      });
      await ready();
      assert.equal(await page.locator('#run, #value').count(), 0);
      assert(await page.locator('#library details button').count());
      const leaves = page.locator('#library button');
      const keys = await leaves.evaluateAll((nodes) => nodes.map((n) => n.dataset.key));
      assert.equal(new Set(keys).size, keys.length);
      for (const key of expected[f.id] ?? []) assert(keys.includes(key), key);
      if (f.id === 'dress') {
        const titles = await leaves.allTextContents();
        for (const style of KIT_STYLES) assert(titles.includes(clothingName(style)));
        for (const outfit of OUTFITS) assert(keys.includes(outfit.id));
      }
      console.log(f.id, keys.length);
      for (const leaf of await page.locator('#library button[data-source=game]').all()) {
        const key = await leaf.getAttribute('data-key');
        await leaf.click();
        try {
          await ready();
        } catch (e) {
          throw Error(f.id + ' ' + key + ' ' + (await page.locator('#hint').textContent()), { cause: e });
        }
        assert((await page.locator('#name').textContent()).includes(await leaf.textContent()));
        if (f.id === 'actor' || f.id === 'dress' || f.id === 'weapon') {
          const count = key === 'starlight' ? 0 : f.id === 'actor' && creatureIds.includes(key) ? 5 : 9;
          assert.equal(await page.locator('#direction option').count(), count, key);
        }
      }
      if (f.id === 'actor') {
        await page.locator('#library button[data-key=hero]').click();
        await ready('actor-hero-four');
        await page.selectOption('#groups', 'actor-hero-sword');
        await ready('actor-hero-sword');
        assert.equal(await page.locator('#library button[data-key=hero]').count(), 1);
      }
      if (!file) {
        const candidates = history().filter((r) => r.id === f.id);
        for (const r of candidates.filter((r) => r.ok)) {
          await page.locator('#library button[data-key="' + asset(r).key + '"]').click();
          await ready();
          await page.locator('#versions').evaluate((el) => (el.open = true));
          await page.selectOption('#history', r.run);
          await ready(r.run);
        }
      }
      if (await page.locator('#pause').isVisible()) {
        await page.click('#pause');
        await page.locator('#seek').fill('670');
        assert.equal(await page.locator('#pause').innerText(), '继续');
      }
      const select = page.locator('#controls select').first();
      if ((await select.locator('option').count()) > 1) await select.selectOption({ index: 1 });
      if (f.id === 'quest') await page.locator('#controls button').first().click();
      if (f.id === 'scene') await page.locator('#big').click();
      await page.waitForTimeout(100);
      await ready();
      if (!file) await page.screenshot({ path: join(out, f.id + '.png') });
      console.log(file ? 'offline' : 'live', f.id);
    }
  }
  await page.goto(local + '/dress');
  await ready();
  await page.locator('#library button[data-key="ember"]').click();
  await ready();
  for (const [width, height] of [
    [680, 790],
    [844, 390],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    assert(
      await page.evaluate(
        () =>
          document.querySelector('aside').getBoundingClientRect().right <=
            document.querySelector('#big').getBoundingClientRect().left &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: join(out, 'dress-' + width + '.png'), fullPage: true });
  }
  const snapshot = async (key) => {
    await page.locator('#library button[data-key="' + key + '"]').click();
    await ready();
    await page.locator('#seek').fill('300');
    await page.waitForFunction(
      () =>
        document.querySelector('#pause').textContent === '继续' &&
        document.querySelector('#count').textContent.includes('0.26'),
    );
    return page.locator('#big').evaluate((el) => el.toDataURL());
  };
  const baseLook = await snapshot('base'),
    coat = await snapshot('coat-ember'),
    both = await snapshot('trousers-silver');
  assert(baseLook !== coat && coat !== both && both !== (await snapshot('silver')));
  await page.fill('#filter', '无此资产');
  assert.equal(await page.locator('#library button').count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(local + '/actor');
  await ready();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: join(out, 'mobile.png'), fullPage: true });
  assert.deepEqual(errors, []);
  console.log('9 factories · offline + live · all candidates · read only · mobile · clean');
} finally {
  await browser.close();
}
