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
    const extra=stage===1&&def.family==='fist'?4:0;
    assert.equal(impact(1).damage,n+extra);
    assert.equal(impact(0).damage,Math.round(n*1.5)+extra);
    assert.equal(!!impact(1).spin,def.family==='staff'&&stage===2);
    assert.equal(!!impact(1).split,def.family==='bow'&&stage===2);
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
      assert.equal(on.stroke?.kind,def.family==='bow'?'feather':def.family==='fist'&&n===1?'lift':def.family==='staff'&&n===2?'sweep':undefined);
      assert.equal(on.range-off.range,def.family==='staff'&&n===2?12:0);
    }
  }
});

for(const id of HUNT_WEAPONS)test(id+' · 独立猎装强化、定向淬炼、锁定、存档和上界',()=>{
  const gear=setup();
  const first=gear.collectHunt(id,'boss',high);
  const second=gear.collectHunt(id,'boss',()=>0);
  gear.cycleWeapon(0);
  gear.selectKit(7);
  const again=()=>gear.read().equipment.copies.items.find(w=>w.serial===second.serial);
  const work=action=>gear.workOnKit(action,()=>assert.fail('no reroll on a deterministic action'));
  gear.setLocked(second.serial,true);
  assert.match(work('temper'),/解锁/);
  gear.setLocked(second.serial,false);
  assert.equal(work('temper'),'');
  assert.equal(work('temper'),'');
  assert.match(work('temper'),/已满/);
  assert.equal(again().rank,2);
  assert.match(work('attack'),/印记不足/);
  gear.collectKit('星火甲',high);
  assert.match(work('critical'),/已有词条/);
  assert.equal(work('attack'),'');
  assert.equal(again().hunt.attack,2);
  assert.equal(gear.read().equipment.kit.marks,0);
  const restored=parseSaveJson(JSON.stringify({...defaultSave(1),...gear.read()}),1).data;
  assert.deepEqual(restored.equipment.copies.items.find(w=>w.serial===first.serial),first);
  assert.equal(restored.equipment.copies.selected,second.serial);
  assert.equal(restored.equipment.copies.items.find(w=>w.serial===second.serial).rank,2);
});

test('两套配装按实例存读，分解后清除引用，重用编号不误穿',()=>{
  const gear=setup(),skills=['fire','parry','dodge'];
  const first=gear.collectHunt('boxing_gloves','boss',()=>0);
  gear.cycleWeapon(0);
  gear.collectKit('星火甲',high);gear.selectKit(1);gear.workOnKit('wear',high);
  assert.ok(gear.setLoadout('A',skills));
  const other=gear.collectHunt('boxing_gloves','boss',high);
  gear.cycleWeapon(0);gear.workOnKit('wear',high);
  assert.ok(gear.setLoadout('B',['fire','gust','crescent']));
  const restored=parseSaveJson(JSON.stringify({...defaultSave(1),...gear.read()}),1).data;
  gear.restore(restored);
  assert.ok(gear.useLoadout('A'));
  assert.equal(gear.read().equipment.copies.selected,first.serial);
  assert.equal(gear.read().equipment.kit.armor,1);
  assert.deepEqual(gear.read().equipment.loadouts.A.skills,skills);
  assert.ok(gear.useLoadout('B'));
  assert.equal(gear.read().equipment.copies.selected,other.serial);
  assert.equal(gear.read().equipment.kit.armor,undefined);
  assert.ok(gear.requestRemoval(first.serial));
  assert.ok(gear.confirmRemoval(first.serial));
  assert.equal(gear.collectHunt('boxing_gloves','boss',high).serial,first.serial);
  assert.equal(gear.useLoadout('A'),false);
  assert.equal(gear.read().equipment.copies.selected,other.serial);
  assert.equal(gear.setLoadout('B',['fire','fire','parry']),false);
});

test('猎装定向强化的所有合法单项取值有界、严格提升且与主手一致',async()=>{
  const {HUNT_LIMITS,tuneHunt,resolveWeaponStats,defaultWeaponLevels}=await load('data');
  for(const id of HUNT_WEAPONS)for(const [key,[lo,hi]] of Object.entries(HUNT_LIMITS)){
    for(let n=lo;n<=hi;n++){
      const roll={attack:0,haste:0,critical:0,finisher:0,[key]:n};
      const next=tuneHunt(roll,key);
      if(n===hi)assert.equal(next,undefined);
      else assert.ok(next[key]>n&&next[key]<=hi&&readHuntRoll(next));
      for(let rank=0;rank<=2;rank++){
        const stats=resolveWeaponStats(id,defaultWeaponLevels(),undefined,{id,hunt:roll,rank,serial:14});
        assert.equal(stats.atkBonus,WEAPON_BY_ID[id].atkBonus+roll.attack+rank);
      }
    }
  }
});

test('画笔跟随配装存读，旧方案回到均衡，越界赋彩不能冒充已保存组合',()=>{
  const gear=setup(),skills=['fire','parry','dodge'];
  for(const [key,tone] of [['A','shelter'],['B','bind']]){
    assert.ok(gear.setBrushTone(tone));
    assert.ok(gear.setLoadout(key,skills));
  }
  const source={...defaultSave(1),...gear.read()};
  const read=file=>parseSaveJson(JSON.stringify(file),1).data;
  gear.restore(read(source));
  assert.equal(gear.read().equipment.tone,'bind');
  assert.ok(gear.useLoadout('A'));
  assert.equal(gear.read().equipment.tone,'shelter');
  assert.equal(gear.setBrushTone('constructor'),false);
  assert.equal(gear.read().equipment.tone,'shelter');
  const old=JSON.parse(JSON.stringify(source));
  delete old.equipment.loadouts.A.tone;
  old.equipment.loadouts.B.tone='__proto__';
  old.equipment.tone='invalid';
  gear.restore(read(old));
  assert.equal(gear.read().equipment.tone,undefined);
  assert.ok(gear.setBrushTone('bind'));
  assert.ok(gear.useLoadout('A'));
  assert.equal(gear.read().equipment.tone,'neutral');
  assert.equal(gear.useLoadout('B'),false);
});

test('幸运只提高稀有转史诗的概率，100个品质签全覆盖，不改变传奇签和精良以下的材料路线',async()=>{
  const {kitBonus,readKit,resolveWeaponStats,defaultWeaponLevels,equipmentAttributes}=await load('data');
  for(const luck of [0,1,2,3,4,-1,Infinity,NaN,1.5]) for(const source of ['boss','elite']){
    const move=Number.isInteger(luck)&&luck>0?Math.min(luck,3):0;
    let changed=0;
    for(let i=0;i<100;i++){
      const roll=(n)=>{let first=true;return rollHuntWeapon(source,()=>first?(first=false,(i+.5)/100):0,n)};
      const a=roll(0),b=roll(luck);
      if(huntQuality(a)!==huntQuality(b)){
        assert.equal(huntQuality(a),'稀有');
        assert.equal(huntQuality(b),'史诗');
        changed++;
      }else assert.deepEqual(a,b);
    }
    assert.equal(changed,move);
  }
  const traits={attack:1,haste:4,critical:3};
  const kit=readKit({items:[{slot:1,style:'星火甲',rank:1,traits},{slot:2,style:'星火戒',rank:2,traits}],armor:1,ring:2});
  const bonus=kitBonus(kit);
  assert.equal(bonus.hp,8);
  assert.equal(bonus.movement,.03);
  assert.equal(bonus.luck,3);
  assert.equal(kitBonus({...kit,ring:undefined}).luck,0);
  const id='oak_staff',hunt={attack:3,haste:7,critical:0,finisher:0};
  const stats=resolveWeaponStats(id,defaultWeaponLevels(),undefined,{serial:HUNT_START,id,rank:2,hunt});
  assert.deepEqual(equipmentAttributes(kit,stats),{strength:WEAPON_BY_ID[id].atkBonus+5+5,agility:7,intellect:5,vitality:2,luck:3});
});

test('family buckets keep legacy thirds, split only siblings and reject out-of-range draws',async()=>{
  const {pickHuntWeapon,weaponFamily,imitationStance,huntEffect,HUNT_PERK,weaponTitle}=await load('data');
  assert.deepEqual(HUNT_WEAPONS.slice(0,3),['boxing_gloves','oak_staff','hunting_bow']);
  for(const [bucket,[family,mark,effect]] of [['fist','拳','follow'],['staff','棍','spin'],['bow','弓','split']].entries()){
    const ids=HUNT_WEAPONS.filter(id=>weaponFamily(id)===family);
    assert.equal(pickHuntWeapon(bucket/3),ids[0]);
    for(const [index,id] of ids.entries()){
      assert.equal(pickHuntWeapon((bucket+(index+.5)/ids.length)/3),id);
      assert.equal(imitationStance(id),mark);
      assert.equal(huntEffect(id),effect);
      assert.ok(HUNT_PERK[id] && weaponTitle(id,'finish')?.name);
    }
  }
  for(const roll of [-.01,1,NaN,Infinity])assert.throws(()=>pickHuntWeapon(roll),RangeError);
  for(const id of ['constructor','__proto__','missing','traveler_spear']){
    assert.equal(huntEffect(id),undefined);
    assert.equal(imitationStance(id),'剑');
  }
});
