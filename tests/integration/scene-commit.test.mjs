import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { load } from './load.mjs';
import { setup } from './run-fixture.mjs';

const { createFlight, createProjectileRoster, createCasting } = await load('combat');
const { createSession } = await load('application');
const { createCpuArena } = await load('memory');
const { createTerrainChunks } = await load('world');
const { defaultSave } = await load('saves');

const shot = (x = 1) => ({
  x, y: 0, vx: 8, vy: 0, life: 1, trail: 0, owner: 'player', element: 'fire', dmg: 7, kind: 'fireball',
});

for (const mode of ['enter', 'return', 'new', 'load', 'reset', 'failed load', 'cancel', 'off']) {
  test('cast completion stays with the original scene during ' + mode, t => {
    const previous = globalThis.document;
    if (mode === 'enter' || mode === 'return') {
      globalThis.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
      t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
      });
    }
    const runs = setup(t), g = runs.current().game;
    g.mode = 'play';
    g.monsters = [];
    g.story.learnFire();
    g.motion.face('right');
    const old = g.casting, step = g.updateCombat;
    runs.saves.set(1, { ...defaultSave(1), prologueSeen: true });
    const hits = [], ended = [];
    let target, result;
    const change = () => {
      ended.push(mode);
      if (mode === 'enter' || mode === 'return') g.debugEnterDungeon();
      if (mode === 'return') g.debugExitDungeon();
      if (mode === 'new') g.debugNewGame(0, true);
      if (mode === 'load') result = g.loadSlot(1);
      if (mode === 'failed load') result = g.loadSlot(2);
      if (mode === 'reset') result = g.resetRun();
      const next = runs.current().game;
      next.motion.face('right');
      target = next.debugSpawnMonster('goblin', 30, 0, 200);
      next.onFireHit(h => hits.push(h.damage));
    };
    const off = old.onEnd(change);
    if (mode === 'off') { off(); off(); }
    assert.equal(g.tryActiveSkill('fire', 0), 'accepted');
    assert.equal(g.pendingSkill.target, null);
    if (mode === 'cancel') assert.ok(old.cancel(g.pendingSkill));
    step(0.2);
    const next = runs.current().game;
    const success = mode === 'off' || mode === 'failed load';
    assert.equal(next.projectiles.length, Number(success));
    assert.equal(next.player.recoverT, success ? 0.12 : 0);
    assert.deepEqual(ended, mode === 'off' ? [] : [mode]);
    if (mode !== 'off') assert.ok(target);
    if (mode === 'enter' || mode === 'return') assert.equal(next.inDungeon, mode === 'enter');
    if (mode === 'load' || mode === 'reset') assert.equal(result, true);
    if (mode === 'failed load') assert.equal(result, false);
    for (let i = 0; i < 12; i++) next.updateProjectiles(1 / 60);
    assert.deepEqual(hits, mode === 'failed load' ? [7] : []);
    if (target) assert.equal(target.hp, mode === 'failed load' ? 193 : 200);
    if (success || mode === 'cancel') return;
    assert.notEqual(next.casting, old);
    const callbacks = [];
    const listener = () => callbacks.push('end');
    next.casting.onEnd(listener);
    old.offEnd(listener);
    old.onEnd(() => callbacks.push('stale'));
    const cast = next.casting.begin({ id: 'fire', target: null, t: 0.1 });
    assert.equal(old.begin(cast), null);
    step(0.2);
    assert.equal(next.pendingSkill, cast);
    assert.ok(next.casting.cancel(cast));
    assert.deepEqual(callbacks, ['end']);
  });
}

test('a replacement cast begun and cancelled by a completion listener invalidates the prior receipt', () => {
  const casts = createCasting();
  const plan = { id: 'fire', t: 0.1, target: null };
  const off = casts.onEnd(() => { off(); casts.cancel(casts.begin(plan)); });
  casts.begin(plan);
  assert.equal(casts.advance(1), null);
  assert.equal(casts.read(), null);
  const current = casts.begin(plan);
  assert.equal(casts.advance(1), current);
});

for (const mode of ['swap', 'dispose', 'clear', 'replace', 'append']) {
  test('flight publishes exactly the validated ordered subset during ' + mode, () => {
    const flight = createFlight(), a = shot(), b = shot(2), c = shot(3);
    flight.append(a, b);
    const batch = flight.read();
    let reads = 0;
    const remaining = Object.defineProperty([a], 0, { get() {
      if (++reads > 1) return c;
      if (mode === 'dispose') flight.dispose();
      if (mode === 'clear' || mode === 'replace') flight.clear();
      if (mode === 'replace' || mode === 'append') flight.append(c);
      return a;
    } });
    assert.equal(flight.finish(batch, remaining), mode === 'swap');
    assert.equal(reads, 1);
    assert.deepEqual(flight.read(), mode === 'swap' ? [a] : mode === 'replace' ? [c] :
      mode === 'append' ? [a, b, c] : []);
    for (const member of flight.read()) assert.equal(Reflect.set(member, 'dmg', 999), false);
    assert.equal(flight.finish(batch, []), false);
    flight.dispose();
    flight.dispose();
    assert.deepEqual(flight.read(), []);
  });
}

test('freezing an appended shot cannot reopen the disposed flight', () => {
  const flight = createFlight();
  flight.append(new Proxy(shot(), { preventExtensions(target) {
    flight.dispose();
    return Reflect.preventExtensions(target);
  } }));
  assert.deepEqual(flight.read(), []);
});

for (const kind of ['accessor', 'damage', 'position', 'freeze', 'capacity']) {
  test('rejected ' + kind + ' leaves a full roster movable and the inputs reusable', () => {
    for (const position of [0, 1, 2]) {
      const roster = createProjectileRoster(createCpuArena(4096), 3);
      const old = [shot(10), shot(11), shot(12)];
      roster.sync(old);
      const ok = [shot(4), shot(5), shot(6)], bad = shot(7), batch = ok.slice();
      let reads = 0;
      if (kind === 'accessor') Object.defineProperty(batch, position, { get() {
        return ++reads > 2 ? bad : ok[position];
      } });
      if (kind === 'damage') batch[position] = { ...bad, dmg: Infinity };
      if (kind === 'position') batch[position] = { ...bad, x: NaN };
      if (kind === 'freeze') batch[position] = new Proxy(bad, {
        preventExtensions() { throw Error('freeze failure'); },
      });
      if (kind === 'capacity') batch.splice(position, 0, bad);
      assert.throws(() => roster.sync([], batch));
      assert.equal(reads, 0);
      assert.equal(roster.size(), 3);
      for (const [i, item] of old.entries()) {
        assert.ok(roster.has(item));
        assert.equal(item.x, i + 10);
        assert.ok(roster.advance(item, 0.125));
        assert.equal(item.x, i + 11);
      }
      assert.ok(ok.every(p => !roster.has(p) && !Object.isFrozen(p)));
      roster.sync(ok.slice(0, 1), ok.slice(1));
      assert.ok(old.every(p => !roster.has(p) && !roster.advance(p, 1)));
      assert.ok(ok.every(p => roster.has(p) && Object.isFrozen(p)));
    }
  });
}

test('an actual freeze failure or a nested registration cannot evict a live slot', () => {
  const roster = createProjectileRoster(createCpuArena(4096), 1);
  const live = roster.attach(shot());
  let attempts = 0;
  const refusing = new Proxy(shot(2), { preventExtensions() {
    attempts++;
    roster.sync([]);
    return false;
  } });
  assert.throws(() => roster.sync([refusing]), /registration in progress/);
  assert.equal(attempts, 1);
  assert.equal(roster.size(), 1);
  assert.ok(roster.advance(live, 1));
  assert.equal(live.x, 9);
});

const actors = Array.from({ length: 740 }, (_, id) => ({ id, x: 20, y: 8 }));
const shots = actors.map(() => shot());
for (const mode of ['dispose', 'cancel', 'reject', 'throw', 'reverse']) {
  test('forecast opening survives synchronous ' + mode + ' and reverse completion', async () => {
    const gates = [], released = [], submitted = [];
    const runtime = createSession(7, 4096, () => {
      const id = gates.length;
      if (mode === 'throw') throw Error('unavailable');
      const gate = Promise.withResolvers();
      gates.push(gate);
      if (mode === 'dispose') runtime.dispose();
      if (mode === 'cancel' || (mode === 'reverse' && id === 0)) runtime.forecast.cancel();
      return gate.promise.then(() => ({
        async run() { submitted.push(id); return 'overflow'; },
        dispose() { released.push(id); },
      }));
    });
    const f = runtime.forecast;
    const begin = n => f.begin(n, n, shots, actors, a => a.id);
    begin(1);
    if (mode === 'reverse') begin(2);
    for (const gate of gates.slice().reverse()) {
      if (mode === 'reject') gate.reject(Error('refused'));
      else gate.resolve();
      await flush();
    }
    assert.equal(f.usage().allocated, Number(mode === 'reverse'));
    f.end(2, 2, shots);
    await flush();
    assert.deepEqual(submitted, mode === 'reverse' ? [1] : []);
    runtime.dispose();
    runtime.dispose();
    assert.deepEqual(released, mode === 'reverse' ? [0, 1] :
      mode === 'throw' || mode === 'reject' ? [] : [0]);
    assert.equal(f.usage().allocated + f.usage().occupied, 0);
  });
}

test('CPU allocations never rewind past a nested column or publish after reset', () => {
  const arena = createCpuArena(64);
  let inner;
  function allocate(run) {
    return arena.column(new Proxy(Float64Array, { construct(target, args) {
      run();
      return Reflect.construct(target, args);
    } }), 1);
  }
  assert.throws(() => allocate(() => {
    inner = arena.column(Float64Array, 2);
    inner.set([80, 44]);
  }), /changed/);
  const next = arena.column(Uint32Array, 4, 16);
  next.fill(7);
  assert.deepEqual([...inner], [80, 44]);
  assert.equal(next.byteOffset, 16);
  const before = arena.stats();
  assert.throws(() => allocate(() => { throw Error('refused'); }), /refused/);
  assert.throws(() => arena.column(Float64Array, 5), RangeError);
  assert.deepEqual(arena.stats(), before);
  assert.throws(() => allocate(arena.reset), /changed/);
  assert.equal(arena.stats().used, 0);
  assert.equal(arena.generation(), 1);
  assert.equal(arena.column(Float64Array, 8).byteOffset, 0);
});

test('terrain clear revokes callbacks before cancellation and allows a fresh visit afterwards', () => {
  const queue = [], nested = [];
  let painted = 0, cancels = 0;
  const chunks = createTerrainChunks(() => ({ id: ++painted }), work => {
    queue.push(work);
    return () => { cancels++; nested.push(chunks.visible(3072, 512)); chunks.clear(); };
  });
  const before = chunks.visible(0, 512);
  chunks.clear();
  assert.deepEqual(nested, [[]]);
  assert.equal(chunks.cachedChunks, 0);
  const n = painted;
  const after = chunks.visible(0, 512);
  assert.notEqual(before[0].source, after[0].source);
  assert.equal(painted, n + after.length);
  queue[0]();
  assert.equal(painted, n + after.length);
  queue[1]();
  queue[1]();
  assert.equal(painted, n + after.length + 1);
  chunks.dispose();
  for (const work of queue.reverse()) work();
  assert.equal(chunks.cachedChunks, 0);
  assert.equal(cancels, 2);
});
