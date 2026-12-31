import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const { residentIntent } = await load('characters');
const { createEntitySimulation, createWorldSpace } = await load('world');
const { createResidentSystem } = await load('application');
const civilian = { mobile: true, vigilant: false, caution: 0.9, sight: 90, reaction: 0.3 };
const guard = { ...civilian, vigilant: true, caution: 0.1, reaction: 0.15 };
const here = { x: 100, y: 100 };
const east = { x: 1, y: 0 };
const free = () => false;
const enemy = (x) => ({ id: 'wolf', x, y: 100 });
const decide = (x, last, profile = civilian, context = { heading: east }) =>
  residentIntent(here, profile, undefined, [enemy(x)], free, last, 0.15, undefined, context);
test('观察方向、近身反应、接近与撤离的对照', () => {
  assert.equal(decide(35).memory, undefined);
  assert.equal(decide(80).chosen.action, 'evade');
  assert.equal(decide(145).chosen.action, 'watch');
  assert.equal(decide(145, decide(145).memory).chosen.action, 'evade');
  const inbound = decide(163, decide(170).memory);
  const outbound = decide(163, decide(156).memory);
  assert.equal(inbound.chosen.action, 'evade');
  assert.equal(outbound.chosen.action, 'routine');
  assert.equal(decide(163, decide(170).memory, guard).chosen.action, 'watch');
  assert.equal(decide(163, inbound.memory, civilian, { heading: { x: -1, y: 0 } }).chosen.action, 'evade');
});
test('传讯只引起警戒，亲眼确认后才躲避；看清空地立即纠正', () => {
  const report = { last: enemy(55), seconds: 1, source: 'tom' };
  const alarm = residentIntent(here, civilian, undefined, [], free, undefined, 0.15, report, { heading: east });
  assert.equal(alarm.chosen.action, 'watch');
  assert.equal(alarm.witnessed, false);
  const clear = residentIntent(here, civilian, undefined, [], free, alarm.memory, 0.15, undefined, {
    heading: { x: -1, y: 0 },
  });
  assert.equal(clear.memory, undefined);
  assert.equal(clear.chosen.action, 'routine');
});
test('行人短暂停步，持续站在身边不会一直打断日程，离开一段时间才能重新引起注意', () => {
  let attention;
  const step = (near, time) => {
    const decision = residentIntent(
      here,
      civilian,
      near ? here : undefined,
      [],
      free,
      undefined,
      time,
      undefined,
      { attention },
    );
    attention = decision.attention;
    return decision.chosen.action;
  };
  assert.equal(step(true, 0.15), 'attend');
  assert.equal(step(true, 2), 'routine');
  step(false, 0.1);
  assert.equal(step(true, 0.2), 'routine');
  step(false, 2);
  assert.equal(step(true, 0.15), 'attend');
});
test('拥挤时选绕行方向，紧邻危险时不会穿过同伴', () => {
  const before = decide(120);
  const peer = { x: 90, y: 100, id: 'other', vigilant: false };
  const after = decide(120, undefined, civilian, { neighbors: [peer] });
  assert.equal(before.chosen.target.y, 100);
  assert.equal(after.chosen.action, 'evade');
  assert.notEqual(after.chosen.target.y, 100);
});
const space = createWorldSpace({
  id: 'yard',
  w: 14,
  h: 10,
  rows: Array(10).fill('.'.repeat(14)),
  start: [1, 1],
  placed: [],
});
const row = (id, x, y, traits) => ({ id, x, y, space: 'yard', traits });
test('移动守卫主动掩护，独处及固定岗位对照不追击，存读后的实际走位一致', () => {
  const civilian = row('clerk', 100, 80, { resident: true, mobile: false });
  const sentry = row('bain', 100, 112, { resident: true, mobile: true });
  const wolf = row('wolf', 48, 80, { threat: true });
  const rule = createResidentSystem(space, () => 12);
  const trial = (rows) => createEntitySimulation({ tick: 0, rows }, [rule]);
  const sim = trial([civilian, sentry, wolf]);
  const first = sim.step(sim.read()).get('bain');
  assert.equal(first.traits.activity, 'cover');
  assert.ok(first.x < 100 && first.y < 112);
  const copy = createEntitySimulation(JSON.parse(JSON.stringify(sim.snapshot())), [rule]);
  for (let i = 0; i < 20; i++) assert.deepEqual(sim.step(sim.read()).rows, copy.step(copy.read()).rows);
  const end = sim.read().get('bain');
  assert.ok(end.x > 48 && end.x < 100 && Math.abs(end.y - 80) < 4);
  for (const rows of [
    [sentry, wolf],
    [{ ...sentry, traits: { resident: true, mobile: false } }, civilian, wolf],
  ]) {
    const control = trial(rows);
    const actor = control.step(control.read()).get('bain');
    assert.equal(actor.traits.activity, 'watch');
    assert.equal(actor.x, 100);
  }
});

test('撤退时回头确认，原地已空就解除警报，遮挡时保留最后所见', () => {
  const first = decide(145);
  const escape = decide(145, first.memory);
  const check = (wall) => residentIntent(
    { x: 97, y: 100 }, civilian, undefined, [], wall, escape.memory, .15, undefined, { heading: { x: -1, y: 0 } },
  );
  assert.equal(check(free).memory, undefined);
  assert.equal(check((x) => x >= 112).memory.last.x, 145);
});
