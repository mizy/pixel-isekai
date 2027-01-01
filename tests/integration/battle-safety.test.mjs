import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createInventory } = await load('inventory');
const { ACTIVE_SKILL_BY_ID } = await load('data');
const { ST } = await load('story');
const sessionModule = async name =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await sessionModule('state');
const factories = [];
for (const name of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'dungeonEncounter', 'menus',
  'injuryAndLoot', 'battleControls', 'advancement', 'playerActions', 'interaction', 'pickupRewards',
  'strongholds', 'inventoryMenu', 'skillPhases', 'controls', 'attackResolution',
]) {
  const module = await sessionModule(name);
  factories.push(module['create' + name[0].toUpperCase() + name.slice(1)]);
}

const noop = () => {};
function game(t) {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false, isSolidAt: () => false,
    moveWithCollision: noop,
  };
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  for (const create of factories) Object.defineProperties(g, Object.getOwnPropertyDescriptors(create(g)));
  Object.assign(g, {
    clearMonsterFrames: noop, saveNow: noop, heroCastOrigin: () => g.player,
    audio: { play: noop, setMusic: noop }, activeSkillUnlocked: () => true,
  });
  t.after(() => g.dispose());
  g.resetRun();
  g.mode = 'play';
  return g;
}

function faults(t, g, snapshot) {
  t.mock.method(console, 'error', noop);
  const observed = [];
  const fail = name => () => {
    observed.push([name, snapshot()]);
    throw new Error(name);
  };
  for (const name of ['addToast', 'burst', 'addFloater', 'spawnSlashArc']) g[name] = fail(name);
  g.audio.play = fail('audio');
  return observed;
}

function shots(g, count) {
  while (g.projectiles.length < count) {
    g.flight.append(g.entities.projectile({
      x: 0, y: 0, vx: 0, vy: 0, life: 1, trail: 0, owner: 'enemy', kind: 'orb',
    }));
  }
}

function bossRoom(g, overrides = {}) {
  const boss = g.createMonster('goblin_king', 80, 130, 'boss', {
    hp: 100, maxHp: 100, ...overrides,
  });
  const actions = g.entities.monsterActions(boss).bossActions();
  actions.activate();
  if (overrides.bossMove) {
    actions.act({ kind: 'windup', delta: { dx: 0, dy: 1 }, move: { bossActT: 1, ...overrides } }, 0, {});
  }
  assert.ok(g.areas.enterDungeon({
    monsters: [boss], boss,
    data: { ...g.world, rooms: [{}, {}, { x: 0 }], bossSpawn: { x: 80, y: 130 } },
  }));
  return boss;
}

test('lethal fire settles XP, drops and pending clear claim before faulty feedback and one hit', t => {
  const g = game(t);
  g.quests.restore({ ...g.quest, stage: ST.CLEAR, kills: 2 });
  const m = g.createMonster('slime', 80, 100, 'normal', { hp: 1, exp: 120, inkDrop: 3 });
  g.monsters.push(m);
  const coins = g.items.coin, ink = g.items.ink, level = g.player.level;
  const snapshot = () => [m.dead, g.quest.stage, g.items.coin - coins, g.items.ink - ink, g.player.level > level];
  const observed = faults(t, g, snapshot);
  const hits = [];
  g.onFireHit(() => { throw new Error('listener'); });
  const off = g.onFireHit(event => hits.push([event.damage, snapshot()]));
  const shot = g.entities.projectile({
    x: m.x, y: g.monsterCenterY(m), vx: 1, vy: 0, life: 1, trail: 0, owner: 'player', kind: 'fireball',
  });
  g.flight.append(shot);
  const damage = g.fireballDamage();
  g.updateProjectiles(1 / 60);
  const final = [true, ST.CLEAR, 0, 3, true];
  assert.equal(g.quest.kills,3);
  assert.deepEqual(snapshot(), final);
  assert.deepEqual(hits, [[damage, final]]);
  assert.ok(g.pickups.length > 0);
  assert.equal(g.projectiles.length, 0);
  assert.deepEqual(new Set(observed.map(([name]) => name)),
    new Set(['audio', 'addToast', 'burst', 'addFloater', 'spawnSlashArc']));
  for (const [, state] of observed) assert.deepEqual(state, final);
  assert.equal(g.combatEvents.resolveFire(shot, m, m, 1), false);
  assert.equal(g.damageMonster(m, 10, 'skill'), null);
  assert.equal('resolveFire' in g.combatEvents.events, false);
  off();
  assert.equal(g.combatEvents.listenerCount(), 1);
  g.resetScene();
  assert.equal(g.combatEvents.listenerCount(), 0);
});

test('boss finale and player death survive every throwing presentation port', t => {
  const g = game(t);
  g.quests.restore({ ...g.quest, stage: ST.DUNGEON });
  const boss = bossRoom(g);
  const coins = g.items.coin;
  const snapshot = () => [boss.dead, g.dungeon.boss, g.quest.stage, g.items.coin - coins, g.items.crown];
  const observed = faults(t, g, snapshot);
  const hits = [];
  g.onFireHit(() => hits.push(snapshot()));
  assert.equal(g.combatEvents.resolveFire({}, boss, boss, 100), false);
  g.flight.append(g.entities.projectile({ owner: 'player', x: 80, y: 130, vx: 1, vy: 0, life: 1, trail: 0 }));
  assert.equal(g.combatEvents.resolveFire(g.projectiles[0], boss, boss, 100), true);
  const final = [true, null, ST.FINALE, 60, 1];
  assert.deepEqual(hits, [final]);
  assert.ok(observed.length > 4);
  for (const [, state] of observed) assert.deepEqual(state, final);
  g.onBossDefeated(boss);
  assert.deepEqual(snapshot(), final);
  g.mode = 'play';
  g.motion.advanceProtection(4);
  shots(g, 1);
  g.damagePlayer(999, null);
  assert.deepEqual([g.mode, g.deathInDungeon, g.projectiles.length], ['dead', true, 0]);
});

test('full pool rejects fire without spending, cancelling a swing or rolling crit', t => {
  const g = game(t);
  shots(g, 1024);
  const p = g.player;
  g.motion.startSwing(0, 0.4, 0.2, 0.5);
  g.actions.buffer(true);
  const snapshot = () => [p.mp, p.skillCd.fire, p.attackT, g.jBuffered, g.pendingSkill, g.projectiles.length];
  const before = snapshot();
  const firstRoll = g.rng.combat();
  g.resetRandom();
  assert.equal(g.tryActiveSkill('fire', 0), 'capacity');
  g.castFireball();
  assert.deepEqual(snapshot(), before);
  assert.equal(g.rng.combat(), firstRoll);
  g.flight.retain(p => p !== g.projectiles.at(-1));
  g.entities.sync(g.monsters, g.projectiles);
  g.tryActiveSkill('fire', 0);
  assert.equal(p.mp, before[0] - ACTIVE_SKILL_BY_ID.fire.mp);
  assert.ok(p.skillCd.fire > 0);
  assert.equal(g.entities.canSpawnProjectiles(1), false);
  g.updateCombat(1);
  assert.equal(g.projectiles.length, 1024);
  assert.equal(g.projectiles.at(-1).owner, 'player');
  assert.equal(g.pendingSkill, null);
});

test('windup holds the last volley slot across sync and frees it on scene cancellation', t => {
  const g = game(t);
  const boss = bossRoom(g, { bossMove: 'volley', bossTelegraph: 0.1 });
  shots(g, 1016);
  g.tryActiveSkill('fire', 0);
  assert.equal(g.pendingSkill.id, 'fire');
  g.entities.sync(g.monsters, g.projectiles, g.dungeon.monsters);
  g.updateBoss(boss, 0.2, true);
  g.execBossMove(boss);
  assert.deepEqual([g.projectiles.length, g.entities.projectileCount(), boss.bossMove, boss.bossTelegraph],
    [1016, 1016, 'volley', 0.1]);
  assert.equal(boss.wildReaction, undefined);
  g.resetScene();
  assert.equal(g.projectiles.length, 0);
  g.entities.sync(g.monsters, g.projectiles, g.dungeon.monsters);
  shots(g, 1016);
  g.updateCombat(1);
  g.updateBoss(boss, 0.2, true);
  assert.equal(g.projectiles.length, 1024);
  assert.ok(g.projectiles.every(p => p.owner === 'enemy'));
  assert.equal(boss.bossMove, null);
  assert.deepEqual([boss.wildReaction, boss.reactionAge], ['volley_attack', 0]);
});

test('a phase with only one free monster slot waits for both guards, then commits once', t => {
  const g = game(t);
  const boss = bossRoom(g, { hp: 60 });
  while (g.entities.monsterCount() < 1023) g.monsters.push(g.createMonster('slime', 1, 1));
  g.updateBoss(boss, 0.1, true);
  g.bossPhaseShift(boss);
  assert.deepEqual([boss.bossPhase, g.dungeon.monsters.length, g.entities.monsterCount()], [1, 1, 1023]);
  assert.equal(boss.wildReaction, undefined);
  g.monsters.pop();
  g.entities.sync(g.monsters, [], g.dungeon.monsters);
  g.updateBoss(boss, 0.1, true);
  assert.deepEqual([boss.bossPhase, g.dungeon.monsters.length, g.entities.monsterCount()], [2, 3, 1024]);
  assert.deepEqual([boss.wildReaction, boss.reactionAge], ['summon', 0]);
  const previous = g.dungeon.monsters;
  g.dungeon.data.monsterSpawns = Array(3).fill({ kind: 'slime', x: 1, y: 1 });
  g.resetDungeonMonsters();
  assert.equal(g.dungeon.monsters, previous);
  assert.equal(g.dungeon.boss, boss);
  g.dungeon.data.monsterSpawns.pop();
  g.resetDungeonMonsters();
  assert.equal(g.entities.monsterCount(), 1024);
  assert.equal(g.entities.monsterTracked(boss), false);
  assert.deepEqual([boss.wildReaction, boss.reactionAge], [undefined, undefined]);
  assert.notEqual(g.dungeon.boss, boss);
});

test('cancelled shots do no damage and a scene change inside a listener stops the old batch', t => {
  const g = game(t);
  const m = g.createMonster('slime', 80, 100, 'normal', { hp: 200 });
  g.monsters.push(m);
  const make = () => g.entities.projectile({
    x: m.x, y: g.monsterCenterY(m), vx: 1, vy: 0, life: 1, trail: 0, owner: 'player', kind: 'fireball',
  });
  const cancelled = make(), first = make(), later = make();
  g.flight.append(cancelled, first, later);
  g.combatEvents.cancel(cancelled);
  const seen = [];
  g.onFireHit(() => {
    seen.push('old');
    if (seen.length === 1) g.updateProjectiles(1 / 60);
    g.resetScene();
    g.onFireHit(() => seen.push('new'));
  });
  g.onFireHit(() => seen.push('stale'));
  const damage = g.fireballDamage();
  g.updateProjectiles(1 / 60);
  assert.deepEqual(seen, ['old']);
  assert.equal(m.hp, 200 - damage);
  assert.equal(later.life, 1);
  assert.equal(g.projectiles.length, 0);
  g.entities.sync(g.monsters, []);
  g.flight.append(make());
  g.updateProjectiles(1 / 60);
  assert.deepEqual(seen, ['old', 'new']);
});

test('oversized world and sync reject before resetting the live run or recycling any rows', t => {
  const g = game(t);
  const player = g.player, world = g.monsters, generation = g.sceneGeneration();
  const count = g.entities.monsterCount();
  shots(g, 1);
  const projectile = g.projectiles[0];
  g.world.monsterSpawns = Array(1024).fill({ kind: 'slime', tx: 1, tz: 1 });
  g.resetRun();
  assert.equal(g.player, player);
  assert.equal(g.monsters, world);
  assert.equal(g.sceneGeneration(), generation);
  assert.equal(g.entities.sync([], Array.from({ length: 1025 }, () => ({ ...projectile }))), false);
  assert.equal(g.entities.monsterCount(), count);
  assert.equal(g.entities.projectileTracked(projectile), true);
  assert.equal(g.entities.canSpawnMonsters(-1), false);
  g.world.monsterSpawns = [];
  g.resetRun();
  assert.equal(g.entities.projectileTracked(projectile), false);
  assert.equal(g.entities.monsterCount(), count);
});

test('skill command reports rejection without charging and accepts exactly one windup', t => {
  const g = game(t);
  const { mp } = g.player;
  for (const [id, slot] of [['constructor', 1], ['fire', -1], ['fire', 3], ['fire', 1.1]]) {
    assert.equal(g.tryActiveSkill(id, slot), 'invalid');
  }
  g.activeSkillUnlocked = () => false;
  assert.equal(g.tryActiveSkill('fire', 0), 'locked');
  g.activeSkillUnlocked = () => true;
  g.cooldowns.start('fire', 1);
  assert.equal(g.tryActiveSkill('fire', 0), 'cooldown');
  g.cooldowns.start('fire', 0);
  assert.equal(g.player.mp, mp);
  assert.equal(g.tryActiveSkill('fire', 0), 'accepted');
  assert.equal(g.tryActiveSkill('fire', 0), 'busy');
  assert.equal(g.player.mp, mp - ACTIVE_SKILL_BY_ID.fire.mp);
  assert.equal(g.particles.size(), 6);
  g.resetScene();
  assert.equal(g.particles.size(), 0);
  g.dispose();
  assert.equal(g.tryActiveSkill('fire', 0), 'inactive');
});

test('防御只抵扣有效伤害，保留最低伤害，连续攻击逐次结算，主动保护期间免伤', t=>{
  const g=game(t);
  const access={level:1,sword:false,hasFireball:false,rewriteUnlocked:false};
  g.progression.grantPoints(2);
  for(let i=0;i<4;i++)g.progression.allocate('guard',access);
  const before=g.player.hp;
  g.damagePlayer(8,null);
  assert.equal(g.player.hp,before-6);
  g.damagePlayer(8,null);
  assert.equal(g.player.hp,before-12);
  g.motion.protect(0.2);
  g.damagePlayer(8,null);
  assert.equal(g.player.hp,before-12);
});

test('同源可追击，短窗只拦其他攻击者，追加伤害不续窗', t=>{
  const g=game(t), a={}, b={}, hp=g.player.hp;
  g.damagePlayer(5,null,a);
  g.damagePlayer(5,null,b);
  assert.equal(g.player.hp,hp-5);
  for(let i=0;i<11;i++)g.updateCombat(1/60);
  g.damagePlayer(5,null,a);
  g.damagePlayer(5,null,b);
  assert.equal(g.player.hp,hp-10);
  g.updateCombat(1/60);
  g.damagePlayer(5,null,b);
  assert.equal(g.player.hp,hp-15);
});

test('同一轮弹幕只扣一次血，独立发射可连续命中', t=>{
  const g=game(t), source={}, hp=g.player.hp;
  const volley=()=>g.entities.spawnProjectiles(2,()=>({
    x:g.player.x,y:g.player.y-10,vx:1,vy:0,owner:'enemy',kind:'orb',dmg:5,life:1,trail:0,
  }),source);
  const [first,second]=volley();
  for(const shot of [first,second,...volley()]){
    g.flight.append(shot);
    g.updateProjectiles(1/60);
    assert.equal(g.projectiles.length,0);
  }
  assert.equal(g.player.hp,hp-10);
});

test('长按地面攻击只蓄力，释放一次，短按仍从第一段起手，失焦和换武器取消',t=>{
  const g=game(t);
  let pressed=false,held=false,epoch=0;
  Object.assign(g,{pressed:k=>k==='j'&&pressed,down:k=>k==='j'&&held,faceLock:noop});
  g.input.cancelEpoch=()=>epoch;
  g.gear.grantWeapon('traveler_spear');
  const tick=(edge,down,dt)=>{
    pressed=edge;held=down;
    g.actions.advanceHold(dt);
    g.handleCombatInputs();
  };
  tick(true,true,0);
  assert.equal(g.actions.charging.profile.name,'沉身贯刺');
  tick(false,true,1);
  assert.equal(g.player.attackT,0);
  epoch++;tick(false,false,0);
  assert.equal(g.actions.charging,undefined);
  assert.equal(g.player.attackT,0);
  tick(true,true,0);
  g.gear.grantWeapon('hunting_bow');
  tick(false,false,1);
  assert.equal(g.player.attackT,0);
  tick(true,true,0);
  tick(false,true,.9);
  tick(false,false,0);
  assert.equal(g.actions.heavy.power,1);
  assert.equal(g.player.attackStage,2);
  assert.equal(g.player.comboNext,0);
  const dur=g.player.attackT;
  tick(false,false,.01);
  assert.equal(g.player.attackT,dur);
  assert.equal(g.jBuffered,false);
  g.motion.interrupt();g.cooldowns.advance(1);
  tick(true,true,0);
  tick(false,false,.1);
  assert.equal(g.player.attackStage,0);
  assert.equal(g.actions.heavy,undefined);
});
