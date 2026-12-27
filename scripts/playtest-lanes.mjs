import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome' });
try {
  const p = await b.newPage({ serviceWorkers: 'block' });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(process.argv[2] || 'http://localhost:5183/', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('body[data-ready]');
  const evidence = await p.evaluate(() => {
    const g = window.__pixelIsekai.game;
    g.debugNewGame(0, true);
    const w = g.world;
    const problems = [];
    const test = (ok, label) => {
      if (!ok) problems.push(label);
    };
    test(!!g.assets.lanes && !!g.assets.guild, 'atlas');
    const px = (x) => x * 16 + 8;
    const open = (x, z) => !w.circleBlocked(px(x), px(z), 5);
    // 沿四邻格搜索，不允许斜穿墙角。
    const queue = [[160, 163]],
      visited = new Set(['160,163']);
    for (const [x, z] of queue) {
      for (const [a, b] of [
        [x - 1, z],
        [x + 1, z],
        [x, z - 1],
        [x, z + 1],
      ]) {
        if (a < 128 || a > 191 || b < 125 || b > 191 || visited.has(a + ',' + b) || !open(a, b)) continue;
        visited.add(a + ',' + b);
        queue.push([a, b]);
      }
    }
    for (const n of g.npcs) {
      test(!w.circleBlocked(n.x, n.y, 5), 'blocked ' + n.id);
      if (n.x < 128 * 16 || n.x > 191 * 16 || n.y > 191 * 16 || n.y < 125 * 16) continue;
      test(
        queue.some(([x, z]) => Math.hypot(px(x) - n.x, px(z) - n.y) < 22),
        'route ' + n.id,
      );
    }
    for (const [x, z] of [
      [159, 128],
      [160, 160],
      [159, 175],
      [160, 182],
      [167, 175],
      [154, 155],
      [175, 153],
      [138, 161],
      [183, 161],
      [151, 179],
      [175, 180],
    ])
      test(visited.has(x + ',' + z), 'unreachable ' + x + ',' + z);
    for (let x = 146; x <= 181; x++) test(open(x, 161), 'main road ' + x);
    for (let z = 129; z < 186; z++) test(open(159, z), 'north-south ' + z);
    for (const [x, z] of [
      [155, 164],
      [163, 158],
      [164, 164],
      [162, 174],
      [158 - 2, 174],
      [155, 158],
      [168, 159],
      [156, 131],
    ])
      test(!open(x, z), 'permeable ' + x + ',' + z);
    for (const [x, z, id] of [
      [157, 164, 'fountain'],
      [155, 159, 'board'],
      [154, 155.5, 'npc_mira'],
      [164, 166, 'npc_lily'],
    ]) {
      g.debugWarp(x, z);
      test(g.findInteractable()?.id === id, 'interact ' + id);
    }
    const data = g.collectSave(0);
    for (const [x, z] of [
      [155, 164],
      [164, 174],
      [168, 159],
      [160, 160],
    ]) {
      data.player.x = px(x);
      data.player.y = px(z);
      g.applySave(data);
      test(
        !w.circleBlocked(g.player.x, g.player.y, 5) && Math.hypot(g.player.x - px(x), g.player.y - px(z)) < 50,
        'legacy ' + x + ',' + z,
      );
      if (open(x, z)) test(g.player.x === px(x) && g.player.y === px(z), 'moved valid save');
    }
    g.debugWarp(138, 161);
    const rounds = [];
    for (const hour of [22, 9, 22]) {
      g.debugClock(hour);
      for (let i = 0; i < 1800; i++) g.updateNpcs(1 / 60);
      const pos = {};
      for (const id of ['tom', 'pip', 'balo', 'bain']) {
        const n = g.npcs.find((n) => n.id === id);
        const item = g.interactables.find((o) => o.id === 'npc_' + id);
        test(item.x === n.x && item.y === n.y, 'stale ' + id);
        pos[id] = [Math.floor(n.x / 16), Math.floor(n.y / 16)];
      }
      rounds.push(pos);
      test(
        hour === 22
          ? pos.balo[0] === 152 && pos.tom[1] === 181 && pos.pip[1] === 181 && pos.bain[1] === 152
          : pos.balo[0] === 163 && pos.tom[1] === 161 && pos.pip[1] === 162 && pos.bain[1] === 133,
        'schedule ' + hour,
      );
    }
    return { cells: visited.size, rounds, problems };
  });
  console.log(JSON.stringify(evidence));
  assert.deepEqual(evidence.problems, []);
  // 从起点沿主街过桥折回公会，使用真实方向键和交互。
  await p.evaluate(() => window.__pixelIsekai.game.debugNewGame(0, true));
  async function walk(key, axis, stop, dir) {
    const start = await p.evaluate(axis => window.__pixelIsekai.game.player[axis], axis);
    const distance = dir * (stop * 16 + 8 - start);
    assert.ok(distance > 0);
    const timeout = Math.ceil(distance / 24 * 1000) + 2500;
    await p.keyboard.down(key);
    try {
      await p.waitForFunction(
        ([axis, stop, dir]) => dir * (window.__pixelIsekai.game.player[axis] - stop) >= 0,
        [axis, stop * 16 + 8, dir],
        { timeout },
      );
    } finally {
      await p.keyboard.up(key);
    }
  }
  // v1.15 starts with an unpainted crossing on the return leg.
  assert.equal(await p.evaluate(() => window.__pixelIsekai.game.findInteractable()?.id), 'page_bridge');
  await p.keyboard.press('e');
  await p.waitForFunction(() => window.__pixelIsekai.game.pages.drawn('bridge'));
  for (let i = 0; i < 3 && await p.evaluate(() => window.__pixelIsekai.game.mode === 'dialogue'); i++) {
    await p.keyboard.press('e');
    await p.waitForTimeout(220);
  }
  await p.waitForFunction(() => window.__pixelIsekai.game.mode === 'play');
  await walk('s', 'y', 178, 1);
  await walk('w', 'y', 155.7, -1);
  await walk('a', 'x', 154.6, -1);
  await p.keyboard.press('e');
  await p.waitForFunction(() => window.__pixelIsekai.game.mode === 'dialogue', null, { timeout: 2500 });
  assert.match(await p.evaluate(() => JSON.stringify(window.__pixelIsekai.game.dialogue)), /米拉/);
  console.log('bridge → guild → Mira OK');
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
