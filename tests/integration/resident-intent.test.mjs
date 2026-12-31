import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { load } from './load.mjs';
const { residentIntent, createResidents } = await load('characters');
const { createCpuArena } = await load('memory');
const { createNpcActivity } = (
  await runnerImport(resolve('src/application/sessions/npcActivity.ts'), { configFile: false })
).module;
const profile = { mobile: true, vigilant: false, sight: 80, caution: 0.9 };
const n = { x: 20, y: 20 },
  player = { x: 20, y: 21 },
  threat = { x: 40, y: 20, id: 'a' };
const open = () => false;
const wall = (x) => x >= 28;
const decide = (hazards, solid = open, previous, dt = 0.2) =>
  residentIntent(n, profile, player, hazards, solid, previous, dt);
test('可见威胁打断交谈，遮挡时只保留目击点，恢复视野后立即放弃失效目标', () => {
  assert.deepEqual(decide([threat], wall), decide([], wall));
  const first = decide([threat]);
  assert.equal(first.chosen.action, 'evade');
  assert.ok(first.chosen.target.x < n.x);
  const hidden = decide([{ ...threat, x: 58 }], wall, first.memory);
  assert.deepEqual(hidden, decide([], wall, first.memory));
  assert.deepEqual(hidden.memory.last, threat);
  assert.equal(decide([], open, hidden.memory).chosen.action, 'attend');
  assert.equal(decide([], wall, hidden.memory, 4).memory, undefined);
  assert.equal(decide([threat], (x, y, r) => r === 4).chosen.action, 'wait');
  const other = { ...threat, x: 0, id: 'b' };
  assert.deepEqual(decide([threat, other]), decide([other, threat]));
  assert.equal(
    residentIntent(
      n,
      { ...profile, vigilant: true, caution: 0 },
      player,
      [{ ...threat, x: 60 }],
      open,
      undefined,
      0.2,
    ).chosen.action,
    'watch',
  );
});
function run(blocked, dead = false) {
  const residents = createResidents(createCpuArena(4096), 2);
  const rng = { effects: () => 0, behavior: () => 0.5 };
  const npcs = residents.reset(
    [{ id: 'test', sprite: 'villager', tx: 1, tz: 1, speed: 16, range: 10, wander: true }],
    rng,
  );
  const [actor] = npcs;
  const monster = { hp: 20, kind: 'slime', dead, x: actor.x + 20, y: actor.y };
  const session = {
    npcs,
    residents,
    monsters: [monster],
    simTick: 0,
    sceneGeneration: () => 1,
    rng,
    player: { x: actor.x, y: actor.y + 5 },
    hours: 11,
    interactables: [],
    entities: { monsterTracked: () => true, monsterId: () => 1 },
    world: {
      circleBlocked: blocked,
      moveWithCollision: (p, x, y) => {
        p.x += x;
        p.y += y;
      },
      navigation: { reachable: () => true },
    },
  };
  const game = createNpcActivity(session);
  const points = [];
  for (let i = 0; i < 10; i++) {
    if (i === 5) monster.dead = true;
    session.simTick++;
    game.updateNpcs(0.1);
    points.push([actor.x, actor.y, actor.moving]);
  }
  residents.dispose();
  return points;
}
test('同一会话推进逻辑实测避让、停止和重放，隔墙与已死亡对照不移动', () => {
  const trace = run(open);
  assert.deepEqual(trace, run(open));
  assert.ok(trace[4][0] < trace[0][0]);
  assert.equal(trace.at(-1)[2], false);
  assert.deepEqual(
    run((x) => x >= 32),
    run(open, true),
  );
  assert.ok(run(open, true).every((p) => !p[2]));
});
