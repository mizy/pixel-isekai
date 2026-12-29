import test from 'node:test';
import assert from 'node:assert/strict';
import { formation, remember } from '../../scripts/simulation/formation.mjs';
import { exercise, describe } from '../../scripts/simulation/drills.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { decode } from '../../tools/replay/decoder.mjs';
import { actionFrame, exchanges } from '../../tools/replay/framing.mjs';

const sim = createSimulator();
const hero = () => ({
  style: 'adaptive',
  weapon: { family: 'sword' },
  x: 90,
  y: 100,
  hp: 70,
  maxHp: 80,
  mind: {},
});
const enemy = { x: 120, y: 100, id: 3, hp: 20, maxHp: 50 };
const open = { clear: () => true };
const decide = (a, clock, allies = [], map = open, risk = () => 0, b = enemy) =>
  formation(a, { clock, allies }, { b }, map, risk, 36);

test('学习仅使用独立观察的起手沿，连续画面、无关对手、过期和新局不会继承', () => {
  for (const key of ['striking', 'shield']) {
    const a = hero();
    const notice = (clock, signal) => remember(a.mind, { clock, enemies: [{ ...enemy, [key]: signal }] });
    notice(1, true);
    notice(8, true);
    assert.equal(decide(a, 8), undefined);
    notice(15, false);
    notice(22, true);
    assert.equal(
      decide(a, 22, [], open, () => 0, { ...enemy, id: 5 }),
      undefined,
    );
    assert.equal(
      decide(a, 22, [], open, () => 1),
      undefined,
    );
    assert.equal(decide(a, 22).reason, key === 'shield' ? 'drawGuard' : 'space');
    assert.equal(decide(a, 29), undefined);
    assert.equal(decide(hero(), 22), undefined);
    remember(a.mind, { clock: 210, enemies: [] });
    assert.equal(decide(a, 210), undefined);
  }
});

test('侧翼受视线、队友和墙约束，回撤要求看见安全治疗者', () => {
  const a = { ...hero(), x: 40, style: 'flanker' };
  const allies = [{ x: 108, y: 100 }];
  assert.equal(decide(a, 1), undefined);
  const flank = decide(a, 1, allies);
  assert.equal(flank.reason, 'flank');
  assert.notEqual(flank.point.y, enemy.y);
  assert.equal(decide(a, 1, allies, { clear: () => false }), undefined);
  a.style = 'cautious';
  a.hp = 21;
  const medic = [{ x: 5, y: 50, support: true }];
  assert.equal(decide(a, 1, medic).reason, 'regroup');
  assert.equal(
    decide(a, 1, medic, open, () => 1),
    undefined,
  );
  a.style = 'pressure';
  assert.equal(decide(a, 1, medic).reason, 'pursue');
});

test('三名同伴对抗使用原输入和技能，录制、复算与无渲染结果一致', () => {
  const spec = { ...exercise('open', 1, false, false, true, 'mirror'), seconds: 8 };
  const { replay } = sim.run(spec, { replay: true });
  assert.deepEqual(sim.run(spec).result, replay.result);
  const timed = sim.run(spec, {profile:true, replay:true});
  assert.ok(timed.decisionCost.calls>0 && timed.decisionCost.ms>=0);
  assert.deepEqual(timed.replay,replay);
  assert.deepEqual(sim.run(spec, { replay: true }).replay.events, replay.events);
  decode(JSON.parse(JSON.stringify(replay)));
  assert.ok(describe(replay).actions.flank > 0);
  assert.ok(replay.events.some((e) => e.kind === 'heal'));
  assert.equal(replay.roster[1].style, 'flanker');
  for (const v of [
    { style: 'teleport' },
    { style: 'pressure', ai: 'dummy' },
    { style: 'cautious', type: 'goblin', ai: 'native' },
  ])
    assert.throws(() => sim.run({ ...spec, units: [{ ...spec.units[0], ...v }, ...spec.units.slice(1)] }));
});

test('不同地形换边保留出生与配装，两版仅改变蓝队风格', () => {
  for (const map of ['open', 'bridge', 'pillars', 'corridor'])
    for (const right of [false, true]) {
      const base = exercise(map, 5, right, true, false, 'pack');
      const trial = exercise(map, 5, right, true, true, 'pack');
      assert.deepEqual(
        trial.units.map(({ style, ...u }) => u),
        base.units,
      );
      const r = sim.run({ ...trial, seconds: 1 }, { replay: true }).replay;
      const at = decode(JSON.parse(JSON.stringify(r))).seek(0);
      assert.deepEqual(
        at.map((v) => [v.x, v.y]),
        trial.units.map((v) => v.at),
      );
    }
});

test('交锋镜头可回拖，不提前读未来命中，不丢远射来源，脱战后还原', () => {
  const live = [
    { id: 0, x: 50, y: 100 },
    { id: 1, x: 170, y: 100 },
    { id: 2, x: 460, y: 265 },
  ];
  const lookup = exchanges({
    events: [{ tick: 32, kind: 'hit', actor: 0, target: 1 }],
    hz: 60,
    result: { ticks: 180 },
  });
  const frame = (t) => actionFrame(live, lookup(t), 844, 270);
  const initial = frame(0),
    hit = frame(60);
  assert.ok(hit.scale > initial.scale);
  assert.equal(hit.x, 110);
  assert.deepEqual(frame(31), initial);
  assert.deepEqual(frame(120), initial);
  assert.deepEqual(frame(60), hit);
});
