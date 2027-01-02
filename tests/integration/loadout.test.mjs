import { load as loadUiDomain } from './load.mjs';
const { createMenuFocus } = await loadUiDomain('ui');
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { createProgression, skillUnlocked, planSkillSlot, planSkillUpgrade } = await load('progression');
const { createEquipment, planWeaponChange, nextWeaponId, planOutfitChange } = await load('equipment');
const { createInventoryMenu } = (
  await runnerImport(resolve('src/application/sessions/inventoryMenu.ts'), { configFile: false })
).module;
const start = Object.freeze({ lessons:['jump_slash','starlight','gust','crescent','parry','dodge'], sword: false, hasFireball: false, rewriteUnlocked: false, level: 1 });
const armed = Object.freeze({ ...start, sword: true });
const slots = Object.freeze(['fire', 'starlight', 'jump_slash']);

test('skill gates depend independently on equipment, level and story flags', () => {
  for (const key of ['slash', 'jumpSlash']) {
    assert.equal(skillUnlocked(key, start), false);
    assert.equal(skillUnlocked(key, armed), true);
  }
  for (const key of ['ward', 'starlight', 'gust']) {
    assert.equal(skillUnlocked(key, armed), false);
    assert.equal(skillUnlocked(key, { ...start, level: 2 }), true);
  }
  assert.equal(skillUnlocked('step', start), true);
  assert.equal(skillUnlocked('crescent', armed), false);
  assert.equal(skillUnlocked('crescent', { ...start, level: 2 }), false);
  assert.equal(skillUnlocked('crescent', { ...armed, level: 2 }), true);
  for (const [key, flag] of [
    ['fire', 'hasFireball'],
    ['rewrite', 'rewriteUnlocked'],
  ]) {
    assert.equal(skillUnlocked(key, { ...armed, level: 10 }), false);
    assert.equal(skillUnlocked(key, { ...start, [flag]: true }), true);
  }
});

test('slot plans swap, replace or reject without mutating the source', () => {
  for (const slot of [-1, 3, 0.5])
    assert.equal(planSkillSlot('jumpSlash', slot, slots, armed).kind, 'invalid');
  for (const key of ['slash', 'ward', 'step'])
    assert.equal(planSkillSlot(key, 0, slots, start).kind, 'fixed');
  assert.deepEqual(planSkillSlot('jumpSlash', 0, slots, start), { kind: 'locked', id: 'jump_slash' });
  assert.deepEqual(planSkillSlot('jumpSlash', 0, slots, armed).slots, ['jump_slash', 'starlight', 'fire']);
  assert.deepEqual(planSkillSlot('jumpSlash', 2, slots, armed).slots, slots);
  assert.deepEqual(planSkillSlot('gust', 1, slots, { ...start, level: 2 }).slots, [
    'fire',
    'gust',
    'jump_slash',
  ]);
});

test('upgrade prioritizes locks then rank cap then cost, spending exactly one point', () => {
  assert.equal(planSkillUpgrade('slash', start, 3, 0, 3).kind, 'locked');
  assert.equal(planSkillUpgrade('slash', armed, 3, 0, 3).kind, 'max');
  assert.equal(planSkillUpgrade('slash', armed, 2, 0, 3).kind, 'noPoints');
  assert.deepEqual(planSkillUpgrade('slash', armed, 2, 1, 3), { kind: 'upgrade', rank: 3, points: 0 });
});

test('weapon preview and plans agree on alternate and wraparound choices', () => {
  const input = {
    sword: true,
    current: 'iron_sword',
    option: 0,
    owned: Object.freeze(['iron_sword']),
  };
  assert.equal(planWeaponChange({ ...input, sword: false, current: '' }).kind, 'needsSword');
  assert.equal(nextWeaponId(input.current, 0), 'gale_dualblade');
  assert.deepEqual(planWeaponChange(input), { kind: 'buy', id: 'gale_dualblade' });
  assert.equal(nextWeaponId(input.current, 2), 'traveler_spear');
  assert.deepEqual(planWeaponChange({ ...input, option: 2 }), { kind: 'buy', id: 'traveler_spear' });
  assert.equal(nextWeaponId(input.current, 3), 'boxing_gloves');
  assert.equal(nextWeaponId(input.current, 6), 'reed_shortbow');
  assert.deepEqual(planWeaponChange({ ...input, option: 6 }), { kind: 'buy', id: 'reed_shortbow' });
  assert.equal(nextWeaponId(input.current, 7), 'gale_dualblade');
  assert.equal(nextWeaponId('apprentice_sword', 2), 'traveler_spear');
  assert.equal(nextWeaponId(input.current, 1), 'apprentice_sword');
  assert.equal(planWeaponChange({ ...input, option: 1 }).kind, 'unchanged');
  assert.deepEqual(planWeaponChange({ ...input, option: 1, owned: ['apprentice_sword'] }), {
    kind: 'equip',
    id: 'apprentice_sword',
  });
});

function menu() {
  const events = [];
  const gear = createEquipment();
  gear.grantWeapon();
  const progression = createProgression();
  progression.restore({ ...progression.read(), lessons:start.lessons, skillPoints: 1, skillSlots: slots });
  const focus = createMenuFocus();
  focus.select('skill',8);
  const session = {
    gear,
    progression,
    weaponChoice: 1,
    submitTrade: run => run(),
    get equipment() {
      return gear.read().equipment;
    },
    get levels() {
      return gear.read().levels;
    },
    get ownedWeapons() {
      return gear.read().ownedWeapons;
    },
    get skills() {
      return progression.read().skills;
    },
    get skillPoints() {
      return progression.read().skillPoints;
    },
    get skillSlots() {
      return progression.read().skillSlots;
    },
    flags: { fireLearned: false, rewriteUnlocked: false },
    player: { level: 1, x: 1, y: 20 },
    focus,
    get skillSel() { return focus.read('skill'); },
    audio: { play: (sound) => events.push(sound) },
    addToast: () => events.push('toast'),
    burst: (...args) => events.push(args),
    saveNow: () => events.push('save'),
    currentOutfit: () => session.equipment.outfit,
    hasAdventurerOutfit: () => false,
  };
  Object.assign(session, createInventoryMenu(session));
  return { session, events };
}

test('menu commits accepted slots and ranks once and preserves previous frozen slot snapshots', () => {
  const { session, events } = menu();
  const original = session.skillSlots;
  assert.equal(session.assignSkillSlot(1, 3), false);
  assert.equal(session.skillSel, 8);
  assert.equal(session.assignSkillSlot(1, 1), false);
  assert.equal(session.tryUpgradeSkill(1), false);
  assert.deepEqual(original, slots);
  assert.equal(session.skillPoints, 1);
  assert.equal(session.skills.fire, 0);
  assert.deepEqual(events, ['menu', 'menu']);
  session.flags.fireLearned = true;
  assert.equal(session.activeSkillUnlocked('fire'), true);
  assert.equal(session.assignSkillSlot(1, 1), true);
  assert.notEqual(session.skillSlots, original);
  assert.equal(Object.isFrozen(original), true);
  assert.deepEqual(original, slots);
  assert.deepEqual(session.skillSlots, ['starlight', 'fire', 'jump_slash']);
  assert.equal(session.tryUpgradeSkill(1), true);
  assert.equal(session.tryUpgradeSkill(1), false);
  assert.equal(session.skills.fire, 1);
  assert.equal(session.skillPoints, 0);
  assert.deepEqual(events.slice(2), ['toast', 'menu', 'save', 'toast', 'levelup', 'save', 'menu']);
});

test('a failed purchase preserves alternate selection, a successful trade owns its save', () => {
  const { session, events } = menu();
  session.gear.reset();
  session.cycleWeapon();
  assert.deepEqual(events, ['toast']);
  session.gear.grantWeapon();
  assert.equal(session.nextWeapon().id, 'gale_dualblade');
  session.transact = (command) => {
    assert.deepEqual(command, { kind: 'buy', id: 'gale_dualblade' });
    return '不足';
  };
  session.cycleWeapon();
  assert.equal(session.panelMsg, '不足');
  assert.equal(session.weaponChoice, 1);
  assert.equal(session.equipment.weapon, 'apprentice_sword');
  session.transact = ({ id }) => {
    session.gear.grantWeapon(id);
    events.push('transaction');
  };
  session.cycleWeapon();
  assert.equal(session.weaponChoice, 0);
  assert.equal(session.equipment.weapon, 'gale_dualblade');
  assert.deepEqual(events, ['toast', 'transaction']);
  session.cycleWeapon();
  assert.equal(session.equipment.weapon, 'apprentice_sword');
  assert.deepEqual(events.slice(2), ['trade', 'save']);
});

test('outfit ownership gates the switch and its visual feedback', () => {
  const { session, events } = menu();
  assert.equal(planOutfitChange('adventurer', true), 'civil');
  session.cycleOutfit();
  assert.equal(session.equipment.outfit, 'civil');
  assert.deepEqual(events, ['toast', 'menu']);
  session.hasAdventurerOutfit = () => true;
  session.cycleOutfit();
  assert.equal(session.equipment.outfit, 'adventurer');
  assert.deepEqual(events.slice(2), ['toast', [1, 6, '#7fe7ff', 12], 'trade', 'save']);
});

test('旧档画笔独立，保留其余位置和独立冷却，重复读写不会再交换',async()=>{
  const {normalizeSave}=await load('saves');
  const {combatSlots}=await load('data');
  const p=createProgression();
  for(const raw of [['rewrite','gust','crescent'],['fire','rewrite','jump_slash'],['starlight','gust','rewrite'],['gust','crescent','fire']]){
    const data=normalizeSave({...p.read(),version:2,skillSlots:raw,skillCooldowns:{rewrite:2}});
    assert.equal(new Set(data.skillSlots).size,3);
    assert.ok(!data.skillSlots.includes('rewrite'));
    raw.forEach((id,i)=>{if(id!=='rewrite')assert.equal(data.skillSlots[i],id)});
    assert.equal(data.skillCooldowns.rewrite,2);
    assert.deepEqual(combatSlots(data.skillSlots),data.skillSlots);
    p.restore({...p.read(),skillSlots:raw});
    assert.deepEqual(p.read().skillSlots,data.skillSlots);
    const before=p.read();
    assert.equal(p.assign('rewrite',1,{...armed,rewriteUnlocked:true}).kind,'fixed');
    assert.equal(p.read(),before);
  }
});

test('童年画笔不占槽、不加点，旧改写等级只退一次，保留画法记录',async()=>{
  const {normalizeSave}=await load('saves');
  const {brushAvailable,BRUSH_SKILLS,brushTiming}=await load('data');
  const access={...armed,level:8,rewriteUnlocked:true};
  const p=createProgression();
  const raw={...p.read(),version:8,player:{level:3},skills:{...p.read().skills,rewrite:2},
    equipment:{tone:'bind'},skillPoints:3,skillCooldowns:{rewrite:3}};
  const saved=normalizeSave(raw);
  assert.equal(saved.skills.rewrite,0);
  assert.equal(saved.skillPoints,5);
  assert.equal(saved.skillCooldowns.rewrite,3);
  assert.equal(saved.equipment.tone,'bind');
  assert.equal(normalizeSave(saved).skillPoints,5);
  assert.equal(normalizeSave({...raw,player:{level:4}}).equipment.tone,'bind');
  p.restore(saved);
  const before=p.read();
  assert.equal(p.allocate('rewrite',access),'locked');
  assert.equal(p.upgrade('rewrite',access).kind,'locked');
  assert.equal(p.assign('rewrite',1,access).kind,'fixed');
  assert.equal(p.read(),before);
  assert.deepEqual([1,2,3,4].map(l=>BRUSH_SKILLS.filter(t=>brushAvailable(l,t)).length),[1,2,2,3]);
  assert.ok(brushTiming(0,'bind').stun>brushTiming(0).stun);
  assert.ok(brushTiming(0,'shelter').barrier>brushTiming(0).barrier);
});

test('换武器只暂停不兼容的槽位，通用防御与法术不受影响',()=>{
  const p=createProgression();
  const access={...armed,level:2,family:'spear',hasFireball:true};
  p.assign('crescent',0,access);
  p.assign('jumpSlash',1,access);
  const saved=p.read();
  for(const family of ['bow','fist','staff','spear','sword']){
    const hand={...access,family};
    assert.equal(skillUnlocked('crescent',hand),['sword','spear'].includes(family));
    assert.equal(skillUnlocked('jumpSlash',hand),family!=='bow');
    for(const key of ['parry','dodge','fire','gust','starlight'])assert.ok(skillUnlocked(key,hand));
    if(family==='bow')assert.equal(p.assign('jumpSlash',2,hand).kind,'locked');
  }
  assert.equal(p.read(),saved);
  assert.deepEqual(saved.skillSlots,['crescent','jump_slash','dodge']);
});
