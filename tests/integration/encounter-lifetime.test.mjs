import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createInventory } = await load('inventory');
const { ST } = await load('story');
const { createProjectileForecast } = await load('combat');
const sessionModule = async name =>
  (await runnerImport(resolve('src/application/sessions', name + '.ts'), { configFile: false })).module;
const { initialState } = await sessionModule('state');
const { createAttackResolution } = await sessionModule('attackResolution');
const factories = [];
for (const name of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'dungeonEncounter', 'menus',
  'injuryAndLoot', 'battleControls', 'advancement', 'playerActions', 'interaction', 'pickupRewards',
  'strongholds', 'inventoryMenu', 'skillPhases', 'controls',
]) {
  const module = await sessionModule(name);
  factories.push(module['create' + name[0].toUpperCase() + name.slice(1)]);
}

const noop = () => {};
const pose = p => [p.x, p.y, p.dir];

function encounter(t, npcSpawns = [], beforeEntry = noop) {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns, monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  const forecast = createProjectileForecast();
  const predictions = [];
  for (const factory of factories) Object.defineProperties(g, Object.getOwnPropertyDescriptors(factory(g, noop)));
  Object.assign(g, createAttackResolution(g, {
    ...forecast,
    end(tick, generation, shots) {
      predictions.push([...shots]);
      forecast.end(tick, generation, shots);
    },
  }), { audio: { play: noop, setMusic: noop }, clearMonsterFrames: noop });
  t.after(() => { g.dispose(); forecast.dispose(); });
  g.resetRun();
  g.quests.restore({ ...g.quest, stage: ST.DUNGEON });
  const previous = globalThis.document;
  const ctx = new Proxy({}, { get: () => noop });
  try {
    globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
    beforeEntry(g);
    g.enterDungeon();
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  const writes = [];
  g.slots = { writeSlot(slot, data) {
    writes.push({ slot, data, room: g.dungeon });
    return true;
  } };
  g.activeSlot = 0;
  return { g, writes, predictions };
}

function launch(g, owner, target = g.dungeon.boss) {
  const shot = g.entities.projectile({
    x: target.x, y: g.monsterCenterY(target), vx: 1, vy: 0, life: 1, trail: 0, owner,
    kind: owner === 'player' ? 'fireball' : 'orb',
  });
  g.flight.append(shot);
  return shot;
}

test('a settled ranged hit engages the current live boss before crossing its chamber', t => {
  const { g } = encounter(t);
  const boss = g.dungeon.boss;
  const originalX = g.player.x;
  const sounds = [];
  g.audio.play = sound => sounds.push(sound);
  assert.ok(originalX <= g.dungeon.data.rooms[2].x + 16);
  assert.equal(boss.bossActive, false);
  assert.equal(g.dungeon.bossStarted, false);
  assert.equal(g.engageBoss(g.dungeon.monsters[0]), false);
  assert.equal(g.engageBoss({ ...boss }), false);
  const hp = boss.hp;
  assert.equal(g.damageMonster(boss, NaN, 'fire'), null);
  assert.equal(boss.bossActive, false);
  launch(g, 'player', boss);
  g.updateProjectiles(1 / 60);
  assert.ok(boss.hp < hp && boss.hp > 0);
  assert.equal(g.player.x, originalX);
  assert.deepEqual([boss.bossActive, g.dungeon.bossStarted, g.dungeon.entered], [true, true, true]);
  const activationSounds = sounds.filter(s => s === 'hurt').length;
  assert.equal(activationSounds, 1);
  assert.equal(g.engageBoss(boss), true);
  assert.equal(sounds.filter(s => s === 'hurt').length, activationSounds);
  g.damageMonster(boss, 1, 'sword');
  assert.equal(boss.bossActive, true);
  assert.equal(sounds.filter(s => s === 'hurt').length, activationSounds);
  g.resetDungeonMonsters();
  assert.equal(g.engageBoss(boss), false);
  assert.equal(g.dungeon.boss.bossActive, false);
  assert.equal(g.dungeon.bossStarted, false);
});

test('an immediately lethal out-of-chamber hit settles victory without starting a dead boss', t => {
  const { g } = encounter(t);
  const boss = g.dungeon.boss;
  const coins = g.items.coin;
  assert.equal(g.damageMonster(boss, boss.hp, 'fire'), 260);
  assert.equal(boss.dead, true);
  assert.equal(boss.bossActive, false);
  assert.equal(g.dungeon.bossStarted, false);
  assert.equal(g.dungeon.boss, null);
  assert.equal(g.items.coin, coins + 60);
  assert.equal(g.engageBoss(boss), false);
  assert.equal(g.damageMonster(boss, 1, 'fire'), null);
  assert.equal(g.items.coin, coins + 60);
});

test('lethal fire cancels earlier survivors and later shots, then saves only the completed finale', t => {
  const { g, writes, predictions } = encounter(t);
  const boss = g.dungeon.boss;
  const coins = g.items.coin;
  const first = launch(g, 'enemy');
  launch(g, 'player');
  g.updateProjectiles(1 / 60);
  assert.deepEqual(g.projectiles, [first]);
  assert.deepEqual(predictions, [[first]]);
  assert.ok(boss.hp > 1 && boss.hp < 260);
  g.damageMonster(boss, boss.hp - 1, 'sword');
  launch(g, 'player');
  const last = launch(g, 'enemy');
  g.updateProjectiles(1 / 60);
  assert.equal(boss.dead, true);
  assert.equal(last.life, 1);
  assert.deepEqual(g.projectiles, []);
  assert.deepEqual(predictions[1], []);
  g.entities.sync(g.monsters, g.projectiles, g.dungeon.monsters);
  assert.equal(g.entities.projectileCount(), 0);
  assert.equal(g.mode, 'dialogue');
  assert.equal(writes.length, 0);
  g.closeDialogue(true);
  g.closeDialogue(true);
  g.onBossDefeated(boss);
  assert.equal(writes.length, 1);
  const { data } = writes[0];
  assert.equal(data.quest.stage, ST.FINALE);
  assert.equal(data.flags.firstPageFinalized, true);
  assert.equal(data.flags.bossDefeated, true);
  assert.equal(data.items.coin, coins + 60);
  assert.equal(g.items.coin, data.items.coin);
  assert.equal(g.inDungeon, false);
  assert.deepEqual(pose(data.player), pose(g.player));
});

test('lethal damage from a cast completion callback cancels the pending release', t => {
  const { g } = encounter(t);
  g.story.learnFire();
  g.motion.advanceProtection(3);
  const boss = g.dungeon.boss;
  g.actions.lock(boss);
  g.tryActiveSkill('fire', 0);
  assert.equal(g.pendingSkill.target, boss);
  const off = g.casting.onEnd(() => { off(); g.damagePlayer(999, null); });
  g.updateCombat(1);
  assert.equal(g.mode, 'dead');
  assert.equal(g.pendingSkill, null);
  assert.equal(g.entities.projectileCount(), 0);
});

test('revival cancels windup and old hit listeners only when the death delay ends', t => {
  const { g, writes } = encounter(t);
  const oldBoss = g.dungeon.boss;
  const generation = g.sceneGeneration();
  let stale = 0, fresh = 0;
  g.onFireHit(() => stale++);
  g.story.learnFire();
  g.actions.lock(oldBoss);
  g.tryActiveSkill('fire', 0);
  assert.equal(g.pendingSkill.target, oldBoss);
  g.actions.buffer(true);
  g.motion.advanceProtection(3);
  g.damagePlayer(999, null);
  assert.equal(g.mode, 'dead');
  const cast = g.pendingSkill, hp = oldBoss.hp;
  g.updateCombat(1);
  assert.equal(g.pendingSkill, cast);
  assert.equal(oldBoss.hp, hp);
  assert.equal(g.entities.projectileCount(), 0);
  g.updateDead(2);
  assert.equal(g.sceneGeneration(), generation);
  assert.ok(g.pendingSkill);
  assert.equal(writes.length, 0);
  g.updateDead(0.01);
  assert.equal(g.sceneGeneration(), generation + 1);
  assert.equal(g.mode, 'play');
  assert.equal(g.pendingSkill, null);
  assert.equal(g.lockTarget, null);
  assert.equal(g.jBuffered, false);
  assert.notEqual(g.dungeon.boss, oldBoss);
  assert.equal(writes.length, 1);
  g.onFireHit(() => fresh++);
  launch(g, 'player');
  g.updateProjectiles(1 / 60);
  assert.deepEqual([stale, fresh], [0, 1]);
});

test('failed exit preserves the encounter and facing until slot zero accepts the surface pose', t => {
  const { g, writes } = encounter(t);
  const room = g.dungeon;
  const generation = g.sceneGeneration();
  const shot = launch(g, 'enemy');
  g.motion.face('left');
  const before = pose(g.player);
  const store = g.slots;
  g.slots = { writeSlot() { throw new Error('quota'); } };
  g.exitDungeon();
  assert.equal(g.saveFailed, true);
  assert.match(g.toasts.at(-1).text, /重试/);
  assert.equal(g.dungeon, room);
  assert.equal(g.inDungeon, true);
  assert.equal(g.sceneGeneration(), generation);
  assert.deepEqual(pose(g.player), before);
  assert.deepEqual(g.projectiles, [shot]);
  g.slots = store;
  g.exitDungeon();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].slot, 0);
  assert.equal(writes[0].room, room);
  assert.equal(g.saveFailed, false);
  assert.equal(g.dungeon, null);
  assert.deepEqual(pose(g.player), [g.dungeonReturnPos.x, g.dungeonReturnPos.y, 'up']);
  assert.deepEqual(pose(writes[0].data.player), pose(g.player));
});

test('an unslotted run can leave without writing or reporting a storage error', t => {
  const { g, writes } = encounter(t);
  g.activeSlot = null;
  g.exitDungeon();
  assert.equal(g.inDungeon, false);
  assert.equal(g.saveFailed, false);
  assert.equal(writes.length, 0);
});

test('a rejected finale write can be retried without paying the boss reward again', t => {
  const { g, writes } = encounter(t);
  const store = g.slots;
  const rejected = [];
  g.slots = { writeSlot(_slot, data) { rejected.push(data); return false; } };
  const boss = g.dungeon.boss;
  const coins = g.items.coin;
  g.damageMonster(boss, boss.hp, 'sword');
  g.closeDialogue(true);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].quest.stage, ST.FINALE);
  assert.equal(rejected[0].flags.firstPageFinalized, true);
  assert.equal(g.saveFailed, true);
  assert.equal(g.inDungeon, false);
  assert.equal(g.items.coin, coins + 60);
  g.slots = store;
  g.onBossDefeated(boss);
  assert.equal(g.saveNow(), true);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].data.items, rejected[0].items);
  assert.deepEqual(writes[0].data.quest, rejected[0].quest);
  assert.deepEqual(writes[0].data.player, rejected[0].player);
  assert.equal(g.saveFailed, false);
});

test('autosave or pagehide during the victory dialogue sees a complete surface save', t => {
  const { g, writes } = encounter(t);
  const boss = g.dungeon.boss;
  const before = g.items.coin;
  g.damageMonster(boss, boss.hp, 'sword');
  assert.equal(g.mode, 'dialogue');
  assert.equal(g.saveNow(), true);
  const saved = writes[0].data;
  assert.equal(saved.flags.bossDefeated, true);
  assert.equal(saved.flags.firstPageFinalized, true);
  assert.equal(saved.quest.stage, ST.FINALE);
  assert.equal(saved.items.coin, before + 60);
  assert.deepEqual([saved.player.x, saved.player.y], [g.dungeonReturnPos.x, g.dungeonReturnPos.y]);
  g.closeDialogue(true);
  assert.deepEqual(writes[1].data.items, saved.items);
  assert.deepEqual(writes[1].data.quest, saved.quest);
});

test('leaving a dungeon cancels queued attacks, swing and cast but retains cooldowns', t => {
  const { g } = encounter(t);
  g.actions.buffer(true);
  g.motion.startSwing(1, 0.5, 0.25, 0.4);
  g.motion.cast(0.34);
  g.cooldowns.start('fire', 2);
  g.casting.begin({ id: 'fire', t: 0.2 });
  assert.ok(g.player.attackT > 0 && g.player.castT > 0);
  g.exitDungeon();
  assert.deepEqual([g.inDungeon, g.jBuffered, g.pendingSkill, g.player.attackT, g.player.castT],
    [false, false, null, 0, 0]);
  assert.equal(g.cooldowns.remaining('fire'), 2);
});

test('dungeon entry and return invalidate gestures while preserving the resident and AI state', t => {
  const spawn = {
    id: 'mira', name: '米拉', sprite: 'mira', portrait: 8, tx: 12, tz: 14,
    wander: true, speed: 10, range: 20,
  };
  let npc, before, cancel;
  const { g } = encounter(t, [spawn], game => {
    [npc] = game.npcs;
    before = { ...npc };
    cancel = game.residents.playMotion(npc, 'beacon', 2);
    assert.equal(npc.customClip.id, 'beacon');
  });
  assert.equal(g.inDungeon, true);
  assert.equal(npc.customClip, undefined);
  assert.equal(cancel(), false);
  const during = g.residents.playMotion(npc, 'wave');
  g.exitDungeon();
  assert.equal(g.inDungeon, false);
  assert.equal(g.npcs[0], npc);
  assert.deepEqual({ ...npc }, before);
  assert.equal(during(), false);
  const fresh = g.residents.playMotion(npc, 'beacon');
  assert.equal(cancel(), false);
  assert.equal(fresh(), true);
});
