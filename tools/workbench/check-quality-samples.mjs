import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import groups from './quality-samples.json' with { type: 'json' };

const origin = process.argv[2] ?? 'http://127.0.0.1:5219';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const out = '.verify/workbench/quality-samples';
mkdirSync(out, { recursive: true });
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const width of [844, 568, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : width === 568 ? 320 : 390 },
      hasTouch: true,
    });
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.goto(origin + '/quality#A-guild-hats-throughput-v2');
    await page.waitForSelector('#native');
    for (const [id, group] of Object.entries(groups)) {
      await page.locator('#sample-set').selectOption(id);
      await page.waitForFunction(() =>
        [...document.querySelectorAll('#sample-view img')].every((i) => i.complete && i.naturalWidth),
      );
      console.log(width, id);
      if (group.kind === 'props') {
        assert.equal(await page.locator('#samples .card').count(), 4);
        await page.locator('[data-layout=market]').click();
        await page.locator('#shadow').uncheck();
        await page.waitForFunction(
          () =>
            document.querySelector('#scene').src.endsWith('market-off.png') &&
            document.querySelector('#scene').naturalWidth === 480,
        );
      }
      if (group.kind === 'focus' || group.kind === 'sword') {
        for (const d of [1, 4, 8, 16]) {
          await page.locator('[data-d="' + d + '"]').click();
          await page.waitForFunction((d) => document.querySelector('#mix').naturalWidth === 128 * d, d);
        }
        if (group.kind === 'sword') {
          await page.locator('[data-combo="1/1"]').click();
          await page.locator('#guide').check();
          assert.equal(await page.locator('#stage').getAttribute('data-combo'), '1/1');
        }
      }
      if (group.kind === 'fountain') {
        await page.waitForSelector('#view[data-ready=true]');
        await page.locator('#seek').fill('13');
        const pixels = () =>
          page.evaluate(() => ['static', 'view'].map((id) => document.getElementById(id).toDataURL()));
        let [a, b] = await pixels();
        assert.notEqual(a, b);
        await page.locator('#toggle').click();
        [a, b] = await pixels();
        assert.equal(a, b);
        await page.locator('#density').selectOption('1');
        assert.equal((await page.locator('#view').boundingBox()).width, 64);
      }
      if (id.includes('hats')) assert.equal(await page.locator('#samples .card').count(), 2);
      if (id.includes('fourth-heads')) assert.equal(await page.locator('#samples .card').count(), 4);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        id + ' overflows',
      );
    }
    await page.locator('#samples').evaluate((el) => el.scrollIntoView());
    await page.screenshot({ path: out + '/' + width + '.png' });
    await page.close();
  }
  // Force the old reference response to land after the next report became interactive.
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  const release = Promise.withResolvers();
  await page.route('**/quality-data**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (value) => route.fulfill({ json: value });
    if (path === '/quality-data')
      return json({ runs: ['a', 'b'].map((id) => ({ id, assets: 1, profile: 'quick' })) });
    if (path.endsWith('/reference')) {
      await release.promise;
      return json({ digest: 'old', bodyScope: [], approval: [] });
    }
    if (path.endsWith('/summary')) {
      const old = path.includes('/a/');
      return json({
        assets: [{ slot: old ? 'hair' : 'hat', id: 'test' }],
        assetCount: 1,
        provenance: old ? { referenceDigest: 'old', referenceReport: 'test' } : {},
      });
    }
    const dimensions = Object.fromEntries([...('TGADMV')].map(key=>[key,{score:95,metrics:[]}]));
    return json({ asset: {id:'test',slot:path.includes('/a/')?'hair':'hat',dimensions,hardFailures:[]} });
  });
  const request = page.waitForRequest('**/a/reference');
  await page.goto(origin + '/quality', { waitUntil: 'domcontentloaded' });
  await request;
  await page.selectOption('#run', 'b');
  await page.waitForSelector('#slot option[value=hat]', { state: 'attached' });
  const response = page.waitForResponse('**/a/reference');
  release.resolve();
  await (await response).finished();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.deepEqual(await page.locator('#slot option').evaluateAll((opts) => opts.map((x) => x.value)), [
    '',
    'hat',
  ]);
  assert.ok(await page.locator('#reference').isHidden());
  await page.waitForSelector('.detail-title');
  assert.match(await page.locator('#detail').innerText(),/帽子/);
  assert.deepEqual(errors, []);
  console.log('PASS delayed reference, samples and browser checks');
} finally {
  await browser.close();
}
