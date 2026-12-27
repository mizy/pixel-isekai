import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate as flush } from 'node:timers/promises';
import { load } from './load.mjs';

const { createScheduler } = await load('compute');
const { createCombat, FireHitScope } = await load('combat');
const { createCpuArena, createRows, createPool } = await load('memory');
const { createSession } = await load('application');
const ui = await load('ui');

for (const throwing of [false, true]) {
  test('scope revocation precedes reentrant release, throwing=' + throwing, () => {
    const s = createScheduler(), old = Symbol('1'), current = Symbol('1');
    const releases = [], commits = [];
    const task = (id, scope) => ({
      scope, kernel: 'x', count: 1, version: 1, tick: 1, deadline: 3,
      cpu: () => id, commit: value => commits.push(value), release: () => releases.push(id),
    });
    const a = s.dispatch({ ...task('a', old), release() {
      releases.push('a');
      b.cancel();
      s.advance(3, old);
      if (throwing) throw Error('first release');
    } });
    const b = s.dispatch(task('b', old));
    const c = s.dispatch(task('c', old));
    s.dispatch(task('current', current));
    assert.ok(c.resolve('ready'));
    if (throwing) assert.throws(() => s.cancelScope(old), AggregateError);
    else s.cancelScope(old);
    assert.equal(c.resolve('late'), false);
    a.cancel();
    s.advance(3);
    s.dispose();
    assert.deepEqual(commits, ['current']);
    assert.deepEqual(releases, ['a', 'b', 'c', 'current']);
  });
}

for (const method of ['ticket', 'scope', 'dispose']) {
  test('cancelling in the CPU producer suppresses its commit: ' + method, () => {
    const s = createScheduler(), scope = Symbol(), events = [];
    const ticket = s.dispatch({
      scope, tick: 1, deadline: 2, count: 1, kernel: 'x', version: 1,
      cpu() {
        if (method === 'ticket') ticket.cancel();
        else if (method === 'scope') s.cancelScope(scope);
        else s.dispose();
        s.advance(2);
        events.push('returned');
        return 'stale';
      },
      commit: value => events.push(value), release: () => events.push('released'),
    });
    s.advance(2);
    ticket.cancel();
    s.dispose();
    assert.deepEqual(events, ['returned', 'released']);
  });
}

for (const stage of ['position', 'identify', 'damage', 'tick', 'listener']) {
  test('resolver stays in its scene during ' + stage, () => {
    const events = [];
    let applied = 0, swapped = false;
    const record = e => events.push([e.targetId, e.damage]);
    function change(at) {
      if (swapped || at !== stage) return;
      swapped = true;
      owner.enterScene();
      owner.events.onFireHit(record);
    }
    const owner = createCombat({
      tick() { change('tick'); return 7; },
      identify(t) { change('identify'); return t; },
      damage(_, d) { applied += d; change('damage'); return d; },
    });
    owner.events.onHit(() => change('listener'));
    owner.events.onHit(record);
    const position = { get x() { change('position'); return 1; }, y: 2 };
    const settled = !['position', 'identify'].includes(stage);
    assert.equal(owner.resolveFire({}, 17, position, 7), settled);
    assert.equal(applied, settled ? 7 : 0);
    assert.deepEqual(events, []);
    assert.ok(owner.resolveFire({}, 17, position, 3));
    assert.deepEqual(events, [[17, 3]]);
    owner.destroy();
  });
}

for (const stage of ['register', 'register-throw', 'before', 'after', 'both']) {
  test('a closed subscriber ignores a retained callback: ' + stage, () => {
    const owner = createCombat({ identify: () => 1, tick: () => 1, damage: (_, d) => d });
    const observed = [], released = [], retained = [];
    const source = owner.events;
    const scope = FireHitScope({
      onFireHit(listener) {
        const off = source.onFireHit(listener);
        const i = retained.push(listener);
        if (i === 1 && stage === 'register') scope.dispose();
        if (stage === 'register-throw') throw Error('registration failed');
        return () => {
          released.push(i);
          if (i === 1 && stage !== 'after' && stage !== 'register') throw Error('before');
          off();
          if (i === 2 && stage === 'after') throw Error('after');
        };
      },
      offFireHit(listener) {
        if (stage === 'both') throw Error('unavailable');
        source.offFireHit(listener);
      },
    });
    if (stage === 'register-throw') assert.throws(() => scope.onFireHit(() => observed.push(1)), /registration/);
    else for (const id of [1, 2, 3]) scope.onFireHit(() => observed.push(id));
    if (stage.startsWith('register')) scope.dispose();
    else assert.throws(scope.dispose, AggregateError);
    scope.dispose();
    const live = FireHitScope(source);
    live.onFireHit(() => observed.push('live'));
    owner.resolveFire({}, {}, { x: 0, y: 0 }, 5);
    retained.forEach(fn => fn({}));
    assert.deepEqual(observed, ['live']);
    assert.deepEqual(released, stage === 'register' ? [1] : stage === 'register-throw' ? [] : [1, 2, 3]);
    live.dispose();
    assert.equal(owner.listenerCount(), stage === 'both' ? 1 : 0);
    owner.destroy();
  });
}

for (const key of ['hp', 'x']) {
  test('row allocation cannot cross an Arena reset from ' + key, () => {
    const arena = createCpuArena(128), keys = ['hp', 'x'];
    const old = createRows(arena, 1, keys);
    let fresh, id;
    const result = old.acquire({ hp: 5, x: 2, get [key]() {
      arena.reset();
      fresh = createRows(arena, 1, keys);
      id = fresh.acquire({ hp: 80, x: 44 });
      return 5;
    } });
    assert.equal(result, null);
    assert.deepEqual([old.size(), fresh.size(), fresh.read(id, 'hp'), fresh.read(id, 'x')], [0, 1, 80, 44]);
    assert.equal(fresh.acquire({ get hp() { throw Error('full'); } }), null);
    fresh.release(id);
    assert.throws(() => fresh.acquire({ get hp() { throw Error('getter'); } }), /getter/);
    const next = fresh.acquire({ hp: 72, x: 9 });
    assert.throws(() => fresh.write(id, 'hp', 1), /Expired/);
    assert.equal(fresh.read(next, 'hp'), 72);
  });
}

test('release and iteration stop at Arena generation boundaries', () => {
  const arena = createCpuArena(256), pool = createPool(arena, 2);
  const h = pool.acquire();
  pool.acquire();
  let next, id;
  const seen = [];
  pool.forEach(slot => {
    seen.push(slot);
    assert.equal(pool.release({ ...h, get slot() {
      arena.reset();
      next = createPool(arena, 2);
      id = next.acquire();
      return slot;
    } }), false);
  });
  assert.deepEqual(seen, [0]);
  assert.equal(next.has(id), true);
});

test('independent input readers retain the same touch and keyboard intents', () => {
  const read = () => [
    ui.shopIntent({ pressed: () => false, click: { x: 185, y: 95 } }),
    ui.shopIntent({ pressed: key => key === '1' }),
    ui.pauseIntent({ sel: 0, confirm: null }, { pressed: () => false, click: { x: 185, y: 90 } }).action,
    ui.SLOTS_UI.footX[0],
  ];
  const before = read();
  assert.deepEqual(before, ['potion', 'potion', 'resume', 66]);
  for (const [name, view] of Object.entries(ui)) if (name.endsWith('_UI')) assert.ok(Object.isFrozen(view), name);
  for (const [view, key] of [[ui.SHOP_UI, 'rowY0'], [ui.PAUSE_UI, 'py'], [ui.SLOTS_UI.footX, 0]]) {
    assert.equal(Reflect.set(view, key, 999), false);
    assert.equal(Reflect.deleteProperty(view, key), false);
    assert.equal(Reflect.defineProperty(view, key, { value: 777 }), false);
  }
  assert.deepEqual(read(), before);
});

test('a five-step catch-up submits once, only the next step can consume it', async t => {
  const dispatches = [], adopted = [];
  let now;
  const runtime = createSession(7, 1024, async () => ({
    async run() {
      dispatches.push(now);
      const mask = new Uint32Array(32768);
      mask[0] = 1;
      return mask;
    },
    dispose() {},
  }));
  t.after(runtime.dispose);
  const f = runtime.forecast;
  const shots = Array.from({ length: 740 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = Array.from({ length: 740 }, (_, id) => ({ id, x: 20, y: 8 }));
  function step(tick) {
    now = tick;
    f.begin(tick, 1, shots, actors, a => a.id);
    const result = f.first(shots[0], shots[0], { x: 12, y: 0 }, () => true);
    if (result) adopted.push([tick, result.id, result.t]);
    f.end(tick, 1, shots);
  }
  runtime.advance(1 / 60, step);
  await flush();
  runtime.advance(7 / 60, step);
  await flush();
  runtime.advance(3 / 60, step);
  assert.deepEqual(dispatches, [6, 9]);
  assert.deepEqual(adopted, [[7, 0, 0.5]]);
  assert.equal(runtime.droppedSteps(), 2);
  assert.equal(f.statistics().coalesced, 6);
  assert.ok(Object.isFrozen(f.statistics()));
  runtime.advance(1 / 60, step);
  await flush();
  assert.equal(f.statistics().late, 1);
  assert.equal(f.statistics().fallback, 1);
  assert.deepEqual(adopted, [[7, 0, 0.5]]);
});

test('a synchronously cancelling executor cannot retain a ready page', async t => {
  const s = createScheduler(), evaluations = [];
  const shots = Array.from({ length: 740 }, () => ({ owner: 'player', x: 0, y: 0 }));
  const actors = shots.map((_, id) => ({ id, x: 20, y: 8 }));
  const { createProjectileForecast } = await load('combat');
  const f = createProjectileForecast(s, async () => ({
    async run() {
      f.cancel();
      return new Uint32Array(1024 * 32).fill(1);
    },
    dispose() {},
  }));
  t.after(() => { f.dispose(); s.dispose(); });
  for (let tick = 1; tick <= 3; tick++) {
    f.begin(tick, 1, shots, actors, a => a.id);
    evaluations.push(f.first(shots[0], shots[0], { x: 12, y: 0 }, () => true));
    f.end(tick, 1, shots);
    await flush();
  }
  assert.deepEqual(evaluations, [undefined, undefined, undefined]);
  assert.equal(f.statistics().late, 2);
  assert.equal(f.accepted(), 0);
});
