import assert from 'node:assert/strict';
import test from 'node:test';
import { combat as C, world, data as D } from '../../scripts/simulation/rules.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
const dt = 1 / D.SIMULATION_HZ;
const origin = { x: 100, y: 150 };
const force = { x: 180, y: 0, z: 108 };
const { stone, jar, crate, coil } = D.BODIES;
const free = () => false,
  any = () => true;
const fail = () => assert.fail('Unexpected settlement');
const empty = { actors: [], blocked: free, eligible: any, settle: fail };
const target = (x, y = 150) => ({ kind: 'goblin', x, y, dead: false });
const sim = createSimulator();

test('实体组件按实例隔离，池复用拒绝旧 ID、伪造 ID 和跨场景操作，回收不残留状态', () => {
  const s = world.createPhysicsScene(1),
    b = world.createPhysicsScene();
  assert.throws(() => s.spawn({ ...stone, mass: 0 }, origin), RangeError);
  assert.throws(() => s.spawn({ ...stone, gravity: NaN }, origin), RangeError);
  assert.throws(() => s.spawn(stone, { ...origin, z: 1 }), RangeError);
  const first = s.spawn(crate, origin),
    foreign = b.spawn(stone, origin);
  assert.ok(Object.isFrozen(first) && Object.isFrozen(s.read()[0]));
  assert.equal(s.spawn(stone, origin), null);
  assert.equal(s.expose(first, 'fire', 0), true);
  assert.equal(s.impulse(first, force, 0), false);
  assert.ok(s.remove(first));
  const second = s.spawn({ ...stone, mass: 2 }, origin);
  for (const id of [first, foreign, { ...second }]) {
    assert.equal(s.get(id), null);
    assert.equal(s.remove(id), false);
    assert.equal(s.impulse(id, force, 0), false);
    assert.equal(s.expose(id, 'water', 0), false);
  }
  assert.equal(s.get(second).burning, undefined);
  assert.equal(s.get(second).integrity, undefined);
  assert.equal(s.impulse(second, { ...force, x: Infinity }, 1), false);
  assert.ok(s.impulse(second, force, 1));
  assert.equal(s.get(second).vx, 90);
  assert.equal(s.get(second).vz, 54);
  s.dispose();
  s.dispose();
  assert.deepEqual(s.read(), []);
  assert.equal(s.size(), 0);
  assert.equal(s.spawn(stone, origin), null);
  assert.equal(b.size(), 1);
  b.dispose();
});

test('生成、施力、落地、退场通知均在状态提交后，退订与场景销毁互不串扰', () => {
  const s = world.createPhysicsScene(),
    other = world.createPhysicsScene(),
    events = [];
  const fn = (e) => events.push(e);
  const old = s.on(fn);
  s.off(fn);
  const off = s.on(fn);
  assert.equal(old(), false);
  const id = s.spawn(stone, origin);
  other.spawn(stone, origin);
  s.impulse(id, force, 0);
  s.advance(1, empty);
  assert.deepEqual(
    events.map((e) => e.kind),
    ['created', 'impulse', 'rest'],
  );
  assert.equal(events[1].body.flying, true);
  assert.ok(Object.isFrozen(events[2]));
  assert.equal(s.get(id).x, 208);
  assert.equal(s.get(id).z, 3);
  assert.equal(s.get(id).flying, false);
  s.advance(10, empty);
  s.advance(10, empty);
  s.advance(4, empty);
  assert.equal(s.get(id), null);
  assert.equal(events.at(-1).kind, 'expired');
  assert.equal(events.at(-1).tick - events[2].tick, 24 * 60);
  off();
  s.spawn(stone, origin);
  assert.equal(events.length, 4);
  const seen = [];
  s.on(() => {
    seen.push(1);
    s.dispose();
  });
  s.on(() => seen.push(2));
  assert.equal(s.spawn(stone, origin), null);
  assert.deepEqual(seen, [1]);
  other.dispose();
});

test('固定步与显示帧无关，四种提交频率的轨迹与命中帧一致，回调中不能重入', () => {
  function run(fps) {
    const s = world.createPhysicsScene();
    const id = s.spawn(stone, origin);
    const hits = [];
    s.impulse(id, force, 42);
    const point = { ...origin, x: 160, z: 19 };
    const host = {
      ...empty,
      actors: [{ part: 'head', from: point, to: point, radius: 6, target: 7 }],
      settle(...args) {
        hits.push([s.stats().tick, s.get(id), ...args]);
        s.advance(1, host);
      },
    };
    assert.throws(() => s.advance(-1, host));
    for (let i = 0; i < fps; i++) s.advance(1 / fps, host);
    assert.equal(s.stats().tick, 60);
    assert.equal(hits.length, 1);
    // 60 px range, sum of radii 9. Solve the distance condition on
    // tick boundaries independently, including the height above the head.
    const first = Array.from({ length: 60 }, (_, tick) => tick).find((tick) => {
      const t = tick / 60;
      return Math.hypot(60 - 180 * t, 19 - (3 + 108 * t - 180 * t * t)) <= 9;
    });
    assert.deepEqual(hits[0].slice(0, 4), [first, null, 42, 7]);
    s.dispose();
    return hits;
  }
  const at60 = run(60);
  for (const fps of [30, 90, 144]) assert.deepEqual(run(fps), at60);
});

test('相向的高速实体使用相对扫掠，撞击后双方只回收一次', () => {
  const s = world.createPhysicsScene();
  const a = s.spawn(stone, origin),
    b = s.spawn(stone, { ...origin, x: 180 });
  const events = [];
  s.on((e) => {
    if (e.kind === 'impact') events.push(e);
  });
  s.impulse(a, { ...force, x: 3200 }, 0);
  s.impulse(b, { ...force, x: -3200 }, 1);
  s.advance(dt, empty);
  assert.equal(s.size(), 0);
  assert.equal(events.length, 2);
  assert.ok(Math.abs(events[0].hit.normalSpeed - 6400) < 1e-9);
  assert.ok(Math.abs(events[0].hit.velocity.z) < 1e-9);
  assert.equal(events[0].hit.part, 'surface');
  s.advance(dt, empty);
  assert.equal(events.length, 2);
  s.dispose();
});

test('材质决定可燃、导电和湿润，水罐破裂熄火，冻结由当前冲击消耗，解冻与湿润分开', () => {
  const s = world.createPhysicsScene();
  const wood = s.spawn({ ...crate, durability: 24 }, origin);
  const water = s.spawn(jar, { x: 130, y: 150 });
  const rock = s.spawn(stone, { x: 143, y: 150 });
  const history = [];
  s.on((e) => history.push(e.effect ?? e.kind));
  assert.equal(s.expose(rock, 'fire', 0), false);
  assert.equal(s.expose(rock, 'shock', 0), false);
  assert.ok(s.expose(wood, 'fire', 0));
  assert.equal(s.expose(wood, 'fire', 0), false);
  const shot = s.trace({ x: 150, y: 142 }, { x: 118, y: 142 });
  const drive = { vx: -180, vy: 0, mass: 1, material: 'stone' };
  assert.equal(shot.ref, water);
  assert.ok(s.strike(shot, drive, 0));
  assert.equal(s.strike(shot, drive, 0), false);
  assert.deepEqual(history, ['ignite', 'destroyed', 'extinguish', 'wet']);
  assert.ok(s.expose(wood, 'ice', 0));
  assert.ok(s.expose(rock, 'ice', 0));
  assert.equal(s.impulse(rock, force, 0), false);
  const hit = s.trace({ x: 124, y: 141 }, { x: 95, y: 141 });
  assert.ok(s.strike(hit, drive, 0));
  assert.equal(s.get(wood).integrity, 8);
  assert.equal(s.get(wood).frozen, undefined);
  assert.equal(s.get(wood).wet, true);
  assert.ok(s.expose(wood, 'ice', 0));
  assert.ok(s.expose(wood, 'fire', 0));
  assert.equal(s.get(wood).wet, true);
  assert.ok(s.expose(wood, 'fire', 0));
  assert.equal(s.get(wood).wet, undefined);
  assert.equal(s.get(wood).burning, undefined);
  s.advance(3, empty);
  assert.equal(s.get(rock).frozen, undefined);
  assert.equal(s.impulse(rock, force, 0), true);
  s.dispose();
});

test('带电金属沿湿介质传播，同一波每目标至多一次，墙后、死亡和不符合条件的目标不生效', () => {
  const s = C.createBattlePhysics([
    { ...origin, kind: 'coil' },
    { x: 130, y: 150, kind: 'jar' },
    { x: 115, y: 167, kind: 'coil' },
  ]);
  const near = target(116),
    far = target(155),
    blocked = target(175),
    deny = target(113),
    dead = { ...near, dead: true };
  const actors = [near, far, blocked, deny, dead];
  const solid = (x) => x >= 135 && x <= 139;
  const applied = [];
  const tick = () =>
    s.advance(
      dt,
      actors,
      solid,
      (_, t) => t !== deny,
      fail,
      (a, t, e) => applied.push([a, t, e]),
    );
  tick();
  const hit = s.trace({ x: 70, y: 142 }, { x: 120, y: 142 });
  s.projectile(hit, { kind: 'arrow' }, { vx: 180, vy: 0 }, 5);
  tick();
  tick();
  assert.equal(s.read().filter((b) => b.charged).length, 0);
  assert.deepEqual(applied, [[5, near, { type: 'conduct', damage: 6, stun: 0.15 }]]);
  s.dispose();
});

test('冻结仅影响范围内且可达的湿物，元素控制尊重首领免疫', () => {
  const s = C.createBattlePhysics([
    { ...origin, kind: 'jar' },
    { x: 130, y: 150, kind: 'jar' },
    { x: 182, y: 150, kind: 'jar' },
  ]);
  const solid = (x) => x > 117 && x < 123;
  const actors = [target(104), { ...target(104), wolfKing: true }, target(124)];
  const hits = [];
  s.exposeArea(origin, 48, 'ice', 1, solid);
  s.advance(dt, actors, solid, any, fail, (_, t, e) => hits.push([t, e.stun]));
  assert.deepEqual(hits, [
    [actors[0], 0.6],
    [actors[1], 0],
  ]);
  assert.deepEqual(
    s.read().map((b) => !!b.frozen),
    [true, false, false],
  );
  s.dispose();
});

test('投射物依次比较墙、材料和角色，飞行高度同步命中判定', () => {
  const target = { kind: 'goblin', x: 148, y: 150 };
  const s = C.createProjectileSweep(() => 17);
  const from = { x: 100, y: 142 },
    to = { x: 200, y: 142 };
  s.index([target]);
  const trace = (t, solid = free) => s.trace(from, to, null, any, solid, undefined, t)?.kind;
  assert.equal(trace(0.38), 'actor');
  assert.equal(trace(0.34), 'prop');
  assert.equal(
    trace(0.28, (x) => x >= 125),
    'terrain',
  );
  assert.equal(trace(0.28), 'prop');
  assert.equal(D.airborneHeight({ launchT: D.LAUNCH_TIME / 2 }), 18);
  s.index([{ ...target, launchT: D.LAUNCH_TIME / 2 }]);
  assert.equal(trace(0.38), 'prop');
  assert.equal(trace(Infinity), undefined);
  s.clear();
});

test('连续冲锋按移动后真实速度破坏物件且不在重叠期间重复，夹墙零速度不破坏', () => {
  const s = C.createBattlePhysics([{ ...origin, kind: 'coil' }]);
  const prev = { x: 67, y: 150 },
    touch = { x: 69, y: 150 },
    next = { x: 71, y: 150 };
  assert.equal(s.charge(prev, prev, dt, 0, free), false);
  assert.equal(s.charge(prev, touch, dt, 0, free), false);
  assert.ok(s.charge(touch, next, dt, 0, free));
  const hp = s.read()[0].integrity;
  assert.ok(hp > 0 && hp < coil.durability);
  assert.equal(s.charge(next, { ...next, x: 74 }, dt, 0, free), false);
  assert.equal(s.read()[0].integrity, hp);
  s.dispose();
});

function duel({ props = [], action, ai = 'aggressive', distance = 85, weapon = 'hunting_bow', extra = {} }) {
  const hero = { type: 'hero', ai, weapon, team: 'A', at: [100, 150], skillSlots: ['fire', 'frost', 'dodge'] };
  if (action) hero.input = [[1, 0, 0, action]];
  const spec = {
    map: 'open',
    seed: 42,
    seconds: 3,
    props,
    units: [hero, { type: 'goblin', ai: 'dummy', team: 'B', at: [100 + distance, 150], ...extra }],
  };
  const { replay } = sim.run(spec, { replay: true });
  assert.deepEqual(replay.result, sim.run(spec).result);
  return replay;
}

test('原武器箭矢破坏木箱，火球产生四次燃烧，霜冻冻结水罐，导电经两处媒介只造成一次间接伤害', () => {
  const box = { x: 160, y: 150, kind: 'crate' };
  for (const action of ['attack', 'fire']) {
    const r = duel({ action, props: [box] });
    assert.equal(r.result.units[1].taken, 0);
    assert.equal(r.bodyEvents.at(-1).kind, 'destroyed');
    assert.ok(duel({ action }).result.units[1].taken > 0);
    if (action === 'fire') {
      const burns = r.bodyEvents.filter((e) => e.effect === 'burn');
      assert.deepEqual(
        burns.map((e) => e.tick - r.bodyEvents[0].tick),
        [30, 60, 90, 120],
      );
    }
  }
  const jar = { x: 139, y: 150, kind: 'jar' };
  assert.equal(duel({ action: 'frost', props: [jar] }).bodyEvents[0].effect, 'freeze');
  const coil = { x: 160, y: 150, kind: 'coil' };
  const r = duel({ action: 'attack', props: [coil, { ...jar, x: 173, y: 165 }] });
  assert.deepEqual(
    r.bodyEvents.filter((e) => e.effect === 'conduct').map((e) => e.body.appearance),
    ['coil', 'jar'],
  );
  assert.equal(r.result.units[1].taken, 6);
});

test('仿人 AI 对已看见的物体按延迟感知选择踢或投，超出射程或手边无物时回到原技能决策', () => {
  const props = [{ kind: 'stone', ...origin }];
  for (const [distance, action, available] of [
    [40, 'throw', true],
    [70, 'kick', true],
    [140, 'fire', true],
    [40, 'frost', false],
  ]) {
    const { events } = duel({ distance, ai: 'human', props: available ? props : [], weapon: 'apprentice_sword' });
    const e = events.find((e) => e.kind === 'decision');
    assert.equal(e.value.action, action);
    assert.equal(e.tick - e.value.observed, e.value.delay);
    assert.ok(e.value.delay >= 14);
    if (['throw', 'kick'].includes(action)) {
      assert.ok(events.find((f) => f.kind === action && f.tick === e.tick));
      assert.equal(events.find((f) => f.kind === 'physical').value.part, 'head');
    } else assert.ok(!events.some((e) => e.kind === 'throw' || e.kind === 'kick'));
  }
  const s = C.createBattlePhysics(props);
  const sample = s.observe(origin, free);
  assert.ok(Object.isFrozen(sample));
  // A solid world pixel is a half-open interval, not a zero-width plane.
  const wall = (x) => x >= 135 && x < 136;
  assert.equal(s.planProp(sample, target(160), wall), undefined);
  s.dispose();
});

test('高处静止释放也受重力，垂直落石能击中头部但没有水平击退', () => {
  const s = world.createPhysicsScene();
  const ref = s.spawn(stone, origin),
    still = { x: 0, y: 0, z: 0 };
  assert.equal(s.impulse(ref, still, 1), false);
  assert.equal(s.impulse(ref, still, 1, 82), true);
  const point = { ...origin, z: 19 };
  const hits = [];
  s.advance(1, {
    ...empty,
    actors: [{ from: point, to: point, target: 2, part: 'head', radius: 6 }],
    settle: (...args) => hits.push(args),
  });
  assert.equal(hits.length, 1);
  const [owner, target, hit, dmg, kb] = hits[0];
  assert.deepEqual([owner, target, dmg, kb], [1, 2, 14, 0]);
  // The drop is exactly 54 px. Compare with v² = 2 g h, allowing the
  // documented one-tick arc/chord error.
  assert.ok(Math.abs(hit.normalSpeed ** 2 / (2 * D.GRAVITY) - 54) <= (D.GRAVITY * dt ** 2) / 8);
  s.dispose();
});

test('同一弹道接触票据只能消费一次，过期票据不污染后续对象', () => {
  const s = world.createPhysicsScene(1);
  const id = s.spawn({ ...crate, durability: 20 }, origin);
  const hit = s.trace({ x: 80, y: 141 }, { x: 100, y: 141 });
  const shot = { vx: 180, vy: 0, mass: 1, material: 'stone' };
  assert.equal(s.strike({ ...hit }, shot, 1), false);
  assert.equal(s.strike(hit, shot, 1), true);
  assert.equal(s.strike(hit, shot, 1), false);
  assert.equal(s.get(id).integrity, 12);
  const stale = s.trace({ x: 80, y: 141 }, { x: 100, y: 141 });
  s.remove(id);
  const after = s.spawn(crate, origin);
  assert.equal(s.strike(stale, shot, 1), false);
  assert.equal(s.get(after).integrity, 8);
  s.dispose();
});

test('玩家疾风步复用受阻后的位移，普通闪避不攻击。不同来源触发相同的物体表面规则', () => {
  const props = [{ x: 144, y: 150, kind: 'crate' }];
  const run = (action) =>
    sim.run(
      {
        map: 'open',
        props,
        seed: 11,
        seconds: 1,
        units: [
          {
            type: 'hero',
            team: 'A',
            weapon: 'boxing_gloves',
            skillSlots: ['parry', 'gust', 'dodge'],
            at: [100, 150],
            input: [[1, 1, 0, action]],
          },
          { type: 'goblin', team: 'B', ai: 'dummy', at: [216, 150] },
        ],
      },
      { replay: true },
    ).replay;
  const dodge = run('dodge'),
    gust = run('gust');
  assert.ok(dodge.events.find((e) => e.kind === 'skill' && e.value === 'dodge'));
  assert.equal(dodge.frames.at(-1).props[0].integrity, 8);
  assert.equal(gust.bodyEvents.filter((e) => e.kind === 'destroyed').length, 1);
  const field = C.createBattlePhysics(props);
  assert.equal(field.dash(origin, origin, dt, {}, free), false);
  assert.equal(
    field.dash(origin, { x: 136, y: 150 }, dt, {}, (x) => x >= 138),
    false,
  );
  assert.equal(field.read()[0].integrity, 8);
  field.dispose();
});
