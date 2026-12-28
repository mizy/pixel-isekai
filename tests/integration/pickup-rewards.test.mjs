const { createAccount } = (await runnerImport(resolve('src/economy/index.ts'), { configFile: false })).module;
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const { ITEM_LIMITS } = await load('inventory');
const { createDrops } = await load('loot');
const { createQuests } = await load('quests');
const { createPickupRewards, createMonsterDrops } = (
  await runnerImport(resolve('src/application/sessions/pickupRewards.ts'), { configFile: false })
).module;

function run() {
  const sounds = [], toasts = [], floaters = [];
  const session = {
    drops: createDrops(), get pickups() { return this.drops.read(); }, player: { x: 0, y: 0 }, inventory: createAccount(), quests: createQuests(),
    audio: { play: sound => sounds.push(sound) },
    addFloater: (...args) => floaters.push(args),
    addToast: text => toasts.push(text),
    sounds, toasts, floaters,
  };
  return Object.assign(session, createPickupRewards(session));
}

function pickup(overrides = {}) {
  return { x: 0, y: 0, kind: 'herb', amount: 3, life: 40, bob: 0, ...overrides };
}

test('real slime drops keep their offsets, lifetime and feedback through collection', () => {
  const s = run();
  const rng = { loot: () => 0, dropPhase: () => 0.5 };
  createMonsterDrops(Object.assign(s, { rng })).dropRewards({ kind: 'slime', x: 0, y: 0 }, false);
  assert.deepEqual(s.pickups.map(p => [p.x, p.y, p.life, p.bob]), [
    [7, 0, 40, 3], [-7, 4, 40, 3], [0, -6, 40, 3], [0, 6, 40, 3],
  ]);
  s.updatePickups(0.1);
  assert.deepEqual(s.pickups, []);
  const { gel, coin, herb, potion } = s.inventory.read();
  assert.deepEqual([gel, coin, herb, potion], [2, 2, 1, 0]);
  assert.equal(s.quests.read().herbsPicked, 1);
  assert.deepEqual(s.floaters[0].slice(0, 3), [0, -10, '金币 +2']);
  assert.deepEqual(s.sounds, ['pickup', 'pickup', 'coin', 'pickup']);
});

test('dungeon potion uses the next loot sample and excludes exactly 0.34', () => {
  for (const [sample, expected] of [[0.339, 1], [0.34, 0]]) {
    const s = run();
    const rolls = [0.999, 0.999, 0.999, 0.999, sample];
    const rng = { loot: () => rolls.shift(), dropPhase: () => assert.fail('unexpected drop') };
    createMonsterDrops(Object.assign(s, { rng })).dropRewards({ kind: 'slime', x: 0, y: 0 }, true);
    assert.deepEqual(rolls, []);
    assert.equal(s.inventory.read().potion, expected);
    assert.equal(s.toasts.length, expected);
  }
});

test('expired drops cannot pay on arrival and the collection radius stays exclusive', () => {
  const s = run();
  const edge = pickup({ x: 18 });
  for (const item of [pickup({ life: 0 }), pickup({ life: 0.25 }), edge]) s.drops.spawn(item);
  for (const dt of [-1, NaN, Infinity]) s.updatePickups(dt);
  assert.equal(edge.life, 40);
  s.updatePickups(0.25);
  assert.deepEqual(s.pickups, [{ ...edge, life: 39.75, bob: 1 }]);
  assert.equal(edge.bob, 0);
  assert.equal(s.inventory.read().herb, 0);
  assert.deepEqual(s.sounds, []);
  s.player.x = 0.01;
  s.updatePickups(0);
  assert.equal(s.inventory.read().herb, 3);
});

test('receipt counts only accepted herbs, including reentrant and repeated claims at capacity', () => {
  const s = run();
  s.inventory.grant({ herb: ITEM_LIMITS.herb - 1 });
  const first = s.drops.spawn(pickup()), second = s.drops.spawn(pickup());
  assert.throws(() => { first.amount = 1; }, TypeError);
  s.addToast = text => {
    s.toasts.push(text);
    if (s.toasts.length === 1) s.collectPickup(first);
  };
  s.collectPickup(first);
  s.collectPickup(first);
  s.updatePickups(0);
  assert.equal(s.inventory.read().herb, ITEM_LIMITS.herb);
  assert.equal(s.quests.read().herbsPicked, 1);
  assert.deepEqual(s.toasts, ['月光草 +1（已满，2 未收下）']);
  assert.deepEqual(s.sounds, ['pickup']);
  assert.deepEqual(s.pickups, [{ ...first, amount: 2 }, second]);
  assert.equal(s.inventory.spend({ herb: 5 }), true);
  s.updatePickups(0);
  assert.deepEqual(s.pickups, []);
  assert.equal(s.quests.read().herbsPicked, 6);
  assert.deepEqual(s.sounds, ['pickup', 'pickup', 'pickup']);
});

test('removed, replaced and foreign instances cannot claim in the current run', () => {
  const s = run(), other = run();
  const old = s.drops.spawn(pickup());
  other.drops.spawn(pickup());
  s.grantReward({ coin: 10 });
  s.inventory.reset();
  s.quests.reset();
  s.drops.clear();
  const fresh = s.drops.spawn(pickup());
  s.collectPickup(old);
  s.collectPickup(other.pickups[0]);
  other.collectPickup(fresh);
  assert.equal(old.life, 40);
  assert.deepEqual(s.sounds, []);
  s.updatePickups(0);
  assert.equal(s.inventory.read().coin, 0);
  assert.equal(s.inventory.read().herb, 3);
  assert.equal(other.inventory.read().herb, 0);
  assert.equal(other.quests.read().herbsPicked, 0);
});

test('invalid rewards leave the snapshot, quest and feedback untouched', () => {
  const s = run();
  const before = s.inventory.read();
  for (const item of [pickup({ kind: 'missing' }), pickup({ kind: 'constructor' }),
    ...[NaN, Infinity, -1, 0, 0.5, Number.MAX_SAFE_INTEGER + 1].map(amount => pickup({ amount }))]) s.drops.spawn(item);
  s.updatePickups(0.1);
  assert.equal(s.grantReward({ coin: -1, missing: 2 }), '');
  assert.equal(s.inventory.read(), before);
  assert.equal(s.quests.read().herbsPicked, 0);
  assert.deepEqual([s.sounds, s.toasts, s.floaters], [[], [], []]);
  assert.equal(s.grantReward({ coin: 2, herb: -1, ink: 3 }), '金币 +2 · 墨 +3');
});

const { createEquipment } = await load('equipment');
const { createInjuryAndLoot } = (
  await runnerImport(resolve('src/application/sessions/injuryAndLoot.ts'), {configFile:false})
).module;

function fieldLoot(fieldBoss, count, gel=0, inDungeon=false, unlocked=true, reserve=true, hunt=()=>.5) {
  const s=run(),gear=createEquipment(),saves=[];
  gear.grantWeapon();
  for(let i=0;i<count;i++)gear.collectSpear(()=>0,'elite');
  if(count)gear.cycleWeapon(0);
  if(reserve && unlocked)for(let i=0;i<7;i++)gear.collectHunt('oak_staff','boss',()=>0);
  if(!unlocked)gear.restore({...gear.read(),ownedWeapons:['traveler_spear']});
  const before=gear.read();
  s.inventory.grant({gel});
  let rolls=0,defeated=false;
  Object.assign(s,{
    gear,inDungeon,story:{recordKill:()=>false},gainExp(){},burst(){},
    rng:{hunt,forge:()=>0,loot:()=>{rolls++;return 0.99},dropPhase:()=>0.5,effects:()=>0.5},
    entities:{defeatMonster(){if(defeated)return false;defeated=true;return true}},
    saveNow(){saves.push([s.inventory.read().gel,gear.read()])},
  });
  const {killMonster}=Object.assign(s,createInjuryAndLoot(s));
  const m={fieldBoss,kind:fieldBoss==='slime_king'?'slime':'goblin',elite:true,x:0,y:0,exp:5};
  killMonster(m);
  killMonster(m);
  return {s,before,saves,rolls};
}

for(const [id,material] of [['slime_king','gel'],['stone_guardian','ear']]){
  test(id+' 满栏仅回收新掉落，原材料仍需拾取，拒绝重复结算',()=>{
    const {s,before,saves,rolls}=fieldLoot(id,6);
    assert.equal(rolls,3);
    const after=s.gear.read();
    const {kit,...equipment}=after.equipment;
    assert.deepEqual({...after,equipment},before);
    assert.equal(kit.marks,1);
    assert.deepEqual(kit.items.map(i=>i.style),[id==='slime_king'?'星火戒':'星火甲']);
    assert.deepEqual(saves,[[1,after]]);
    assert.equal(s.inventory.read().gel,1);
    assert.deepEqual(s.pickups.map(p=>[p.kind,p.amount]),[[material,2]]);
    assert.match(s.toasts.join(''),/新掉落分解.*凝胶 \+1/);
    s.updatePickups(0.01);s.updatePickups(0.01);
    assert.equal(s.inventory.read()[material],material==='gel'?3:2);
  });
  test(id+' 剩一格只入枪，凝胶达上限不溢出',()=>{
    const {s,rolls,saves}=fieldLoot(id,5);
    assert.equal(rolls,4);
    assert.equal(s.gear.read().equipment.finds.instances.length,6);
    assert.equal(s.inventory.read().gel,0);
    assert.equal(saves.length,1);
    const cap=fieldLoot(id,6,ITEM_LIMITS.gel);
    assert.equal(cap.s.inventory.read().gel,ITEM_LIMITS.gel);
    assert.match(cap.s.toasts.join(''),/已满.*未收下/);
    const last=fieldLoot(id,6,ITEM_LIMITS.gel-1);
    assert.equal(last.s.inventory.read().gel,ITEM_LIMITS.gel);
  });
}
test('普通精英、地牢击杀和未解锁旧档不触发定向长枪满栏补偿',()=>{
  for(const {s,saves} of [fieldLoot(undefined,6),fieldLoot('slime_king',6,0,true),fieldLoot('stone_guardian',6,0,false,false)]){
    assert.equal(s.inventory.read().gel,0);
    assert.deepEqual(saves,[]);
  }
});

test('independent hunt stream pays once, keeps selected spear and preserves the original loot sequence',()=>{
  for(const [boss,id] of [['slime_king','boxing_gloves'],['stone_guardian','oak_staff'],['moon_water_demon','hunting_bow']]){
    const {s,before,saves,rolls}=fieldLoot(boss,6,0,false,true,false);
    const after=s.gear.read();
    assert.deepEqual(after.equipment.finds,before.equipment.finds);
    assert.deepEqual(after.equipment.copies.items.map(i=>i.id),[id]);
    assert.equal(rolls,fieldLoot(boss,6).rolls);
    assert.equal(saves.length,1);
    assert.deepEqual(saves[0][1],after);
  }
  const elite=r=>fieldLoot(undefined,6,0,false,true,false,()=>r).s.gear.read().equipment.copies;
  assert.equal(elite(.2),undefined);
  assert.equal(elite(.199).items.length,1);
});
