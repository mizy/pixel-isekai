import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './run-fixture.mjs';
import { load } from './load.mjs';
import { createArena } from '../../scripts/simulation/arena.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { combat as C, world, data } from '../../scripts/simulation/rules.mjs';
import { decode } from '../../tools/replay/decoder.mjs';

const sim = createSimulator();
const terrain = world.createWorldQuery();
const hz = data.SIMULATION_HZ,
  dt = 1 / hz;
const x = 3148,
  y = 2504;
const free = () => false,
  any = () => true;
const right = { target: null, facing: [1, 0] };
const rock = { x: 0, y: 0, z: 3, vx: 180, vy: 0, vz: 108, mass: 1, radius: 3, material: 'stone' };
const close = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b);
function strike(body, point, motion = 0, solid = free) {
  for (let i = 0; i < hz; i++) {
    const at = (step) => ({ ...point, x: point.x + motion * step * dt });
    const sphere = { from: at(i), to: at(i + 1), radius: 6 };
    const next = world.advanceBallistic(body, [sphere], solid, dt);
    if (next.kind !== 'flight') return next;
    body = next.body;
  }
  assert.fail('Flight did not resolve');
}
test('相同重力下按实际接触速度、材质、入射角和命中部位结算，有相对运动时按双方速度差', () => {
  const point = { x: 60, y: 0, z: 19 };
  const contact = (body = rock, p = point, speed = 0) => {
    const r = strike(body, p, speed);
    assert.equal(r.kind, 'impact');
    return { ...r.contact, part: 'head' };
  };
  const base = contact(),
    fast = contact({ ...rock, vx: 240 });
  const get = world.physicalImpact;
  assert.equal(world.ballisticAt(rock, 0.25).vz, world.ballisticAt({ ...rock, vx: 240 }, 0.25).vz);
  close(base.velocity.x, 180);
  close(fast.velocity.x, 240);
  assert.equal(get(base).damage, 12);
  assert.ok(get(fast).damage > get(base).damage && get(fast).kb > get(base).kb);
  const approaching = contact(rock, point, -60);
  close(approaching.normalSpeed, fast.normalSpeed);
  close(get(approaching).kb, get(fast).kb);
  assert.equal(get(approaching).damage, get(fast).damage);
  assert.ok(get(contact(rock, { ...point, y: 7 })).damage < get(base).damage);
  assert.ok(get({ ...base, part: 'body' }).damage < get(base).damage);
  assert.ok(get({ ...base, material: 'wood' }).damage < get(base).damage);
  assert.ok(get({ ...base, mass: 1.5 }).damage > get(base).damage);
  assert.equal(get({ ...base, mass: 100 }).damage, 32);
  assert.equal(strike({ ...rock, vx: 90 }, point).kind, 'ground');
  assert.equal(strike(rock, point, 0, (cx) => cx >= 52).kind, 'wall');
  assert.equal(strike(rock, { ...point, y: 10 }).kind, 'ground');
});

test('朝向判定与击退来自入射面，施力者绕到背后不改变护甲、伤害或推力', () => {
  const t = { x: 60, y: 0, z: 19, hp: 40, kind: 'shell_beetle', castT: 0.4, targetX: 0, targetY: 0 };
  const physical = { ...strike(rock, t).contact, part: 'head' };
  const { damage, kb } = world.physicalImpact(physical);
  const hit = (ownerX) => C.resolveMonsterHit(t, { x: ownerX, y: 0 }, 'physical', damage, { physical, kb });
  const front = hit(0);
  assert.deepEqual(front, hit(88));
  assert.equal(front.amount, 6);
  assert.equal(front.impact.guarded, true);
  t.targetX = 90;
  const back = hit(88);
  assert.equal(back.amount, 12);
  close(front.impact.displacement.dx * 2, back.impact.displacement.dx);
  assert.ok(back.impact.displacement.dx > 0);
});

function scenario(action, extra = {}) {
  return {
    map: 'world',
    seconds: 1,
    seed: 10,
    units: [
      { type: 'hero', team: 'A', at: [x, y], skillSlots: ['stone', 'parry', 'dodge'], input: [[1, 0, 0, action]] },
      { type: 'goblin', team: 'B', ai: 'dummy', at: [x + 60, y] },
    ],
    ...extra,
  };
}
function game(t, runs = setup(t, { spawn: { x, y } })) {
  const g = runs.current().game;
  g.mode = 'play';
  g.world.moveWithCollision = createArena('world', terrain).move;
  g.world.isSolidAt = terrain.isSolidAt;
  g.resetScene();
  g.motion.relocate({ x, y });
  g.motion.face('right');
  assert.ok(g.progression.study('luna',['stone'],()=>true));
  const index = g.buildInventory().skills.findIndex((s) => s.id === 'stone');
  assert.ok(g.assignSkillSlot(index, 0));
  return g;
}

test('正式会话与无渲染仿真逐步对照，施法、踢石、投掷都击中同一头部且仅结算一次', (t) => {
  const runs = [];
  for (const action of ['stone', 'kick', 'throw']) {
    const g = game(t),
      enemy = g.debugSpawnMonster('goblin', 60, 0, 40),
      hits = [];
    const mp = g.player.mp;
    let tick = 0;
    const off = g.onDamage((e) => {
      hits.push({ tick, damage: e.dmg, physical: e.physical });
      assert.equal(e.source, 'physical');
      assert.ok(Object.isFrozen(e.physical.normal));
      assert.equal(g.sceneSnapshot().props?.some((s) => s.flying) ?? false, false);
      g.updateProjectiles(dt);
    });
    const { replay } = sim.run(scenario(action), { replay: true });
    const frames = decode(JSON.parse(JSON.stringify(replay)));
    for (tick = 1; tick <= hz; tick++) {
      g.tickPlayerTimers(dt);
      g.updateCombat(dt);
      if (tick === 1) {
        if (action === 'stone') assert.equal(g.tryActiveSkill('stone', 0), 'accepted');
        else {
          assert.ok(g.useProp(action));
          assert.equal(g.useProp('kick'), false);
        }
        assert.equal(g.player.mp, mp - (action === 'stone' ? 3 : 0));
      }
      g.updateProjectiles(dt);
      assert.deepEqual(g.sceneSnapshot().props, replay.frames[tick].props);
      const actor = frames.seek(tick)[1];
      close(enemy.x, actor.x);
      close(enemy.y, actor.y);
    }
    off();
    const event = replay.events.filter((e) => e.kind === 'physical');
    assert.equal(event.length, 1);
    const damage = action === 'throw' ? world.physicalImpact(event[0].value).damage : 12;
    if (action === 'throw') assert.ok(damage > 12);
    assert.deepEqual(hits, [{ tick: event[0].tick, damage, physical: event[0].value }]);
    assert.equal(replay.result.units[1].taken, damage);
    assert.equal(hits[0].physical.part, 'head');
    assert.equal(enemy.hp, 40 - damage);
    assert.ok(enemy.x > x + 66);
    runs.push([enemy.x, enemy.hp, hits[0].physical]);
  }
  assert.deepEqual(runs[0], runs[1]);
});

test('施法打空、落地、再次踢出。没有碰撞就没有命中事件或伤害，旧石不携带上次施力者', () => {
  const field = C.createBattlePhysics(),
    start = { x: 100, y: 100 },
    events = [];
  const step = (targets = []) => field.advance(dt, targets, free, any, (...args) => events.push(args));
  field.launch('stone', start, right, 'first', 0);
  const id = field.read()[0].id;
  for (let i = 0; i < 60; i++) step();
  const resting = field.read()[0];
  assert.equal(resting.id, id);
  assert.equal(resting.flying, false);
  close(resting.x, 208);
  close(resting.z, 3);
  assert.equal(events.length, 0);
  assert.equal(field.canUse(start, free), false);
  assert.equal(
    field.use('kick', { x: 198, y: 100 }, right, (cx) => cx >= 201 && cx <= 204, 'other'),
    false,
  );
  assert.ok(field.use('kick', resting, right, free, 'other'));
  assert.equal(field.read()[0].id, id);
  const target = { x: 268, y: 100, dead: false, kind: 'goblin' };
  for (let i = 0; i < 60; i++) step([{ ...target, dead: true }, target, { ...target }]);
  assert.equal(events.length, 1);
  const [[owner, hit, contact, damage]] = events;
  assert.equal(owner, 'other');
  assert.equal(hit, target);
  assert.equal(contact.part, 'head');
  assert.equal(damage, 12);
  assert.deepEqual(field.read(), []);
});

test('落石到期消失，墙体拦截，切换场景和取消前摇清理旧命令', (t) => {
  const field = C.createBattlePhysics();
  field.launch('stone', rock, right, 0, 0);
  const fail = () => assert.fail('unreachable');
  for (let i = 0; i < hz * 25; i++) field.advance(dt, [], free, any, fail);
  assert.deepEqual(field.read(), []);
  const g = game(t),
    m = g.debugSpawnMonster('goblin', 60, 0, 40);
  assert.equal(g.tryActiveSkill('stone', 0), 'accepted');
  assert.ok(g.casting.cancel(g.pendingSkill));
  for (let i = 0; i < 150; i++) {
    g.tickPlayerTimers(dt);
    g.updateCombat(dt);
  }
  assert.equal(g.physics.read().length, 5);
  assert.equal(g.tryActiveSkill('stone', 0), 'accepted');
  g.updateCombat(0.25);
  const old = g.physics,
    kick = g.useProp;
  assert.ok(old.read().some((v) => v.flying));
  g.resetScene();
  assert.equal(g.useProp('kick'), false); // Previous action is recovering.
  for (let i = 0; i < 18; i++) g.tickPlayerTimers(dt);
  assert.equal(kick('kick'), false);
  assert.deepEqual(old.read(), []);
  assert.ok(g.useProp('kick'));
  g.world.isSolidAt = (cx) => cx >= x + 26;
  for (let i = 0; i < 60; i++) g.updateProjectiles(dt);
  assert.equal(m.hp, 40);
  assert.equal(g.physics.read().length, 4);
});

test('脚本只接收合法落点和输入，未装槽不发射，回放不得含有无效高度', () => {
  assert.throws(() => sim.run(scenario('kick', { props: [{ kind: 'stone', x: NaN, y: 0 }] })), /physical bodies/);
  assert.throws(
    () => sim.run(scenario('kick', { map: 'pillars', props: [{ kind: 'stone', x: 190, y: 150 }] })),
    /physical bodies|spawn/,
  );
  assert.throws(() => sim.run(scenario('unknown')), /movement input/);
  const spec = scenario('stone');
  spec.units[0].skillSlots = [];
  const { replay } = sim.run(spec, { replay: true });
  assert.equal(replay.result.units[1].taken, 0);
  assert.ok(replay.events.some((e) => e.kind === 'rejected'));
  assert.ok(!replay.frames.some((f) => f.props.some((s) => s.flying)));
  const changed = structuredClone(replay);
  changed.frames[0].props[0].z = NaN;
  assert.throws(() => decode(changed));
});

test('旧档不含飞石字段时以零级恢复，技能与冷却保留，飞行中实体不跨档', async (t) => {
  const { normalizeSave } = await load('saves');
  const runs = setup(t, { spawn: { x, y } });
  const g = game(t, runs);
  const save = JSON.parse(JSON.stringify(g.collectSave(0)));
  delete save.skills.stone;
  const old = normalizeSave(save, 0);
  assert.equal(old.skills.stone, 0);
  assert.deepEqual(old.skillSlots, save.skillSlots);
  assert.equal(g.tryActiveSkill('stone', 0), 'accepted');
  g.updateCombat(0.25);
  assert.ok(g.physics.read().some((s) => s.flying));
  const next = JSON.parse(JSON.stringify(g.collectSave(0)));
  const cd = g.player.skillCd.stone;
  g.applySave(next);
  const restored = runs.current().game;
  assert.notEqual(restored, g);
  assert.equal(restored.skillSlots[0], 'stone');
  assert.equal(restored.player.skillCd.stone, cd);
  assert.ok(!restored.physics.read().some((s) => s.flying));
});

test('同一步双石各结算一次，第一次的击退不能变成第二块石头的相对速度', () => {
  const target = { x: 60, y: 0, kind: 'goblin', dead: false };
  const field = C.createBattlePhysics([{ kind: 'stone', x: 0, y: 0 }]);
  assert.ok(field.use('kick', rock, right, free, 1));
  assert.ok(field.launch('stone', rock, right, 2, 2));
  const hits = [];
  for (let i = 0; i < hz; i++) {
    field.track([target]);
    field.advance(dt, [target], free, any, (id, t, contact, damage, kb) => {
      hits.push({ id, contact, damage, kb });
      t.x += kb;
    });
  }
  assert.equal(hits.length, 2);
  assert.deepEqual(hits[0], { ...hits[1], id: 1 });
  assert.equal(hits[1].id, 2);
  assert.equal(hits[1].damage, 12);
  assert.deepEqual(field.read(), []);
});

test('没有正向撞击不结算，包括同速贴靠和分离的接触面', () => {
  const t = { radius: 6, from: { x: 9, y: 0, z: 3 }, to: { x: 12, y: 0, z: 3 + 108 * dt } };
  for (const speed of [180, 240]) {
    const step = world.advanceBallistic(rock, [{ ...t, to: { ...t.to, x: 9 + speed * dt } }], free, dt);
    assert.equal(step.kind, 'flight');
  }
  assert.deepEqual(world.physicalImpact({ ...rock, normalSpeed: -20, part: 'head' }), { damage: 0, kb: 0 });
});

test('已满时拒绝预留且不花费资源，取消释放名额，销毁后拒绝旧命令', (t) => {
  const pending = C.createBattlePhysics(Array(15).fill({ kind: 'stone', x: 0, y: 0 }), 16);
  let active = true;
  assert.ok(pending.reserve(1, () => active));
  assert.equal(pending.reserve(2, any), false);
  assert.equal(pending.launch('stone', rock, right, 2, 2), false);
  active = false;
  assert.ok(pending.reserve(2, any));
  assert.ok(pending.launch('stone', rock, right, 2, 2));
  assert.equal(pending.read().length, 16);
  pending.dispose();
  assert.equal(pending.use('kick', rock, right, free, 1), false);
  assert.equal(pending.reserve(2, any), false);
  assert.equal(pending.launch('stone', rock, right, 2, 2), false);
  const g = game(t),
    mp = g.player.mp;
  for (let i = 0; i < 27; i++) assert.ok(g.physics.launch('stone', rock, right, { owner: 1 }, 1));
  assert.notEqual(g.tryActiveSkill('stone', 0), 'accepted');
  assert.equal(g.player.mp, mp);
  assert.equal(g.player.skillCd.stone, 0);
  assert.equal(g.pendingSkill, null);
});

test('薇拉和主角的踢石、投掷采用相同接触、伤害和位移规则', () => {
  for (const action of ['kick', 'throw']) {
    function outcome(type) {
      const spec = scenario(action);
      spec.units[0].type = type;
      const { replay } = sim.run(spec, { replay: true });
      const contacts = replay.events.filter(e => e.kind === 'physical');
      assert.equal(contacts.length, 1);
      const target = decode(replay).seek(hz - 1)[1];
      assert.ok(target.x > x + 60);
      return [contacts[0].value, replay.result.units[1].taken, target.x, target.y];
    }
    assert.deepEqual(outcome('npc:vera'), outcome('hero'));
  }
});
