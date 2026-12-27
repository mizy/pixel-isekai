import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { createSession } = await load('application');
const { createCombat, createProjectileSweep } = await load('combat');
const flush = () => new Promise(done => setImmediate(done));

for (const mode of ['ready', 'late', 'overflow', 'short', 'reject', 'cancel', 'lost']) {
  test('session with injected projectile executor, exact CPU contact and single settlement: ' + mode, async t => {
    const result = Promise.withResolvers();
    let disposed = 0, calls = 0;
    const runtime = createSession(3, 4096, async (rows, actors) => {
      assert.deepEqual([rows, actors], [1024, 1024]);
      return {
        run(path, circle) {
          calls++;
          assert.deepEqual([path(0), path(2), circle(0), circle(2)], [-32, 32, 20, 26]);
          return result.promise;
        },
        dispose() { disposed++; },
      };
    });
    t.after(runtime.dispose);
    const f = runtime.forecast;
    const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
    const actors = Array.from({ length: 1024 }, (_, id) => ({ id, x: id ? 100 : 20, y: 8 }));
    const id = target => target.id;
    const begin = tick => f.begin(tick, 4, shots, actors, id);
    const grid = createProjectileSweep(id);
    grid.index(actors);
    begin(1);
    await flush();
    f.end(1, 4, shots);
    assert.equal(calls, 1);
    const masks = new Uint32Array(32768);
    masks[0] = 1;
    if (mode === 'cancel') f.cancel();
    if (mode === 'reject') result.reject(Error('compute failed'));
    else if (mode !== 'late') result.resolve(mode === 'overflow' ? mode : mode === 'short' ? masks.slice(1) : masks);
    await flush();
    if (mode === 'lost') runtime.scheduler.deviceLost();
    begin(2);
    const start = shots[0], end = { x: 12, y: 0 }, valid = () => true;
    const hint = f.first(start, start, end, valid);
    assert.deepEqual(hint, mode === 'ready' ? { id: 0, t: 0.5 } : undefined);
    const hit = grid.trace(start, end, null, valid, () => false, hint);
    assert.deepEqual(hit, { kind: 'actor', x: 6, y: 0, id: 0 });
    let hp = 100, notifications = 0;
    const combat = createCombat({ tick: () => 2, identify: id, damage: (_, d) => { hp -= d; return d; } });
    combat.events.onHit(() => notifications++);
    const settle = () => combat.resolveFire(start, actors[hit.id], hit, 10);
    assert.equal(settle(), true);
    f.end(2, 4, []);
    result.resolve(masks);
    await flush();
    begin(3);
    assert.equal(f.first(start, start, end, valid), undefined);
    assert.equal(settle(), false);
    assert.deepEqual([hp, notifications], [90, 1]);
    combat.destroy();
    runtime.dispose();
    runtime.dispose();
    assert.equal(disposed, 1);
  });
}

test('a retained reader cannot observe a later dispatch or a cancelled scene', async t => {
  const reads = [], results = [];
  const runtime = createSession(4, 4096, async () => ({
    run(path) {
      const pending = Promise.withResolvers();
      reads.push(path);
      results.push(pending);
      return pending.promise;
    },
    dispose() {},
  }));
  t.after(runtime.dispose);
  const f = runtime.forecast;
  const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = Array.from({ length: 1024 }, (_, id) => ({ id, x: 20, y: 8 }));
  function begin(tick) { f.begin(tick, 1, shots, actors, target => target.id); }
  begin(1);
  await flush();
  f.end(1, 1, shots);
  assert.equal(reads[0](0), -32);
  results[0].resolve('overflow');
  await flush();
  shots[0].x++;
  begin(2);
  f.end(2, 1, shots);
  assert.equal(reads[1](0), -31);
  assert.throws(() => reads[0](0), /Expired/);
  f.cancel();
  assert.throws(() => reads[1](0), /Expired/);
  results[1].resolve('overflow');
  await flush();
  assert.equal(f.inFlight(), 0);
});

test('three independently leased slots skip a full ring and ignore reverse completion after cancellation', async t => {
  const submissions = [], released = [];
  let opened = 0;
  const runtime = createSession(3, 4096, async () => {
    const index = opened++;
    return {
      run(path) {
        const result = Promise.withResolvers();
        submissions.push({ index, path, result });
        return result.promise;
      },
      dispose() { released.push(index); },
    };
  });
  t.after(runtime.dispose);
  const f = runtime.forecast;
  const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = Array.from({ length: 1024 }, (_, id) => ({ id, x: id === 0 ? 20 : 100, y: 8 }));
  async function step(tick, scene = 1) {
    f.begin(tick, scene, shots, actors, target => target.id);
    await flush();
    const proposal = f.first(shots[0], shots[0], { x: 12, y: 0 }, () => true);
    f.end(tick, scene, shots);
    return proposal;
  }
  for (let tick = 1; tick <= 7; tick++) assert.equal(await step(tick), undefined);
  assert.equal(f.inFlight(), 1);
  assert.deepEqual(f.usage(), { capacity: 3, allocated: 3, occupied: 3, peak: 3, skippedBusy: 4 });
  assert.deepEqual(submissions.map(s => s.index), [0, 1, 2]);
  f.cancel();
  for (const entry of submissions) assert.throws(() => entry.path(0), /Expired/);
  submissions[2].result.resolve(new Uint32Array(32768));
  await flush();
  assert.equal(await step(8, 2), undefined);
  assert.equal(submissions[3].index, 2);
  const mask = new Uint32Array(32768);
  mask[0] = 1;
  submissions[3].result.resolve(mask);
  submissions[1].result.resolve(new Uint32Array(32768));
  submissions[0].result.resolve(new Uint32Array(32768));
  await flush();
  assert.deepEqual(await step(9, 2), { id: 0, t: 0.5 });
  assert.equal(submissions[4].index, 0);
  runtime.dispose();
  submissions[4].result.resolve(mask);
  await flush();
  assert.deepEqual(released, [0, 1, 2]);
  assert.equal(f.inFlight(), 0);
  assert.equal(f.usage().allocated, 0);
});

test('a smaller batch can never read retired rows and access expires at completion', async t => {
  const reads = [];
  let retained;
  const runtime = createSession(3, 4096, async () => ({
    async run(path, circle, shots, actors) {
      reads.push([shots, actors, path(3600), circle(3600), path(0), circle(0)]);
      retained = path;
      return 'overflow';
    },
    dispose() {},
  }));
  t.after(runtime.dispose);
  const f = runtime.forecast;
  for (const [step, n] of [[1, 1024], [2, 740]]) {
    const rows = Array.from({ length: n }, (_, i) => ({ id: i, owner: 'player', x: 1000 * step + i, y: 8 }));
    f.begin(step, step, rows, rows, x => x.id);
    await flush();
    f.end(step, step, rows);
    await flush();
    f.cancel();
    assert.throws(() => retained(0), /Expired/);
  }
  assert.deepEqual(reads, [[1024, 1024, 1868, 1900, 968, 1000], [740, 740, 0, 0, 1968, 2000]]);
});

test('FireHitScope hides its registrations and a retired off cannot remove a new subscription', async () => {
  const { FireHitScope } = await load('combat');
  const c = createCombat({ tick: () => 1, identify: () => 1, damage: (_, damage) => damage });
  const scope = FireHitScope(c.events);
  assert.equal('subscriptions' in scope || 'disposed' in scope, false);
  let n = 0;
  const listener = () => n++;
  const old = scope.onFireHit(listener);
  old();
  scope.onFireHit(listener);
  old();
  c.resolveFire({}, {}, { x: 1, y: 2 }, 1);
  scope.dispose();
  scope.dispose();
  c.resolveFire({}, {}, { x: 1, y: 2 }, 1);
  assert.equal(n, 1);
  assert.equal(c.listenerCount(), 0);
  c.destroy();
});

for (const failure of [0, 1, 2]) {
  test('dispose invalidates releases and all three pages before reporting failure in slot ' + failure, async () => {
    const closed = [], late = [], releases = [], outputs = [];
    let count = 0;
    const r = createSession(7, 4096, async () => {
      const id = count++;
      return {
        run() {
          const pending = Promise.withResolvers();
          outputs.push(pending);
          return pending.promise;
        },
        dispose() {
          closed.push(id);
          r.scheduler.advance(10);
          if (failure === id) throw Error('backend cleanup failed');
        },
      };
    });
    const shots = Array.from({ length: 512 }, () => ({ owner: 'player', x: 0, y: 0 }));
    const actors = Array.from({ length: 1024 }, (_, id) => ({ id, x: 20, y: 8 }));
    for (let tick = 1; tick <= 6; tick++) {
      r.forecast.begin(tick, 1, shots, actors, target => target.id);
      await flush();
      r.forecast.end(tick, 1, shots);
    }
    assert.equal(r.forecast.usage().occupied, 3);
    const before = r.arena.generation();
    for (const id of [0, 1]) r.scheduler.dispatch({
      deadline: 10, cpu: () => id, commit: value => late.push(value),
      release() {
        releases.push(id);
        r.scheduler.advance(10);
        if (id === 0) throw Error('release failed');
      },
    });
    r.scheduler.deviceLost();
    assert.throws(r.dispose, error => error instanceof AggregateError && error.errors.length === 2);
    r.dispose();
    outputs.reverse().forEach(result => result.resolve(new Uint32Array(32768)));
    await flush();
    r.scheduler.advance(10);
    assert.throws(() => r.scheduler.dispatch({}), /disposed/);
    assert.deepEqual([closed, releases, late], [[0, 1, 2], [0, 1], []]);
    assert.equal(r.arena.generation(), before + 1);
    assert.equal(r.forecast.usage().allocated, 0);
    assert.equal(r.forecast.inFlight(), 0);
    const next = createSession(7, 4096);
    next.advance(1/60, tick => late.push(tick));
    assert.deepEqual(late, [1]);
    next.dispose();
  });
}

test('late initialization releases once and reports cleanup failure after session disposal', async t => {
  const opened = Promise.withResolvers(), errors = [];
  t.mock.method(console, 'error', (...args) => errors.push(args));
  const r = createSession(7, 4096, () => opened.promise);
  const shots = Array(512).fill({ owner:'player', x:0, y:0 });
  const actors = Array(1024).fill({ x:20, y:8 });
  r.forecast.begin(1, 1, shots, actors, () => 1);
  r.dispose();
  let count = 0;
  opened.resolve({ run() { assert.fail(); }, dispose() { count++; throw Error('late release'); } });
  await flush();
  r.dispose();
  assert.equal(count, 1);
  assert.equal(errors.length, 1);
  assert.match(String(errors[0][1]), /late release/);
});
