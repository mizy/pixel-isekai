import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const dir = '.verify/wolf';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [
    [960, 540],
    [568, 320],
    [844, 390],
  ]) {
    const touch = width < 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const loaded = page.waitForResponse((r) => r.url().endsWith('/monsters/forest_wolf.png') && r.ok());
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await loaded;
    const wait = (fn) => page.waitForFunction(fn, null, { timeout: 5000 });
    const read = () =>
      page.evaluate(() => {
        const g = window.__pixelIsekai.game,
          p = g.player,
          m = window.wolf;
        return {
          hp: p.hp,
          life: m.hp,
          cast: m.castT,
          attack: m.attackT,
          cd: m.attackCd,
          x: m.x,
          y: m.y,
          target: [m.targetX, m.targetY],
          hero: [p.x, p.y],
          herb: g.items.herb,
          ink: g.items.ink,
          xp: p.exp,
        };
      });
    for (const dodge of [false, true]) {
      const start = await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.debugNewGame(2, true);
        g.debugPlay();
        g.debugGiveWeapon('iron_sword');
        g.fadeIn = 0;
        g.debugSetDayHour(1, 11);
        const wolves = g.monsters.filter((m) => m.kind === 'forest_wolf' && !m.wolfKing);
        if (wolves.length !== 2) throw Error('Expected natural wolves');
        const m = (window.wolf = wolves[0]);
        for (const sign of [-1, 1]) {
          const x = m.x + sign * 32;
          if (
            Array.from({ length: 33 }, (_, i) => i).some((i) => g.world.circleBlocked(m.x + sign * i, m.y, 5))
          )
            continue;
          if (Array.from({ length: 35 }, (_, i) => i).some((i) => g.world.circleBlocked(x, m.y + i, 5)))
            continue;
          g.debugWarp((x - 8) / 16, (m.y - 8) / 16);
          return [m.x, m.y];
        }
        throw Error('No open side lane');
      });
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      const joy = touch ? await page.locator('#joystick').boundingBox() : null;
      await wait(() => window.wolf.castT > 0);
      const warning = await read();
      console.log(width, dodge, start, warning);
      assert.equal(warning.hp, 60);
      if (!dodge) await page.screenshot({ path: dir + '/' + width + '-warning.png' });
      if (dodge) {
        if (touch) {
          const x = joy.x + joy.width / 2,
            y = joy.y + joy.height / 2;
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x, y: y + joy.height / 2 }],
          });
        } else await page.keyboard.down('s');
        await wait(() => window.__pixelIsekai.game.player.y - window.wolf.targetY > 17);
        if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.keyboard.up('s');
      }
      await wait(() => window.wolf.attackT > 0.1);
      assert.equal((await read()).hp, 60);
      await wait(() => window.wolf.attackCd > 0.65);
      const landed = await read();
      console.log('landed', landed);
      assert.ok(Math.hypot(landed.x - warning.target[0], landed.y - warning.target[1]) < 0.1);
      assert.equal(landed.hp, dodge ? 60 : 50);
      if (dodge) {
        await page.screenshot({ path: dir + '/' + width + '-counter.png' });
        if (touch) await page.locator('[data-act="attack"]').tap();
        else await page.keyboard.press('j', { delay: 90 });
        await wait(() => window.wolf.hp < 28);
        const counter = await read();
        console.log('counter', counter);
        assert.ok(counter.cd > 0.65);
        if (touch) {
          const pad = await page.locator('[data-act="attack"]').boundingBox();
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 }],
          });
        } else await page.keyboard.down('j');
        await wait(() => window.wolf.dead);
        if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else await page.keyboard.up('j');
        const reward = await read();
        assert.equal(reward.xp, 22);
        assert.equal(reward.ink, 2);
        await page.evaluate(() =>
          window.__pixelIsekai.game.debugWarp((window.wolf.x - 8) / 16, (window.wolf.y - 8) / 16),
        );
        await wait(() => window.__pixelIsekai.game.items.herb === 1);
        console.log('drop collected', width);
      }
    }
    async function startElite(cancel) {
      await page.evaluate((cancel) => {
        const g = window.__pixelIsekai.game;
        g.debugNewGame(2, true);
        g.debugPlay();
        if (cancel) g.story.unlockRewrite();
        g.fadeIn = 0;
        g.debugSetDayHour(1, 11);
        const m = window.wolf = g.monsters.find(m => m.kind === 'forest_wolf' && m.elite && !m.wolfKing);
        if (!m || m.hp !== 73) throw Error('Missing elite wolf');
        g.debugWarp((m.x - 8) / 16, (m.y - 8) / 16);
      }, cancel);
      await wait(() => window.wolf.castT > 0);
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game, m = window.wolf;
        for (const [dx, dy] of [[20,0],[-20,0],[0,20],[0,-20]]) {
          if (g.world.circleBlocked(m.x+dx, m.y+dy, 6)) continue;
          g.debugWarp((m.x+dx-8)/16, (m.y+dy-8)/16);
          return;
        }
        throw Error('No space beside elite');
      });
      await wait(() => window.wolf.eliteWindup > 0);
      assert.equal((await read()).hp, 60);
      await wait(() => window.__pixelIsekai.game.sceneSnapshot().actors.some(
        a => a.creature === 'rift_claw_wolf' && a.eliteWindup > 0 && !a.wildReaction));
    }
    await startElite(false);
    await page.screenshot({ path: dir + '/' + width + '-elite.png' });
    await wait(() => window.wolf.attackCd > 1);
    await wait(() => window.__pixelIsekai.game.sceneSnapshot().actors.some(a =>
      a.creature === 'rift_claw_wolf' && a.wildReaction === 'elite_attack' && a.animation.attackT === 0 &&
      a.reactionAge >= 0 && a.reactionAge < 0.4));
    const counter = await read();
    console.log('elite', width, counter);
    assert.equal(counter.hp, 46);
    await page.screenshot({ path: dir + '/' + width + '-elite-strike.png' });
    await wait(() => !window.wolf.wildReaction);
    assert.equal((await read()).hp, 46);
    if (touch) {
      await startElite(true);
      await page.locator('[data-act="brush"]').tap({ timeout: 2000 });
      await wait(() => window.wolf.stunT > 0 && !window.wolf.eliteWindup);
      // Observe past the old deadline. A barrier could mask damage, so check
      // the actor and the actual displayed snapshot as well as player HP.
      const proof = await page.evaluate(async () => {
        const g = window.__pixelIsekai.game, m = window.wolf, start = m.stunT;
        let sawStrike = false, frames = 0;
        while (m.stunT > start - 1 && m.stunT > 0 && frames < 300) {
          await new Promise(resolve => requestAnimationFrame(resolve));
          const actor = g.sceneSnapshot().actors.find(a => a.creature === 'rift_claw_wolf');
          if (!actor) throw Error('Lost the elite during cancellation');
          sawStrike ||= !!(m.eliteWindup || m.wildReaction || actor.eliteWindup || actor.wildReaction);
          frames++;
        }
        return { elapsed: start - m.stunT, sawStrike, frames, hp: g.player.hp, tried: g.flags.rewriteTried };
      });
      console.log('elite cancelled', width, proof);
      assert.ok(proof.tried && proof.elapsed >= 1 && proof.frames > 0 && !proof.sawStrike);
      assert.equal(proof.hp, 60);
      await page.screenshot({ path: dir + '/' + width + '-elite-cancel.png' });
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  console.log('errors', errors);
  await browser?.close();
  await server.close();
}
