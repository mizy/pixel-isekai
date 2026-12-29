import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';

const D=await load('data');
const {createEquipment}=await load('equipment');
const {parseSaveJson,defaultSave}=await load('saves');
const never=()=>assert.fail('不应抽取');
const high=()=>1-Number.EPSILON;
function owner(){
  const g=createEquipment();
  g.grantWeapon();
  return g;
}

test('每档合法词条的重铸范围与装备解码器一致，固定效果、锁定、空词条都没有入口',()=>{
  const rolls=new Map();
  for(let i=0;i<2400;i++){
    const t=D.forgeTraits((i+.5)/2400);
    rolls.set(JSON.stringify(t),t);
  }
  assert.equal(rolls.size,28);
  for(const traits of rolls.values())for(const style of [undefined,...D.KIT_STYLES]){
    const opts=D.reforgeOptions({traits,style});
    assert.ok(Object.isFrozen(opts));
    assert.deepEqual(D.reforgeOptions({traits,style,locked:true}),[]);
    const q=D.forgeQuality(traits);
    assert.equal(opts.length,q==='传奇'?0:Object.values(traits).filter(Boolean).length);
    for(const o of opts){
      assert.ok(Object.isFrozen(o));
      assert.equal(o.value,traits[o.key]);
      assert.equal(D.reforgeValue(o,0),o.low);
      assert.equal(D.reforgeValue(o,high()),o.high);
      assert.throws(()=>D.reforgeValue(o,1),RangeError);
      for(let v=o.low;v<=o.high;v+=o.step){
        const result={...traits,[o.key]:v};
        assert.deepEqual(D.readTraits(result),result);
        assert.equal(D.forgeQuality(result),q);
      }
    }
  }
  for(const [key,[low,high]] of Object.entries(D.HUNT_LIMITS)){
    const hunt={attack:0,haste:0,critical:0,finisher:0,[key]:high};
    const [option]=D.reforgeOptions({hunt});
    const n=high-low+1;
    for(let i=0;i<n;i++){
      const v=D.reforgeValue(option,(i+.5)/n);
      assert.equal(v,low+i);
      assert.ok(D.readHuntRoll({...hunt,[key]:v}));
    }
  }
  assert.equal(D.isReforgeAction('reroll:__proto__'),false);
  assert.equal(D.isReforgeAction('reroll:missing'),false);
});

test('同名猎装单条下降、持平与升值，预览不抽取，锁和另一件不串，A 组存读查看当前数值',()=>{
  const gear=owner();
  const a=gear.collectHunt('hunting_bow','boss',high);
  const b=gear.collectHunt('hunting_bow','boss',high);
  gear.cycleWeapon(0);gear.selectKit(7);
  assert.equal(gear.workOnKit('temper',never),'');
  assert.ok(gear.setLoadout('A',['fire','parry','dodge']));
  const snapshot=()=>gear.read().equipment.copies.items.find(i=>i.serial===b.serial);
  const prior=snapshot();
  const action='reroll:finisher';
  gear.previewWork(action);
  assert.equal(gear.kitView(12).pending,action);
  gear.setLocked(b.serial,true);
  assert.equal(gear.pendingWork(),undefined);
  assert.deepEqual(gear.kitView(12).reforge,[]);
  assert.match(gear.workOnKit(action,never),/解锁/);
  gear.setLocked(b.serial,false);
  let draws=0;
  for(const v of [0,0,.999]){
    assert.equal(gear.workOnKit(action,()=>{draws++;return v}),'');
    assert.deepEqual(snapshot(),{...prior,hunt:{...prior.hunt,finisher:v?30:10}});
    assert.equal(D.huntQuality(snapshot().hunt),'传奇');
    assert.deepEqual(gear.read().equipment.copies.items.find(i=>i.serial===a.serial),a);
  }
  assert.equal(draws,3);
  gear.cycleWeapon(0);
  const data=parseSaveJson(JSON.stringify({...defaultSave(1),...gear.read()}),1).data;
  gear.restore(data);
  assert.ok(gear.useLoadout('A'));
  assert.equal(gear.read().equipment.copies.selected,b.serial);
  assert.deepEqual(snapshot(),prior);
});

test('铁剑与双刃只随机已有属性，旧装备或选择改变时不能回写过期结果',()=>{
  for(const id of ['iron_sword','gale_dualblade']){
    const gear=owner();
    gear.grantWeapon(id);
    const traits={attack:1,haste:4,critical:0};
    gear.prepare({...gear.read(),equip:id,duplicate:id,traits}).apply();
    gear.selectKit(7);
    assert.match(gear.workOnKit('reroll:critical',never),/没有/);
    assert.equal(gear.workOnKit('reroll:haste',high),'');
    const current=gear.read().equipment.copies.items[0];
    assert.deepEqual(current.traits,{...traits,haste:8});
    assert.match(gear.workOnKit('reroll:attack',()=>{gear.setLocked(current.serial,true);return .95}),/变化/);
    assert.equal(gear.read().equipment.copies.items[0].locked,true);
    assert.equal(gear.read().equipment.copies.items[0].traits.attack,1);
  }
});

test('长枪只重掷原有锋锐或疾风，狼牙保留且无随机消耗',()=>{
  for(const [source,action,roll] of [
    ['edge','reroll:attack','edge3'],['wind','reroll:haste','wind3'],['wolfKing','reroll:attack','fang']]){
    const gear=owner();
    gear.collectSpear(()=>0,source);
    gear.cycleWeapon(0);gear.selectKit(7);
    const {selectedSerial}=gear.read().equipment.finds;
    if(source==='wolfKing')assert.match(gear.workOnKit(action,never),/没有/);
    else assert.equal(gear.workOnKit(action,high),'');
    const after=gear.read().equipment.finds;
    assert.equal(after.selectedSerial,selectedSerial);
    assert.equal(after.selected,roll);
    assert.equal(after.instances[0].roll,roll);
    assert.deepEqual(after.rolls,[roll]);
  }
});
