import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from './run-fixture.mjs';
import { createArena } from '../../scripts/simulation/arena.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { world, data as D, combat as C } from '../../scripts/simulation/rules.mjs';

const dt = world.STEP_SECONDS;
const free = () => false,
  any = () => true;
const empty = { actors: [], eligible: any, blocked: free, settle: assert.fail };
const start = { x: 100, y: 150 };
const { crate, coil, stone } = D.BODIES;
const point = (x) => ({ x, y: 141 });
const close = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b}`);
const force = { x: 240, y: 0, z: 0 };
const drive = (vx) => ({ vx, vy: 0, material: 'stone', mass: 1 });

test('地面冲量不抛起掩体。相对运动排除追不上的箭，接住同一帧迎面掠过的箭', () => {
  const s = world.createPhysicsScene();
  const box = s.spawn(crate, start);
  const stale = s.trace(point(75), point(118));
  assert.equal(s.impulse(box, { ...force, z: 1 }, 0), false);
  assert.equal(s.impulse(box, { ...force, x: NaN }, 0), false);
  assert.equal(s.impulse(box, { ...force, x: 0 }, 0), false);
  assert.ok(s.impulse(box, force, 0));
  s.advance(dt, empty);
  assert.equal(s.strike(stale, drive(220), 0), false);
  const moved = s.get(box);
  const dx = 60 * dt - (56 * dt * dt) / 2;
  close(moved.x, start.x + dx);
  close(moved.vx, 60 - 56 * dt);
  assert.equal(moved.flying, false);
  assert.equal(s.nearest(start, 20, free), undefined);
  assert.equal(s.trace(point(90), point(91.1)), undefined);
  // The shot ends outside the old circle. Only the incoming cover can
  // close the gap before the end of this tick.
  const hit = s.trace(point(110), point(109.2));
  assert.equal(hit.ref, box);
  close(hit.t, 1 / (0.8 + dx));
  close(hit.normal.x, -1);
  assert.ok(s.strike(hit, drive(-48), 0));
  assert.equal(s.strike(hit, drive(-48), 0), false);
  // Subtract cover's tick velocity before squaring. Static damage would be 1.
  const damage = Math.round(8 * ((48 + dx / dt) / 180) ** 2);
  assert.equal(damage, 3);
  assert.equal(s.get(box).integrity, 8 - damage);
  assert.equal(s.get(box).z, 9);
  s.dispose();
});

test('阻力按五个支撑点合成；草土交界、砂石、湿地、冰冻、撞墙和另一个掩体均复用相同组件', () => {
  const seam = (x) => (x < 8 ? 'sand' : 'stone');
  const s = world.createPhysicsScene(5, seam);
  const b = s.spawn(crate, { x: 125, y: 100 });
  s.impulse(b, force, 0);
  s.advance(dt, empty);
  const drag = (4 * 96 + 36) / 5;
  close(s.get(b).vx, 60 - drag * dt);
  s.advance(dt * 6, empty);
  assert.ok(s.get(b).x > 128);
  const velocity = s.get(b).vx;
  s.advance(dt, empty);
  close(s.get(b).vx, velocity - ((96 + 4 * 36) / 5) * dt);
  s.dispose();
  function run(tile, blocked = free, other = false) {
    const scene = world.createPhysicsScene(4, tile);
    const box = scene.spawn({ ...crate, appearance: 'coil' }, start);
    if (other) scene.spawn(coil, { x: 129, y: 150 });
    scene.impulse(box, force, 1);
    scene.advance(2, { ...empty, blocked });
    const state = scene.get(box);
    assert.equal(state.vx, 0);
    assert.equal(scene.stats().moving, 0);
    scene.dispose();
    return state.x;
  }
  close(
    run(() => 'sand'),
    100 + 60 ** 2 / (2 * 96),
  );
  close(
    run(() => 'stone'),
    100 + 60 ** 2 / (2 * 36),
  );
  close(
    run(
      () => 'stone',
      (x) => x >= 120,
    ),
    111,
    0.001,
  );
  close(
    run(() => 'stone', free, true),
    112,
  );
  const bank = world.createPhysicsScene(4, (x) => (x >= 8 ? 'water' : 'dirt'));
  const wood = bank.spawn(crate, start);
  bank.expose(wood, 'fire', 1);
  bank.impulse(wood, force, 1);
  bank.advance(dt * 26, empty);
  assert.equal(bank.get(wood).burning, undefined);
  assert.ok(bank.get(wood).wet && bank.get(wood).vx > 0);
  const before = bank.get(wood).x;
  bank.expose(wood, 'ice', 2);
  assert.equal(bank.get(wood).vx, 0);
  assert.equal(bank.impulse(wood, force, 2), false);
  bank.advance(4, empty);
  assert.equal(bank.get(wood).x, before);
  assert.equal(bank.get(wood).frozen, undefined);
  assert.equal(bank.get(wood).integrity, 8);
  bank.dispose();
});

test('相对扫掠包含滑动木箱的高度与位移。碰撞发生后停止本次飞行，下一步才应用新的冲量', () => {
  const trial = (vx) => {
    const scene = world.createPhysicsScene(4);
    const wall = scene.spawn({ ...crate, durability: 30 }, { x: 114, y: 150 });
    const incoming = scene.spawn({ ...stone, gravity: 0 }, { ...start, z: 9 });
    const hits = [];
    scene.on((e) => {
      if (e.kind === 'impact') hits.push(e.hit);
    });
    if (vx) scene.impulse(wall, { ...force, x: vx * crate.mass }, 2);
    scene.impulse(incoming, { x: 180, y: 0, z: 0 }, 1);
    scene.advance(dt, empty);
    assert.equal(hits.length, 1);
    assert.equal(scene.get(incoming), null);
    const x = scene.get(wall).x;
    if (vx) close(x, 114 + Math.sign(vx) * (Math.abs(vx) * dt - (56 * dt * dt) / 2));
    else close(x, 114);
    scene.advance(dt, empty);
    assert.equal(hits.length, 1);
    const speed = hits[0].normalSpeed;
    assert.equal(scene.get(wall).integrity, 30 - Math.round(8 * (speed / 180) ** 2));
    scene.dispose();
    return speed;
  };
  close(trial(0), 180);
  close(trial(30), 180 - 30 + (56 * dt) / 2);
  close(trial(-30), 180 + 30 - (56 * dt) / 2);
});

test('击中部位取决于当前体型、面向、腾空和真实高度。一次穿过多段最多一次结算', () => {
  const launch = (kind, dir, d = 60, launchT = 0) => {
    const scene = C.createBattlePhysics();
    const hits = [];
    const target = { kind, dir, launchT, dead: false, x: d, y: 0 };
    scene.launch('stone', { x: 0, y: 0 }, { target, facing: [1, 0] }, 0, 0);
    scene.advance(1, [target], free, any, (_, t, hit, damage) => hits.push([hit.part, damage]));
    scene.dispose();
    assert.ok(hits.length <= 1);
    return hits[0];
  };
  assert.deepEqual(launch('goblin', 'left'), ['head', 12]);
  assert.equal(launch('slime', 'left')[0], 'body');
  assert.equal(launch('marsh_crab', 'left'), undefined);
  assert.equal(launch('forest_wolf', 'left', 20)[0], 'head');
  assert.equal(launch('forest_wolf', 'right', 20)[0], 'body');
  assert.equal(launch('reed_serpent', 'left', 80)[0], 'head');
  assert.equal(launch('reed_serpent', 'right', 80)[0], 'body');
  assert.equal(launch('cave_bat', 'left')[0], 'head');
  assert.equal(launch('cave_bat', 'left', 60, D.LAUNCH_TIME / 2), undefined);
  const bat = D.hitProfile({ kind: 'cave_bat' });
  assert.equal(bat.length, 4);
  assert.ok(Object.isFrozen(bat) && bat.every(Object.isFrozen));
  assert.ok(
    D.hitProfile({ kind: 'forest_wolf', wolfKing: true })[0].radius >
      D.hitProfile({ kind: 'forest_wolf' })[0].radius,
  );
  assert.equal(D.hitProfile({ kind: 'slime', fieldBoss: 'slime_king' })[0].radius, 15);
});

test('目标退出、同帧死亡、换场和槽位重用后不结算旧碰撞，不保留滑动或旧遮挡票据', () => {
  const a = { x: 60, y: 0, dead: false, kind: 'goblin' };
  const p = { x: 0, y: 0 };
  const battle = C.createBattlePhysics();
  battle.track([a], true);
  battle.launch('stone', p, { target: a, facing: [1, 0] }, 1, 1);
  battle.advance(1, [], free, any, assert.fail);
  battle.dispose();
  const same = C.createBattlePhysics();
  for (const id of [1, 2]) same.launch('stone', p, { target: a, facing: [1, 0] }, id, id);
  let hits = 0;
  same.advance(1, [a], free, any, () => {
    a.dead = true;
    hits++;
  });
  assert.equal(hits, 1);
  same.dispose();
  const scene = world.createPhysicsScene(1);
  const b = scene.spawn(crate, start);
  scene.impulse(b, force, 1);
  scene.advance(dt, empty);
  const ticket = scene.trace(point(60), point(120));
  scene.remove(b);
  const next = scene.spawn(crate, start);
  assert.equal(scene.strike(ticket, drive(120), 1), false);
  assert.equal(scene.impulse(b, force, 1), false);
  scene.advance(1, empty);
  assert.equal(scene.get(next).x, start.x);
  assert.equal(scene.stats().moving, 0);
  scene.dispose();
});

function field(t, spawn) {
  const runs = setup(t, { spawn });
  const g = runs.current().game;
  const terrain = world.createWorldQuery();
  assert.equal(terrain.tileKindAt(193, 165), 'grass');
  assert.equal(terrain.tileKindAt(194, 165), 'dirt');
  g.world.tileKindAt = terrain.tileKindAt;
  g.world.moveWithCollision = createArena('world', terrain).move;
  g.world.isSolidAt = terrain.isSolidAt;
  g.mode = 'play';
  g.resetScene();
  g.motion.relocate(spawn);
  g.motion.face('right');
  return { g, runs };
}

test('正式东农田草土交界与无渲染地图逐帧对照，读档重建不会让正在滑动的箱子继续移动', (t) => {
  const spawn = { x: 3040, y: 2640 };
  const { g, runs } = field(t, spawn);
  const old = g.physics,
    events = [];
  old.on((e) => events.push(e));
  const spec = {
    map: 'world',
    seed: 10,
    seconds: 1,
    units: [
      { type: 'hero', team: 'A', at: [spawn.x, spawn.y], input: [[1, 0, 0, 'kick']] },
      { type: 'goblin', team: 'B', at: [3124, 2640], ai: 'dummy' },
    ],
  };
  const sim = createSimulator();
  const { replay } = sim.run(spec, { replay: true });
  assert.deepEqual(replay.bodyEvents, sim.run(spec, { replay: true }).replay.bodyEvents);
  assert.ok(g.useProp('kick'));
  let mid;
  for (let i = 1; i <= 60; i++) {
    g.tickPlayerTimers(dt);
    g.updateCombat(dt);
    g.updateProjectiles(dt);
    assert.deepEqual(g.sceneSnapshot().props, replay.frames[i].props);
    if (i === 23) mid = JSON.parse(JSON.stringify(g.collectSave(0)));
  }
  assert.deepEqual(
    events,
    replay.bodyEvents.map(({ frame, ...event }) => event),
  );
  assert.deepEqual(
    events.map(({ kind }) => kind),
    ['impulse', 'impact', 'reaction', 'impulse', 'rest'],
  );
  assert.equal(events.at(-1).body.integrity, 6);
  assert.ok(events.at(-1).body.x > 3100);
  assert.ok(replay.frames[23].props.find((b) => b.appearance === 'crate').x > 3100);
  g.applySave(mid);
  const restored = runs.current().game;
  assert.equal(old.stats().live, 0);
  assert.notEqual(old, restored.physics);
  restored.updateProjectiles(dt);
  assert.equal(restored.physics.read().find((b) => b.appearance === 'crate').x, 3100);
  assert.equal(restored.physics.read().find((b) => b.appearance === 'crate').integrity, 8);
});

test('同速冲锋贴到掩体时相对速度为零，反向滑动则按照迎面速度结算', () => {
  function run(dir) {
    const s = world.createPhysicsScene(1);
    const box = s.spawn({ ...crate, durability: 40 }, start);
    s.impulse(box, { ...force, x: dir * 240 }, 1);
    const changed = s.rush(
      { x: 86, y: 150 },
      { x: 87, y: 150 },
      dt,
      { mass: 1, radius: 5, material: 'stone' },
      2,
      free,
    );
    const loss = 40 - s.get(box).integrity;
    s.dispose();
    return { changed, loss };
  }
  assert.deepEqual(run(1), { changed: false, loss: 0 });
  assert.deepEqual(run(-1), { changed: true, loss: Math.round(8 * (120 / 180) ** 2) });
});

test('同屏 512 个移动掩体跨格相向接触，无穿透，30/60/144Hz 和批量推进的停止步、位置完全一致', () => {
  function simulate(rate) {
    const s = world.createPhysicsScene(512);
    const rests = [];
    s.on(({ tick, kind, body }) => {
      if (kind === 'rest') rests.push([tick, body.id, body.x, body.y]);
    });
    for (let n = 0; n < 256; n++) {
      const x = 16 + (n % 16) * 64,
        y = 20 + Math.floor(n / 16) * 21;
      for (const dir of [1, -1]) {
        const ref = s.spawn(crate, { x: dir === 1 ? x : x + 36, y });
        s.impulse(ref, { ...force, x: dir * 240 }, 0);
      }
    }
    for (let i = 0; i < rate; i++) s.advance(1 / rate, empty);
    const boxes = s.read();
    assert.equal(s.stats().moving, 0);
    assert.equal(boxes.length, 512);
    assert.equal(new Set(rests.map((r) => r[1])).size, 512);
    assert.equal(rests.length, 512);
    for (let i = 0; i < boxes.length; i += 2) {
      close(boxes[i + 1].x - boxes[i].x, 18);
      assert.equal(boxes[i + 1].y, boxes[i].y);
    }
    s.dispose();
    return rests;
  }
  const expected = simulate(60);
  for (const hz of [30, 144, 1]) assert.deepEqual(simulate(hz), expected);
});

test('组件组合拒绝无效滑动，冻结、溅水与退场事件可同步销毁场景', () => {
  const s = world.createPhysicsScene(1, () => 'water');
  for (const slide of [true, 0, 1.1, -1, NaN]) {
    assert.throws(() => s.spawn({ ...crate, slide }, start), RangeError);
  }
  assert.throws(() => s.spawn({ ...stone, slide: 1 }, start), RangeError);
  assert.throws(() => s.spawn(crate, { ...start, z: 10 }), RangeError);
  const b = s.spawn(crate, start);
  const events = [];
  s.on((e) => {
    events.push(e.effect || e.kind);
    if (e.effect === 'wet') s.dispose();
  });
  assert.ok(s.impulse(b, { ...force, x: 0.1 }, 1));
  s.advance(dt, empty);
  assert.deepEqual(events, ['impulse', 'wet']);
  assert.equal(s.stats().live, 0);
  assert.equal(s.impulse(b, force, 1), false);
});

test('弓手和目标不动，第一箭擦开木箱后第二箭穿过原射线，游戏与竞技场逐步一致', (t) => {
  const spawn = { x: 3064, y: 2646 };
  const { g } = field(t, spawn);
  g.debugGiveWeapon('hunting_bow');
  const target = g.debugSpawnMonster('goblin', 80, 0, 40);
  const input = [1, 72];
  const spec = {
    map: 'world',
    seed: 99173,
    seconds: 2,
    units: [
      {
        type: 'hero',
        team: 'A',
        level: 1,
        at: [spawn.x, spawn.y],
        weapon: 'hunting_bow',
        input: input.map((tick) => [tick, 0, 0, 'attack']),
      },
      { type: 'goblin', team: 'B', at: [target.x, target.y], ai: 'dummy' },
    ],
  };
  const sim = createSimulator();
  const { replay } = sim.run(spec, { replay: true });
  const hits = [];
  let i;
  g.onDamage((e) => hits.push([i, e.applied]));
  for (i = 1; i <= 120; i++) {
    g.tickPlayerTimers(dt);
    g.updateAutoLock(dt);
    g.updateCombat(dt);
    if (input.includes(i)) g.pressAttack();
    g.updateProjectiles(dt);
    assert.deepEqual(g.sceneSnapshot().props, replay.frames[i].props, 'prop tick ' + i);
    if (i === 71) {
      assert.equal(target.hp, 40);
      const b = g.physics.read().find((b) => b.appearance === 'crate');
      assert.ok(b.y < 2637 && b.x > 3100 && b.integrity > 0 && b.integrity < 8);
      assert.deepEqual(g.progression.training.pending(), [0, 0, 0]);
    }
  }
  assert.equal(hits.length, 1);
  assert.ok(hits[0][0] > 72);
  assert.ok(target.hp < 40);
  const damage = (r) => r.events.filter((e) => ['hit', 'crit'].includes(e.kind)).map((e) => [e.tick, e.value]);
  assert.deepEqual(damage(replay), hits);
  assert.equal(damage(sim.run({ ...spec, props: [] }, { replay: true }).replay).length, 2);
});
