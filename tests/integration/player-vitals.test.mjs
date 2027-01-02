import { testSession } from './test-session.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const load = async (path) => (await runnerImport(resolve('src', path + '.ts'), { configFile: false })).module;
const { createCpuArena } = await load('memory/index');
const { createInventory } = await load('inventory/index');
const { createPlayerVitals } = await load('characters/index');
const { createPlayerCooldowns, skillCooldownDuration } = await load('combat/index');
const { ACTIVE_SKILL_BY_ID } = await load('data/index');
const sessions = (file) => load('application/sessions/' + file);
const { initialState } = await sessions('state');
const factories = [];
for (const file of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'controls', 'battleControls',
  'movement', 'interaction', 'advancement', 'playerActions', 'npcActivity', 'injuryAndLoot', 'menus', 'playtestControls',
]) {
  const name = 'create' + file[0].toUpperCase() + file.slice(1);
  factories.push((await sessions(file))[name]);
}

const noop = () => {};
function game(t) {
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  for (const create of factories) Object.assign(g, create(g, noop));
  Object.assign(g, {
    questView: () => ({title:'启程',lines:['前往公会'],progress:''}),
    audio: { setMusic: noop, play: noop }, addToast: noop, addFloater: noop, burst: noop,
    pressed: () => false, down: () => false, clearMonsterFrames: noop, activeSkillUnlocked: () => true,
    markExplored: noop, applyStrongholdOccupation: noop, reconcileProgress: noop,
    updateWorldAmbient: noop, faceLock: noop, saveNow: noop,
  });
  g.resetRun();
  g.mode = 'play';
  return g;
}

test('casts check cooldown and MP before cancelling a swing, then spend before starting the timer', (t) => {
  const g = game(t);
  const p = g.player;
  const cost = ACTIVE_SKILL_BY_ID.fire.mp;
  g.motion.startSwing(0, 0.4, 0.2, 0.5);
  g.debugSetPlayerHp(p.hp, cost - 1);
  assert.equal(g.tryActiveSkill('fire', 0), 'mana');
  assert.equal(p.attackT, 0.4);
  assert.equal(p.castCd, 0);
  assert.equal(g.pendingSkill, null);
  g.debugSetPlayerHp(p.hp, cost);
  g.cooldowns.start('fire', 0.5);
  g.tryActiveSkill('fire', 0);
  assert.equal(p.mp, cost);
  assert.equal(p.attackT, 0.4);
  g.cooldowns.start('fire', 0);
  const duration = g.skillCooldown('fire');
  g.skillCooldown = () => {
    assert.equal(p.attackT, 0);
    assert.equal(p.mp, 0);
    assert.equal(p.castCd, 0);
    return duration;
  };
  g.faceLock = () => assert.equal(p.skillCd.fire, duration);
  g.tryActiveSkill('fire', 0);
  assert.equal(g.pendingSkill.id, 'fire');
  g.cooldowns.start('rewrite', 1);
  g.cooldowns.start('attack', 0.2);
  g.gear.grantAccessory('amulet');
  g.tickPlayerTimers(0.25);
  assert.equal(p.mp, 0.5);
  assert.equal(p.attackCd, 0);
  assert.equal(p.castCd, duration - 0.25);
  assert.equal(p.skillCd.rewrite, 0.75);
  assert.equal(skillCooldownDuration('rewrite', 2), 4.8);
  assert.equal(skillCooldownDuration('gust', 50), 1.8);
});

test('gameplay resolves immunity, barrier and charges before lethal damage and delayed revival', (t) => {
  const g = game(t);
  const p = g.player;
  g.motion.protect(1);
  g.motion.barrier(3);
  g.motion.starlight(5, 1);
  const sounds = [];
  g.audio.play = (id) => sounds.push([id, p.hp]);
  g.damagePlayer(99, null);
  assert.equal(p.barrierT, 3);
  g.motion.advanceProtection(1);
  g.damagePlayer(99, null);
  assert.equal(p.barrierT, 0);
  assert.equal(p.starlightCharges, 1);
  g.tickPlayerTimers(0.7);
  g.damagePlayer(99, null);
  assert.equal(p.starlightCharges, 0);
  g.tickPlayerTimers(0.8);
  g.damagePlayer(99, null);
  g.damagePlayer(99, null);
  assert.deepEqual(sounds, [['explode', 60], ['shield', 60], ['hurt', 0], ['death', 0]]);
  assert.equal(g.mode, 'dead');
  g.updateDead(2);
  assert.equal(p.hp, 0);
  g.updateDead(0.01);
  assert.equal(g.mode, 'play');
  assert.equal(p.hp, 60);
});

test('potion and outfit commands spend once and a fresh run drops the old outfit bonus', (t) => {
  const g = game(t);
  g.inventory.grant({ potion: 1, coin: 8 });
  const before = g.items.potion;
  g.drinkPotion();
  assert.equal(g.items.potion, before);
  g.debugSetPlayerHp(5);
  g.drinkPotion();
  assert.equal(g.items.potion, before - 1);
  assert.equal(g.player.hp, 45);
  g.buyOutfitFromLily();
  g.buyOutfitFromLily();
  assert.deepEqual([g.items.coin, g.player.hp, g.player.maxHp], [0, 55, 70]);
  g.resetRun();
  assert.deepEqual([g.player.hp, g.player.maxHp], [60, 60]);
});

test('回复药水真实恢复、剩余瓶数与触控状态同步，满血和零库存拒绝', (t) => {
  const g = game(t);
  const toasts = [], floaters = [];
  g.addToast = text => toasts.push(text);
  g.addFloater = (_x, _y, text) => floaters.push(text);
  const assertStock = (n) => {
    assert.equal(g.items.potion, n);
    assert.equal(g.touchHudState().potions, n);
  };
  g.inventory.grant({ potion: 2 });
  assertStock(2);
  g.drinkPotion();
  assert.equal(g.player.hp, 60);
  assertStock(2);
  assert.equal(toasts.at(-1), '生命已满，不需要喝药');

  g.debugSetPlayerHp(47);
  g.drinkPotion();
  assert.equal(g.player.hp, 60);
  assertStock(1);
  assert.equal(toasts.at(-1), '饮下回复药水：生命 +13 · 剩余 1 瓶');
  assert.equal(floaters.at(-1), '+13');

  g.debugSetPlayerHp(10);
  g.drinkPotion();
  assert.equal(g.player.hp, 50);
  assertStock(0);
  assert.equal(toasts.at(-1), '饮下回复药水：生命 +40 · 剩余 0 瓶');
  g.debugSetPlayerHp(10);
  g.drinkPotion();
  assert.equal(g.player.hp, 10);
  assertStock(0);
  assert.equal(toasts.at(-1), '行囊里没有回复药水了');
});

test('level gains, save projection, load, reset and dispose use one generation per run', (t) => {
  const g = game(t);
  const old = g.player;
  const vitals = g.vitals;
  const cooldowns = g.cooldowns;
  g.debugSetPlayerHp(3, 0);
  g.gainExp(106);
  assert.deepEqual([old.level, old.hp, old.mp, g.skillPoints], [3, 90, 40, 2]);
  g.gear.grantCloak();
  g.vitals.equipCloak(old.level);
  assert.equal(old.maxHp, 100);
  g.debugSetPlayerHp(37, 12.75);
  cooldowns.start('gust', 3);
  const save = g.collectSave(0);
  assert.deepEqual(save.player, { x: 80, y: 100, dir: 'down', level: 3, exp: 0, hp: 37, mp: 12.75 });
  g.applySave(save);
  assert.equal(vitals.heal(40), false);
  assert.equal(cooldowns.start('gust', 2), false);
  assert.equal(Reflect.set(old, 'hp', 1), false);
  assert.equal(Reflect.set(old.skillCd, 'gust', 2), false);
  assert.throws(() => old.hp, /Expired/);
  assert.equal(save.skillCooldowns.gust, 3);
  assert.equal(g.player.skillCd.gust, 3);
  g.cooldowns.advance(1);
  assert.equal(g.player.skillCd.gust, 2);
  assert.equal(save.skillCooldowns.gust, 3);
  // Legacy v7 saves do not carry cooldowns. Do not leak the old live timer.
  const {skillCooldowns, ...legacy} = save;
  g.applySave(legacy);
  const p = g.player;
  assert.deepEqual([p.hp, p.maxHp, p.mp, p.maxMp, p.skillCd.gust], [37, 100, 12.75, 40, 0]);
  g.resetRun();
  assert.deepEqual([g.player.hp, g.player.mp], [60, 30]);
  g.dispose();
  assert.equal(g.vitals.refill(), false);
  assert.equal(g.cooldowns.advance(1), false);
  assert.throws(() => g.player.mp, /Expired/);
});

test('private rows reject invalid input, foreign runs and arena invalidation', () => {
  const arena = createCpuArena(512);
  const health = createPlayerVitals(arena);
  const combat = createPlayerCooldowns(arena);
  const v = health.reset();
  const cd = combat.reset();
  const other = createPlayerVitals(createCpuArena(256)).reset();
  assert.equal(v.restore(2, false, -4, 999), true);
  assert.equal(v.read('hp'), 1);
  assert.equal(v.read('mp'), 35);
  assert.equal(v.spendMana(36), false);
  assert.equal(v.spendMana(-1), false);
  assert.equal(v.regenerate(NaN, 2), false);
  assert.equal(v.restore(1, false, NaN, 1), false);
  assert.equal(v.read('mp'), 35);
  assert.equal(cd.start('fire', Infinity), false);
  assert.equal(cd.start('unknown', 1), false);
  assert.equal(cd.start('fire', 2), true);
  assert.equal(cd.advance(-1), false);
  assert.equal(cd.remaining('fire'), 2);
  const protection = { invulnerable: false, barrier: false, starlight: false };
  assert.equal(v.damage(NaN, protection), null);
  const hit = v.damage(20, protection);
  assert.equal(Object.isFrozen(hit), true);
  assert.equal(hit.damage, 1);
  assert.equal(v.damage(1, protection), null);
  assert.equal(other.read('hp'), 60);
  arena.reset();
  assert.equal(v.spendMana(1), false);
  assert.equal(cd.advance(0.1), false);
  assert.throws(() => cd.remaining('fire'));
  health.dispose();
  combat.dispose();
  assert.throws(() => combat.reset());
  assert.throws(() => health.reset());
});

test('通用盾反从按下即生效，短按只挡一次，持续按住转举盾，松手与重置清理', t=>{
  const g=game(t), p=g.player, hp=p.hp, mp=p.mp;
  g.motion.interrupt(0);
  g.debugSetSlot(0,'parry');
  assert.equal(g.tryActiveSkill('parry',0),'accepted');
  assert.equal(g.actions.shield,'parry');
  g.actions.advanceShield(.1,false);
  g.damagePlayer(20,null);
  assert.equal(p.hp,hp);
  assert.equal(g.actions.shield,null);
  assert.equal(g.actions.parry(),false);
  g.actions.advanceShield(.12,true);
  assert.equal(g.actions.shield,null);
  g.actions.raiseShield();
  for(let i=0;i<12;i++)g.actions.advanceShield(1/60,true);
  assert.equal(g.actions.shield,'guard');
  g.motion.interrupt(0);
  g.damagePlayer(20,null);
  assert.equal(p.hp,hp-7);
  assert.equal(p.mp,mp);
  g.actions.advanceShield(1/60,false);
  assert.equal(g.actions.shield,null);
  g.actions.raiseShield();
  g.actions.clear();
  assert.equal(g.actions.shield,null);
});

test('ice ring windup dies with the actor while the paid timer survives revival and save replacement',t=>{
  const g=game(t);
  g.debugSetSlot(0,'frost');
  assert.equal(g.tryActiveSkill('frost',0),'accepted');
  assert.ok(g.pendingSkill);
  g.damagePlayer(999,null);
  assert.equal(g.mode,'dead');
  g.updateDead(2.1);
  assert.equal(g.pendingSkill,null);
  assert.equal(g.tryActiveSkill('frost',0),'cooldown');
  const save=g.collectSave(0);
  g.applySave(save);
  assert.equal(g.pendingSkill,null);
  assert.equal(g.tryActiveSkill('frost',0),'cooldown');
  g.cooldowns.advance(7);
  assert.equal(g.tryActiveSkill('frost',0),'accepted');
});
