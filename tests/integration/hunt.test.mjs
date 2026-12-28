import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';
const {rollHuntWeapon,huntQuality,readHuntRoll,HUNT_WEAPONS,HUNT_START,WEAPON_BY_ID,weaponStage}=await load('data');
const {createEquipment}=await load('equipment');
const {swingImpact}=await load('combat');
const {defaultSave,parseSaveJson}=await load('saves');
const high=()=>.999999;
function setup(){const gear=createEquipment();gear.grantWeapon();return gear}

test('hunt quality partitions all hundred tickets; affixes never repeat and stay in bounds',()=>{
  for(const source of ['boss','elite']){
    const counts=[0,0,0,0,0];
    for(let ticket=0;ticket<100;ticket++){
      let n=0;
      const roll=rollHuntWeapon(source,()=>n++?0:(ticket+.5)/100);
      const count=Object.values(roll).filter(Boolean).length;
      counts[count]++;
      assert.equal(n,1+2*count);
      assert.equal(huntQuality(roll),['普通','精良','稀有','史诗','传奇'][count]);
      assert.deepEqual(roll,readHuntRoll(roll));
    }
    assert.deepEqual(counts,source==='boss'?[0,20,45,30,5]:[20,40,30,9,1]);
  }
  const max=rollHuntWeapon('boss',high);
  assert.deepEqual(max,{attack:3,haste:12,critical:8,finisher:30});
  for(const key of Object.keys(max))for(const v of [NaN,-1,.5,max[key]+1])
    assert.equal(readHuntRoll({...max,[key]:v}),undefined);
  assert.throws(()=>rollHuntWeapon('boss',()=>1),RangeError);
});

for(const id of HUNT_WEAPONS)test(id+' duplicate stays independent through equip, save, restore and real combo math',()=>{
  const gear=setup();
  const first=gear.collectHunt(id,'boss',()=>0);
  const second=gear.collectHunt(id,'boss',high);
  assert.notEqual(first.serial,second.serial);
  assert.equal(gear.read().equipment.weapon,'apprentice_sword');
  const def=gear.preview(0), base=WEAPON_BY_ID[id];
  assert.equal(def.atkBonus,base.atkBonus+3);
  assert.equal(Math.round(def.speed*100),Math.round(base.speed*100)+12);
  assert.equal(Math.round(def.crit*100),Math.round(base.crit*100)+8);
  assert.deepEqual(gear.preview(1).hunt,first.hunt);
  gear.setLocked(second.serial,true);
  gear.cycleWeapon(0);
  const save={...defaultSave(1),...gear.read()};
  const restored=parseSaveJson(JSON.stringify(save),1);
  assert.equal(restored.ok,true);
  gear.restore(restored.data);
  assert.deepEqual(gear.read().equipment.copies,save.equipment.copies);
  assert.equal(gear.read().equipment.copies.selected,second.serial);
  assert.equal(gear.requestRemoval(second.serial),false);
  for(let stage=0;stage<3;stage++){
    const phase=weaponStage(def,stage);
    const impact=roll=>swingImpact(stage,phase,def,20,roll);
    const n=Math.round(20*Math.round(phase.dmg*100)*Math.round(def.comboScale[stage]*100)*(stage===2?130:100)/1e6);
    const extra=stage===1&&id==='boxing_gloves'?4:0;
    assert.equal(impact(1).damage,n+extra);
    assert.equal(impact(0).damage,Math.round(n*1.5)+extra);
    assert.equal(!!impact(1).spin,id==='oak_staff'&&stage===2);
    assert.equal(!!impact(1).split,id==='hunting_bow'&&stage===2);
    assert.equal(impact(1).split&&impact(1).spin,undefined);
  }
  const bad=JSON.parse(JSON.stringify(save));
  bad.equipment.copies.items[0].hunt.attack=300;
  const sanitized=parseSaveJson(JSON.stringify(bad),1).data.equipment.copies;
  assert.deepEqual(sanitized.items,[first]);
  assert.equal(sanitized.selected,undefined);
});

test('six slots plus boss reserve never evict an item or block the smith; salvage only frees the confirmed slot',()=>{
  const gear=setup();
  const slot=gear.copySlot();
  for(let i=0;i<6;i++)assert.equal(gear.collectHunt('oak_staff','elite',high).serial,HUNT_START+i);
  const fail=()=>assert.fail('unexpected roll');
  assert.equal(gear.collectHunt('oak_staff','elite',fail),undefined);
  assert.equal(gear.collectHunt('hunting_bow','boss',high).serial,HUNT_START+6);
  const full=gear.read();
  assert.equal(gear.collectHunt('boxing_gloves','boss',fail),undefined);
  assert.equal(gear.read(),full);
  assert.equal(gear.copySlot(),slot);
  gear.setLocked(HUNT_START,true);
  assert.equal(gear.requestRemoval(HUNT_START),false);
  assert.ok(gear.requestRemoval(HUNT_START+1));
  assert.ok(gear.confirmRemoval(HUNT_START+1));
  assert.equal(gear.collectHunt('boxing_gloves','elite',high).serial,HUNT_START+1);
});

test('brush and legendary bonuses stack only at the live strike, with no extra crit roll',()=>{
  for(const id of HUNT_WEAPONS){
    const gear=setup();
    gear.collectHunt(id,'boss',high);
    const def=gear.preview(0);
    for(const n of [0,1,2]){
      const hit=t=>swingImpact(n,weaponStage(def,n),def,15,.5,t);
      assert.deepEqual(hit(-1),hit(0));
      const off=hit(0),on=hit(1/60);
      assert.equal(off.stroke,undefined);
      assert.equal(on.damage,off.damage);
      assert.equal(on.spin,off.spin);
      assert.equal(on.split,off.split);
      assert.equal(on.stroke?.kind,id==='hunting_bow'?'feather':id==='boxing_gloves'&&n===1?'lift':id==='oak_staff'&&n===2?'sweep':undefined);
      assert.equal(on.range-off.range,id==='oak_staff'&&n===2?12:0);
    }
  }
});
