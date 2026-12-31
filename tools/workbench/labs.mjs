import { load, canvas, uri } from './frames.mjs';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

async function map(id) {
  const { checkTownRoutes } = await import('../maps/town-routes.mjs');
  const { townRoutes } = await load('data');
  const { createWorldQuery } = await load('world');
  const recipe = { [id]: townRoutes[id] };
  const segments = checkTownRoutes(recipe);
  assert(segments.length > 0 && segments.every((s) => !s.blockedAt), '路线有阻断点');
  const route = segments.filter((s) => s.layout === 'full');
  const points = [route[0].from, ...route.map((s) => s.to)];
  const world = createWorldQuery('full');
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const scale = Math.max(
    (Math.max(...xs) - Math.min(...xs)) / 410,
    (Math.max(...ys) - Math.min(...ys)) / 230,
    0.65,
  );
  const ox = (Math.min(...xs) + Math.max(...xs)) / 2 - 270 * scale,
    oy = (Math.min(...ys) + Math.max(...ys)) / 2 - 170 * scale;
  const c = canvas(540, 340);
  for (let x = 0; x < 540; x += 5)
    for (let y = 0; y < 340; y += 5) {
      c.fillStyle = world.circleBlocked(ox + x * scale, oy + y * scale, 4) ? '#364461' : '#142b36';
      c.fillRect(x, y, 4, 4);
    }
  const path = points.map(({ x, y }) => [(x - ox) / scale, (y - oy) / scale]);
  c.lineWidth = 4;
  c.strokeStyle = '#80f3cb';
  c.beginPath();
  for (const p of path) c.lineTo(...p);
  c.stroke();
  for (const [x, y] of path) {
    c.fillStyle = '#ffd394';
    c.beginPath();
    c.arc(x, y, 7, 0, 7);
    c.fill();
  }
  return {
    recipe,
    segments,
    path,
    frames: [uri(c)],
    summary: route.length + ' 段 · 三套布局',
    check: '逐像素检查去程，原路折返 · 碰撞半径 4',
  };
}
async function quest(first) {
  const { MAIN_QUEST: q, ST } = await load('data');
  const { mainQuestView } = await load('quests');
  const ids = ['sword', 'outfit', 'fireball'];
  const states = Array.from({ length: 8 }, (_, mask) => {
    const view = mainQuestView({
      stage: ST.GEAR,
      coin: 50,
      hasSword: !!(mask & 1),
      hasOutfit: !!(mask & 2),
      hasFireball: !!(mask & 4),
      capturedCount: 0,
      kills: 0,
      tidesDefended: 0,
      activeTide: null,
      ink: 0,
      strongholdsLost: 0,
    });
    ids.forEach((k, i) => assert.equal(view.lines.join(' ').includes(q.gear[k].hint), !(mask & (1 << i))));
    return view;
  });
  const order = [first, ...ids.filter((k) => k !== first)];
  let mask = 0;
  const steps = order.map((k) => {
    const before = mask;
    mask |= 1 << ids.indexOf(k);
    return { ...q.gear[k], before, after: mask };
  });
  return { states, steps, summary: states[0].title, check: '三项整备 · 8 种持有状态均匹配游戏提示' };
}
async function balance(primary) {
  const { baseBuilds, powerOf } = await import('../../scripts/balance/runtime.mjs');
  const { rolls } = await import('../../.agents/skills/pixel-balance/scripts/metrics.mjs');
  const rows = [primary, primary === 'iron_sword' ? 'apprentice_sword' : 'iron_sword'].flatMap((id) => {
    const b = baseBuilds.find((x) => x.id === id && x.refine === 0);
    return [10, 20, 30].map((level) => {
      const atk = powerOf(b, level, 3, 3);
      const hits = [0, 1, 2].map((i) => rolls(b, i, atk));
      const total = hits.reduce((s, r) => s + r.mean, 0);
      assert(Number.isFinite(total) && total > 0);
      return { id, name: b.stats.name, level, atk, hits, total };
    });
  });
  return { rows, summary: 'Lv.10 / 20 / 30 · 零强化', check: '18 段命中 · 含暴击期望，非 DPS 或实战胜率' };
}
async function arena(value, out) {
  const { createSimulator } = await import('../../scripts/simulation/engine.mjs');
  const { decode } = await import('../replay/decoder.mjs');
  const spec = {
    map: 'open',
    seconds: 8,
    seed: Number(value),
    units: [
      { type: 'hero', team: 'A', ai: 'human', weapon: 'iron_sword', at: [230, 160] },
      { type: 'stone_guardian', team: 'B', at: [270, 160] },
    ],
  };
  const { result, replay } = createSimulator().run(spec, { replay: true });
  const second = createSimulator().run(spec, { replay: true });
  assert.deepEqual(second.result, result);
  assert.deepEqual(second.replay.frames, replay.frames);
  const reader = decode(replay);
  const positions = replay.frames.map((_, i) => reader.seek(i).map((u) => [u.x, u.y, u.hp]));
  assert(
    positions.length === result.ticks + 1 &&
      positions.every((p) => p.length === 2 && p.flat().every(Number.isFinite)),
  );
  writeFileSync(join(out, 'battle.replay.json'), JSON.stringify(replay));
  return {
    spec,
    result,
    positions,
    hz: replay.hz,
    summary: '种子 ' + value + ' · ' + result.ticks + ' tick',
    check: '独立复跑两次 · 结果与全部状态帧一致',
  };
}
export const labs = { map, quest, balance, arena };
