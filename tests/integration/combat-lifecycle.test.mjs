import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
import { setup } from './run-fixture.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { decode, sampler } from '../../tools/replay/decoder.mjs';

const { exitTrack } = (await runnerImport(resolve('tools/replay/departures.mjs'), { configFile: false })).module;
const { createMonsterRoster, spawnMonster, monsterTurn, eraserTurn } = await load('characters');
const { createCpuArena } = await load('memory');
const { stepBoss, stepCharge } = await load('combat');
const { creaturePose, departure, sampleDeparture } = await load('animation');
const { simulationCreature, ELITE_STRIKE } = await load('data');
const atlas = JSON.parse(readFileSync('src/assets/atlases/creatures.json'));
const skin = (kind) => ({ kind, rig: atlas[kind].rig });
const dt = 1 / 60;
const rng = { behavior: () => 0.5, effects: () => 0.5 };
const world = {
  moveWithCollision(p, x, y) {
    p.x += x;
    p.y += y;
  },
};
const sim = createSimulator();
function duel(id, input, ai = 'dummy', seconds = 3) {
  const units = [
    { type: 'hero', team: 'A', ai, at: [218, 150], ...(input && { input }) },
    { type: simulationCreature(id), team: 'B', at: [236, 150] },
  ];
  const { replay } = sim.run({ seed: 13, map: 'open', seconds, units }, { replay: true });
  return JSON.parse(JSON.stringify(replay));
}

function charge(stop) {
  const r = createMonsterRoster(createCpuArena(8192), 3);
  const m = r.attach(spawnMonster(rng, 'goblin_king', 200, 150, 'boss'));
  const a = r.actions(m),
    boss = a.bossActions(),
    p = { x: 240, y: 150 };
  boss.activate();
  boss.act(
    {
      kind: 'windup',
      delta: { dx: 60, dy: 0 },
      move: { bossMove: 'charge', bossTelegraph: 0.01, bossActT: 3, bossChargeX: 190, bossChargeY: 0 },
    },
    dt,
    world,
  );
  boss.startCharge(0.42);
  boss.finishMove();
  boss.charge({ x: 203, y: 150, bossChargeT: 0.4 }, false);
  stop(r, a, boss);
  const hits = [];
  for (let k = 1; k <= 90; k++) {
    r.advanceTimers(m, dt, 'dungeon');
    if (r.consumeStun(m, dt)) continue;
    if (stepBoss(m, p, 0, dt, false).kind !== 'charge') break;
    const c = stepCharge(m, p, 600, 300, dt);
    boss.charge(c.position, c.damage !== null);
    if (c.damage) hits.push(c.damage);
  }
  return { x: m.x, hits, t: m.bossChargeT, move: m.bossMove };
}

test('冲锋中断后不续撞，正常释放和转阶段都保留同一笔实际冲击', () => {
  const live = charge(() => {});
  assert.deepEqual(live.hits, [14]);
  assert.ok(live.x > 280);
  assert.deepEqual(
    charge((r, a, b) => b.resetPhase(1)),
    live,
  );
  for (const stop of [
    (r, a) => a.rewrite(0.9, true),
    (r, a) => a.rewrite(0, true),
    (r, a) => a.finishHit(null, 0.9, null),
    (r, a, b) => {
      r.revokeActions();
      assert.equal(b.startCharge(0.42), false);
    },
  ])
    assert.deepEqual(charge(stop), { x: 203, hits: [], t: 0, move: null });
});

test('收回场景动作后留驻者没有旧锁点，重入后新锁才能释放', () => {
  const r = createMonsterRoster(createCpuArena(8192), 3);
  const m = r.attach(spawnMonster(rng, 'forest_wolf', 200, 150, 'normal'));
  const old = r.actions(m),
    player = { x: 220, y: 150, invulnT: 0 };
  const turn = (p) => monsterTurn(m, p, dt, rng, () => false);
  old.worldTurn(turn(player), world);
  assert.ok(m.castT > 0);
  const before = m.hp;
  r.revokeActions();
  assert.equal(old.rewrite(0.4, true), false);
  assert.deepEqual([m.castT, m.attackT, m.targetX, m.targetY, m.hp], [0, 0, m.x, m.y, before]);
  const fresh = r.actions(m);
  for (let i = 0; i < 90; i++) {
    const next = turn(null);
    assert.ok(!next.hit);
    fresh.worldTurn(next, world);
  }
  fresh.worldTurn(turn(player), world);
  assert.ok(m.castT > 0);
});

test('真实精英前摇被打断才触发退招，免控或普通受击不能凭空生成', () => {
  for (const [kind, name, id] of [
    ['forest_wolf', '裂爪灰狼', 'rift_claw_wolf'],
    ['goblin', '山贼头目', 'bandit_leader'],
    ['goblin', '残线守卫', 'valley_guard'],
  ]) {
    const roster = createMonsterRoster(createCpuArena(4096), 1);
    const m = roster.attach(spawnMonster(rng, kind, 200, 150, 'normal', { name, elite: true }));
    const actions = roster.actions(m),
      pose = () => creaturePose(atlas[id].rig, m, 0);
    actions.worldTurn(
      { state: { attackCd: 0, idleT: 0, eliteWindup: ELITE_STRIKE.windup }, hit: false, step: null },
      world,
    );
    actions.receiveHit({ hurtT: 0.24, flashT: 0.16, crit: false });
    assert.equal(pose().clip, 'elite_windup');
    actions.rewrite(0.8, true);
    assert.equal(pose().clip, 'elite_interrupted');
    assert.equal(pose().frame, 0);
    assert.equal(m.eliteWindup, 0);
    roster.advanceTimers(m, 0.12, 'world');
    roster.consumeStun(m, 0.12);
    assert.ok(pose().frame > 0);
    roster.consumeStun(m, 1);
    actions.rewrite(0.8, true);
    assert.notEqual(pose().clip, 'elite_interrupted');
    assert.equal(m.eliteCancelAge, undefined);
  }
});

test('每个收招取自真实战斗步骤，倒拖、跨过释放或冷却入场不制造收招', () => {
  const cases = {
    spore_mushroom: 'spore_deflate',
    thorn_vine: 'vine_recoil',
    lantern_wisp: 'empty_lamp_sway',
    paper_crane: 'glide_turn',
    joint_puppet: 'untwist',
    ruin_acolyte: 'cluster_return',
    brush_imp: 'brush_return',
    thread_soldier: 'shield_return',
    chroma_leech: 'detach_suction',
    broken_mask: 'reassemble',
    ink_moth: 'glide_fold',
    hourglass: 'flip_settle',
    forest_wolf: 'landing_slide',
    wolf_king: 'long_pant',
    slime: 'land_spread',
    bandit_leader: 'scarf_settle',
    forest_giant_goblin: 'mallet_recover',
    valley_guard: 'guard_return',
    slime_king: 'land_spread',
    moon_water_demon: 'ebb_recoil',
    stone_guardian: 'recovery',
  };
  for (const [id, expected] of Object.entries(cases)) {
    const data = duel(id),
      reader = decode(data);
    const pose = (m) => creaturePose(atlas[id].rig, m, 0);
    const at = (t) => pose(reader.seek(t)[1]);
    let start;
    for (let i = 1; i <= data.result.ticks; i++) {
      if (at(i).clip === expected) {
        start = i;
        break;
      }
    }
    assert.ok(start, id);
    assert.ok(at(start + 3).frame > at(start).frame, id);
    assert.notEqual(at(start - 1).clip, expected, id);
    const state = reader.seek(start)[1];
    assert.equal(state.wildReaction, 'settle', id);
    assert.equal(pose(state).clip, expected, id);
    assert.notEqual(pose({ ...state, wildReaction: null, reactionAge: null }).clip, expected, id);
  }
});

test('甩尾击中、扑空，小鬼无弹位，水蛭被免疫，收招跟随各自结果', () => {
  const find = (input) => {
    const data = duel('reed_serpent', input, 'dummy', 2),
      reader = decode(data);
    return Array.from(data.frames.keys()).some(
      (t) => creaturePose(atlas.reed_serpent.rig, reader.seek(t)[1], 0).clip === 'miss_recover',
    );
  };
  assert.equal(find(), false);
  assert.equal(
    find([
      [2, 0, 1],
      [23, 0, 0],
    ]),
    true,
  );
  for (const kind of ['lantern_wisp', 'broken_mask', 'ruin_acolyte', 'chroma_leech']) {
    for (const success of [false, true]) {
      const r = createMonsterRoster(createCpuArena(4096), 1);
      const m = r.attach(spawnMonster(rng, kind, 200, 150, 'normal'));
      const actions = r.actions(m);
      assert.equal(actions.emitted(), false);
      const p = { x: 218, y: 150, invulnT: 0 };
      for (let i = 0; i < 100 && m.attackT !== 0.1; i++) {
        const turn = monsterTurn(m, p, dt, rng, () => false);
        actions.worldTurn(turn, world);
      }
      assert.equal(m.attackT, 0.1, kind);
      if (kind === 'chroma_leech') actions.drain(success ? 3 : 0);
      else if (success) {
        assert.equal(actions.emitted(), true);
        assert.equal(actions.emitted(), false);
      }
      actions.worldTurn({ state: { attackCd: 1, idleT: 0, attackT: 0 }, hit: false, step: null }, world);
      assert.equal(m.wildReaction === 'settle', success, kind);
    }
  }
});

test('实际击杀当步移出可命中集合，重复结算和旧命令全部失效', (t) => {
  const g = setup(t, { spawn: { x: 200, y: 150 } }).current().game;
  g.mode = 'play';
  const enemy = g.debugSpawnMonster('goblin', 21, 0, 10);
  g.updateAutoLock(dt);
  const old = g.entities.monsterActions(enemy);
  assert.equal(g.lockTarget, enemy);
  const count = g.sceneSnapshot().actors.length;
  g.damageMonster(enemy, 100, 'sword');
  const kills = g.quest.totalKills;
  assert.ok(kills > 0);
  assert.equal(enemy.dead, true);
  assert.equal(g.sceneSnapshot().actors.length, count - 1);
  assert.equal(g.lockTarget, null);
  assert.equal(g.damageMonster(enemy, 1, 'sword'), null);
  assert.equal(g.quest.totalKills, kills);
  assert.equal(old.rewrite(1, true), false);
  assert.equal(g.entities.monsterActions(enemy), null);
  assert.equal(g.sceneSnapshot().exits, undefined); // no optional sheets in this fixture
});

test('纸影的退出时钟隔离于其他会话和复用槽，压制、切区、销毁不制造死亡', (t) => {
  const a = setup(t).current().game.entities,
    b = setup(t).current().game.entities;
  const spawn = () =>
    a.monster(
      spawnMonster(rng, 'goblin', 200, 150, 'normal', { hp: 1, dmg: 0, speed: 0, name: '纸影', echo: true }),
    );
  a.suppressMonster(spawn());
  assert.equal(a.paperAt(), undefined);
  for (const key of ['clearExits', 'resetRun', 'dispose']) {
    const echo = spawn();
    assert.ok(a.defeatMonster(echo, true));
    assert.ok(!a.defeatMonster(echo, true));
    const early = a.paperAt();
    assert.equal(early.clip, 'false_dissolve');
    assert.equal(b.paperAt(), undefined);
    assert.ok(a.releaseMonster(echo));
    const fresh = a.monster(spawnMonster(rng, 'slime', 111, 100, 'normal'));
    assert.ok(a.monsterActions(fresh));
    a.advanceExits(0.2);
    assert.equal(early.frame, 0);
    assert.equal(a.paperAt().x, 200);
    assert.ok(a.paperAt().frame > 0);
    a[key]();
    assert.equal(a.paperAt(), undefined, key);
  }
});

test('最后一击只延续绘制，逐帧与游戏同源，回拖、反复定位不重发或污染结果', () => {
  for (const id of ['goblin', 'slime', 'forest_wolf']) {
    const data = duel(id, undefined, 'expert', 8);
    const bytes = JSON.stringify(data),
      reader = decode(data),
      end = data.result.ticks,
      clock = data.frames[end].clock;
    const track = exitTrack(data, reader, skin);
    const foe = reader.seek(end)[1],
      take = departure(foe, skin(id));
    assert.equal(foe.hp, 0);
    assert.ok(Math.abs(track.tail - take.duration * data.hz) < 1e-7);
    for (const offset of [0, 0.1, 3, 8, track.tail, track.tail + 0.1, 0]) {
      const expected = sampleDeparture(take, offset / data.hz);
      const [actual] = track.sample(end, clock + offset);
      if (!expected) assert.equal(actual, undefined);
      else {
        assert.equal(actual.clip, 'death');
        assert.deepEqual([actual.x, actual.y, actual.dir], [expected.x, expected.y, expected.dir]);
        assert.ok(Math.abs(actual.frame - expected.frame) < 1e-9);
        assert.ok(Math.abs(actual.alpha - expected.alpha) < 1e-9);
      }
    }
    assert.deepEqual(track.sample(end - 1, clock), []);
    assert.equal(JSON.stringify(data), bytes);
    const missing = exitTrack(data, reader, () => undefined);
    assert.equal(missing.tail, 0);
    assert.deepEqual(missing.sample(end, clock), []);
  }
});

test('半步采样只平滑同一动作，释放、受击或打断当步不提前切换', () => {
  const snapshots = [
    { hp: 30, x: 12, y: 14, castT: 0.1, attackT: 0, hurtT: 0 },
    { hp: 30, x: 12, y: 14, castT: 0, attackT: 0, hurtT: 0.24 },
    { hp: 30, x: 12, y: 14, castT: 0, attackT: 0, hurtT: 0.24 - dt },
  ];
  const read = sampler({ seek: (t) => [snapshots[t]] });
  assert.deepEqual(read(0.99)[0], snapshots[0]);
  assert.equal(read(1)[0].hurtT, 0.24);
  assert.ok(Math.abs(read(1.5)[0].hurtT - (0.24 - dt / 2)) < 1e-9);
});

test('追击只在实际迈步时触发，堵路或空闲不触发', () => {
  for (const [kind, clip] of [
    ['forest_wolf', 'run'],
    ['goblin', 'alert_peek'],
  ]) {
    const r = createMonsterRoster(createCpuArena(4096), 1);
    const m = r.attach(spawnMonster(rng, kind, 200, 150));
    const a = r.actions(m),
      player = { x: 267, y: 150, invulnT: 0 };
    const turn = (collision) =>
      a.worldTurn(
        monsterTurn(m, player, dt, rng, () => false),
        collision,
      );
    const pose = () => creaturePose(atlas[kind].rig, m, 0);
    turn({ moveWithCollision() {} });
    assert.notEqual(pose().clip, clip);
    turn(world);
    assert.equal(pose().clip, clip);
    r.advanceTimers(m, dt, 'world');
    turn(world);
    assert.ok(m.reactionAge > 0);
    turn({ moveWithCollision() {} });
    assert.notEqual(pose().clip, clip);
  }
});

test('擦除团只有实际打到墨锚才出现对应动作，接触玩家先消耗冷却', () => {
  for (const touch of [true, false]) {
    const r = createMonsterRoster(createCpuArena(4096), 1);
    const m = r.attach(spawnMonster(rng, 'eraser', 200, 150, 'tide'));
    const a = r.actions(m);
    const t = eraserTurn(m, { x: touch ? 210 : 240, y: 150 }, { x: 215, y: 150 }, dt);
    assert.equal(t.hitAnchor, !touch);
    assert.ok(a.beginEraser(t));
    assert.ok(a.finishEraser(t, world));
    assert.equal(creaturePose(atlas.eraser.rig, m, 0).clip, touch ? 'attack' : 'ink_anchor');
  }
});

test('狼王第一扑命中后玩家保护挡住二扑，只播放第一扑落地', () => {
  const r = createMonsterRoster(createCpuArena(4096), 1);
  const m = r.attach(spawnMonster(rng, 'forest_wolf', 200, 150, 'normal', { wolfKing: true }));
  const a = r.actions(m),
    p = { x: 220, y: 150, invulnT: 0 };
  let hits = 0;
  for (let i = 0; i < 85; i++) {
    r.advanceTimers(m, dt, 'world');
    const turn = monsterTurn(m, p, dt, rng, () => false);
    assert.ok(a.worldTurn(turn, world));
    if (turn.hit) {
      hits++;
      p.invulnT = 1.75;
    }
    if (m.wildReaction === 'first_landing') break;
  }
  assert.equal(hits, 1);
  assert.equal(creaturePose(atlas.wolf_king.rig, m, 0).clip, 'first_recover');
});

test('重砸抬锤只跟随实际落锤，切区收回未结束的重砸', () => {
  for (const cancelled of [true, false]) {
    const r = createMonsterRoster(createCpuArena(4096), 1);
    const m = r.attach(spawnMonster(rng, 'goblin_king', 200, 150, 'boss'));
    const b = r.actions(m).bossActions();
    b.activate();
    b.act(
      { kind: 'windup', delta: { dx: 60, dy: 0 }, move: { bossMove: 'slam', bossTelegraph: 0.01, bossActT: 4 } },
      dt,
      world,
    );
    b.finishMove();
    assert.ok(m.bossSlamT > 0);
    if (cancelled) r.revokeActions();
    const pose = () => creaturePose(atlas.goblin_king.rig, m, 0);
    assert.equal(pose().clip, cancelled ? 'idle' : 'slam_attack');
    for (let i = 0; i < 30 && m.bossSlamT > 0; i++) r.advanceTimers(m, dt, 'dungeon');
    assert.equal(pose().clip, cancelled ? 'idle' : 'hammer_recover');
  }
});

test('击杀后复活不会复用先前的收招、受击或攻击帧', () => {
  const r = createMonsterRoster(createCpuArena(4096), 1);
  const m = r.attach(spawnMonster(rng, 'goblin', 200, 150));
  const a = r.actions(m);
  a.worldTurn(
    monsterTurn(m, { x: 208, y: 150, invulnT: 0 }, dt, rng, () => false),
    world,
  );
  a.receiveHit({ hurtT: 0.24, flashT: 0.16, crit: false });
  assert.ok(m.attackT > 0 && m.hurtT > 0);
  r.defeat(m, false);
  assert.equal(r.advanceLife(m, 17, false, true).outcome, 'respawned');
  assert.deepEqual([m.attackT, m.hurtT, m.flashT], [0, 0, 0.25]);
  assert.equal(creaturePose(atlas.goblin.rig, m, 0).clip, 'idle');
});

test('同一对象退出或同步移除后再登记，旧蓄力和命令不能带入新场次', () => {
  for (const leave of [(r, m) => r.release(m), (r) => r.releaseAll(), (r) => r.sync([])]) {
    const r = createMonsterRoster(createCpuArena(4096), 1);
    const m = r.attach(spawnMonster(rng, 'forest_wolf', 200, 150));
    const cmd = r.actions(m);
    cmd.worldTurn(
      monsterTurn(m, { x: 234, y: 150, invulnT: 0 }, dt, rng, () => false),
      world,
    );
    assert.ok(m.castT > 0);
    leave(r, m);
    r.sync([m]);
    assert.equal(cmd.rewrite(1, true), false);
    assert.deepEqual([m.castT, m.attackT, m.targetX, m.targetY], [0, 0, m.x, m.y]);
    assert.notEqual(r.actions(m), cmd);
  }
});

test('命中顿帧期间主角姿态和退场冻结在同一战斗步，环境时间仍能流逝', (t) => {
  const g = setup(t).current().game;
  g.mode = 'play';
  const echo = g.entities.monster(spawnMonster(rng, 'goblin', 120, 100, 'normal', { echo: true, hp: 1 }));
  assert.ok(g.entities.defeatMonster(echo, true));
  const hero = g.heroPose().time, ambient = g.time;
  g.addHitstop(.06);
  assert.ok(g.hitstopT > 0);
  g.update(dt);
  assert.ok(g.time > ambient);
  assert.equal(g.heroPose().time, hero);
  assert.equal(g.sceneSnapshot().motionTime, hero);
  assert.equal(g.entities.paperAt().frame, 0);
});

test('画偶清场同帧呈现真身与纸影，回放单体查询不重复结算或移动主游标', () => {
  const { replay } = sim.run({
    seed: 13, map: 'studio-gallery', seconds: 12,
    units: [
      { type:'hero', team:'A', weapon:'hunting_bow', level:8, ai:'aggressive', at:[260,120] },
      { type:'faceless_puppet', team:'B', at:[224,120] },
    ],
  }, { replay:true });
  const dismiss = replay.events.find(e=>e.kind==='dismiss');
  const { tick, target } = dismiss, clock = replay.frames[tick].clock;
  const reader = decode(replay);
  const last = reader.unitAt(tick, target);
  assert.ok(last.echo && last.hp === 0);
  assert.equal(reader.unitAt(0, target), undefined);
  assert.deepEqual(reader.seek(tick)[target], last);
  const track = exitTrack(replay, reader, skin);
  const pair = track.sample(tick, clock);
  assert.deepEqual(pair.map(e=>[e.clip,e.alpha]), [['death',1],['false_dissolve',.48]]);
  assert.equal(track.sample(tick-1, clock).length,0);
  assert.equal(replay.result.units[0].kills,1);
  assert.deepEqual(track.sample(tick,clock),pair);
  assert.throws(()=>decode({...replay,events:[{...dismiss,target:-1}]}));
});
