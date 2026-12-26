import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const {
  monsterTurn, monsterStride, eraserTurn, spawnMonster, npcDestination, npcTurn, npcStride,
  playerStep, playerStride, playerTimers,
} = (await runnerImport(resolve('src/characters/index.ts'), { configFile: false })).module;

const unused = () => assert.fail('unexpected sampling or collision query');
const quiet = { behavior: unused, effects: unused };
function enemy(kind = 'slime', overrides = {}) {
  const rng = { behavior: () => 0, effects: () => 0 };
  return Object.freeze(spawnMonster(rng, kind, 0, 0, kind === 'eraser' ? 'tide' : 'normal', {
    speed: 20, aggroR: 60, idleT: 1, ...overrides,
  }));
}
const player = { x: 17, y: 0, invulnT: 0 };

test('two enemies observe the current player independently, including after invulnerability starts', () => {
  const first = enemy();
  const second = enemy('slime', { attackCd: 0.4, targetX: -20 });
  const strike = monsterTurn(first, player, 0.1, quiet, unused);
  assert.equal(strike.hit, true);
  assert.deepEqual(strike.state, { idleT: 0.9, attackCd: 1.15, attackT: 0.4, moving: false, dir: 'right' });
  const waiting = monsterTurn(second, player, 0.1, quiet, unused);
  assert.equal(waiting.hit, false);
  assert.equal(waiting.state.attackCd, 0.4 - 0.1);
  assert.equal(waiting.step, null);
  for (const lost of [null, { ...player, invulnT: 1.5 }, { ...player, x: 60 }]) {
    const home = monsterTurn(second, lost, 0.1, quiet, unused);
    assert.equal(home.hit, false);
    assert.equal(home.step.vx, -0.8);
    assert.equal(home.step.animation, 0.1);
  }
  assert.equal(monsterTurn({ ...first, dead: true }, player, 0.1, quiet, unused), null);
  assert.equal(monsterTurn(first, player, NaN, quiet, unused), null);
});

test('chase preserves facing and animation on collision, advances on partial movement', () => {
  const turn = monsterTurn(enemy(), { ...player, x: 18 }, 0.5, quiet, unused);
  assert.deepEqual(turn.step, { vx: 10, vy: 0, radius: 4.5, animation: 0.6 });
  const actor = { dir: 'up', animT: 2, moving: true };
  Object.assign(actor, monsterStride(turn.step, 0.01, actor.animT));
  assert.deepEqual(actor, { dir: 'up', animT: 2, moving: false });
  assert.deepEqual(monsterStride(turn.step, 1, 2), { moving: true, animT: 2.6, dir: 'right' });
});

test('far scene ticks every step, samples only at expiry and retains the old blocked destination', () => {
  const calls = [];
  let sample = 0;
  const rng = { behavior: () => (calls.push('behavior'), ++sample % 3 === 0 ? 0.5 : 0), effects: unused };
  const m = enemy('slime', { idleT: 0.5, targetY: 10, attackCd: 1 });
  const far = { ...player, x: 900 };
  const before = monsterTurn(m, far, 0.25, rng, unused);
  assert.equal(before.step.vy, 2);
  assert.deepEqual(calls, []);
  const next = monsterTurn({ ...m, ...before.state }, far, 0.25, rng, (...args) => (calls.push(args), true));
  assert.deepEqual(calls, ['behavior', 'behavior', 'behavior', [13, 0, 5]]);
  assert.deepEqual(next.state, { idleT: 1.6, attackCd: 0.5, targetX: 0, targetY: 10 });
  const free = monsterTurn(m, null, 0.5, rng, () => false);
  assert.equal(free.state.targetX, 13);
  assert.equal(free.step.vx, 4);
});

test('night tide rejects lost anchors, shares attack cooldown and moves even after contact', () => {
  const m = enemy('eraser');
  const near = { x: 0, y: 14 };
  const anchor = { x: 22, y: 0 };
  assert.equal(eraserTurn(m, near, null, 0.5), null);
  const touch = eraserTurn(m, near, anchor, 0.5);
  assert.deepEqual(touch.state, { attackT: 0.35, attackCd: 1.3 });
  assert.equal(touch.hitAnchor, false);
  assert.equal(touch.stop.dir, 'right');
  const chase = eraserTurn(m, near, { x: 23, y: 0 }, 0.5);
  assert.equal(chase.touch, true);
  assert.deepEqual(chase.step, { vx: 10, vy: 0, radius: 4.5, animation: 0.7 });
  const strike = eraserTurn(m, player, anchor, 0.5);
  assert.equal(strike.hitAnchor, true);
  assert.equal(strike.stop.attackCd, 1.25);
  assert.equal(eraserTurn({ ...m, ...strike.stop }, player, anchor, 0.5).hitAnchor, false);
});

const npc = Object.freeze({
  x: 0, y: 0, homeX: 1, homeY: 2, range: 20, targetX: 10, targetY: 0, wander: true,
  speed: 18, hurtT: 0.3, flashT: 1, waitT: 0,
});
const distant = { x: 48, y: 0 };

test('resident pauses nearby, resumes walking and handles blocked routes separately from wandering', () => {
  const near = npcTurn({ ...npc, waitT: 1 }, player, 0.5, unused);
  assert.deepEqual(near.state, { attackT: 0, castT: 0, hurtT: 0, flashT: 0.5, moving: false, dir: 'right' });
  assert.equal(npcTurn({ ...npc, wander: false }, distant, 0.5, unused).state.dir, undefined);
  assert.equal(npcTurn({ ...npc, waitT: 1 }, distant, 0.5, unused).state.waitT, 0.5);
  const { step } = npcTurn(npc, { x: 26, y: 0 }, 0.5, unused);
  assert.deepEqual(step, { vx: 9, vy: 0, radius: 4 });
  assert.deepEqual(npcStride(step, 0, 1, true), { state: { moving: false, waitT: 0.2 }, choose: false });
  assert.deepEqual(npcStride(step, 0, 1, false), { state: { waitT: 0.4 }, choose: true });
  assert.deepEqual(npcStride(step, 9, 1, false).state, { moving: true, animT: 1.5, dir: 'right' });
});

test('arrival samples before route override, overnight and alternating schedules return home', () => {
  let samples = 0;
  const sample = () => (samples++, 0);
  const arrived = npcTurn({ ...npc, targetX: 0 }, distant, 0.1, sample);
  assert.equal(arrived.choose, true);
  assert.equal(arrived.state.waitT, 1.2);
  const route = { leave: 21, returnAt: 7, stops: [[1, 2]] };
  const out = npcDestination(npc, route, 21, sample, unused);
  assert.equal(out.routeIndex, 1);
  assert.equal(out.waitT, 0.15);
  assert.equal(npcDestination({ ...npc, ...out }, route, 6, sample, unused).waitT, 1);
  const home = npcDestination({ ...npc, ...out }, route, 7, sample, unused);
  assert.deepEqual([home.targetX, home.targetY, home.routeIndex], [1, 2, 0]);
  assert.equal(npcDestination(npc, { ...route, leave: 7 }, 8, sample, unused).routeIndex, 1);
  assert.equal(npcDestination(npc, { ...route, leave: 7 }, 9, sample, unused).routeIndex, 0);
  assert.equal(samples, 1);
  assert.deepEqual(npcDestination(npc, undefined, 0, sample, () => true), { targetX: 1, targetY: 2 });
  assert.equal(samples, 21);
  assert.deepEqual(npcDestination(npc, undefined, 0, sample, () => false), { targetX: 11, targetY: 2 });
  assert.equal(samples, 23);
});

test('stick dead zone, walking range and outer ring select stop, walk and run', async () => {
  const { Input } = (await runnerImport(resolve('src/input/index.ts'), { configFile: false })).module;
  const input = Input();
  for (const [tilt, speed] of [[0.1, 0], [0.22, 24], [0.5, 24], [0.89, 24], [0.9, 48], [1, 48], [0, 0]]) {
    input.setAxis(tilt, 0);
    const { x, y } = input.axis();
    const mod = { sprint: input.isSprinting(), boots: 0, stepBonus: 0, attacking: false };
    assert.equal(playerStep(x, y, mod, 1)?.vx ?? 0, speed);
  }
});

test('two speeds, diagonal normalization, collision and expiry of player effects', () => {
  const mod = { sprint: false, boots: 0, stepBonus: 0, attacking: false };
  assert.equal(playerStep(0, 0, mod, 1), null);
  assert.equal(playerStep(0.5, 0, mod, 1).vx, 24);
  const run = playerStep(1, 1, { sprint: true, boots: 0.1, stepBonus: 0.2, attacking: true }, 1);
  assert.equal(run.dir, 'down');
  assert.equal(run.vx, (1 / Math.sqrt(2)) * (48 * 1.3 * 0.55));
  assert.deepEqual(playerStride(0, 1, false), { moving: false, animT: 1 });
  assert.deepEqual(playerStride(13, 1, false), { moving: true, animT: 1.5 });
  const p = Object.freeze({
    hurtT: 1, flashT: 0, barrierT: 1, castT: 1, recoverT: 1, attackT: 1, attackHitDone: false,
    comboT: 1, comboNext: 2, starlightT: 1, starlightCharges: 3,
  });
  assert.equal(playerTimers(p, -1), null);
  const active = playerTimers(p, 0.5);
  assert.deepEqual([active.attackHitDone, active.comboNext, active.starlightCharges], [false, 2, 3]);
  const done = playerTimers(active, 0.5);
  assert.deepEqual([done.attackHitDone, done.comboNext, done.starlightCharges, done.barrierT], [true, 0, 0, 0]);
});

test('two town layouts resolve the same chase against different walls and isolate subsequent attacks', async () => {
  const { createWorldQuery } = (await runnerImport(resolve('src/world/index.ts'), { configFile: false })).module;
  const { TILE } = (await runnerImport(resolve('src/data/index.ts'), { configFile: false })).module;
  const x = 158.5 * TILE;
  const y = 130.5 * TILE;
  const scenes = [createWorldQuery(), createWorldQuery('base')].map(world => ({
    world, player: { x: x - TILE - 10, y, invulnT: 0 },
    actors: [enemy(), enemy()].map(m => ({ ...m, x, y, idleT: 2, targetX: x, targetY: y, speed: TILE * 2 })),
  }));
  for (let tick = 0; tick < 2; tick++) {
    for (const scene of scenes) {
      for (const m of scene.actors) {
        const turn = monsterTurn(m, scene.player, 0.5, quiet, unused);
        Object.assign(m, turn.state);
        if (turn.hit) scene.player.invulnT = 1.5;
        if (!turn.step) continue;
        const { vx, radius } = turn.step;
        const before = m.x;
        if (!scene.world.circleBlocked(m.x + vx, y, radius)) m.x += vx;
        Object.assign(m, monsterStride(turn.step, Math.abs(m.x - before), m.animT));
      }
    }
  }
  const [wall, open] = scenes;
  assert.deepEqual(wall.actors.map(m => [m.x, m.animT, m.moving]), [[x, 0, false], [x, 0, false]]);
  assert.equal(wall.player.invulnT, 0);
  assert.equal(open.player.invulnT, 1.5);
  assert.deepEqual(open.actors.map(m => m.attackCd), [1.15, 0]);
  assert.equal(open.actors[1].x, x - TILE + TILE * 0.4);
});
