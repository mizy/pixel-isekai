import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

// Use player inputs, rendered DOM and the save created in this disposable profile.
// No dev fixtures, overrides, network interception, injected state or debug calls.
const [target, expected] = process.argv.slice(2);
if (!target) throw Error('Provide a built site URL and, for a release, its expected Git SHA');
const root = new URL(target);
// The game also ships environment metadata named studio-art.json. Only
// the actual editor directory and root Vite chunks belong to the workshop.
function workshopFile(path) {
  return /\/tools\/skeleton\/studio\/|\/assets\/(?:studio|courier|actor-pack)-[^/]+$/.test(path);
}
for (const file of ['tools/skeleton/studio/index.html', 'assets/studio-X.css',
  'assets/studio-X.js', 'assets/courier-X.js', 'assets/actor-pack-X.js']) {
  assert.ok(workshopFile(new URL(file, root).pathname), file);
}
for (const file of ['assets/environments/forgotten-studio/studio-art.json', 'assets/game-X.js']) {
  assert.equal(workshopFile(new URL(file, root).pathname), false, file);
}
const local = ['localhost', '127.0.0.1', '[::1]'].includes(root.hostname);
assert.ok(root.pathname.endsWith('/'));
if (!local || expected) assert.match(expected ?? '', /^[0-9a-f]{40}$/);
await mkdir('.verify/pages', { recursive: true });
const dir = await mkdtemp('.verify/pages/run-');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const viewport = { width: 1366, height: 768 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
const page = await context.newPage();
page.setDefaultTimeout(90000);
const result = {
  target,
  expected,
  browser: browser.version(),
  viewport,
  pages: [],
  requests: 0,
  errors: [],
  warnings: [],
};
const { errors, warnings } = result;
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error' || /GPUValidationError|Error while parsing|while still bound/.test(msg.text()))
    errors.push(msg.text());
  else if (msg.type() === 'warning') warnings.push(msg.text());
});
context.on('response', (res) => {
  result.requests++;
  if (res.status() >= 400) errors.push([res.url(), res.status()]);
});
context.on('requestfailed', (req) => errors.push([req.url(), req.failure()?.errorText]));
const screen = (name) => page.screenshot({ path: dir + '/' + name + '.png' });
const mode = (value) => page.locator('body[data-game-mode="' + value + '"]').waitFor();
const press = (key) => page.keyboard.press(key, { delay: 75 });
const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('pixel-isekai-save-slot-0')));
async function open(path) {
  const url = new URL(path, root);
  const res = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  assert.ok(res.ok(), res.status() + ' ' + url);
  const record = await page.evaluate(() => ({
    url: location.href,
    sha: document.querySelector('meta[name=pixel-build]')?.content,
    entry: document.querySelector('script[type=module]')?.src,
    dpr: devicePixelRatio,
  }));
  result.pages.push(record);
  if (expected) assert.equal(record.sha, expected);
  assert.ok(record.entry?.startsWith(new URL('assets/', root).href), record.entry);
  return record;
}
try {
  for (const fresh of [true, false]) {
    const backend = 'webgpu';
    const query = !fresh ? '?renderer=canvas' : '';
    const game = await open('./' + query);
    await page.waitForSelector('body[data-ready][data-renderer=webgpu]');
    await mode('title');
    if (!local) assert.equal(await page.evaluate(() => '__pixelIsekai' in window), false);
    if (fresh) {
      await screen('title');
      await press('Enter');
      await mode('slots');
      await press('Enter');
      await mode('prologue');
      assert.equal((await save()).prologueSeen, false);
      await screen('prologue');
      await press('s');
      await page.waitForTimeout(750);
      await press('Enter');
    } else {
      await press('Enter'); // Continue the slot saved before visiting the workshop.
    }
    await mode('play');
    await page.locator('body[data-renderer="' + backend + '"]').waitFor();
    await page.locator('#game-hud-overlay').waitFor();
    await page.waitForTimeout(1100);
    const before = await save();
    assert.equal(before.prologueSeen, true);
    assert.equal(before.prologueMode, 'skipped');
    if (!fresh) assert.deepEqual(before.player, result.savedPlayer);
    game.backend = await page.evaluate(() => document.body.dataset.renderer);
    assert.equal(game.backend, backend);
    await page.keyboard.down(fresh ? 'd' : 'a');
    await page.waitForTimeout(550);
    await page.keyboard.up(fresh ? 'd' : 'a');
    await screen('town-' + (fresh ? backend : 'continue'));
    await press('b');
    await mode('panel');
    await press('Escape');
    await mode('play');
    await press('Escape');
    await mode('pause');
    result.savedPlayer = (await save()).player;
    game.movement = result.savedPlayer.x - before.player.x;
    assert.ok(Math.abs(game.movement) > 1);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const paths = await page.evaluate(async () => {
      const shell = (await caches.keys()).find((key) => key.includes(':shell-'));
      return (await (await caches.open(shell)).keys()).map((r) => new URL(r.url).pathname);
    });
    assert.ok(paths.length > 10);
    assert.deepEqual(paths.filter(workshopFile), []);
    game.offline = paths.length;
    const editor = await open('tools/skeleton/studio/' + query);
    await page.waitForSelector('#track img');
    await page.click('#demo');
    await page.waitForFunction(() => document.querySelector('#clip').value === 'beacon');
    await page.click('#game');
    await page.waitForSelector('#backend[data-backend="' + backend + '"][data-motion=rig]');
    editor.backend = await page.locator('#backend').getAttribute('data-backend');
    await page.locator('#seekMotion').fill('6');
    await page.waitForFunction(() => document.querySelector('#motionFrame').value === '7 / 20');
    await screen('studio-' + (fresh ? backend : 'continue'));
    await page.selectOption('#motionSource', 'atlas');
    await page.waitForSelector('#backend[data-motion=atlas]');
    await page.click('#close');
    await page.waitForSelector('#game-canvas-webgpu', { state: 'detached' });
    assert.deepEqual((await save()).player, result.savedPlayer);
    if (fresh) {
      await page.click('#pack');
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.click('#actorPack button[value=export]'),
      ]);
      assert.equal(download.suggestedFilename(), 'lantern-courier.zip');
      await download.saveAs(dir + '/lantern-courier.zip');
      editor.export = download.suggestedFilename();
    }
  }
  assert.deepEqual(errors, []);
  result.ok = true;
} catch (e) {
  result.failure = e.message;
  await screen('failure').catch(() => {});
  throw e;
} finally {
  await writeFile(dir + '/report.json', JSON.stringify(result, null, 2));
  console.log(dir, JSON.stringify(result));
  await browser.close();
}
