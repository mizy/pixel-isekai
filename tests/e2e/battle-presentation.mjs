import { chromium } from 'playwright-core';
import { compareChain } from '../helpers/chain-proof.mjs';
import { preview } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
// Controlled production fixture. Touch input, AI, attack resolution, Web Audio and scene rendering run live.
await mkdir('.verify/sim', { recursive: true });
const v = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const b = await chromium.launch({ channel: 'chrome', headless: true });
let errors = [],
  proof = [];
try {
  for (const [width, height] of [
    [568, 320],
    [844, 390],
  ]) {
    const p = await b.newPage({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    p.on('requestfailed', (r) => errors.push(r.url()));
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await p.addInitScript(() => {
      window.sounds = [];
      for (const ctor of [AudioBufferSourceNode, OscillatorNode]) {
        const st = ctor.prototype.start;
        ctor.prototype.start = function (...a) {
          window.sounds.push([ctor.name, this.context.state, performance.now()]);
          return st.apply(this, a);
        };
      }
    });
    await p.goto(v.resolvedUrls.local[0]);
    await p.waitForSelector('body[data-ready="1"]');
    const info = await p.evaluate((king) => {
      const g = (window.g = window.__pixelIsekai.game);
      g.debugNewGame(2, true);
      g.debugPlay();
      g.debugGiveWeapon('apprentice_sword');
      g.fadeIn = 0;
      const { isSolidAt } = g.activeCollision();
      const road = Array.from({ length: 17 }, (_, i) => 163 + i).find((y) =>
        [-12, -6, 0, 6].every((dy) =>
          Array.from({ length: 84 }, (_, i) => 2520 + 2 * i).every((x) => !isSolidAt(x, y * 16 + 8 + dy)),
        ),
      );
      g.debugWarp(160, road);
      g.motion.face('right');
      const m = (window.target = g.createMonster('forest_wolf', g.player.x + 24, g.player.y, 'normal', {
        hp: 180,
        wolfKing: king,
        elite: king,
      }));
      g.monsters.push(m);
      window.hits = [];
      g.onDamage((e) => hits.push([g.simTick, e.dmg, e.source, e.surface, g.player.attackStage]));
      window.contacts = [];
      const watch = () => {
        if (g.actions?.swingContact && contacts.at(-1)?.id !== g.actions.swingContact)
          contacts.push({ t: g.simTick, id: g.actions.swingContact });
        requestAnimationFrame(watch);
      };
      watch();
      return {
        road,
        name: g.weaponDef().id,
        level: g.player.level,
        power: g.skills.power ?? 0,
        slash: g.skills.slash,
        hp: m.hp,
        king,
      };
    }, width === 844);
    await p.waitForTimeout(110);
    const at = p.locator('[data-act="attack"]');
    const box = await at.boundingBox();
    if (!box) throw Error('attack missing');
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    });
    await p.waitForFunction(() => hits.length > 0, null, { timeout: 3000 });
    await p.screenshot({ path: '.verify/sim/game-' + width + '.png' });
    await p.waitForFunction(() => contacts.length >= 3, null, { timeout: 4000 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const r = await p.evaluate(() => ({
      hp: target.hp,
      hits,
      contacts,
      voices: sounds.filter(([k, s]) => s === 'running' && k === 'AudioBufferSourceNode').length,
      stage: g.player.attackStage,
    }));
    const log = { width, info, ...r };
    console.log(JSON.stringify(log));
    proof.push(log);
    await p.close();
  }
} finally {
  console.log('errors', errors.slice(0, 4));
  await writeFile('.verify/sim/game-p0.json', JSON.stringify({ proof, errors }, null, 2));
  await b.close();
  await v.close();
}
assert.deepEqual(errors, []);
for (const r of proof) {
  assert.deepEqual(
    r.hits.slice(0, 3).map((h) => h[4]),
    [0, 1, 2],
  );
  assert.ok(r.contacts.slice(0, 3).every((c) => c.id.freeze > 0 && Number.isFinite(c.id.angle)));
  assert.equal(
    r.info.hp - r.hp,
    r.hits.reduce((n, h) => n + h[1], 0),
  );
  assert.ok(r.hits.every((h) => h[2] === 'sword' && h[3].material === 'fur' && h[3].massive === r.info.king));
  assert.ok(r.voices >= 3);
  compareChain(r);
}
