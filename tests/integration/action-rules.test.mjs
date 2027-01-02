import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from './run-fixture.mjs';
import { load } from './load.mjs';
import { createSimulator } from '../../scripts/simulation/engine.mjs';
import { createArena } from '../../scripts/simulation/arena.mjs';
import { data as D } from '../../scripts/simulation/rules.mjs';

const sim = createSimulator();
const dt = 1 / D.SIMULATION_HZ;
const spawn = { x: 200, y: 160 };
const input = [1, 20, 38];
const hunt = { attack: 3, haste: 12, critical: 8, finisher: 30 };
const practice = { from: 1, encounters: 0, recent: [] };
const weapon = 'hunting_bow';
const pair = ['blade', 'brush'];
const { skillUnlocked, planSkillSlot } = await load('progression');

function live(t) {
  const g = setup(t, { spawn }).current().game;
  g.world.moveWithCollision = createArena('open').move;
  g.mode = 'play';
  g.resetScene();
  g.motion.relocate(spawn);
  g.motion.face('right');
  g.gear.grantWeapon();
  const bow = g.gear.collectHunt(weapon, 'boss', () => 0.999);
  assert.deepEqual(bow.hunt, hunt);
  return g;
}

// Only change the number and HP of the targets. The same three ordinary
// attack inputs must reach the finisher, without a direct hit command.
function volley(t, hp, relics = [], update) {
  const g = live(t);
  g.gear.cycleWeapon(0);
  assert.equal(g.weaponDef().id, weapon);
  for (const key of relics) g.pages.relics.award(key);
  const enemies = hp.map((life, i) => g.debugSpawnMonster('goblin', 85, 24 * i, life));
  const facts = [],
    arrows = new Set(),
    weights = [];
  let tick = 0;
  const observe = (e) => facts.push({ tick, e });
  const off = g.onDamage(observe);
  g.onDamage(observe);
  for (tick = 1; tick <= 120; tick++) {
    g.tickPlayerTimers(dt);
    g.updateCombat(dt);
    if (input.includes(tick)) g.pressAttack();
    for (const shot of g.projectiles) arrows.add(shot);
    update?.(g, tick);
    g.updateProjectiles(dt);
    if (tick === 55 || tick === 72) weights.push(g.progression.training.pending()[0]);
  }
  off();
  assert.equal(arrows.size, 5);
  assert.equal(g.projectiles.length, 0);
  assert.ok(facts.every(({ e }) => Object.isFrozen(e)));
  return { g, facts, enemies, weights };
}

function simulated(count, relics) {
  return sim.run(
    {
      seed: 99173,
      seconds: 2,
      units: [
        {
          type: 'hero',
          team: 'A',
          level: 1,
          at: [200, 160],
          weapon,
          hunt,
          gear: { relics },
          practice,
          input: input.map((t) => [t, 0, 0, 'attack']),
        },
        ...Array.from({ length: count }, (_, i) => ({
          type: 'bandit',
          team: 'B',
          ai: 'dummy',
          at: [285, 160 + 24 * i],
        })),
      ],
    },
    { replay: true },
  );
}

test('三段弓击的最后三箭共用出手值，单体与双目标对照实战、仿真和延迟斩', (t) => {
  for (const count of [1, 2]) {
    const { facts, enemies, weights } = volley(t, Array(count).fill(62), pair);
    const { replay, result } = simulated(count, pair);
    const observed = facts.map(({ tick, e }) => [tick, e.y === 160 ? 1 : 2, e.applied]);
    const expected = [
      [27, 1, 14],
      [48, 1, 16],
      [50, 1, 5],
      [71, 1, 26],
    ];
    if (count === 2) expected.push([71, 2, 14]);
    assert.deepEqual(observed, expected);
    const recorded = replay.events.filter((e) => e.actor === 0 && ['hit', 'crit'].includes(e.kind));
    assert.deepEqual(
      recorded.map((e) => [e.tick, e.target, e.value]),
      observed,
    );
    assert.equal(facts.filter(({ e }) => e.source === 'skill').length, 1);
    assert.deepEqual(weights, [7, 12]);
    assert.deepEqual(result.units[0].contribution, [12, 0, 0]);
    assert.deepEqual(
      result.units.slice(1).map((b) => b.hp),
      enemies.map((b) => b.hp),
    );
  }
});

test('箭离弦后新获套装不可追溯加伤、追加反击。空挥和未命中不触发', (t) => {
  const late = volley(t, [100, 100], [], (g, tick) => {
    if (tick === 55) for (const id of pair) g.pages.relics.award(id);
  });
  assert.equal(late.g.pages.relics.setBonus(), 2);
  assert.deepEqual(
    late.facts.map(({ e }) => e.dmg),
    [12, 14, 24, 12],
  );
  assert.equal(
    late.facts.every(({ e }) => !e.lethal && e.dmg === e.applied),
    true,
  );
  const miss = volley(t, [], pair);
  assert.deepEqual(miss.facts, []);
  assert.deepEqual(miss.weights, [0, 0]);
  assert.equal(miss.g.pickups.length, 0);
  const m = miss.g.debugSpawnMonster('goblin', 50, 0, 20);
  assert.equal(miss.g.damageMonster(m, 8, 'sword'), 10);
  assert.equal(miss.g.pages.relics.tick(0.39).damage, 4);
});

test('三箭击杀两敌按实际扣血结算，成长只记一次，独立掉落且不受重复订阅影响', (t) => {
  const { g, enemies, facts } = volley(t, [27, 1]);
  const deaths = facts.filter(({ e }) => e.lethal);
  assert.deepEqual(
    deaths.map(({ tick, e }) => [tick, e.dmg, e.applied]),
    [
      [70, 24, 1],
      [71, 12, 1],
    ],
  );
  assert.ok(enemies.every((m) => m.dead));
  const receipts = () => [
    g.player.exp,
    g.pickups.map((p) => [p.kind, p.amount, p.x, p.y]),
    g.collectSave(0).practice,
  ];
  const before = receipts();
  assert.equal(
    g.player.exp,
    enemies.reduce((n, m) => n + m.exp, 0),
  );
  assert.equal(before[2].encounters, 1);
  assert.deepEqual(before[2].recent, [[12, 0, 0]]);
  for (const m of enemies) {
    assert.ok(g.pickups.some((p) => Math.abs(p.y - m.y) < 12));
    assert.equal(g.damageMonster(m, 9, 'sword'), null);
    g.killMonster(m);
  }
  assert.deepEqual(receipts(), before);
});

test('所有主动槽和释放使用同一等级、学习、武器条件。前摇换错武器不出招也不重扣', (t) => {
  for (const family of [undefined, 'bow', 'sword', 'spear', 'staff', 'fist']) {
    for (const level of [1, 2, 3]) {
      const access = { lessons:D.ACTIVE_SKILL_IDS, family, sword: !!family, hasFireball: false, rewriteUnlocked: false, level };
      const allowed = {
        fire: false,
        rewrite: false,
        jump_slash: !!family && family !== 'bow',
        starlight: level >= 2,
        gust: level >= 2,
        crescent: level >= 2 && (family === 'sword' || family === 'spear'),
        frost: level >= 3,
        stone: true,
        dodge: true,
        parry: true,
      };
      for (const [id, ok] of Object.entries(allowed)) {
        const key = D.ACTIVE_SKILL_RANK_KEY[id];
        assert.equal(skillUnlocked(key, access), ok);
        if (id !== 'rewrite')
          assert.equal(planSkillSlot(key, 0, D.DEFAULT_SKILL_SLOTS, access).kind, ok ? 'assign' : 'locked');
      }
    }
  }
  assert.ok(Object.isFrozen(D.ACTIVE_SKILL_BY_ID.crescent.families));
  const g = live(t);
  g.gainExp(40);
  const enemy = g.debugSpawnMonster('goblin', 24, 0, 90);
  assert.ok(g.progression.study('geln',['crescent'],()=>true));
  const i = g.buildInventory().skills.findIndex((s) => s.id === 'crescent');
  assert.ok(g.assignSkillSlot(i, 0));
  const mp = g.player.mp;
  assert.equal(g.tryActiveSkill('crescent', 0), 'accepted');
  assert.equal(g.tryActiveSkill('crescent', 0), 'busy');
  const paid = mp - D.ACTIVE_SKILL_BY_ID.crescent.mp;
  assert.equal(g.player.mp, paid);
  g.gear.cycleWeapon(0);
  assert.equal(g.weaponDef().family, 'bow');
  for (let i = 0; i < 24; i++) {
    g.tickPlayerTimers(dt);
    g.updateCombat(dt);
  }
  const regenerated = g.player.mp;
  assert.ok(regenerated > paid && regenerated < mp);
  assert.equal(g.tryActiveSkill('crescent', 0), 'locked');
  assert.equal(g.player.mp, regenerated);
  assert.ok(g.player.skillCd.crescent > 0);
  assert.equal(enemy.hp, 90);
  assert.deepEqual(g.progression.training.pending(), [0, 0, 0]);
  const hero = {
    type: 'hero',
    team: 'A',
    at: [200, 160],
    level: 2,
    weapon,
    skillSlots: ['crescent', 'fire', 'parry'],
  };
  assert.throws(() => sim.run({ seconds: 1, units: [hero, { type: 'goblin', team: 'B' }] }), /locked skill slots/);
});

test('同一冰环只扣一份魔力和冷却，长眩晕取较长剩余，短眩晕可被覆盖，范围外无成长', (t) => {
  for (const count of [0, 1, 2]) {
    const g = live(t);
    g.gainExp(106);
    assert.equal(g.player.level, 3);
    assert.ok(g.progression.study('luna',['frost'],()=>true));
    const i = g.buildInventory().skills.findIndex((s) => s.id === 'frost');
    assert.ok(g.assignSkillSlot(i, 0));
    const far = g.debugSpawnMonster('goblin', 85, 0, 80);
    const near = Array.from({ length: count }, (_, i) => g.debugSpawnMonster('goblin', 22, i * 24, 80));
    for (const [i, enemy] of near.entries()) g.damageMonster(enemy, 1, 'skill', { stun: i ? 0.2 : 3, kb: 0 });
    const mp = g.player.mp,
      events = [];
    const off = g.onDamage((e) => events.push(e));
    assert.equal(g.tryActiveSkill('frost', 0), 'accepted');
    assert.equal(g.player.mp, mp - D.ACTIVE_SKILL_BY_ID.frost.mp);
    const cd = g.player.skillCd.frost;
    assert.equal(cd, g.skillCooldown('frost'));
    for (let i = 0; i < 24; i++) {
      g.tickPlayerTimers(dt);
      g.updateCombat(dt);
    }
    assert.equal(g.tryActiveSkill('frost', 0), 'cooldown');
    assert.ok(Math.abs(g.player.skillCd.frost - (cd - 24 * dt)) < 1e-9);
    off();
    assert.equal(far.hp, 80);
    assert.equal(events.length, count);
    // Lv3 has two growth points and an even default split before the first battle.
    assert.equal(g.player.growth.spell, 1);
    const damage = D.strikePower('frost', g.skillRank('frost'), g.player.level, 0, g.player.growth);
    assert.equal(damage, 4 + g.skillRank('frost') * 2 + 1 + 1);
    for (const [i, m] of near.entries()) {
      assert.equal(m.hp, 79 - damage);
      assert.ok(Math.abs(m.stunT - (i ? D.frostDuration(g.skillRank('frost')) : 3)) < 1e-5);
    }
    assert.deepEqual(g.progression.training.pending(), [0, count ? 6 : 0, 0]);
  }
});

test('施放失败和剩余一格的单发保留法杖被动，三分实际生成后才启用五秒冷却', (t) => {
  const g = live(t);
  const relics = g.pages.relics;
  relics.award('staff');
  assert.ok(relics.canSplit());
  const shots = g.entities.spawnProjectiles(1024, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 1,
    trail: 0,
    owner: 'enemy',
    kind: 'orb',
  }));
  assert.equal(shots.length, 1024);
  g.flight.append(...shots);
  g.castFireball();
  assert.ok(relics.canSplit());
  assert.equal(g.projectiles.length, 1024);
  g.flight.retain((p) => p !== shots[0]);
  g.entities.sync(g.monsters, g.projectiles);
  g.castFireball();
  assert.ok(relics.canSplit());
  assert.equal(g.projectiles.filter((p) => p.owner === 'player').length, 1);
  g.flight.retain(() => false);
  g.entities.sync(g.monsters, g.projectiles);
  g.castFireball();
  assert.equal(g.projectiles.length, 3);
  assert.equal(relics.canSplit(), false);
  const keys = g.projectiles.map((p) => g.progression.training.shot(p));
  assert.ok(keys[0]);
  assert.equal(new Set(keys).size, 1);
  relics.tick(4.99);
  assert.equal(relics.canSplit(), false);
  relics.tick(0.02);
  assert.ok(relics.canSplit());
});

test('切换场景丢弃未到期的延迟斩和旧攻击快照，不会殃及重入的同类目标', (t) => {
  const g = live(t);
  g.pages.relics.award('blade');
  const enemy = g.debugSpawnMonster('goblin', 20, 0, 100);
  g.damageMonster(enemy, 10, 'sword');
  assert.equal(enemy.hp, 90);
  g.resetScene();
  const fresh = g.debugSpawnMonster('goblin', 20, 0, 100);
  const events = [];
  g.onDamage((e) => events.push(e));
  for (let i = 0; i < 60; i++) g.updateProjectiles(dt);
  assert.deepEqual(events, []);
  assert.equal(enemy.hp, 90);
  assert.equal(fresh.hp, 100);
});
