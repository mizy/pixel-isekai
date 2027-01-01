import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';
import { scenes, FAKE_ASSETS, queryOf, snapshotOf, monster, playerAt } from './visual-fixtures.mjs';

const { createTerrainChunks, MAX_CHUNK_CACHE, CHUNK_PX: size, createWorldQuery, strongholdIncome } = await load('world');

function terrain(afterPaint) {
  const jobs = [], paints = [];
  const chunks = createTerrainChunks((x, z) => {
    paints.push([x, z]);
    afterPaint?.(x, z);
    return { x, z, revision: paints.length };
  }, run => {
    const job = { run, cancelled: false };
    jobs.push(job);
    return () => { job.cancelled = true; };
  });
  const visit = x => chunks.visible(x * size, 0, size, size);
  return { chunks, jobs, paints, visit };
}

test('prefetch serves the next viewport, never repaints on a hit, and keeps old snapshots intact', () => {
  const { chunks, jobs, visit, paints } = terrain();
  const first = visit(0);
  assert.equal(first, visit(0));
  assert.equal(jobs.length, 1);
  jobs[0].run();
  assert.deepEqual(paints, [[0, 0], [1, 0]]);
  assert.equal(visit(1)[0].source.revision, 2);
  assert.equal(paints.length, 2);
  for (let i = 2; i <= MAX_CHUNK_CACHE; i++) {
    const current = visit(i);
    jobs.at(-1).run();
    assert.equal(current[0].x, i * size);
    assert.ok(chunks.cachedChunks <= MAX_CHUNK_CACHE);
  }
  assert.notEqual(visit(0)[0], first[0]);
  assert.equal(first[0].source.revision, 1);
  chunks.dispose();
  chunks.dispose();
  assert.equal(chunks.cachedChunks, 0);
  assert.deepEqual(visit(1), []);
});

test('A-B-A rejects idle callbacks in reverse order and ignores work invalidated during paint', () => {
  const { chunks, jobs, paints, visit } = terrain(x => {
    if (x === 1) chunks.clear();
  });
  visit(2);
  visit(8);
  visit(2);
  assert.ok(jobs[0].cancelled && jobs[1].cancelled);
  jobs[2].run();
  assert.equal(chunks.cachedChunks, 0);
  visit(2);
  jobs[1].run();
  jobs[0].run();
  assert.deepEqual(paints, [[2, 0], [8, 0], [1, 0], [2, 0]]);
  const late = jobs.at(-1);
  chunks.dispose();
  late.run();
  assert.equal(chunks.cachedChunks, 0);
  assert.equal(paints.length, 4);
});

test('rapid camera travel leaves collision and timed yields independent of cached art', () => {
  const query = createWorldQuery();
  const holding = { captured: true, anchorLevel: 2, nextYieldAbs: 24 };
  const sample = () => [query.circleBlocked(192 * 16 + 8, 56 * 16 + 8, 5),
    query.circleBlocked(query.playerSpawn.x, query.playerSpawn.y, 5), strongholdIncome(holding, 25)];
  const before = sample();
  assert.deepEqual(before.slice(0, 2), [true, false]);
  assert.ok(before[2].reward);
  const { chunks, jobs, visit } = terrain();
  for (const x of [0, 16, 4, 17, 0, 1, 18, 3, 0]) {
    visit(x);
    jobs.at(-1).run();
    if (x === 1) chunks.clear();
    assert.deepEqual(sample(), before);
  }
  assert.equal(strongholdIncome({ ...holding, nextYieldAbs: before[2].nextYieldAbs }, 25), null);
  chunks.dispose();
});

test('one scene reuses immutable ground and NPC bindings without sharing mutable sprite lists', () => {
  const { chunks, visit } = terrain();
  let current = snapshotOf([monster(1, 'slime')]);
  let generation = 1, lookups = 0, alpha = 1;
  const source = {};
  const query = queryOf(current, {
    visibleDecorations: () => [{ id: 'oak', source, x: 4, y: 7, width: 2, height: 6, sortY: 10, alpha }],
    visibleTerrainChunks: () => visit(0),
  });
  query.world.npcSpawns = [{ id: 'guest', portrait: 0 }];
  query.sceneGeneration = () => generation;
  query.sceneSnapshot = () => current;
  const assets = { ...FAKE_ASSETS, actors: { ...FAKE_ASSETS.actors, clips: {
    find: () => undefined,
    residentCell() { lookups++; return 2; },
  } } };
  const build = scenes.createWorldSceneBuilder(query, assets);
  const a = build();
  current = snapshotOf([]);
  alpha = 0.48;
  const b = build();
  assert.equal(lookups, 1);
  assert.equal(a.ground, b.ground);
  assert.ok(Object.isFrozen(a.ground[0].texture));
  assert.notEqual(a.sprites, b.sprites);
  assert.equal(a.sprites.length, b.sprites.length + 1);
  assert.equal(a.sprites.at(-1).alpha, 1);
  assert.equal(b.sprites.at(-1).alpha, 0.48);
  generation++;
  chunks.clear();
  const c = build();
  assert.equal(lookups, 2);
  assert.notEqual(c.sceneId, b.sceneId);
  assert.notEqual(c.ground[0].texture.source, b.ground[0].texture.source);
  assert.equal(a.sprites.at(-1).alpha, 1);
  chunks.dispose();
});

test('dungeon ground stays constant until its canvas or dimensions change', () => {
  const frame = snapshotOf([], { sceneId: 'dungeon' });
  const data = { staticCanvas: {}, width: 300, height: 222 };
  const query = queryOf(frame, { dungeon: { data } });
  const build = scenes.createWorldSceneBuilder(query, FAKE_ASSETS);
  const a = build();
  assert.equal(a.ground, build().ground);
  data.width++;
  assert.notEqual(a.ground, build().ground);
  data.staticCanvas = {};
  assert.notEqual(a.ground[0].texture.source, build().ground[0].texture.source);
});

for (const invalidate of ['clear', 'dispose', 'newer']) {
  test('synchronous visible paint discards a result after ' + invalidate, () => {
    let first = true;
    const { chunks, visit, jobs } = terrain(() => {
      if (!first) return;
      first = false;
      if (invalidate === 'newer') visit(3);
      else chunks[invalidate]();
    });
    const obsolete = visit(0);
    if (invalidate === 'newer') {
      assert.equal(obsolete, visit(3));
      assert.equal(obsolete[0].x, 3 * size);
      assert.equal(chunks.cachedChunks, 1);
    } else {
      assert.equal(chunks.cachedChunks, 0);
      assert.deepEqual(obsolete, []);
      assert.equal(jobs.length, 0);
      assert.equal(visit(0).length, invalidate === 'dispose' ? 0 : 1);
    }
    chunks.dispose();
    assert.deepEqual(visit(0), []);
  });
}

test('near, distant and urgent activity use simulated ticks without accumulating sleep', async () => {
  const { createActivitySchedule } = await load('characters');
  const schedule = createActivitySchedule();
  const actor = { x: 0, y: 0 };
  const player = { x: 0, y: 0 };
  const step = () => schedule(actor, player, 1 / 60);
  assert.equal(step(), 1 / 60);
  actor.x = 500;
  const pass = Array.from({ length: 120 }, step).filter(n => n !== null);
  assert.equal(pass.length, 20);
  assert.ok(Math.abs(pass.reduce((a, b) => a + b) - 2) < 1e-9);
  actor.x = 1800;
  assert.ok(Array.from({ length: 120 }, step).every(n => n === null));
  assert.equal(schedule(actor, player, 1 / 60, true), 1 / 60);
  player.x = actor.x;
  assert.equal(step(), 1 / 60);
});

test('local GPU motion tiles retain the previous texture through camera, phase and scene changes', t => {
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  globalThis.document = { createElement() {
    const ctx = {};
    return { getContext: () => ctx };
  } };
  const view = {
    player: {}, flags: {}, world: { drawMotion(ctx, x, y, time) { ctx.baked = [x, y, time]; } },
    hours: 12, nightFactor: () => 0, lowDetail: false,
    pickups: [], interactables: [], monsters: [], arcFx: [],
  };
  const build = scenes.createWorldDetails(view);
  const snap = t => ({ ...snapshotOf([], { time: t }), camera: { x: 100, y: 100 } });
  const start = build(snap(1), 1, false);
  const patch = start.find(s => s.x === 0 && s.y === 0);
  assert.equal(patch.width, 256);
  assert.equal(patch.height, 256);
  assert.equal(build(snap(1.05), 1, false)[0], patch);
  assert.notEqual(build(snap(1.05), 2, false)[0].texture.source, patch.texture.source);
  assert.notEqual(build(snap(1.2), 2, false)[0].texture.source, patch.texture.source);
  assert.deepEqual(patch.texture.source.getContext().baked, [0, 0, 1]);
});

test('wind glyphs keep earlier frames and reuse their texture after camera and phase changes', t => {
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  let bakes = 0, visits = 0;
  globalThis.document = { createElement() {
    bakes++;
    return { getContext: () => ({ fillRect() {} }) };
  } };
  const build = scenes.createWorldDetails({
    player: {}, flags: {}, world: {
      visitMotion(emit, x, y, time) { visits++; emit(8, 16, Math.floor(time * 8) % 2); },
      drawMotion() { assert.fail('full tile upload'); },
    },
    hours: 12, nightFactor: () => 0, lowDetail: false,
    pickups: [], interactables: [], monsters: [], arcFx: [],
  });
  const at = (time, x, gen = 1) => build({
    ...snapshotOf([], { time }), camera: { x, y: 0 },
  }, gen, false)[0];
  const first = at(0, 0);
  assert.equal(at(0.05, 30), first);
  assert.equal(visits, 1);
  const moved = at(0.14, 65);
  assert.equal(moved.x, 72);
  assert.notEqual(first.texture.source, moved.texture.source);
  assert.equal(at(0.25, 130).texture.source, first.texture.source);
  assert.notEqual(at(0.25, 0, 2), first);
  assert.deepEqual([first.x, first.y, first.width, bakes], [8, 16, 8, 2]);
});

test('unchanged actors share only frozen snapshots, motion and membership cannot overwrite old frames', () => {
  const read = scenes.createSnapshotReader();
  const player = playerAt(), npc = { ...playerAt(), id: 'guest', sprite: 'mira' };
  const source = {
    player, npcs: [npc], monsters: [], projectiles: [], sceneId: 'world', tick: 0, time: 0,
    camera: { x: 0, y: 0 }, viewport: { width: 480, height: 270 },
  };
  const first = read(source), same = read(source);
  assert.equal(first.actors[1], same.actors[1]);
  assert.equal(Reflect.set(first.actors[1].animation, 'animT', 7), false);
  const oldX = npc.x;
  npc.x++;
  npc.customClip = { id: 'gesture', seconds: 0.1 };
  const moving = read(source);
  npc.customClip.seconds = 0.3;
  assert.equal(moving.actors[1].animation.customClip.seconds, 0.1);
  assert.equal(read(source).actors[1].animation.customClip.seconds, 0.3);
  assert.equal(first.actors[1].x, oldX);
  assert.equal(moving.actors[1].x, oldX + 1);
  assert.equal(read({ ...source, npcs: [], sceneId: 'dungeon' }).actors.length, 1);
  assert.equal(first.actors.length, 2);
});

test('a throwing cancellation still drops visible terrain and rejected idle results', t => {
  const log = t.mock.method(console, 'error', () => {});
  const jobs = [], paints = [];
  const chunks = createTerrainChunks((x, z) => { paints.push(x); return { x, z }; }, work => {
    jobs.push(work);
    return () => { throw Error('idle cancellation'); };
  });
  chunks.visible(0, 0, size, size);
  chunks.clear();
  assert.equal(chunks.cachedChunks, 0);
  chunks.visible(4 * size, 0, size, size);
  chunks.dispose();
  chunks.dispose();
  for (const work of jobs.reverse()) work();
  assert.deepEqual(paints, [0, 4]);
  assert.deepEqual(chunks.visible(0, 0), []);
  assert.equal(chunks.cachedChunks, 0);
  assert.equal(log.mock.callCount(), 2);
});

test('fire tails stop at the wall behind the shot without mutating the open frame', t => {
  const original = globalThis.document;
  t.after(() => {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  });
  globalThis.document = { createElement() {
    const clipped = [];
    return { clipped, getContext: () => ({
      save() {}, restore() {}, rotate() {}, translate() {}, fillRect() {},
      clearRect(...rect) { clipped.push(rect); },
    }) };
  } };
  const frame = scenes.createWorldDetails({
    player: {}, flags: {}, world: { visitMotion() {} }, hours: 12, nightFactor: () => 0,
    pickups: [], interactables: [], monsters: [], arcFx: [],
  });
  const shot = { type: 'fireball', element: 'fire', id: 'fire', x: 50, y: 50, rotation: 0 };
  const snap = { ...snapshotOf([]), camera: { x: 0, y: 0 }, projectiles: [shot] };
  const tail = blocked => frame(snap, 1, true, blocked).find(item => item.id === 'tail:fire').texture.source;
  const clear = tail(() => false);
  const wall = tail(x => x < 48);
  assert.deepEqual(wall.clipped, [[0, 0, 48, 96]]);
  assert.equal(tail(x => x > 52), clear);
  shot.rotation = Math.PI / 2;
  assert.equal(tail((_, y) => y < 48), wall);
  assert.deepEqual(clear.clipped, []);
});

test('the GPU switches the departed traveler to a sign and isolates first-page markers from valley motion', async t => {
  const { POI_BY_ID, FOREST_TRAVELER_ID: id, TILE } = await load('data');
  const point = POI_BY_ID[id];
  const previous = globalThis.document;
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = { createElement() {
    const ctx = { rects: [], fillRect(...rect) { this.rects.push(rect); } };
    return { getContext: () => ctx };
  } };
  const row = { opened: true, travelerOutcome: 'helped' };
  const build = scenes.createWorldDetails({
    assets: FAKE_ASSETS, player: {}, flags: {}, world: { visitMotion(emit) { emit(64, 64, 1); } },
    poiFound: { [id]: row }, hours: 12, nightFactor: () => 0, lowDetail: false,
    pickups: [], interactables: [], monsters: [], arcFx: [],
  });
  const snapshot = { ...snapshotOf([]), camera: { x: point.tx * TILE - 24, y: point.tz * TILE - 24 },
    viewport: { width: 96, height: 96 } };
  const poi = () => build(snapshot, 1, false).find(s => s.id === 'poi:' + id).texture.source;
  const traveler = poi();
  row.travelerOutcome = 'directed';
  const sign = poi();
  assert.notDeepEqual(sign.getContext().rects, traveler.getContext().rects);
  assert.equal(poi(), sign);
  const valley = build({ ...snapshot, sceneId: 'faded-valley' }, 2, false);
  assert.ok(valley.some(s => s.id.startsWith('wind:')));
  assert.ok(!valley.some(s => s.id.startsWith('poi:')));
});
