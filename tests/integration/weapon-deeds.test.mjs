import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';
import {createSimulator} from '../../scripts/simulation/engine.mjs';
const D = await load('data');
const {createEquipment} = await load('equipment');
const {createBattleActions} = await load('combat');
const {defaultSave,parseSaveJson} = await load('saves');
const elite = () => ({kind:'forest_wolf', elite:true});
const king = () => ({...elite(), wolfKing:true});

function spear() {
  const g = createEquipment();
  g.grantWeapon();
  for(let i=0;i<2;i++)g.collectSpear(()=>0,'edge','boss');
  g.cycleWeapon(0);
  const save=g.read(), finds=save.equipment.finds;
  g.restore({...save,equipment:{...save.equipment,finds:{...finds,instances:finds.instances.map(i=>({...i,rank:2}))}}});
  return g;
}
function strike(a,stage=0){
  const action={};
  a.recordSwing(action,stage);
  return (m,defeated=false)=>a.weaponContact(action,m,defeated);
}
test('贯月要求同一前刺命中不同敌人且至少斩杀精英，先后顺序无关，劈扫、跨场、误杀和重复不计',()=>{
  const g=spear();
  const a=createBattleActions(undefined,g.wielded);
  let hit=strike(a);
  const m=elite();
  assert.equal(hit(m,true),undefined);
  assert.equal(hit(m,true),undefined);
  a.clear();
  assert.equal(hit({},true),undefined);
  const sweep=strike(a,2);
  assert.equal(sweep(m,true),undefined);
  assert.equal(sweep({},true),undefined);
  hit=strike(a);
  assert.equal(hit(m),undefined);
  assert.equal(hit({},true),undefined);
  assert.equal(strike(a)({},true),undefined);
  for(const reverse of [false,true]){
    const contact=strike(a,Number(reverse));
    assert.equal(contact(reverse?{}:m,true),undefined);
    const proof=contact(reverse?m:{},true);
    assert.equal(proof.deed,'pierce');
    assert.ok(proof.first);
    assert.equal(contact(elite(),true),undefined);
  }
  const proof=strike(a);
  proof(m,true);
  const stamped=proof({});
  assert.ok(g.awardWeapon(stamped.item,stamped.deed));
  assert.equal(g.awardWeapon(stamped.item,'riposte'),false);
  hit=strike(a,1);
  hit({});
  const next=hit({});
  assert.equal(next.deed,'pierce');
  assert.equal(next.first,false);
  a.dispose();
  assert.equal(strike(a)(m,true),undefined);
});

test('回牙只承认同一来袭者，一秒止，换武器、退场、重挂实体和反伤击杀不算追刺',()=>{
  const g=spear(), boss=king();
  const slots=new Map([[boss,{}]]);
  const a=createBattleActions(m=>slots.get(m)??m,g.wielded);
  a.counterWindow(boss);
  assert.equal(strike(a)(king(),true),undefined);
  a.advanceShield(1,false);
  assert.equal(strike(a)(boss,true),undefined);
  a.counterWindow(boss);
  slots.set(boss,{});
  assert.equal(strike(a)(boss,true),undefined);
  a.counterWindow(boss);
  a.clear();
  assert.equal(strike(a)(boss,true),undefined);
  a.counterWindow(boss);
  g.cycleWeapon(0);
  assert.equal(strike(a)(boss,true),undefined);
  a.advanceShield(.02,false);
  g.cycleWeapon(0);
  assert.equal(strike(a)(boss,true),undefined);
  a.counterWindow(boss);
  a.advanceShield(.99,false);
  const proof=strike(a,1)(boss,true);
  assert.equal(proof.deed,'riposte');
  assert.equal(g.awardWeapon(proof.item,proof.deed),true);
  assert.equal(g.honor(proof.item.serial).title.name,'回牙');
  assert.equal(strike(a)(boss,true),undefined);
  a.counterWindow(boss);
  assert.equal(strike(a)(boss).first,false);
  const contact=strike(a);
  contact({});
  assert.equal(contact(elite(),true),undefined);
});

test('同名枪分别获名，换装、锁定、重铸和存档保持来源，旧箭与旧编号不得污染新物品',()=>{
  const g=spear(),a=createBattleActions(undefined,g.wielded);
  const set=(key)=>g.setLoadout(key,['dodge','parry','fire']);
  assert.ok(set('A'));
  const active=g.wielded();
  assert.equal(g.awardWeapon(active,'finish'),false);
  assert.ok(g.awardWeapon(active,'pierce'));
  assert.ok(g.setLocked(active.serial,true));
  assert.equal(g.honor(active.serial).title.name,'贯月');
  g.cycleWeapon(0);
  assert.equal(g.wielded().deed,undefined);
  assert.ok(set('B'));
  const b=g.wielded();
  assert.ok(g.awardWeapon(b,'riposte'));
  assert.ok(g.useLoadout('A'));
  assert.equal(g.wielded().deed,'pierce');
  g.setLocked(active.serial,false);
  g.selectKit(7);
  assert.equal(g.workOnKit('reroll:attack',()=>.999),'');
  const data=parseSaveJson(JSON.stringify({...defaultSave(0),...g.read()}),0).data;
  assert.ok(data);
  const hit=strike(a);
  g.restore(data);
  assert.equal(g.honor(active.serial).source,'首领');
  hit(elite(),true);
  assert.equal(hit({}),undefined);
  assert.equal(g.wielded().deed,'pierce');
  assert.ok(g.useLoadout('B'));
  assert.equal(g.wielded().deed,'riposte');
  assert.ok(g.requestRemoval(active.serial));
  assert.ok(g.confirmRemoval(active.serial));
  g.collectSpear(()=>0,'edge');
  assert.equal(g.honor(active.serial).title,undefined);
  assert.equal(g.useLoadout('A'),false);
  const save=g.read(), finds=save.equipment.finds;
  const rows=finds.instances.map(i=>({...i,rank:2,deed:i.serial===active.serial?'finish':'fake',name:'外挂'}));
  g.restore({...save,equipment:{...save.equipment,finds:{...finds,instances:rows}}});
  assert.equal(g.honor(active.serial).title,undefined);
  assert.equal(g.honor(b.serial).title,undefined);
  assert.equal(g.read().equipment.finds.instances.some(i=>i.name),false);
});

test('满阶再铸、猎装第三击认真实精英击杀。普通件和非法功绩不获名',()=>{
  for(const id of ['iron_sword','gale_dualblade',...D.HUNT_WEAPONS]){
    const hunt=D.isHuntWeapon(id);
    const item={id,serial:hunt?D.HUNT_START:D.COPY_START,rank:2,...(hunt?{
      hunt:{attack:2,haste:8,critical:0,finisher:0},origin:'elite'}:{traits:D.forgeTraits(.25)})};
    const g=createEquipment();g.grantWeapon();g.grantWeapon(id);
    const before=g.read();
    const load=(value)=>g.restore({...before,equipment:{...before.equipment,weapon:id,copies:{
      items:[value],selected:item.serial,base:{iron_sword:0,gale_dualblade:0}}}});
    load({...item,rank:1,deed:'finish'});
    const a=createBattleActions(undefined,g.wielded);
    assert.equal(g.wielded().deed,undefined);
    assert.equal(strike(a,2)(elite(),true),undefined);
    load({...item,deed:'riposte'});
    assert.equal(g.wielded().deed,undefined);
    assert.equal(strike(a,0)(elite(),true),undefined);
    assert.equal(strike(a,2)({},true),undefined);
    const hit=strike(a,2);
    assert.equal(hit(elite()),undefined);
    const proof=hit(king(),true);
    assert.equal(proof.deed,'finish');
    assert.ok(g.awardWeapon(proof.item,proof.deed));
    const data=parseSaveJson(JSON.stringify({...defaultSave(0),...g.read()}),0).data;
    g.restore(data);
    assert.equal(g.wielded().deed,'finish');
    assert.equal(g.honor(item.serial).source,hunt?'精英':'铁砧');
    assert.equal(strike(a,2)({}).first,false);
  }
});

test('弓箭离弦后分解并重用原编号，即使新弓同款同阶也不会继承旧箭的击杀',()=>{
  const g=createEquipment();g.grantWeapon();
  const a=createBattleActions(undefined,g.wielded);
  const bow=()=>{
    const b=g.collectHunt('hunting_bow','boss',()=>.999);
    g.cycleWeapon(0);g.selectKit(7);
    for(let i=0;i<2;i++)assert.equal(g.workOnKit('temper',assert.fail),'');
    assert.equal(g.wielded().rank,2);
    return b.serial;
  };
  const nr=bow(), old=g.wielded(), flight=strike(a,2);
  g.cycleWeapon(0);
  assert.ok(g.requestRemoval(nr));
  assert.ok(g.confirmRemoval(nr));
  assert.equal(bow(),nr);
  assert.notEqual(old.life,g.wielded().life);
  assert.equal(flight(elite(),true),undefined);
  assert.equal(g.awardWeapon(old,'finish'),false);
  assert.equal(g.honor(nr).title,undefined);
});

test('仿真拳套、棍和弓同一动作结算反馈，专名不改变伤害、时刻或随机结果',()=>{
  const sim=createSimulator();
  const trial=(weapon,deed,extra={})=>sim.run({seed:1,seconds:3,units:[
    {type:'hero',team:'A',ai:'aggressive',at:[220,154],weapon,refine:2,deed,
      hunt:{attack:2,haste:12,critical:2,finisher:0},skillSlots:[],level:1,...extra},
    {type:'goblin_king',team:'B',ai:'dummy',at:[244,154]}]},{replay:true}).replay;
  const traces=r=>r.events.filter(e=>e.kind==='arc'&&e.value?.maxT===.19);
  const contacts=r=>r.events.filter(e=>e.kind==='hit');
  for(const weapon of D.HUNT_WEAPONS){
    const base=trial(weapon),named=trial(weapon,'finish');
    assert.deepEqual(contacts(named),contacts(base));
    assert.deepEqual(named.result,base.result);
    assert.equal(traces(base).length,0);
    assert.ok(traces(named).length);
    assert.equal(traces(named)[0].tick,contacts(named)[2].tick);
    assert.equal(traces(named)[0].value.color,D.weaponTitle(weapon,'finish').color);
    assert.throws(()=>trial(weapon,'riposte'),/deed/);
    assert.throws(()=>trial(weapon,'finish',{refine:1}),/deed/);
  }
});

test('疾风与锋锐共用铁砧和首领词条池，来源来自实际入手渠道，不能按词条推测',()=>{
  for (const style of ['wind','edge']) {
    const g=createEquipment();g.grantWeapon();
    for(const source of ['boss','forge',undefined])g.collectSpear(()=>0,style,source);
    assert.equal(new Set(g.read().equipment.finds.rolls).size,1);
    g.restore(parseSaveJson(JSON.stringify({...defaultSave(0),...g.read()}),0).data);
    assert.deepEqual([1,2,3].map(i=>g.honor(i).source),['首领','铁砧','旧藏']);
  }
});
