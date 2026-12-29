import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = '.verify/creature-game';
await mkdir(out, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  for (const [width, height, damageSheet] of [
    [844, 390, false],
    [568, 320, false],
    [844, 390, true],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    if (damageSheet)
      await page.route('**/rigs/cave_bat-*.png', (r) =>
        r.fulfill({ contentType: 'image/png', body: Buffer.from('invalid') }),
      );
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait = (f) => page.waitForFunction(f, null, { timeout: 5000 });
    for (const id of ['cave_bat', 'cave_scorpion'])
      for (const avoid of damageSheet ? [false] : [false, true]) {
        const bat = id === 'cave_bat';
        const start = await page.evaluate(
          ({ id, bat, night }) => {
            const g = window.__pixelIsekai.game;
            g.debugNewGame(2, true);
            g.debugPlay();
            g.fadeIn = 0;
            g.debugSetDayHour(1, night ? 22 : 11);
            const sprites = g.assets.sprites;
            const skins = Object.getOwnPropertySymbols(sprites)
              .map((s) => sprites[s])
              .find((v) => v?.cave_scorpion);
            const m = (window.field = g.monsters.find((m) => m.kind === id));
            const d = bat
              ? [1, -1].find((sign) =>
                  Array.from({ length: 38 }, (_, i) => i).every(
                    (i) => !g.world.circleBlocked(m.x + sign * 20, m.y + i, 5),
                  ),
                ) * 20
              : 18;
            g.debugWarp((m.x + d - 8) / 16, (m.y - 8) / 16);
            if (!d || g.world.circleBlocked(g.player.x, g.player.y, 5)) throw Error('blocked start');
            window.result = null;
            function trace() {
              if (window.field !== m) return;
              if (m.attackT > 0 && m.attackT <= 0.1) {
                window.result = { hp: g.player.hp, renderer: document.body.dataset.renderer };
                return;
              }
              requestAnimationFrame(trace);
            }
            requestAnimationFrame(trace);
            return { hp: g.player.hp, hd: !!skins?.[id], source: skins?.[id]?.image.src };
          },
          { id, bat, night: width === 568 },
        );
        assert.equal(start.hd, !(damageSheet && bat), JSON.stringify(start));
        await wait(() => window.field.castT > 0);
        if (!avoid)
          await page.screenshot({
            path: out + '/' + width + '-' + id + (damageSheet ? '-fallback' : '') + '.png',
          });
        else {
          const cdp = await page.context().newCDPSession(page);
          const b = await page.locator('#joystick').boundingBox(),
            x = b.x + b.width / 2,
            y = b.y + b.height / 2;
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x - (bat ? 0 : b.width / 2), y: y + (bat ? b.height / 2 : 0) }],
          });
          await wait(() => {
            const p = window.__pixelIsekai.game.player,
              m = window.field;
            return m.kind === 'cave_bat' ? p.y - m.homeY > 16 : p.x - m.homeX < 9;
          });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          await cdp.detach();
        }
        await wait(() => window.result);
        const result = await page.evaluate(() => window.result);
        console.log(width, id, { hd: start.hd, avoid, before: start.hp, ...result });
        assert.equal(result.renderer, 'webgpu');
        assert.equal(result.hp, start.hp - (avoid ? 0 : bat ? 6 : 8));
      }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
