import { build, preview } from 'vite';
import { chromium } from 'playwright-core';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Simulate a release on a path-prefixed static site. Only sw.js version and the
// HTML marker change. The game and its precache install are the actual build.
const base = '/pixel-test/';
const outDir = await mkdtemp(join(tmpdir(), 'pixel-offline-'));
let browser, server;
try {
  await build({ base, logLevel: 'error', build: { outDir } });
  const worker = await readFile(join(outDir, 'sw.js'), 'utf8');
  const shell = await readFile(join(outDir, 'index.html'), 'utf8');
  assert.ok(shell.includes(base + 'assets/'));
  const studio = 'tools/skeleton/studio/';
  const editor = await readFile(join(outDir, studio, 'index.html'), 'utf8');
  assert.ok(editor.includes(base + 'assets/studio-'));
  assert.doesNotMatch(worker, /assets\/(?:studio|courier|actor-pack|preview)-|tools\/skeleton\/studio\//);
  let release = 'one';
  const versions = {
    name: 'scoped-release',
    configurePreviewServer(host) {
      host.middlewares.use((req, res, next) => {
        const path = req.url.split('?')[0];
        if (![base, base + 'index.html', base + 'sw.js'].includes(path)) return next();
        res.setHeader('Cache-Control', 'no-store');
        if (path.endsWith('sw.js')) {
          res.setHeader('Content-Type', 'application/javascript');
          res.end(
            worker.replace(/const BUILD_VERSION = "[^"]+";/, 'const BUILD_VERSION = "' + release + '";'),
          );
        } else {
          res.setHeader('Content-Type', 'text/html');
          res.end(shell.replace('<head>', '<head><meta name="release" content="' + release + '">'));
        }
      });
    },
  };
  server = await preview({
    base,
    build: { outDir },
    plugins: [versions],
    preview: { host: '127.0.0.1', port: 0, open: false },
  });
  browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => !!window.__pixelIsekai && !!navigator.serviceWorker.controller);
  const marker = () => page.locator('meta[name=release]').getAttribute('content');
  assert.equal(await marker(), 'one');
  const original = await page.evaluate(async () => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(0, true);
    g.backToTitle();
    const sibling = await caches.open(
      'pixel-isekai:' + encodeURIComponent(location.origin + '/sibling/') + ':shell-other',
    );
    await sibling.put('sibling-sentinel', new Response('ok'));
    return g.debugExportText(0);
  });
  assert.ok(original?.length > 50);
  const workshop = await context.newPage();
  workshop.on('pageerror', (e) => errors.push(e.message));
  workshop.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await workshop.goto(server.resolvedUrls.local[0] + studio + '?renderer=canvas');
  await workshop.waitForSelector('#track img');
  assert.ok(await workshop.evaluate(() => !!navigator.serviceWorker.controller));
  await workshop.click('#demo');
  await workshop.waitForFunction(() => document.querySelector('#clip').value === 'beacon');
  await workshop.click('#game');
  await workshop.waitForSelector('#backend[data-backend="webgpu"][data-motion="rig"]');
  await workshop.close();
  release = 'two';
  await page.evaluate(async () => {
    const current = await navigator.serviceWorker.ready;
    const replaced = new Promise((resolve) =>
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }),
    );
    await current.update();
    await replaced;
  });
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    return (
      navigator.serviceWorker.controller.state === 'activated' &&
      keys.some((k) => k.endsWith(':shell-two')) &&
      !keys.some((k) => k.endsWith(':shell-one'))
    );
  });
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__pixelIsekai);
  assert.equal(await marker(), 'two');
  assert.equal(await page.evaluate(() => window.__pixelIsekai.game.debugExportText(0)), original);
  assert.equal(await page.evaluate(async () => !!(await caches.match('sibling-sentinel'))), true);
  assert.deepEqual(errors, []);
  console.log('PASS subpath studio isolation, update, sibling cache isolation, offline reload and save parity');
} finally {
  await browser?.close();
  await server?.close();
  await rm(outDir, { recursive: true, force: true });
}
