import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createResidents } = await load('characters');
const { TILE, townRoutes } = await load('data');
const { createCpuArena } = await load('memory');
const { createInventory } = await load('inventory');
const session = async (name) =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await session('state');
const factories = [];
for (const name of ['sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'npcActivity']) {
  const mod = await session(name);
  factories.push(mod['create' + name[0].toUpperCase() + name.slice(1)]);
}

const spawn = {
  id: 'walker',
  name: '旅人',
  sprite: 'walker',
  portrait: 'portrait',
  tx: 12,
  tz: 14,
  wander: true,
  speed: 10,
  range: 20,
};
const zero = () => 0;
const rng = { effects: zero, behavior: zero };
const far = { x: 80, y: 100 };
const open = {
  routes: townRoutes,
  sample: zero,
  blocked: () => false,
  move(p, dx, dy) {
    p.x += dx;
    p.y += dy;
  },
};
const pos = (p) => [p.x, p.y];

test('creation and walking preserve random order, route waits and collision retry order', () => {
  const owner = createResidents(createCpuArena(2048), 8);
  const calls = [];
  const list = owner.reset([spawn, { ...spawn, id: 'balo' }], {
    effects() {
      calls.push('effects');
      return calls.length / 10;
    },
    behavior() {
      calls.push('behavior');
      return 0;
    },
  });
  const [n, routed] = list;
  assert.deepEqual(calls, ['effects', 'effects', 'behavior', 'effects', 'effects', 'behavior']);
  assert.deepEqual([n.animT, n.phase, n.waitT], [0.1 * 3, 0.8, 0]);
  assert.deepEqual(pos(n), [12 * TILE + 8, 14 * TILE + 8]);
  assert.ok(Object.isFrozen(list) && Object.isFrozen(n));
  assert.throws(() => {
    n.x = 90;
  }, TypeError);
  const samples = [0.5, 0, 0, 0, 0.5, 0.25];
  const nav = {
    ...open,
    sample: () => samples.shift(),
    blocked: (x, y, tx, ty, r) => {
      assert.deepEqual([x, y, ty, r], [n.x, n.y, n.y, 5]);
      return tx === x + 10;
    },
  };
  assert.ok(owner.advance(n, far, 0.1, 21, nav));
  assert.deepEqual([n.waitT, n.targetX, n.targetY], [2.5, n.x + 20, n.y]);
  assert.ok(owner.advance(routed, far, 0.1, 21, nav));
  assert.deepEqual(samples, []);
  const [tx, ty] = townRoutes.balo.stops[0];
  assert.deepEqual(
    [routed.routeIndex, routed.waitT, routed.targetX, routed.targetY],
    [1, 0.15, tx * TILE + 8, ty * TILE + 8],
  );
  owner.advance(routed, far, 0.2, 21, open);
  owner.advance(routed, far, 0.1, 21, { ...open, move() {} });
  assert.deepEqual([routed.routeIndex, routed.waitT, routed.moving], [1, 0.2, false]);
  owner.advance(n, far, 2.5, 21, open);
  owner.advance(n, far, 0.1, 21, { ...open, move() {} });
  assert.deepEqual([n.waitT, n.targetX], [0.4, n.x + 10]);
});

test('foreign, copied, expired and disposed views cannot issue commands or consume random numbers', () => {
  const a = createResidents(createCpuArena(2048), 8);
  const b = createResidents(createCpuArena(2048), 8);
  const [old] = a.reset([spawn], rng);
  const [n] = a.reset([spawn], rng);
  const [other] = b.reset([spawn], rng);
  const unused = () => assert.fail('inactive resident called navigation');
  const nav = { move: unused, sample: unused, blocked: unused };
  for (const invalid of [other, old, { ...n }]) {
    assert.equal(a.pick(invalid, 12, nav), false);
    assert.equal(a.advance(invalid, far, 1, 12, nav), false);
  }
  for (const dt of [NaN, -1, Infinity]) assert.equal(a.advance(n, far, dt, 12, nav), false);
  a.dispose();
  assert.equal(a.pick(n, 12, nav), false);
  assert.equal(a.advance(n, far, 1, 12, nav), false);
  assert.throws(() => a.reset([spawn], rng), /disposed/);
  assert.ok(b.pick(other, 12, open));
  assert.equal(other.targetX, other.x + 10);
});

test('collision writes only temporary coordinates and reset during callbacks cancels the old turn', () => {
  const owner = createResidents(createCpuArena(2048), 8);
  const [n] = owner.reset([spawn], rng);
  owner.pick(n, 12, open);
  let retained;
  assert.ok(
    owner.advance(n, far, 0.5, 12, {
      ...open,
      move(p, dx, dy, radius) {
        assert.deepEqual(Object.keys(p), ['x', 'y']);
        assert.deepEqual([dx, dy, radius], [5, 0, 4]);
        retained = p;
        p.x += 3;
      },
    }),
  );
  retained.x = -100;
  assert.deepEqual([n.x, n.animT, n.dir, n.moving], [n.homeX + 3, 3 / 18, 'right', true]);
  const before = { ...n };
  assert.equal(
    owner.advance(n, far, 1, 12, {
      ...open,
      move(p) {
        p.y = NaN;
      },
    }),
    false,
  );
  let next;
  assert.equal(
    owner.advance(n, far, 1, 12, {
      ...open,
      move(p) {
        [next] = owner.reset([spawn], rng);
        p.x = 900;
      },
    }),
    false,
  );
  assert.deepEqual({ ...n }, before);
  assert.equal(next.x, next.homeX);
  let draws = 0;
  assert.equal(
    owner.pick(next, 12, {
      ...open,
      sample: () => ++draws,
      blocked() {
        owner.reset([spawn], rng);
        return true;
      },
    }),
    false,
  );
  assert.equal(draws, 2);
  assert.equal(next.targetX, next.homeX);
});

test('initial state, new game and save restoration keep interaction getters linked to this run only', (t) => {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const noop = () => {};
  const world = {
    playerSpawn: far,
    npcSpawns: [spawn],
    monsterSpawns: [],
    objectInteractables: [],
    tileKindAt: () => 'grass',
    circleBlocked: () => false,
    moveWithCollision: open.move,
    navigation: { reachable: () => true, dispose: noop },
  };
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  for (const factory of factories) Object.assign(g, factory(g));
  Object.assign(g, {
    audio: { setMusic: noop },
    clearMonsterFrames: noop,
    capturedStrongholds: () => [],
    markExplored: noop,
    applyStrongholdOccupation: noop,
    reconcileProgress: noop,
  });
  g.updateNpcs(0.1);
  g.resetRun();
  const [n] = g.npcs;
  const initial = { ...n };
  const it = g.interactables.find((i) => i.kind === 'npc');
  assert.equal(it.npcIndex, 0);
  g.pickNpcTarget(n);
  g.updateNpcs(3);
  g.updateNpcs(0.1);
  assert.notDeepEqual(pos(n), [n.homeX, n.homeY]);
  assert.deepEqual(pos(it), pos(n));
  const save = g.collectSave(0);
  assert.equal('npcs' in save, false);
  g.applySave(save);
  const [fresh] = g.npcs;
  assert.notEqual(fresh, n);
  assert.deepEqual({ ...fresh }, initial);
  const old = { ...n };
  g.pickNpcTarget(n);
  assert.deepEqual({ ...n }, old);
  assert.deepEqual(pos(g.interactables.find((i) => i.kind === 'npc')), pos(fresh));
  g.motion.relocate(fresh);
  assert.equal(g.findInteractable().npcIndex, 0);
  g.dispose();
  g.pickNpcTarget(fresh);
  assert.deepEqual({ ...fresh }, initial);
});

test('resident columns reuse the session arena and reject overflow before consuming randomness', () => {
  const arena = createCpuArena(1024);
  const owner = createResidents(arena, 1);
  const [n] = owner.reset([spawn], rng);
  const bytes = arena.stats().used;
  assert.ok(bytes > 0);
  assert.throws(() => owner.reset([spawn, spawn], { effects: assert.fail }), /capacity/);
  assert.equal(owner.pick(n, 12, open), true);
  const before = { ...n };
  const [next] = owner.reset([{ ...spawn, tx: 60 }], rng);
  assert.deepEqual({ ...n }, before);
  assert.notEqual(n.x, next.x);
  assert.equal(arena.stats().used, bytes);
  arena.reset();
  assert.equal(owner.advance(next, far, 0.1, 12, open), false);
  assert.throws(() => owner.reset([spawn], rng), /disposed/);
  owner.dispose();
});

test('capture commands require a preview owner and a current view', () => {
  const owner = createResidents(createCpuArena(1024), 1, true);
  assert.equal(createResidents(createCpuArena(1024), 1).capture, undefined);
  const [n] = owner.reset([spawn], rng);
  assert.equal(owner.capture.stage(n, 30, 40), true);
  assert.equal(owner.capture.direct(n, 30, 20, true), true);
  assert.deepEqual([n.x, n.y, n.targetY], [30, 40, 20]);
  assert.equal(owner.capture.stage(n, NaN, 10), false);
  owner.reset([spawn], rng);
  assert.equal(owner.capture.direct(n, 0, 0), false);
  owner.dispose();
});

test('named gestures use owner time, survive snapshots, and cancel just their own invocation', async () => {
  const { createSceneSnapshot } = await load('scenes');
  const arena = createCpuArena(2048);
  const owner = createResidents(arena, 2);
  const other = createResidents(createCpuArena(2048), 2);
  const list = owner.reset([spawn, { ...spawn, id: 'courier' }], rng);
  const [a, b] = list;
  const [foreign] = other.reset([spawn], rng);
  const used = arena.stats().used;
  assert.equal(owner.playMotion(foreign, 'beacon'), undefined);
  for (const seconds of [0, -1, NaN, Infinity])
    assert.equal(owner.playMotion(a, 'beacon', seconds), undefined);
  for (const id of ['', null, '../bad']) assert.equal(owner.playMotion(a, id), undefined);
  const first = owner.playMotion(a, 'beacon');
  const second = owner.playMotion(a, 'beacon', 0.5);
  const concurrent = owner.playMotion(b, 'beacon');
  assert.equal(first(), false);
  assert.equal(owner.advance(a, far, 0.25, 12, open), true);
  assert.deepEqual(a.customClip, { id: 'beacon', seconds: 0.25 });
  assert.deepEqual(b.customClip, { id: 'beacon', seconds: 0 });
  assert.ok(Object.isFrozen(a.customClip));
  assert.equal('clipSeconds' in a, false);
  const snapshot = createSceneSnapshot({
    sceneId: 'world',
    tick: 1,
    time: 0.25,
    camera: { x: 0, y: 0 },
    viewport: { width: 320, height: 180 },
    player: foreign,
    npcs: list,
    monsters: [],
    projectiles: [],
  });
  const before = snapshot.actors[1].animation.customClip;
  assert.equal(owner.advance(a, far, 0.25, 12, open), true);
  assert.equal(a.customClip, undefined);
  assert.equal(second(), false);
  assert.ok(Object.isFrozen(before));
  assert.deepEqual(before, { id: 'beacon', seconds: 0.25 });
  assert.equal(concurrent(), true);
  assert.equal(concurrent(), false);
  const stale = owner.playMotion(b, 'beacon');
  const [fresh] = owner.reset([spawn], rng);
  assert.equal(b.customClip, undefined);
  assert.equal(stale(), false);
  assert.equal(owner.playMotion(b, 'beacon'), undefined);
  const cancel = owner.playMotion(fresh, '敬礼');
  assert.equal(arena.stats().used, used);
  owner.dispose();
  assert.equal(fresh.customClip, undefined);
  assert.equal(cancel(), false);
  assert.equal(owner.playMotion(fresh, 'beacon'), undefined);
  other.dispose();
});

test('world dialogue advances gestures alone and pause consumes no gesture time', async (t) => {
  const { createControls } = await session('controls');
  const { createDialoguePlayback } = await session('dialoguePlayback');
  const { createConversation } = await load('dialogue');
  const residents = createResidents(createCpuArena(2048), 2);
  t.after(residents.dispose);
  const [a, b] = residents.reset([spawn, { ...spawn, id: 'courier' }], rng);
  const initial = { ...a };
  const g = {
    residents, conversation: createConversation(), inDungeon: false, areas:{id:()=> 'world'},
    mode: 'play', time: 0, uiTime: 0, simTick: 0, playTime: 0, saveTimer: 9,
    input: { wasPressed: () => false, takeClick: () => null, endFrame() {} },
    audio: { updateMusic() {}, play() {} }, motion: { stop() {} },
    updateWorldAmbient() {}, updateEffectsInMenus() {}, updatePause() {},
  };
  Object.assign(g, createControls(g), createDialoguePlayback(g));
  const cancel = residents.playMotion(a, 'beacon', 2);
  const stop = residents.playMotion(b, 'wave');
  g.openDialogue([{ text: '你好' }]);
  g.update(0.5);
  assert.deepEqual(a.customClip, { id: 'beacon', seconds: 0.5 });
  g.mode = 'pause';
  g.update(1);
  g.mode = 'dialogue';
  g.update(1.5);
  assert.equal(g.mode, 'dialogue');
  assert.equal(a.customClip, undefined);
  assert.equal(cancel(), false);
  assert.deepEqual({ ...a }, initial);
  assert.deepEqual(b.customClip, { id: 'wave', seconds: 2 });
  assert.equal(stop(), true);
});

test('gesture commands are scoped to a live roster and reject invalid time without mutation', () => {
  const owner = createResidents(createCpuArena(2048), 1);
  const other = createResidents(createCpuArena(2048), 1);
  const [a] = owner.reset([spawn], rng);
  const [b] = other.reset([spawn], rng);
  const cancel = owner.playMotion(a, 'wave');
  const stop = other.playMotion(b, 'wave');
  for (const dt of [-1, NaN, Infinity]) assert.equal(owner.advanceMotions(dt), false);
  assert.equal(owner.advanceMotions(0.25), true);
  assert.equal(a.customClip.seconds, 0.25);
  assert.equal(owner.clearMotions(), true);
  assert.equal(a.customClip, undefined);
  assert.equal(cancel(), false);
  assert.equal(b.customClip.seconds, 0);
  assert.equal(stop(), true);
  owner.dispose();
  assert.equal(owner.advanceMotions(1), false);
  assert.equal(owner.clearMotions(), false);
  other.dispose();
});
