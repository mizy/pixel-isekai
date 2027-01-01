import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';
const { createEntitySimulation, createWorldSpace } = await load('world');
const { createResidentSystem } = await load('application');
const entity = (id, x, y, traits = {}, links = {}) => ({ id, space: 'town', x, y, traits, links });
const initial = { tick: 0, rows: [entity('a', 8, 8, { strength: 2 }), entity('b', 24, 8, {}, { host: 'a' })] };
test('同帧多系统读取、挂卸组件、关联迁移、生成与销毁、原子回滚和旧帧拒绝', () => {
  const sim = createEntitySimulation(initial, [
    (f) => [{ id: 'a', traits: { strength: f.get('a').traits.strength + 1 } }],
    (f) => [{ id: 'a', traits: { seen: f.get('a').traits.strength } }],
  ]);
  const before = sim.read();
  assert.throws(() => sim.step(before, [{ id: 'a', traits: { strength: 9 } }]), /Conflicting/);
  assert.equal(sim.read(), before);
  const after = sim.step(before, [{ spawn: entity('c', 24, 24) }, { id: 'b', links: { host: 'c' } }]);
  assert.deepEqual(after.get('a').traits, { strength: 3, seen: 2 });
  assert.equal(after.related('b', 'host').id, 'c');
  assert.throws(() => sim.step(before), /Stale/);
  assert.throws(() => sim.step(after, [{ remove: 'c' }]), /Missing/);
  assert.equal(sim.read(), after);
  const end = sim.step(after, [{ remove: 'c' }, { id: 'b', links: { host: null }, traits: { cold: true } }]);
  assert.equal(end.related('b', 'host'), undefined);
  assert.equal(sim.step(end, [{ id: 'b', traits: { cold: null } }]).get('b').traits.cold, undefined);
  sim.dispose();
  assert.throws(() => sim.read(), /Disposed/);
});
test('仿真销毁阻止后续规则和迟到提交', () => {
  let called = false;
  const sim = createEntitySimulation(initial, [
    () => {
      sim.dispose();
      return [];
    },
    () => {
      called = true;
      return [];
    },
  ]);
  assert.throws(() => sim.step(sim.read()), /Disposed/);
  assert.equal(called, false);
});
const town = createWorldSpace({
  id: 'town',
  w: 9,
  h: 6,
  start: [1, 2],
  rows: ['#########', '###.#.###', '#D..#..D#', '#...#...#', '#.......#', '#########'],
  placed: [
    { id: 'home', asset: 'house', x: 1, y: 1, w: 1, h: 1, entry: [1, 2] },
    { id: 'store', asset: 'house', x: 7, y: 1, w: 1, h: 1, entry: [7, 2] },
  ],
  residents: [{ id: 'tom', home: 'home', work: 'store' }],
});
const actor = 'town/resident/tom';
const rule = createResidentSystem(town, (tick) => (tick < 100 ? 12 : 22), 0.15);
test('同一房屋模板分户，绕墙到岗、下班回家，途中持久化重放逐帧一致', () => {
  const sim = createEntitySimulation(town.frame, [rule]);
  let replay;
  for (let tick = 0; tick < 200; tick++) {
    if (tick === 20) replay = createEntitySimulation(JSON.parse(JSON.stringify(sim.snapshot())), [rule]);
    const frame = sim.step(sim.read());
    if (replay) assert.deepEqual(frame.rows, replay.step(replay.read()).rows);
    const p = frame.get(actor);
    assert.equal(town.circleBlocked(p.x, p.y, 4), false);
    if (tick === 99) assert.equal(p.traits.activity, 'work');
  }
  assert.equal(sim.read().get(actor).traits.activity, 'home');
  assert.equal(sim.read().get(actor).x, 24);
});
test('居民目击和转述分开，不隔墙、不多跳，危险解除后恢复日程', () => {
  const patch = { resident: true, mobile: true, sight: 18 };
  const rows = [
    entity('a', 40, 72, patch),
    entity('b', 60, 72, patch),
    entity('c', 88, 72, patch),
    entity('enemy', 24, 72, { threat: true }),
  ];
  const sim = createEntitySimulation({ tick: 0, rows }, [rule]);
  const first = sim.step(sim.read());
  assert.equal(first.get('a').traits.activity, 'evade');
  assert.equal(first.get('b').traits.warnedBy, 'a');
  assert.equal(first.get('c').traits.alarmId, undefined);
  const save = JSON.parse(JSON.stringify(sim.snapshot()));
  const copy = createEntitySimulation(save, [rule]);
  for (const run of [sim, copy]) {
    run.step(run.read(), [{ remove: 'enemy' }]);
    for (let i = 0; i < 24; i++) run.step(run.read());
    assert.equal(run.read().get('b').traits.alarmId, undefined);
  }
  assert.deepEqual(sim.snapshot(), copy.snapshot());
});

test('禁止占用、锁定、拒收和满包转移，武器资质与学过的技能独立判断', async () => {
  const { planCompanionGift } = await load('application');
  const profile = {
    families: ['bow'],
    preferred: 'bow',
    level: 1,
    mana: 0,
    learned: ['crescent', 'parry', 'dodge', 'fire'],
  };
  const offer = (gift = {}, friend = {}, links = {}) => {
    const sim = createEntitySimulation({
      tick: 0,
      rows: [
        entity('giver', 0, 0, {}, links),
        entity('friend', 1, 0, { companion: true, ...friend }),
        entity('gift', 0, 0, { weapon: 'traveler_spear', ...gift }, { owner: 'giver' }),
      ],
    });
    const plan = planCompanionGift(sim.read(), 'giver', 'friend', 'gift', profile);
    assert.equal(sim.read().related('gift', 'owner').id, 'giver');
    sim.dispose();
    return plan;
  };
  assert.equal(offer({ locked: true }), undefined);
  assert.equal(offer({ reserved: true }), undefined);
  assert.equal(offer({}, { capacity: 0 }), undefined);
  assert.equal(offer({}, { refuses: true }), undefined);
  assert.equal(offer({}, { inCombat: true }), undefined);
  assert.equal(offer({}, {}, { equipped: 'gift' }), undefined);
  assert.equal(offer().choice.selected, undefined);
  assert.deepEqual(offer().choice.skills, ['parry', 'dodge']);
});
test('受阻的投石退路和接触范围内的石块不参与诱敌', async () => {
  const { stoneRetreat } = await load('characters');
  const n = { x: 100, y: 40 },
    enemy = { x: 154, y: 40 };
  const stones = [
    { id: 1, x: 60, y: 40 },
    { id: 2, x: 110, y: 40 },
  ];
  assert.equal(
    stoneRetreat(n, enemy, stones, () => false),
    undefined,
  );
  assert.equal(stoneRetreat(n, enemy, stones, () => true).id, 1);
  assert.equal(
    stoneRetreat(n, enemy, stones.slice(1), () => true),
    undefined,
  );
});

test('危机打断通勤后仍可绕路到达原工作地，跨区怪物不产生警报', () => {
  const day = createResidentSystem(town, () => 12, 0.15);
  const other = { ...entity('far', 40, 40, { threat: true }), space: 'interior' };
  const sim = createEntitySimulation({ tick: 0, rows: [...town.frame.rows, other] }, [day]);
  const start = sim.step(sim.read(), [{ spawn: entity('near', 42, 40, { threat: true }) }]);
  assert.equal(start.get(actor).traits.activity, 'commute');
  const escape = sim.step(start, [{ remove: 'near' }]);
  assert.equal(escape.get(actor).traits.activity, 'evade');
  assert.equal(escape.get(actor).traits.alarmId, 'near');
  const after = sim.step(escape);
  assert.equal(after.get(actor).traits.alarmId, undefined);
  assert.equal(after.get(actor).traits.activity, 'commute');
  for (let i = 0; i < 100; i++) sim.step(sim.read());
  assert.equal(sim.read().get(actor).traits.activity, 'work');
  sim.dispose();
});

test('工作入口被封先回家，恢复后自动重新出发',()=>{
 const sim=createEntitySimulation(town.frame,[rule]);
 const job=town.frame.related(actor,'work');
 const start=sim.step(sim.read(),[{id:job.id,traits:{doorX:8,doorY:8}}]);
 const fallback=sim.step(start,[{id:job.id,traits:{doorX:job.traits.doorX,doorY:job.traits.doorY}}]);
 assert.ok(['home','return'].includes(fallback.get(actor).traits.activity));
 assert.equal(sim.step(fallback).get(actor).traits.activity,'commute');
 sim.dispose();
});
