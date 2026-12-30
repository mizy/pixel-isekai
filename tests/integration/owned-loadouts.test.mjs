import { testSession } from './test-session.mjs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createEquipment } = await load('equipment');
const { createProgression } = await load('progression');
const { createInventory } = await load('inventory');
const { ST } = await load('story');
const { WEAPONS, DEFAULT_SKILL_SLOTS } = await load('data');
const application = async (file) =>
  (await runnerImport(resolve('src/application', file + '.ts'), { configFile: false })).module;
const { createSettlements } = await application('settlements/settle');
const { initialState } = await application('sessions/state');
const factories = [];
for (const file of [
  'sceneQueries', 'playerCreation', 'newAdventure', 'saveSlots', 'inventoryMenu', 'interaction',
  'advancement', 'playerActions', 'npcActivity', 'menus', 'playtestControls', 'townDialogue', 'pickupRewards', 'monsterActivity', 'nightTides', 'anchorActions',
]) {
  const module = await application('sessions/' + file);
  const create = module['create' + file[0].toUpperCase() + file.slice(1)];
  factories.push(file === 'menus' ? create : g => create(g));
}

const noop = () => {};
function game(t, commit = createSettlements().commit) {
  t.mock.getter(navigator, 'hardwareConcurrency', () => 2);
  const world = {
    playerSpawn: { x: 80, y: 100 }, npcSpawns: [], monsterSpawns: [], objectInteractables: [],
    tileKindAt: () => 'grass', circleBlocked: () => false,
  };
  const g = initialState(createInventory(), {}, {}, world, {}, testSession(), () => g);
  for (const create of factories) Object.assign(g, create(g, commit));
  Object.assign(g, {
    audio: { setMusic: noop, play: noop }, addToast: noop, burst: noop, markExplored: noop,
    applyStrongholdOccupation: noop, reconcileProgress: noop, saveNow: t.mock.fn(), clearMonsterFrames: noop,
  });
  g.resetRun();
  t.after(() => g.dispose());
  return g;
}

test('equipment rejects stale and unowned trades and isolates old snapshots', () => {
  const gear = createEquipment();
  const empty = gear.read();
  gear.grantWeapon();
  const start = gear.read();
  assert.deepEqual(empty, createEquipment().read());
  assert.equal(gear.cycleWeapon(0).kind, 'buy');
  assert.equal(gear.cycleOutfit(false), null);
  assert.equal(gear.read(), start);
  const unowned = gear.prepare({ ...start, equip: 'iron_sword' });
  assert.equal(unowned.valid(), false);
  assert.throws(unowned.apply);
  for (const levels of [{ iron_sword: 1, gale_dualblade: 0, traveler_spear: 0 }, { iron_sword: 0, gale_dualblade: -1, traveler_spear: 0 }]) {
    assert.equal(gear.prepare({ ...start, levels }).valid(), false);
  }
  assert.equal(gear.prepare({ ...start, ownedWeapons: ['apprentice_sword', 'apprentice_sword'] }).valid(), false);
  const stale = gear.prepare(start);
  gear.grantAccessory('boots');
  assert.equal(stale.valid(), false);
  assert.throws(stale.apply);
  assert.equal(start.equipment.boots, false);
  assert.equal(gear.read().equipment.boots, true);
  for (const value of [start, start.equipment, start.levels, start.ownedWeapons]) assert.ok(Object.isFrozen(value));
});

test('purchase failure keeps alternate selection, success and refinement save exactly once each', (t) => {
  const g = game(t);
  g.buySwordFromGeln();
  assert.equal(g.equipment.sword, false);
  g.inventory.grant({ coin: 20 });
  g.buySwordFromGeln();
  g.buyOutfitFromLily();
  assert.equal(g.items.coin, 0);
  assert.equal(g.currentOutfit(), 'adventurer');
  g.cycleOutfit();
  assert.equal(g.currentOutfit(), 'civil');
  const saves = g.saveNow.mock.callCount();
  g.weaponChoice = 1;
  g.cycleWeapon();
  assert.equal(g.weaponChoice, 1);
  assert.equal(g.equipment.weapon, 'apprentice_sword');
  assert.equal(g.saveNow.mock.callCount(), saves);
  g.inventory.grant({ coin: 200, gel: 4, herb: 3 });
  g.cycleWeapon();
  assert.equal(g.weaponChoice, 0);
  assert.equal(g.equipment.weapon, 'gale_dualblade');
  assert.equal(g.saveNow.mock.callCount(), saves + 1);
  g.transact({ kind: 'upgrade', id: 'gale_dualblade' });
  assert.equal(g.levels.gale_dualblade, 1);
  assert.equal(g.saveNow.mock.callCount(), saves + 2);
  g.cycleWeapon();
  assert.equal(g.equipment.weapon, 'apprentice_sword');
});

test('late settlement error undoes both payment and weapon acquisition without saving', (t) => {
  const { commit } = createSettlements();
  const g = game(t, (changes) => commit([...changes, {
    valid: () => true, rollback: noop, apply() {
      assert.equal(g.equipment.weapon, 'iron_sword');
      assert.equal(g.items.coin, 0);
      throw new Error('late failure');
    },
  }]));
  g.debugGiveWeapon('apprentice_sword');
  g.inventory.grant({ coin: 30 });
  const before = g.gear.read();
  assert.throws(() => g.cycleWeapon(), /late failure/);
  assert.equal(g.gear.read(), before);
  assert.equal(g.items.coin, 30);
  assert.equal(g.saveNow.mock.callCount(), 0);
});

test('skill commands preserve earlier snapshots through lock, swap, cap and exhausted points', (t) => {
  const g = game(t);
  const empty = g.progression.read();
  g.debugGrantPoints(1);
  assert.equal(g.tryUpgradeSkill(1), false);
  assert.equal(g.assignSkillSlot(1, 1), false);
  assert.equal(g.skillPoints, 1);
  g.story.learnFire();
  assert.equal(g.assignSkillSlot(1, 1), true);
  assert.deepEqual(g.skillSlots, ['starlight', 'fire', empty.skillSlots[2]]);
  assert.equal(g.skillSlots.includes('jump_slash'), false);
  assert.equal(g.tryUpgradeSkill(1), true);
  assert.equal(g.tryUpgradeSkill(1), false);
  g.gainExp(106);
  assert.equal(g.skillPoints, 2);
  assert.equal(g.tryUpgradeSkill(1), true);
  assert.equal(g.tryUpgradeSkill(1), true);
  g.debugGrantPoints(1);
  assert.equal(g.tryUpgradeSkill(1), false);
  assert.equal(g.skillPoints, 1);
  assert.equal(g.skills.fire, 3);
  assert.deepEqual(empty, createProgression().read());
  for (const value of [g.progression.read(), g.skills, g.skillSlots]) assert.ok(Object.isFrozen(value));
});

test('reset and load detach all save fields and keep debug grant and slot semantics', (t) => {
  const g = game(t);
  g.debugGiveWeapon('iron_sword');
  g.debugGiveWeapon('gale_dualblade', false);
  g.debugGiveWeapon('iron_sword');
  g.inventory.grant({ coin: 8, ear: 1, gel: 2 });
  g.transact({ kind: 'upgrade', id: 'iron_sword' });
  g.debugSetSlot(0, 'gust');
  g.debugSetSlot(3, 'fire');
  g.debugGrantPoints(2);
  assert.ok(g.tryUpgradeSkill(0));
  const save = g.collectSave(0);
  g.resetRun();
  assert.deepEqual(g.gear.read(), createEquipment().read());
  assert.deepEqual(g.progression.read(), createProgression().read());
  g.applySave(save);
  save.equipment.weapon = '';
  save.ownedWeapons.length = 0;
  save.levels.iron_sword = 0;
  save.skillSlots.length = 0;
  save.skills.slash = 0;
  save.skillPoints = 0;
  assert.equal(g.equipment.weapon, 'iron_sword');
  assert.deepEqual(g.ownedWeapons, ['iron_sword', 'gale_dualblade']);
  assert.equal(g.levels.iron_sword, 1);
  assert.deepEqual(g.skillSlots, ['gust', ...DEFAULT_SKILL_SLOTS.slice(1)]);
  assert.equal(g.skills.slash, 1);
  assert.equal(g.skillPoints, 1);
});

test('Aila awards the point only on the first accepted dialogue completion', (t) => {
  const g = game(t);
  g.quests.restore({ ...g.quest, stage: ST.AILA });
  let complete;
  g.say = (_name, _portrait, _lines, done) => { complete = done; };
  g.openNpcDialogue({ id: 'aila', x: 1, y: 2 });
  assert.equal(g.skillPoints, 0);
  complete();
  complete();
  assert.equal(g.skillPoints, 1);
  assert.equal(g.items.ink, 6);
  assert.equal(g.flags.rewriteUnlocked, true);
  assert.equal(g.saveNow.mock.callCount(), 1);
});

for (const branch of ['light', 'stone']) {
  test(branch + ' grants the correct accessory only after victory, recapture grants no extra point', (t) => {
    const g = game(t);
    assert.equal(g.debugCapture('pond'), false);
    g.quests.restore({ ...g.quest, stage: ST.ANCHORS });
    assert.equal(g.debugCapture('pond'), true);
    assert.equal(g.skillPoints, 1);
    g.loseStronghold('pond');
    assert.equal(g.debugCapture('pond'), true);
    assert.equal(g.skillPoints, 1);
    g.quests.restore(g.quest, branch);
    assert.equal(g.debugTideNow(), true);
    g.debugResolveTide(false);
    assert.equal(g.equipment.boots || g.equipment.amulet, false);
    assert.equal(g.debugTideNow(), true);
    const before = g.items;
    g.debugResolveTide(true);
    g.debugResolveTide(true);
    assert.equal(g.equipment.boots, branch === 'light');
    assert.equal(g.equipment.amulet, branch === 'stone');
    assert.equal(g.items.potion - before.potion, branch === 'light' ? 3 : 0);
    assert.equal(g.items.ink - before.ink, branch === 'stone' ? 10 : 2);
  });
}

test('预览不扣点，换项、撤销、读档使旧确认失效，满级与锁定不消费', async () => {
  const p = createProgression();
  const access = {level:1,sword:true,hasFireball:false,rewriteUnlocked:false};
  assert.equal(p.allocate('guard',access),'noPoints');
  p.grantPoints(5);
  assert.equal(p.allocate('fire',access),'locked');
  const original = p.read();
  assert.equal(p.allocate('power',access),'preview');
  assert.equal(p.allocate('guard',access),'preview');
  p.cancel();
  assert.equal(p.read(),original);
  assert.equal(p.allocate('guard',access),'preview');
  p.restore(original);
  assert.equal(p.pending(),undefined);
  for (let i=0;i<3;i++){
    assert.equal(p.allocate('guard',access),'preview');
    assert.equal(p.allocate('guard',access),'confirmed');
    assert.equal(p.read().skillPoints,4-i);
  }
  assert.equal(p.allocate('guard',access),'max');
  assert.equal(p.allocate('slash',access),'preview');
  assert.equal(p.allocate('slash',access),'confirmed');
  assert.equal(p.allocate('slash',access),'preview');
  assert.equal(p.read().skillPoints,1);
  assert.equal(p.read().skills.slash,1);
});

test('旧档默认属性与装备，卸下保留所有权，冷却按技能限幅', async () => {
  const {defaultSave,normalizeSave}=await load('saves');
  const old=defaultSave();
  const gear=createEquipment();
  assert.equal(gear.toggleWeapon(),false);
  gear.grantWeapon();
  const data={...old,...gear.read()};
  const migrated=normalizeSave(data);
  assert.deepEqual(normalizeSave({...data,skillSlots:['fire','fire','bad']}).skillSlots,DEFAULT_SKILL_SLOTS);
  assert.equal(migrated.skills.guard??0,0);
  assert.equal(!!migrated.equipment.sheathed,false);
  gear.toggleWeapon();
  const loaded=normalizeSave({...data,...gear.read(),skills:{...data.skills,guard:99,power:-1},
    skillCooldowns:{fire:900,jump_slash:2.5,other:12}});
  assert.equal(loaded.skills.guard,3);
  assert.equal(loaded.skills.power,0);
  assert.deepEqual(loaded.skillCooldowns,{fire:0.55,jump_slash:2.5});
  gear.restore(loaded);
  assert.equal(gear.read().equipment.sheathed,true);
  assert.deepEqual(gear.read().ownedWeapons,['apprentice_sword']);
  assert.equal(gear.toggleWeapon(),true);
  assert.equal(gear.read().equipment.sheathed,false);
});

test('a committed long-weapon swing cannot switch geometry, purchase or upgrade mid-combo', t => {
  const g = game(t);
  g.gear.grantWeapon();
  g.gear.grantWeapon('traveler_spear');
  g.inventory.grant({ coin: 100, gel: 3, ear: 2 });
  const saves = g.saveNow.mock.callCount(), before = g.gear.read(), items = g.items;
  g.motion.startSwing(0, 0.42, 0.14, 0.62);
  g.cycleWeapon();
  assert.equal(g.gear.read(), before);
  assert.equal(g.panelMsg, '连段或技能结束后再换装');
  assert.equal(g.transact({kind: 'upgrade',id: 'traveler_spear'}),'连段或技能结束后再换装');
  assert.equal(g.items, items);
  assert.equal(g.saveNow.mock.callCount(), saves);
  g.motion.advanceTimers(0.43); // the existing combo window still owns the action
  g.cycleWeapon();
  assert.equal(g.gear.read(), before);
  g.motion.advanceTimers(1);
  g.cycleWeapon();
  assert.equal(g.equipment.weapon,'apprentice_sword');
  assert.equal(g.saveNow.mock.callCount(), saves + 1);
});

test('elite finds compare, switch without stacking, refine, save and reload with their rolled stats', async (t) => {
  const { parseSaveJson } = await load('saves');
  const g = game(t);
  assert.equal(g.gear.collectSpear(() => assert.fail('locked')), undefined);
  g.gear.grantWeapon();
  const sword = g.weaponDef();
  const edge = g.gear.collectSpear(() => 0);
  const wind = g.gear.collectSpear(() => 0.999);
  assert.deepEqual(g.weaponDef(), sword);
  assert.equal(edge.atkBonus, 3);
  assert.equal(wind.speed, 1.18);
  assert.deepEqual(g.nextWeapon(), wind);
  g.cycleWeapon();
  assert.deepEqual(g.weaponDef(), wind);
  const base = g.swordDamage();
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(g.nextWeapon(), edge);
    g.cycleWeapon();
    assert.equal(g.swordDamage(), base + 1);
    assert.equal(g.weaponDef().speed, 1);
    g.cycleWeapon();
    assert.deepEqual(g.weaponDef(), wind);
  }
  g.inventory.grant({ coin: 100, ear: 10, gel: 10, herb: 10 });
  g.transact({ kind: 'upgrade', id: wind.id });
  assert.equal(g.levels.traveler_spear, 1);
  assert.equal(g.weaponDef().speed, 1.18);
  const before = g.gear.read();
  assert.ok(Object.isFrozen(before.equipment.finds.rolls));
  const parsed = parseSaveJson(JSON.stringify(g.collectSave(0)));
  assert.ok(parsed.ok);
  g.resetRun();
  assert.equal(g.equipment.finds, undefined);
  g.applySave(parsed.data);
  assert.deepEqual(g.gear.read(), before);
  assert.equal(g.swordDamage(), base + 1);
  g.weaponChoice = 1;
  g.cycleWeapon();
  assert.equal(g.weaponDef().speed, 1);
  assert.equal(g.equipment.finds.selected, undefined);
  assert.equal(before.equipment.finds.selected, 'wind3');
});

test('spear finds reject orphan selections and duplicate rolls, exhaust the pool and isolate slots', async () => {
  const { normalizeSave, defaultSave } = await load('saves');
  const old = defaultSave(0);
  const gear = createEquipment();
  gear.grantWeapon();
  for (let i = 0; i < 6; i++) assert.ok(gear.collectSpear(() => 0));
  assert.equal(gear.collectSpear(() => assert.fail('pool exhausted')), undefined);
  assert.equal(new Set(gear.read().equipment.finds.rolls).size, 6);
  assert.equal(normalizeSave(old).equipment.finds, undefined);
  old.equipment.finds = { rolls: ['wind3', 'wind3', null, 'invalid'], selected: 'edge2' };
  assert.equal(normalizeSave(old).equipment.finds, undefined);
  const save = { ...old, ownedWeapons: ['apprentice_sword', 'traveler_spear'] };
  save.equipment.weapon = 'traveler_spear';
  assert.deepEqual(normalizeSave(save).equipment.finds, { rolls: ['wind3'] });
  save.equipment.finds.selected = 'wind3';
  save.equipment.weapon = 'apprentice_sword';
  assert.equal(normalizeSave(save).equipment.finds.selected, undefined);
});

test('equal field rolls keep separate serials across swaps, save slots and full capacity', async (t) => {
  const { parseSaveJson } = await load('saves');
  const g = game(t);
  g.gear.grantWeapon();
  const drop = () => g.gear.collectSpear(() => 0, 'elite');
  drop();
  g.cycleWeapon();
  const damage = g.swordDamage();
  drop();
  assert.equal(g.equipment.finds.selectedSerial, 1);
  assert.equal(g.gear.optionSerial(0), 2);
  const first = g.collectSave(0);
  g.cycleWeapon();
  assert.equal(g.equipment.finds.selectedSerial, 2);
  assert.equal(g.swordDamage(), damage);
  for (let i = 0; i < 4; i++) assert.ok(drop());
  assert.equal(g.gear.spearFull(), true);
  assert.equal(g.gear.collectSpear(() => assert.fail('full'), 'elite'), undefined);
  assert.ok(g.gear.collectSpear(() => 0, 'wolfKing'));
  assert.equal(g.gear.optionCount(), 7 + WEAPONS.length - 1);
  assert.equal(g.gear.optionSerial(0), 7);
  const second = g.collectSave(1);
  for (const [save, serial, size] of [[first, 1, 2], [second, 2, 7]]) {
    const parsed = parseSaveJson(JSON.stringify(save));
    assert.ok(parsed.ok);
    g.applySave(parsed.data);
    const finds = g.equipment.finds;
    assert.equal(finds.selectedSerial, serial);
    assert.equal(new Set(finds.instances.map(i => i.serial)).size, size);
    assert.ok(Object.isFrozen(finds.instances) && finds.instances.every(Object.isFrozen));
    assert.equal(g.swordDamage(), damage);
  }
});

test('legacy spear migration preserves selection and rejects spoofed or repeated identities', async () => {
  const { weaponFinds } = await load('data');
  const gear = createEquipment();
  gear.grantWeapon();
  gear.grantWeapon('traveler_spear');
  const state = gear.read();
  gear.restore({ ...state, equipment: { ...state.equipment,
    finds: { rolls: ['fang','wind3','wind3'], selected: 'wind3' } } });
  const migrated = gear.read();
  assert.equal(migrated.equipment.finds.selectedSerial, 1);
  assert.equal(migrated.equipment.finds.selected, 'wind3');
  gear.restore(migrated);
  assert.deepEqual(gear.read(), migrated);
  const bad = weaponFinds({ instances: [null, {serial:1,roll:'edge1'}, {serial:1,roll:'wind3'},
    {serial:7,roll:'edge3'}, {serial:2,roll:'fang'}, {serial:3.1,roll:'edge1'}],
    selectedSerial:2, selected:'fang', rolls:['fang'] }, 'traveler_spear');
  assert.deepEqual(bad.rolls, ['edge1']);
  assert.equal(bad.selected, undefined);
  assert.equal(weaponFinds(migrated.equipment.finds, 'iron_sword').selectedSerial, undefined);
});

test('discard preview is isolated and protects the equipped spear, fang and stale slots', () => {
  const gear=createEquipment();
  gear.grantWeapon();
  gear.collectSpear(()=>0,'elite');
  gear.cycleWeapon(0);
  gear.collectSpear(()=>0,'elite');
  gear.collectSpear(()=>0,'wolfKing');
  const full=gear.read();
  for (const serial of [1,7,0,3,NaN]) assert.equal(gear.requestRemoval(serial),false);
  assert.ok(gear.requestRemoval(2));
  assert.equal(gear.read(),full);
  assert.equal(gear.confirmRemoval(1),false);
  assert.equal(gear.confirmRemoval(2),false);
  assert.ok(gear.requestRemoval(2));
  gear.restore(full);
  assert.equal(gear.confirmRemoval(2),false);
  assert.ok(gear.requestRemoval(2));
  gear.cycleWeapon(1);
  assert.equal(gear.confirmRemoval(2),false);
  assert.equal(gear.read().equipment.finds.selectedSerial,2);
  assert.ok(gear.requestRemoval(1));
  assert.ok(gear.confirmRemoval(1));
  assert.equal(gear.confirmRemoval(1),false);
  assert.deepEqual(gear.read().equipment.finds.instances.map(i=>i.serial),[7,2]);
  assert.equal(full.equipment.finds.instances.length,3);
});

test('discarding the last ordinary find preserves the base weapon and cannot remove a replacement', () => {
  const gear=createEquipment();
  gear.grantWeapon();
  gear.collectSpear(()=>0,'elite');
  assert.ok(gear.requestRemoval(1));
  assert.ok(gear.confirmRemoval(1));
  assert.equal(gear.read().equipment.finds,undefined);
  assert.ok(gear.read().ownedWeapons.includes('traveler_spear'));
  gear.collectSpear(()=>0.99,'elite');
  assert.equal(gear.confirmRemoval(1),false);
  assert.equal(gear.read().equipment.finds.rolls[0],'wind3');
});

test('载入旧配装时保留记录但不得越级启用控场',t=>{
  const g=game(t);
  g.debugGiveWeapon('apprentice_sword');
  g.story.unlockRewrite();
  assert.ok(g.gear.setBrushTone('bind'));
  assert.ok(g.gear.setLoadout('A',['parry','dodge','fire']));
  const save=g.collectSave(0);
  g.applySave(save);
  assert.equal(g.equipment.tone,'neutral');
  assert.equal(g.equipment.loadouts.A.tone,'bind');
  assert.equal(save.equipment.tone,'bind');
  g.applySave({...save,player:{...save.player,level:4}});
  assert.equal(g.equipment.tone,'bind');
});
