import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { join } from 'node:path';
import { duelFocusTick } from './checks.mjs';

// Only seek observed frames, never manufacture an action when a skin falls back.
export function fightFrames(item, report) {
  const focus = duelFocusTick(item, report);
  if (!report) return [['fight', 18]];
  const shots = [['fight', report.hits[0].tick]];
  // A flying stone can arrive during a completely different motion. Capture
  // release and preparation on entry, direct strikes on contact when possible.
  const frame = (clip, entry) => clip !== 'volley_attack' && /(^|_)attack$/.test(clip)
    ? report.hits.find(hit => hit.clip === clip)?.tick ?? entry : entry;
  for (const [clip, tick] of Object.entries(report.motions)) {
    if (['summon', 'volley_attack', 'charge_attack', 'echo', 'stagger'].includes(clip) ||
        /^phase2(_(sword|staff|bow|fist))?_attack$/.test(clip)) {
      shots.push([clip, frame(clip, tick)]);
    }
  }
  if (focus !== undefined) {
    const tick = frame(item.focus, focus);
    if (!shots.some(([, at]) => at === tick)) shots.push(['focus', tick]);
  }
  return shots;
}

export async function review(batch, dir, items) {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
    logLevel: 'error',
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ channel: 'chrome' });
    for (const item of items.filter((i) => i.bake)) {
      const page = await browser.newPage();
      const png = await page.evaluate(
        async (svg) => {
          const image = new Image();
          image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
          await image.decode();
          const c = document.createElement('canvas');
          c.width = image.width;
          c.height = image.height;
          c.getContext('2d').drawImage(image, 0, 0);
          return c.toDataURL().split(',')[1];
        },
        readFileSync(join(dir, item.id, 'parts.svg'), 'utf8'),
      );
      writeFileSync(join(dir, item.id, item.file), Buffer.from(png, 'base64'), { flag: 'wx' });
      await page.close();
    }
    const errors = [],
      sizes = [];
    let rigs;
    for (const [width, height] of [
      [844, 390],
      [568, 320],
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('requestfailed', (r) => errors.push(r.url()));
      page.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      await page.goto(server.resolvedUrls.local[0] + '.agents/skills/pixel-art-factory/preview/index.html?batch=' + batch + '&audit');
      try {
        await page.waitForSelector('body[data-ready="1"]', { timeout: 15000 });
      } catch (e) {
        throw errors.length ? Error(errors.join('\n')) : e;
      }
      rigs = await page.evaluate(() => window.report);
      await page.tap('#play');
      for (const item of items) {
        await page.selectOption('#asset', item.id);
        await page.tap('#step');
        await page.waitForFunction(
          () =>
            document.querySelector('output').value.startsWith('2 /') ||
            document.querySelector('output').value === '1 / 1',
        );
        await page.screenshot({ path: join(dir, item.id, 'review-' + width + '.png') });
        if (item.type === 'creature') {
          await page.tap('#bones');
          await page.locator('#time').evaluate((b) => {
            b.value = String(Math.round(Number(b.max) * 0.75));
            b.dispatchEvent(new Event('input'));
          });
          await page.waitForFunction(
            () =>
              Number(document.querySelector('#time').value) ===
              Math.round(Number(document.querySelector('#time').max) * 0.75),
          );
          await page.screenshot({ path: join(dir, item.id, 'bones-' + width + '.png') });
          await page.tap('#bones');
        }
        if (
          (item.type === 'creature' && item.kind) ||
          (item.type === 'rig' && (await page.isEnabled('#duel')))
        ) {
          await page.tap('#duel');
          const report = item.type === 'creature' ? rigs.find((r) => r.id === item.id) : null;
          if (item.type === 'creature' && !report?.hits.length) throw Error('Missing duel receipt ' + item.id);
          let captureFocus = item.duelCase !== undefined && item.focus !== undefined;
          for (const [label, tick] of fightFrames(item, report)) {
            await page.locator('#time').evaluate((b, tick) => {
              b.value = String(tick);
              b.dispatchEvent(new Event('input'));
            }, tick);
            try {
              await page.waitForFunction((t) => parseInt(document.querySelector('output').value) === t + 1, tick);
            } catch (error) {
              throw errors.length ? Error(errors.join('\n')) : error;
            }
            if (captureFocus) {
              const live = await page.locator('#live-clip').innerText();
              if (live.split(' + ').includes(item.focus)) captureFocus = false;
            }
            await page.screenshot({ path: join(dir, item.id, label + '-' + width + '.png') });
          }
          if (captureFocus) throw Error(`Missing ${item.focus} in ${item.id} screenshots at ${width}px`);
        }
      }
      sizes.push([width, height]);
      await page.close();
    }
    if (errors.length) throw Error(errors.join('\n'));
    return { sizes, rigs, errors };
  } finally {
    await browser?.close();
    await server.close();
  }
}
