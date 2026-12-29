import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { decode } from '../../tools/replay/decoder.mjs';
import { preset, validateCreature } from '../../scripts/art-factory/creatures.mjs';

const { creaturePose } = await load('animation');
const { ELITE_STRIKE: strike, simulationCreature } = await load('data');
const { createCpuArena } = await load('memory');
const { spawnMonster, createMonsterRoster, monsterTurn } = await load('characters');
const sessionModule = async name => (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { createEntities } = await sessionModule('entities');
const { createMonsterActivity } = await sessionModule('monsterActivity');
const rng = { behavior: () => 0.5, effects: () => 0.5 };
const world = { moveWithCollision(p, dx, dy) { p.x += dx; p.y += dy; }, circleBlocked: () => false };
const base = preset('bat', strike.windup).rig;
// Only motion names matter. The sample rig never enters the asset registry.
const optional = ['elite_windup', 'elite_attack', 'second_windup', 'second_attack'].map(id => ({
  ...base.clips.find(c => c.id === id.split('_')[1]), id, fps: 3,
}));
const full = { ...base, clips: [...base.clips, ...optional] };
const pose = (m, rig = full) => creaturePose(rig, m, 123);
const approx = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b);

test('工厂接受单独或成套精英片段，拒绝把一次收招登记成循环', () => {
  validateCreature(base);
  validateCreature(full);
  for (const clip of optional.slice(0, 2)) {
    validateCreature({ ...base, clips: [...base.clips, clip] });
    assert.throws(() => validateCreature({ ...base, clips: [...base.clips, { ...clip, loop: true }] }),
      /elite_(windup|attack) must not loop/);
  }
});

function duel(id, start = 218, input) {
  const units = [
    { team: 'A', type: 'hero', ai: 'dummy', at: [start, 150], ...(input && { input }) },
    { team: 'B', type: simulationCreature(id), at: [236, 150] },
  ];
  const { replay } = createSimulator().run({ seed: 13, map: 'open', seconds: 3, units }, { replay: true });
  return decode(JSON.parse(JSON.stringify(replay)));
}

test('裂爪灰狼先扑后拍，真实命中和躲开都在结算帧切换，任意回放跳转不串帧', () => {
  for (const [x, release, hp] of [[210, 28, 106], [214, 38, 120]]) {
    const replay = duel('rift_claw_wolf', x, [[2, 0, 1], [release, 0, 0]]);
    const at = t => pose(replay.seek(t)[1]);
    assert.equal(at(1).clip, 'windup');
    assert.equal(at(49).clip, 'attack');
    assert.equal(at(74).clip, 'elite_windup');
    approx(at(101).frame, 8);
    assert.equal(replay.seek(127)[0].hp, 120);
    const [hero, wolf] = replay.seek(128);
    assert.equal(hero.hp, hp);
    assert.equal(wolf.attackT, 0);
    assert.equal(wolf.wildReaction, 'elite_attack');
    assert.equal(at(128).clip, 'elite_attack');
    assert.equal(at(128).frame, 0);
    approx(at(140).frame, 8);
    assert.equal(at(151).clip, 'elite_attack');
    assert.equal(replay.seek(152)[1].wildReaction ?? undefined, undefined);
    assert.equal(at(152).clip, 'idle');
    assert.equal(at(127).clip, 'elite_windup');
    assert.equal(at(128).frame, 0);
    assert.equal(replay.seek(179)[0].hp, hp);
  }
});

test('三种非狼精英共用实际重击时钟，旧配方、缺片、循环片均能回退', () => {
  const looping = { ...base, clips: [...base.clips, ...optional.map(c => ({ ...c, loop: true }))] };
  for (const [id, tick] of [['bandit_leader', 57], ['forest_giant_goblin', 57], ['valley_guard', 102]]) {
    const replay = duel(id);
    const before = replay.seek(tick - 1)[1];
    const m = replay.seek(tick)[1];
    assert.equal(pose(before).clip, 'elite_windup');
    assert.equal(pose(m).clip, 'elite_attack');
    assert.equal(pose(m).frame, 0);
    approx(pose(replay.seek(tick + 12)[1]).frame, 8);
    assert.equal(pose(replay.seek(tick + 23)[1]).clip, 'elite_attack');
    const recovered = replay.seek(tick + 24)[1];
    assert.equal(pose(recovered).clip, 'idle', id + ' must not flash the ordinary attack after a strike');
    assert.equal(pose({ ...recovered, attackT: 1 / 60 }).clip, 'attack');
    for (const rig of [base, looping]) {
      assert.equal(pose(before, rig).clip, 'windup');
      assert.equal(pose(m, rig).clip, 'attack');
    }
    const windupOnly = { ...base, clips: [...base.clips, optional[0]] };
    assert.equal(pose(before, windupOnly).clip, 'elite_windup');
    assert.equal(pose(m, windupOnly).clip, 'attack');
    assert.equal(pose({ ...m, wildReaction: undefined, reactionAge: undefined }).clip, 'attack');
  }
});

test('普通扑击、狼王第二扑和野外首领均不借精英技能片段', () => {
  for (const kind of ['forest_wolf', 'wolf_king']) {
    const replay = duel(kind);
    const at = t => pose(replay.seek(t)[1]).clip;
    assert.equal(at(1), 'windup');
    assert.equal(at(49), 'attack');
    if (kind === 'wolf_king') {
      assert.equal(at(74), 'second_windup');
      assert.equal(at(122), 'second_attack');
    }
    for (let t = 0; t < 180; ++t) assert.equal(at(t).startsWith('elite_'), false);
  }
  const fake = { wildReaction: 'elite_attack', reactionAge: 0, elite: true };
  for (const boss of [{ wolfKing: true }, { fieldBoss: 'slime_king' }]) {
    const m = spawnMonster(rng, boss.wolfKing ? 'forest_wolf' : 'slime', 100, 100, 'normal', { ...fake, ...boss });
    assert.equal(pose(m).clip, 'idle');
    assert.equal(pose({ ...m, eliteWindup: 0.3 }).clip, 'windup');
  }
});

function worldFight() {
  const entities = createEntities(createCpuArena(512 * 1024));
  const wolf = entities.monster(spawnMonster(rng, 'forest_wolf', 100, 100, 'normal', { elite: true, name: '裂爪灰狼' }));
  const player = { x: 150, y: 100, invulnT: 0 };
  const hits = [];
  const { updateMonsters: step } = createMonsterActivity({
    entities, world, monsters: [wolf], player, mode: 'play', monsterSuppressed: () => false,
    rng, damagePlayer: damage => hits.push(damage),
  });
  step(0.01);
  player.y += 20;
  step(0.81);
  step(0.31);
  step(0.1);
  assert.equal(wolf.eliteWindup, strike.windup);
  assert.deepEqual(hits, []);
  return { step, wolf, hits, actions: entities.monsterActions(wolf) };
}

test('主世界重拍收招不依赖 attackT、帧率或下一轮感知，旧骨架仍保持原有姿势', () => {
  const { step, wolf, hits } = worldFight();
  assert.equal(pose(wolf, base).clip, 'windup');
  step(strike.windup);
  assert.deepEqual(hits, [14]);
  assert.equal(wolf.attackT, 0);
  assert.equal(pose(wolf, base).clip, 'idle');
  assert.equal(pose(wolf).clip, 'elite_attack');
  assert.equal(pose(wolf).frame, 0);
  step(0);
  approx(pose(wolf).frame, 0);
  step(strike.animation / 2);
  approx(pose(wolf).frame, 8);
  step(strike.animation / 2);
  assert.equal(pose(wolf).clip, 'idle');
  assert.equal(wolf.reactionAge, undefined);
  assert.deepEqual(hits, [14]);
});

test('被拒绝的回合不能提前结算，零眩晕和普通受击不打断或重置精英片段', () => {
  const { step, wolf, hits, actions } = worldFight();
  const invalid = { state: { eliteWindup: 0, attackCd: -1, idleT: 0 }, step: null, hit: true };
  assert.equal(actions.worldTurn(invalid, world), false);
  assert.equal(wolf.eliteWindup, strike.windup);
  assert.equal(wolf.wildReaction, undefined);
  for (const clip of ['elite_windup', 'elite_attack']) {
    step(0.05);
    const expected = pose(wolf);
    assert.equal(expected.clip, clip);
    assert.ok(expected.frame > 0);
    assert.equal(actions.rewrite(0, false), true);
    assert.equal(actions.finishHit(null, 0, null), true);
    assert.equal(actions.receiveHit({ hurtT: 0.1, flashT: 0.1, crit: false }), true);
    assert.deepEqual(pose(wolf), expected);
    if (clip === 'elite_windup') {
      assert.deepEqual(hits, []);
      step(wolf.eliteWindup);
    }
  }
  assert.deepEqual(hits, [14]);
});

test('改写和命中眩晕在蓄力或收招时取消动作，取消不触发重拍', () => {
  for (const resolve of [false, true]) {
    for (const cancel of [a => a.rewrite(1, false), a => a.finishHit(null, 1, null)]) {
      const { step, wolf, hits, actions } = worldFight();
      if (resolve) step(strike.windup);
      assert.equal(pose(wolf).clip, resolve ? 'elite_attack' : 'elite_windup');
      assert.equal(cancel(actions), true);
      assert.equal(wolf.eliteWindup, 0);
      assert.equal(wolf.wildReaction, undefined);
      assert.equal(wolf.reactionAge, undefined);
      assert.equal(pose(wolf).clip, 'idle');
      step(1);
      assert.deepEqual(hits, resolve ? [14] : []);
      assert.equal(pose(wolf).clip, 'idle');
    }
  }
});

test('收招不跨死亡、复活、压制、撤离与登记复用，过期命令不能重放动作', () => {
  for (const end of ['defeat', 'suppress', 'retire', 'release', 'sync', 'releaseAll']) {
    const roster = createMonsterRoster(createCpuArena(4096), 1);
    const m = roster.attach(spawnMonster(rng, 'goblin', 100, 100, 'normal', { elite: true }));
    const commands = roster.actions(m);
    const turn = dt => monsterTurn(m, { x: 116, y: 100, invulnT: 0 }, dt, rng, world.circleBlocked);
    commands.worldTurn(turn(0.01), world);
    const contact = turn(strike.windup);
    assert.equal(commands.worldTurn(contact, world), true);
    assert.equal(pose(m).clip, 'elite_attack');
    if (end === 'sync') roster.sync([]);
    else if (end === 'releaseAll') roster.releaseAll();
    else roster[end](m, false);
    assert.equal(m.wildReaction, undefined, end);
    assert.equal(m.reactionAge, undefined, end);
    if (end === 'defeat') assert.equal(roster.advanceLife(m, 17, false, true).outcome, 'respawned');
    if (!roster.has(m)) roster.sync([m]);
    assert.equal(commands.worldTurn(contact, world), false, end);
    assert.equal(m.wildReaction, undefined, end);
  }
});
