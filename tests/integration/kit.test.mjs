import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile:false })).module;
const { createSession } = await load('application');
const { ST } = await load('story');
const { createEquipment }=await load('equipment');
const { readKit,kitBonus,forgeQuality }=await load('data');

function setup(t, both=true, input={}, forge) {
  const runtime=createSession(44,1024*1024);
  const world={playerSpawn:{x:80,y:100},portal:{x:80,y:100},miniCanvas:{},
    npcSpawns:[],monsterSpawns:[],objectInteractables:[],tileKindAt:()=> 'grass',circleBlocked:()=>false,navigation:{start(){},dispose(){}}};
  const streams=forge ? {...runtime.streams,forge} : runtime.streams;
  const g=Game({}, {}, input, {...runtime,streams,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.slots={writeSlot(){return true}};g.mode='play';g.activeSlot=0;
  g.quests.restore({...g.quest,stage:ST.ANCHORS});g.gear.grantWeapon();
  if(both)g.gear.grantWeapon('iron_sword',false);
  g.gear.grantWeapon('gale_dualblade');
  g.inventory.grant({coin:100,herb:2,gel:12,ear:11});g.openForge();
  return g;
}
const no=()=>assert.fail('unexpected draw');
function menu(t){
  let click;
  const g=setup(t,true,{takeClick:()=>click,wasPressed:()=>false},()=>0);
  g.debugPanel(2);
  const tap=(x,y)=>{click={x,y};g.updatePanel(0)};
  tap(80,78);
  return {g,tap};
}

test('衣裤确认与支付绑定原件，切页取消，制作、强化、分解和存档失败不丢物资',t=>{
  const {g,tap}=menu(t);
  const funds=g.items,before=g.gear.read();
  tap(300,180);
  assert.equal(g.gear.pendingWork(),'银鬃甲');
  tap(32,24);
  assert.equal(g.gear.pendingWork(),undefined);
  tap(165,24);tap(80,78);
  g.slots={writeSlot:()=>false};
  tap(300,180);tap(300,125);
  assert.match(g.panelMsg,/保存失败/);
  assert.deepEqual(g.items,funds);assert.deepEqual(g.gear.read(),before);
  g.slots={writeSlot:()=>true};
  tap(300,180);tap(300,125);
  assert.equal(g.items.coin,funds.coin-8);
  assert.equal(g.items.gel,funds.gel-2);
  tap(300,230);tap(350,125);
  assert.equal(g.equipment.kit.items[0].rank,1);
  assert.equal(g.items.coin,funds.coin-14);
  tap(366,185);tap(435,185);
  assert.equal(g.gear.pendingWork(),undefined);
  tap(366,185);tap(288,185);tap(435,185);
  assert.equal(g.gear.pendingWork(),undefined);
  tap(288,185);tap(435,185);
  assert.equal(g.gear.pendingWork(),'salvage');
  tap(350,125);
  assert.equal(g.equipment.kit,undefined);
  assert.equal(g.items.gel,funds.gel-2);
});

test('印记配方保底稀有，锁与切换存档不复制词条，实战护甲最低扣一',t=>{
  const {g,tap}=menu(t);
  g.gear.collectKit('星火戒',()=>0);
  tap(405,185);tap(408,126);
  const bag=g.equipment.kit;
  assert.equal(bag.marks,0);
  assert.equal(bag.items[1].style,'星火甲');
  assert.equal(forgeQuality(bag.items[1].traits),'稀有');
  for(const x of [80,126]){tap(x,78);tap(36,160);tap(292,185)}
  assert.deepEqual(g.buildInventory().equips.map(e=>e.slot),['武器','衣服','裤子','饰品','靴子']);
  assert.deepEqual(g.buildInventory().equips.slice(1,3).map(e=>e.name),['星火衣','星火裤']);
  const b=kitBonus(g.equipment.kit);
  assert.equal(b.ember,2);assert.equal(b.guard,1);
  assert.equal(g.fireballDamage(),7+b.spell);
  assert.ok(b.spell>=3);
  g.mode='play';
  for(const [d,expected] of [[12,11],[1,1]]){
    g.motion.interrupt(0);
    const hp=g.player.hp;
    g.damagePlayer(d,null);
    assert.equal(g.player.hp,hp-expected);
  }
});

test('首领掉落完整 960 桶和满栏印记保护，拒绝错误槽号、重复、错穿和虚假传奇',()=>{
  const counts={};
  const gear=createEquipment();
  for(let i=0;i<960;i++){
    gear.reset();gear.collectKit('银鬃甲',()=>(i+0.5)/960);
    const q=forgeQuality(gear.read().equipment.kit.items[0].traits);
    counts[q]=(counts[q]??0)+1;
  }
  assert.deepEqual(counts,{稀有:720,史诗:216,传奇:24});
  for(let i=1;i<6;i++)gear.collectKit('星火戒',()=>0);
  const {items}=gear.read().equipment.kit;
  gear.collectKit('银鬃甲',no);
  assert.deepEqual(gear.read().equipment.kit,{items,marks:8});
  assert.match(gear.workOnKit('银鬃戒',no),/满/);
  const item=items[0];
  const bad={items:[item,item,{...item,slot:7},{...item,slot:2,traits:{attack:1,haste:10,critical:6}}],
    marks:1000,armor:2,ring:1};
  assert.deepEqual(readKit(bad),{items:[item],marks:0});
  assert.equal(readKit(null),undefined);
});

test('同名武器淬炼只提升当前实例，普通七次到传奇，满值和锁定不消耗',t=>{
  const g=setup(t,true,{},()=>0);
  for(let i=0;i<2;i++)g.transact({kind:'forge',id:'iron_sword',copySlot:g.gear.copySlot()??null});
  const gear=g.gear;
  const {selected,items}=g.equipment.copies;
  const other=items.find(i=>i.serial!==selected);
  assert.ok(selected&&other);
  for(let i=0;i<7;i++)gear.collectKit('银鬃甲',()=>0);
  for(let i=0;i<7;i++)assert.equal(gear.workOnKit('weapon',()=>0),'');
  assert.equal(forgeQuality(g.weaponDef().traits),'传奇');
  const after=g.equipment;
  assert.equal(after.kit.marks,1);
  assert.deepEqual(after.copies.items.find(i=>i.serial!==selected),other);
  assert.match(gear.workOnKit('weapon',no),/传奇/);
  assert.equal(g.equipment,after);
  gear.selectKit(1);gear.workOnKit('lock',no);
  assert.match(gear.workOnKit('polish',no),/解锁/);
  assert.match(gear.workOnKit('salvage',no),/解锁/);
  assert.equal(g.equipment.kit.marks,1);
});

test('旧档衣裤按真实槽号分开穿脱，跨栏撤销分解且不改护符或外观',t=>{
  const {g,tap}=menu(t);
  const traits={attack:1,haste:4,critical:3};
  const original=g.gear.read();
  const kit={armor:5,ring:2,marks:3,items:[
    {slot:2,style:'银鬃戒',traits,rank:2,locked:true},
    {slot:5,style:'银鬃甲',traits,rank:1},
    {slot:6,style:'星火甲',traits,rank:0},
  ]};
  g.gear.restore({...original,equipment:{...original.equipment,amulet:true,kit}});
  tap(80,78);
  assert.equal(g.buildInventory().kit.selected,5);
  assert.deepEqual(g.buildInventory().equips.slice(1,4).map(e=>e.name),['银鬃衣','银鬃裤','星辉护符']);
  tap(91,160);tap(435,185);
  assert.equal(g.gear.pendingWork(),'salvage');
  tap(126,78);
  assert.equal(g.gear.pendingWork(),undefined);
  assert.equal(g.buildInventory().kit.selected,2);
  tap(350,125);
  assert.deepEqual(g.equipment.kit,kit);
  tap(80,78);tap(91,160);tap(292,185);
  assert.equal(g.equipment.kit.armor,6);
  assert.equal(g.equipment.kit.ring,2);
  assert.equal(g.equipment.amulet,true);
  assert.equal(g.equipment.outfit,original.equipment.outfit);
  assert.deepEqual(g.equipment.kit.items,kit.items);
});

test('穿衣与强化只改变生命上限，卸衣不回血，写盘失败还原被截断的当前血量',t=>{
  const {g,tap}=menu(t);
  const base=g.player.maxHp;
  tap(300,180);tap(300,125);
  tap(288,185);
  assert.equal(g.player.maxHp,base+4);
  assert.equal(g.player.hp,base);
  tap(300,230);tap(350,125);
  tap(300,230);tap(350,125);
  assert.equal(g.player.maxHp,base+12);
  assert.equal(g.player.hp,base);
  assert.equal(g.buildInventory().attributes.vitality,3);
  g.vitals.refill();
  g.slots={writeSlot:()=>false};
  tap(288,185);
  assert.match(g.panelMsg,/保存失败/);
  assert.equal(g.equipment.kit.armor,1);
  assert.deepEqual([g.player.hp,g.player.maxHp],[base+12,base+12]);
  g.slots={writeSlot:()=>true};
  tap(288,185);
  assert.deepEqual([g.player.hp,g.player.maxHp],[base,base]);
  for(let i=0;i<3;i++){tap(288,185);tap(288,185)}
  assert.deepEqual([g.player.hp,g.player.maxHp],[base,base]);
  assert.equal(g.buildInventory().attributes.vitality,0);
});

test('衣裤重铸可以取消，真实保存失败归还材料，成功仅收一次，选词与确认不重叠',t=>{
  let click,draws=0;
  const g=setup(t,true,{takeClick:()=>click,wasPressed:()=>false},()=>{draws++;return .999});
  g.gear.collectKit('星火甲',()=>1.5/960); // mask 101, attack 1 and mana 0.1
  assert.equal(g.equipment.kit.items[0].traits.attack,1);
  g.debugPanel(2);
  const tap=(x,y)=>{click={x,y};g.updatePanel(0)};
  tap(80,78);tap(36,162);tap(288,185);
  const before=g.gear.read(),funds=g.items;
  const choose=()=>{tap(411,232);tap(327,183);tap(295,129)};
  choose();
  assert.equal(g.gear.pendingWork(),'reroll:attack');
  tap(295,129);
  assert.equal(g.gear.pendingWork(),undefined);
  choose();tap(293,235);tap(311,235);
  assert.equal(g.gear.pendingWork(),undefined);
  assert.equal(draws,0);
  assert.deepEqual(g.items,funds);
  g.slots={writeSlot:()=>false};
  choose();tap(415,235);
  assert.match(g.panelMsg,/保存失败/);
  assert.equal(draws,1);
  assert.deepEqual(g.gear.read(),before);assert.deepEqual(g.items,funds);
  g.slots={writeSlot:()=>true};
  choose();tap(415,235);
  assert.equal(draws,2);
  assert.equal(g.items.coin,funds.coin-4);
  assert.equal(g.items.gel,funds.gel-1);
  assert.equal(g.equipment.kit.marks,before.equipment.kit.marks);
  const selected=g.equipment.kit.items[0],original=before.equipment.kit.items[0];
  assert.deepEqual(selected,{...original,traits:{...original.traits,attack:2}});
  assert.equal(g.equipment.kit.armor,1);
});

test('收起武器后可确认整套穿戴，按目标武器判断战技，取消与写盘失败均保留空手',t=>{
  const {g,tap}=menu(t);
  const skills=['jump_slash','parry','dodge'];
  assert.ok(g.gear.setLoadout('A',skills));
  const weapon=g.equipment.weapon;
  assert.ok(g.gear.toggleWeapon());
  const empty=g.gear.read(),old=g.progression.read();
  tap(304,232);tap(302,232);
  assert.equal(g.gear.pendingWork(),'useA');
  tap(350,234);
  assert.equal(g.gear.pendingWork(),undefined);
  assert.deepEqual(g.gear.read(),empty);
  g.slots={writeSlot:()=>false};
  tap(302,232);tap(350,126);
  assert.match(g.panelMsg,/还原/);
  assert.deepEqual(g.gear.read(),empty);
  assert.deepEqual(g.progression.read(),old);
  g.slots={writeSlot:()=>true};
  tap(302,232);tap(350,126);
  assert.equal(g.equipment.weapon,weapon);
  assert.equal(g.equipment.sheathed,false);
  assert.deepEqual(g.skillSlots,skills);
});

test('收起武器不能覆盖方案，换装不绕过等级或学习条件，提示具体缺失技能',t=>{
  const {g,tap}=menu(t);
  assert.ok(g.gear.setLoadout('A',['starlight','dodge','parry']));
  assert.ok(g.gear.setLoadout('B',['parry','fire','dodge']));
  assert.ok(g.gear.toggleWeapon());
  const empty=g.gear.read(),prior=g.progression.read();
  let writes=0;
  g.slots={writeSlot(){writes++;return true}};
  tap(304,232);
  for(const [x,y,why] of [[302,185,/装备武器/],[302,232,/星辉护体/],[409,232,/火球术/]]){
    tap(x,y);tap(350,126);
    assert.match(g.panelMsg,why);
    assert.deepEqual(g.gear.read(),empty);
    assert.deepEqual(g.progression.read(),prior);
    assert.equal(writes,0);
  }
});
