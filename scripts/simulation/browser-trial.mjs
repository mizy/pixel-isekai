import { chromium } from 'playwright-core';
import { playTape } from './mission.mjs';

export async function gameTrace(url, plan, save) {
  const endpoint = new URL(url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname) || endpoint.protocol !== 'http:')
    throw Error('Use a local game build');
  if (plan.seed !== 99173) throw Error('The browser world uses seed 99173');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const errors = [];
  try {
    const page = await browser.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
      serviceWorkers: 'block',
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.goto(endpoint.href);
    await page.waitForFunction(() => window.__pixelIsekai?.game?.mode === 'title', null, { timeout: 60000 });
    if (new URL(page.url()).origin !== endpoint.origin) throw Error('Unexpected navigation');
    const trace = await page.evaluate(playTape, { plan, save });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(true))));
    if (errors.length) throw Error(errors.slice(0, 3).join('\n'));
    return trace;
  } finally {
    await browser.close();
  }
}
