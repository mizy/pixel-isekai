import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const dir = '.verify/brush';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [], results = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [[568,320], [844,390], [960,540]]) {
    const touch = width < 960;
    const viewport = { width, height };
    const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const waitFor = (fn) => page.waitForFunction(fn, null, { timeout: 5000 });
    // Preserve the high-HP geometry probe and play the same pack at normal HP to completion.
    for (const health of [24,100]) for (const weapon of ['traveler_spear', 'gale_dualblade']) {
      const spear = weapon === 'traveler_spear';
      await page.evaluate((id) => {
        const g = window.__pixelIsekai.game;
        g.debugNewGame(2, true);
        g.debugPlay();
        g.debugGiveWeapon('apprentice_sword');
        g.debugGiveWeapon(id);
        g.story.unlockRewrite();
        g.fadeIn = 0;
        g.debugPanel(1);
        g.skillSel = 2;
      }, weapon);
      if (health === 100) await page.waitForTimeout(400);
      if (health === 100) await page.screenshot({ path: dir + '/' + weapon + '-' + viewport.width + '-skill.png' });
      await page.evaluate(()=>window.__pixelIsekai.game.debugPlay());
      if (touch) await page.locator('[data-act="brush"]').waitFor({state:"visible",timeout:4000});
      const brush = touch ? await page.locator('[data-act="brush"]').boundingBox() : null;
      const start = await page.evaluate((hp) => {
        const g = window.__pixelIsekai.game;
        // Leave room on both sides of the hero, away from buildings at spawn.
        const { isSolidAt } = g.activeCollision();
        const road = Array.from({ length: 17 }, (_, i) => 163 + i).find((y) =>
          [-6, 0, 6].every((dy) =>
            Array.from({ length: 65 }, (_, i) => 2520 + 2 * i).every((x) => !isSolidAt(x, y * 16 + 8 + dy)),
          ),
        );
        if (!road) throw Error('No clear training lane');
        g.debugWarp(160, road);
        window.pack = [22, 66, -27].map((dx) => g.debugSpawnMonster('goblin', dx, -2, hp));
        return { ink:g.items.ink, mp:g.player.mp, hp:g.player.hp, weapon:g.weaponDef().id };
      }, health);
      assert.equal(start.weapon, weapon);
      if (touch) await page.touchscreen.tap(brush.x + brush.width/2, brush.y + brush.height/2);
      else await page.keyboard.press('f', { delay: 80 });
      await waitFor(() => window.__pixelIsekai.game.player.barrierT > 0);
      const cast = await page.evaluate(()=>{
        const g = window.__pixelIsekai.game;
        return { ink:g.items.ink, mp:g.player.mp, tried:g.flags.rewriteTried };
      });
      assert.equal(cast.ink, start.ink);
      assert.ok(cast.tried && start.mp - cast.mp > 5 && start.mp - cast.mp <= 6);
      await page.waitForTimeout(180);
      const pad = touch ? await page.locator('[data-act="attack"]').boundingBox() : null;
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      if (touch)
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 }],
        });
      else await page.keyboard.down('j');
      try {
        await page.waitForFunction(h => window.pack[0].hp < h,health,{timeout:5000});
        const first = await page.evaluate(() => window.pack.map((m) => m.hp));
        console.log(viewport.width, weapon, 'opening', first);
        assert.equal(first[1] < health, spear);
        assert.equal(first[2], health);
        if (!spear)
          await waitFor(() => {
            const p = window.__pixelIsekai.game.player;
            return p.attackStage === 2 && p.attackHitDone;
          });
        const hit = await page.evaluate(() => {
          const g = window.__pixelIsekai.game;
          return {
            dx: window.pack.map((m) => m.x - g.player.x),
            hp: window.pack.map((m) => m.hp),
            stage: g.player.attackStage,
            barrier: g.player.barrierT,
            mp: g.player.mp,
          };
        });
        console.log('impact', hit);
        assert.ok(hit.barrier > 0);
        // The real pack awards a level and refills MP on its third kill.
        if (health === 100) assert.ok(hit.mp < 30);
        if (!spear) {
          assert.equal(hit.stage, 2);
          assert.ok(hit.hp[2] < health);
        }
        if (health === 100) await page.screenshot({ path: dir + '/' + weapon + '-' + viewport.width + '-hit.png' });
        else {
          await waitFor(() => window.pack.every(m=>m.dead));
          const finish = await page.evaluate(()=>{
            const g=window.__pixelIsekai.game;
            return {hp:g.player.hp,mp:g.player.mp,ink:g.items.ink,level:g.player.level,
              kills:window.pack.filter(m=>m.dead).length};
          });
          console.log('finish',finish);
          assert.equal(finish.kills,3);
          assert.ok(finish.hp>0);
          assert.equal(finish.ink-start.ink,6);
          assert.equal(finish.level,2);
          assert.equal(finish.mp,35);
          results.push({width,weapon,start,cast,first,hit,finish});
        }
      } finally {
        if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.keyboard.up('j');
      }
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  assert.equal(results.length,6);
  await writeFile(dir+'/encounters.json',JSON.stringify(results,null,2));
} finally {
  console.log('Browser errors', errors);
  await browser?.close();
  await server.close();
}
