import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setup,createSession,normalizeSave,load} from './valley-fixture.mjs';

const {parseSaveJson,defaultSave}=await load('saves');
const {createEquipment}=await load('equipment');

test('两条装备随机流按存档位置继续，切槽、跨会话和读档均不重抽',t=>{
  const {g}=setup(t);
  g.gear.grantWeapon();
  g.gear.collectHunt('hunting_bow','boss',()=>.999);
  g.gear.cycleWeapon(0);
  g.rng.hunt();
  g.rng.forge();
  const slotA=parseSaveJson(JSON.stringify(g.collectSave(0)),0).data;
  const before=structuredClone(slotA.gearRolls);
  assert.ok(before);
  const reforge=()=>{
    g.gear.selectKit(7);
    assert.equal(g.gear.workOnKit('reroll:finisher',g.rng.forge),'');
    const weapon=g.equipment.copies.items[0];
    const next=g.gear.collectHunt('oak_staff','boss',g.rng.hunt);
    return {weapon,next,rolls:g.collectSave(1).gearRolls};
  };
  const first=reforge(),slotB=normalizeSave(g.collectSave(1),1);
  const second=reforge();
  assert.notEqual(first.rolls.forge,second.rolls.forge);
  assert.notEqual(first.rolls.hunt,second.rolls.hunt);
  assert.deepEqual(slotA.gearRolls,before);
  for(const save of [slotA,slotB,slotA]){
    g.applySave(save);
    const expect=save===slotA?first:second;
    assert.deepEqual(reforge(),expect);
    assert.deepEqual(g.rng.gearRolls(),expect.rolls);
  }
  // A new browser session supplies a new forge seed. A saved run owns its own sequence.
  for(const seed of [44,45,46,47]){
    const s=createSession(42,1024*1024,undefined,seed);
    try{
      const item=createEquipment();
      item.restore(slotA);item.selectKit(7);
      s.streams.restoreGearRolls(slotA.gearRolls,slotA.playTime);
      assert.equal(item.workOnKit('reroll:finisher',s.streams.forge),'');
      assert.deepEqual(item.read().equipment.copies.items[0],first.weapon);
      assert.deepEqual(item.collectHunt('oak_staff','boss',s.streams.hunt),first.next);
      assert.deepEqual(s.streams.gearRolls(),first.rolls);
    }finally{s.dispose()}
  }
});

test('新局独立起点、旧档跨导入稳定，恢复不推进战斗或普通掉落',t=>{
  const pair=[44,45].map(seed=>createSession(42,1024*1024,undefined,seed));
  t.after(()=>pair.forEach(s=>s.dispose()));
  const [a,b]=pair.map(s=>s.streams);
  assert.notDeepEqual(a.gearRolls(),b.gearRolls());
  const saved=a.gearRolls();
  assert.ok(Object.isFrozen(saved));
  a.forge();a.hunt();a.reset();
  assert.deepEqual(a.gearRolls(),saved);
  a.restoreGearRolls(undefined,88.125);
  b.restoreGearRolls(undefined,88.125);
  assert.deepEqual(a.gearRolls(),b.gearRolls());
  assert.equal(a.forge(),b.forge());
  assert.equal(a.hunt(),b.hunt());
  const left=b.gearRolls();
  a.restoreGearRolls({forge:0,hunt:0xffffffff},0);
  const forge=a.forge();
  assert.equal(a.gearRolls().hunt,0xffffffff);
  a.hunt();
  a.restoreGearRolls({forge:0,hunt:0xffffffff},0);
  assert.equal(forge,a.forge());
  assert.deepEqual(b.gearRolls(),left);
  for(const k of ['combat','loot','dropPhase','behavior','effects'])assert.equal(a[k](),b[k]());
});

test('存档接受两路无符号边界，拒绝部分、非整数、越界或类型错误的游标',()=>{
  const old=defaultSave(1);
  assert.equal(normalizeSave(old,1).gearRolls,undefined);
  const valid={forge:0,hunt:0xffffffff};
  assert.deepEqual(normalizeSave({...old,gearRolls:valid}).gearRolls,valid);
  for(const key of ['forge','hunt']){
    for(const x of [null,undefined,'4',true,2.5,-1,0x100000000,Infinity,NaN,{}]){
      const save=normalizeSave({...old,gearRolls:{...valid,[key]:x}},1);
      assert.equal(save.gearRolls,undefined);
      assert.deepEqual(save.equipment,normalizeSave(old,1).equipment);
    }
  }
});
