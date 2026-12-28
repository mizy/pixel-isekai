import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { builds, scenes, replay, fire, powerOf } from '../../scripts/balance/runtime.mjs';

const folder = '.verify/balance';
await mkdir(folder, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [],
  results = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [
    [568, 320],
    [844, 390],
    [960, 540],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width !== 960,
      isMobile: width !== 960,
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const cases = [
      ['iron_sword/2', 'king'],
      ['iron_sword/0','king',-1,77],
      ['iron_sword/0','king',-1,78],
      ['gale_dualblade/2', 'king'],
      ['traveler_spear/2/fang', 'king'],
      ['traveler_spear/2/fang', 'far'],
      ['traveler_spear/2/fang', 'far', 3],
      ['traveler_spear/2/fang', 'long', 3],
      ['traveler_spear/2/edge3', 'far'],
      ['gale_dualblade/2', 'boss'],
      ['iron_sword/2', 'boss'],
      ...['iron_sword','gale_dualblade'].flatMap(id =>
        ['0-0-0','1-0-0','0-8-6','2-8-6','2-10-6'].map(a => [id+'/2/'+a,'king',3])),
      ['fire', 'long'],
    ];
    for (const [key, name, brush = -1, level = 10] of cases) {
      const build = key === 'fire' ? builds[0] : builds.find((b) => b.key === key),
        scene = scenes.find((s) => s.key === name);
      const got = await page.evaluate(
        ({ build, scene, brush, level, ranged }) => {
          const g = window.__pixelIsekai.game;
          g.debugNewGame(2, true);
          g.debugPlay();
          g.debugGiveWeapon('apprentice_sword');
          const { id, refine, roll } = build;
          g.gear.restore({
            equipment: { ...g.equipment, weapon: id, copies: build.copies, finds: roll ? { rolls: [roll], selected: roll } : undefined },
            ownedWeapons: [...new Set(['apprentice_sword', id])],
            levels: { ...g.levels, [id]: refine },
          });
          g.progression.restore({
            ...g.progression.read(),
            level,
            skills: { ...g.skills, slash: 3, power: 3, rewrite: ranged ? 0 : 3, fire: ranged ? 3 : 0 },
          });
          const { isSolidAt } = g.activeCollision();
          const road = Array.from({ length: 17 }, (_, i) => 163 + i).find((y) =>
            [-12, -6, 0, 6].every((dy) =>
              Array.from({ length: 84 }, (_, i) => 2520 + 2 * i).every((x) => !isSolidAt(x, y * 16 + 8 + dy)),
            ),
          );
          if (!road) throw Error('Training lane missing');
          g.debugWarp(160, road);
          g.motion.face('right');
          const wolf = scene.kind === 'wolfKing';
          const t = g.createMonster(
            wolf ? 'forest_wolf' : scene.kind,
            g.player.x + scene.x,
            g.player.y,
            scene.kind === 'goblin_king' ? 'boss' : 'normal',
            { hp: 9999, wolfKing: wolf, elite: wolf },
          );
          g.monsters.push(t);
          if (brush >= 0) g.motion.barrier(g.rewriteBarrierDur());
          const dt = 1 / 60,
            hits = [];
          // The fixture starts on a fixed critical streak. Advance only this isolated test stream.
          if (level === 78) for (let i=0;i<4;i++) g.rng.combat();
          if (ranged) g.castFireball();
          else g.startSwing();
          let frame = 0;
          for (frame = 1; frame <= 150; frame++) {
            if (g.hitstopT > 0) {
              g.actions.resume(dt);
              continue;
            }
            const hp = t.hp,
              stage = g.player.attackStage;
            g.tickPlayerTimers(dt);
            // Restore starting distance before each swing. Keep the full lunge.
            if (ranged) {
              g.updateProjectiles(dt);
              if (!g.projectiles.length && t.hp === hp)
                throw Error('Fireball missed on training lane ' + road + ' at frame ' + frame);
            } else {
              if (!g.player.attackElapsed) g.motion.relocate({ x: t.x - scene.x, y: t.y });
              g.actions.buffer(true);
              g.updateCombat(dt);
            }
            if (t.hp !== hp) hits.push({ frame, stage, damage: hp - t.hp, crit: !!t.lastCrit });
            if (ranged ? hits.length : g.player.attackStage === 0 && stage === 2) break;
          }
          return { power: g.swordDamage(), hits, frame };
        },
        { build, scene, brush, level, ranged: key === 'fire' },
      );
      console.log(width, key, name, brush, JSON.stringify(got));
      if (key === 'fire') {
        const shot = fire(scene.x, 10, 3);
        assert.equal(got.frame, shot.frame);
        assert.equal(got.hits[0].damage, shot.amount);
      } else {
        assert.equal(got.power, powerOf(build, level, 3, 3));
        if(level===77||level===78) {
          assert.equal(got.power,56);
          assert.equal(got.hits[1].damage,got.hits[1].crit?122:81);
        }
        const traces = [0.99, 0].map((roll) =>
          replay(build, scene, { level, slash: 3, power: 3, brush, roll, approach: true }),
        );
        const expected = traces[0].hits.slice(0, 3).filter((h) => h.damage);
        assert.deepEqual(
          got.hits.map((h) => h.stage),
          expected.map((h) => h.stage),
        );
        for (const h of got.hits) {
          const hit = traces[+h.crit].hits[h.stage];
          assert.deepEqual([h.frame, h.damage], [hit.frame, hit.damage]);
        }
        if (brush < 0) assert.equal(got.frame, traces[0].period);
      }
      results.push({ width, height, key, name, brush, level, ...got });
    }
    const edges=results.filter(r=>r.width===width&&r.power===56);
    assert.deepEqual(edges.map(r=>r.hits[1].damage).sort((a,b)=>a-b),[81,122]);
    await page.close();
  }
  assert.deepEqual(errors, []);
  await writeFile(folder + '/chrome.json', JSON.stringify({ results, errors }, null, 2));
} finally {
  console.log('errors', errors);
  await browser?.close();
  await server.close();
}
