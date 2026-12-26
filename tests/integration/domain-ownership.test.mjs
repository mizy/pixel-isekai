import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { createCasting, createFlight, createBattleActions } = await load('combat');
const { createOccupation, freshStrongholds } = await load('world');
const { createCamera } = await load('graphics');

test('a delayed cancel and a repeated completion cannot consume the replacement cast', () => {
  const a = createCasting(), b = createCasting();
  const plan = { id: 'fire', t: 1, windup: 1, recover: 0, target: null };
  const first = a.begin(plan);
  assert.equal(a.begin(plan), null);
  assert.equal(a.cancel(first), true);
  const next = a.begin(plan);
  assert.equal(a.cancel(first), false);
  assert.equal(b.read(), null);
  assert.throws(() => { next.t = 0; }, TypeError);
  a.advance(0.25);
  assert.equal(next.t, 0.75);
  assert.equal(a.advance(1), next);
  assert.equal(a.advance(1), null);
  a.dispose();
  assert.equal(a.begin(plan), null);
});

test('flight membership is stable, ordered and immune to stale and re-entrant filters', () => {
  const flight = createFlight();
  const a = {}, b = {}, c = {};
  flight.append(a, b);
  const batch = flight.read();
  assert.throws(() => batch.push(c), TypeError);
  assert.equal(flight.finish(batch, [a, b]), true);
  assert.equal(flight.read(), batch);
  for (const invalid of [[b, a], [c], [a, a]]) assert.equal(flight.finish(batch, invalid), false);
  flight.retain(shot => {
    if (shot === a) { flight.clear(); flight.append(c); }
    return false;
  });
  assert.equal(flight.finish(batch, [b]), false);
  assert.equal(flight.read()[0], c);
  flight.dispose();
  flight.append(a);
  assert.equal(flight.read().length, 0);
});

test('dash contact belongs to the current action and only counts once per target', () => {
  const actions = createBattleActions(), monster = {};
  actions.gust({ t: 1 });
  const old = actions.dash;
  assert.ok(Object.isFrozen(old));
  assert.equal(actions.contact(old, monster), true);
  assert.equal(actions.contact(old, monster), false);
  actions.gust({ t: 2 });
  assert.equal(actions.contact(old, monster), false);
  assert.equal(actions.contact(actions.dash, monster), true);
  actions.dispose();
  actions.gust({ t: 3 });
  actions.lock(monster, 1);
  assert.equal(actions.dash, null);
  assert.equal(actions.target, null);
});

test('occupation copies restores and rollback can undo only its own last successful repair', () => {
  const owner = createOccupation(), initial = freshStrongholds();
  const id = Object.keys(initial)[0], row = owner.view[id];
  owner.restore(initial);
  initial[id].stability = 99;
  assert.equal(row.stability, 0);
  assert.throws(() => { row.stability = 10; }, TypeError);
  const stale = owner.prepareRepair(id, 1);
  owner.adjust(id, 1);
  stale.rollback();
  assert.equal(row.stability, 1);
  assert.throws(() => stale.apply(), /Stale/);
  const repair = owner.prepareRepair(id, 2);
  repair.apply();
  assert.equal(row.stability, 2);
  repair.rollback();
  assert.equal(row.stability, 1);
  const pending = owner.prepareRepair(id, 2);
  owner.dispose();
  assert.equal(pending.valid(), false);
  owner.restore();
  assert.equal(row.stability, 1);
});

test('camera position has stable identity and disposal revokes movement and shake', () => {
  const camera = createCamera(), view = camera.position;
  camera.move(8, 10, 0.5);
  camera.move(NaN, 10);
  assert.deepEqual(view, { x: 4, y: 5 });
  assert.throws(() => { view.x++; }, TypeError);
  camera.shake(8, 1);
  camera.advance(1);
  assert.equal(camera.magnitude, 0);
  camera.dispose();
  camera.move(1, 1);
  camera.shake(5, 2);
  assert.deepEqual(view, { x: 0, y: 0 });
  assert.equal(camera.duration, 0);
});
