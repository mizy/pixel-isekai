import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile:false })).module;
const { createSession } = await load('application');
const { ST } = await load('story');

function setup(t,input={}) {
  const runtime=createSession(44,1024*1024);
  const world={playerSpawn:{x:80,y:100},portal:{x:80,y:100},miniCanvas:{},
    npcSpawns:[],monsterSpawns:[],objectInteractables:[],tileKindAt:()=> 'grass',isSolidAt:()=>false,circleBlocked:()=>false,navigation:{start(){},dispose(){}}};
  const g=Game({}, {}, input, {...runtime,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.slots={writeSlot(){return true}};g.mode='play';g.activeSlot=0;
  g.quests.restore({...g.quest,stage:ST.ANCHORS});g.gear.grantWeapon();
  g.gear.grantWeapon('iron_sword',false);
  g.gear.grantWeapon('gale_dualblade');
  g.inventory.grant({coin:100,herb:2,gel:12,ear:11});g.openForge();
  g.frameForTest=fn=>runtime.advance(1/60,fn);
  return g;
}

const {createSlotStore,defaultSave,parseSaveJson}=await load('saves');
const skills=['fire','parry','dodge'];
test('商购基础弓和同名副本分别存读，缺失序号不能借用基础弓',t=>{
  const g=setup(t);
  g.transact({kind:'buy',id:'reed_shortbow'});
  const gear=g.gear;
  assert.equal(gear.read().equipment.weapon,'reed_shortbow');
  assert.ok(gear.setLoadout('A',skills));
  const copy=gear.collectHunt('reed_shortbow','elite',()=>0);
  gear.cycleWeapon(0);
  gear.setLocked(copy.serial,true);
  assert.ok(gear.setLoadout('B',skills));
  const data=JSON.parse(JSON.stringify({...defaultSave(0),...gear.read()}));
  gear.restore(parseSaveJson(JSON.stringify(data),0).data);
  assert.ok(gear.useLoadout('A'));
  assert.equal(gear.read().equipment.copies.selected,undefined);
  assert.ok(gear.useLoadout('B'));
  assert.equal(gear.read().equipment.copies.selected,copy.serial);
  assert.ok(gear.isLocked(copy.serial));
  delete data.equipment.loadouts.B.serial;
  const sets=parseSaveJson(JSON.stringify(data),0).data.equipment.loadouts;
  assert.ok(sets.A);
  assert.equal(sets.B,undefined);
});
test('购买断写、保存中重入与重试均只扣一份',t=>{
  const g=setup(t),before=g.items.coin;
  const buy=()=>g.transact({kind:'buy',id:'reed_shortbow'});
  g.slots={writeSlot:()=>false};
  assert.match(buy(),/保存失败/);
  assert.equal(g.items.coin,before);
  assert.ok(!g.ownedWeapons.includes('reed_shortbow'));
  g.slots={writeSlot(){assert.match(g.transact({kind:'potion'}),/交易中/);return true}};
  buy();buy();
  assert.equal(g.items.coin,before-20);
});
test('上一有效存档只在当前损坏时恢复，删除清除备份，不串槽',()=>{
  const map=new Map();
  const store=createSlotStore(()=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}));
  const save=defaultSave(0);
  save.items={...save.items,coin:11};
  assert.ok(store.writeSlot(0,save));
  save.items={...save.items,coin:18};
  assert.ok(store.writeSlot(0,save));
  assert.equal(store.readSlot(0).items.coin,18);
  map.set('pixel-isekai-save-slot-0','{');
  assert.equal(store.readSlot(0)?.items.coin,11);
  assert.equal(store.readSlot(1),null);
  store.deleteSlot(0);
  assert.equal(map.size,0);
});

test('破坏的罐子跨切区与存读保留，重开不串档，飞行石头不入档',t=>{
  const g=setup(t);
  const hitJar=()=>{
    const hit=g.physics.trace({x:3070,y:2662},{x:3130,y:2662});
    assert.ok(hit);
    assert.ok(g.physics.projectile(hit,{kind:'arrow'},{vx:360,vy:0},{owner:1}));
  };
  const jar=()=>g.physics.read().find(b=>b.appearance==='jar');
  assert.ok(jar());
  hitJar();
  assert.ok(!jar());
  const save=g.collectSave(0);
  assert.deepEqual(save.worldProps,[{id:'jar@3100,2670',gone:true}]);
  g.resetScene();
  assert.ok(!jar());
  g.resetRun();
  assert.ok(jar());
  const result=parseSaveJson(JSON.stringify(save),0);
  assert.ok(result.ok,result.error);
  g.applySave(result.data);
  assert.ok(!jar());
  g.applySave(defaultSave(0));
  assert.ok(jar());
});
test('落稳木箱可恢复，非法标识和越界位置不生效',t=>{
  const g=setup(t);
  const box=()=>g.physics.read().find(b=>b.appearance==='crate');
  const hit=g.physics.trace({x:3070,y:2631},{x:3130,y:2631});
  assert.ok(g.physics.projectile(hit,{kind:'arrow'},{vx:125,vy:0},{owner:1}));
  for(let i=0;i<180;i++)g.updateProjectiles(1/60);
  const x=box().x;
  assert.ok(x>3100);
  const data=parseSaveJson(JSON.stringify(g.collectSave(0)),0).data;
  assert.equal(data.worldProps[0].x,x);
  g.applySave(data);
  assert.equal(box().x,x);
  const broken={...data,worldProps:[{id:'crate@3100,2640',gone:false,x:-1,y:2},{id:'stone@3148,2504',gone:true}]};
  assert.equal(parseSaveJson(JSON.stringify(broken),0).data.worldProps,undefined);
});
test('可选动作按距离排序，离开、同名替换或重复采集都不再生效',t=>{
  const g=setup(t);
  const herb={kind:'herb',id:'herb_0',r:16,x:g.player.x,y:g.player.y,label:'月光草',herbActive:true};
  g.interactables=[herb,{...herb,id:'herb_1',x:herb.x+6}];
  g.mode='play';
  const old=g.items.herb;
  assert.deepEqual(g.nearbyInteractions().map(it=>it.id),['herb_0','herb_1']);
  assert.ok(Object.isFrozen(g.nearbyInteractions()[0]));
  g.interact({...herb});
  herb.x+=50;g.interact(herb);
  assert.equal(g.items.herb,old);
  herb.x-=50;
  const [a,b]=g.nearbyInteractions();
  assert.equal(g.selectInteraction({...a}),false);
  assert.equal(g.selectInteraction(b),true);
  assert.equal(g.selectInteraction(b),false);
  assert.equal(g.selectInteraction(a),false);
  const [cancelled]=g.nearbyInteractions();
  g.input.cancelEpoch=()=>1;
  assert.equal(g.selectInteraction(cancelled),false);
  const [prior]=g.nearbyInteractions();
  g.resetScene();
  assert.equal(g.selectInteraction(prior),false);
  g.interact(g.interactables[1]);
  assert.equal(g.items.herb,old+1);
});
test('共享的踢掷命令拒绝目标漂移、越距、重复和释放后的调用',async()=>{
  const {createBattlePhysics}=await load('combat');
  const p={x:10,y:10},free=()=>false,aim={facing:[1,0]};
  const s=createBattlePhysics([{kind:'stone',x:10,y:10},{kind:'stone',x:80,y:10}]);
  try{
    const first=s.propOptions(p,free);
    assert.deepEqual(first.verbs,['kick','throw']);
    assert.equal(s.use('kick',{x:80,y:10},aim,free,1,first.body.id),false);
    assert.equal(s.use('kick',{x:200,y:10},aim,free,1,first.body.id),false);
    assert.ok(s.use('kick',p,aim,free,1,first.body.id));
    assert.equal(s.use('throw',p,aim,free,1,first.body.id),false);
  }finally{s.dispose()}
  assert.equal(s.propOptions(p,free),undefined);
});

test('固定步双击只成交一次，关闭菜单取消本步交易，旧场景无法重放',t=>{
  const g=setup(t);
  let writes=0;
  g.slots={writeSlot(){writes++;return true}};
  const sell=()=>g.transact({kind:'sell',item:'gel'});
  const before=g.items.gel;
  g.frameForTest(()=>{g.submitTrade(sell);g.submitTrade(sell);assert.equal(g.items.gel,before)});
  assert.equal(writes,1);
  const remaining=g.items.gel;
  assert.ok(remaining<before);
  g.frameForTest(()=>{g.submitTrade(sell);g.mode='play'});
  const submit=g.submitTrade;
  g.resetScene();
  submit(sell);
  assert.equal(writes,1);
  assert.equal(g.items.gel,remaining);
});

test('备份占满配额时优先保存，唯一恢复副本不删除，未来版本不回退',()=>{
  const key='pixel-isekai-save-slot-0';
  const map=new Map();
  let denied=false;
  const store=createSlotStore(()=>({
    getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k),
    setItem(k,v){
      if(k===key&&(denied||map.has(key+'-previous')))throw new DOMException('full','QuotaExceededError');
      map.set(k,v);
    },
  }));
  const save=defaultSave(0);
  assert.ok(store.writeSlot(0,save));
  assert.ok(store.writeSlot(0,save));
  assert.equal(map.size,1);
  map.set(key+'-previous',map.get(key));
  map.set(key,JSON.stringify({...save,version:999}));
  assert.equal(store.inspectSlot(0).kind,'unreadable');
  map.set(key,'{');
  denied=true;
  assert.equal(store.writeSlot(0,save),false);
  assert.equal(store.inspectSlot(0).kind,'readable');
});
test('旧打造请求被拒绝，强化长枪断写还原剑盾与材料，重试成功才卸盾',t=>{
  const g=setup(t);
  g.gear.grantWeapon('iron_sword');
  assert.ok(g.gear.toggleShield());
  g.gear.grantWeapon('traveler_spear',false);
  const before=g.rng.gearRolls(),gear=g.gear.read(),items=g.items;
  const upgrade=()=>g.transact({kind:'upgrade',id:'traveler_spear'});
  let writes=0;
  g.slots={writeSlot(){writes++;throw Error('quota')}};
  assert.match(g.transact({kind:'temper',branch:'edge'}),/购买.*掉落/);
  assert.equal(writes,0);
  assert.deepEqual(g.gear.read(),gear);
  assert.deepEqual(g.items,items);
  assert.deepEqual(g.rng.gearRolls(),before);
  assert.match(upgrade(),/保存失败/);
  assert.equal(writes,1);
  assert.deepEqual(g.gear.read(),gear);
  assert.deepEqual(g.items,items);
  assert.deepEqual(g.rng.gearRolls(),before);
  g.slots={writeSlot:()=>true};
  assert.match(upgrade(),/已装备/);
  assert.equal(g.equipment.weapon,'traveler_spear');
  assert.equal(g.equipment.offhand,undefined);
  assert.equal(g.levels.traveler_spear,gear.levels.traveler_spear+1);
  assert.ok(g.items.coin<items.coin && g.items.gel<items.gel);
  assert.deepEqual(g.rng.gearRolls(),before);
});

test('装盾在帧末提交，断写、连段中、关闭面板和过期请求均不影响原配装',t=>{
  const g=setup(t,{takeClick:()=>({x:329,y:235}),wasPressed:()=>false});
  g.gear.grantWeapon('iron_sword');
  g.debugPanel(2);
  g.focus.select('skill',5);
  let writes=0,accept=false;
  g.slots={writeSlot(){writes++;return accept}};
  g.frameForTest(()=>g.updatePanel(0));
  assert.equal(writes,1);
  assert.equal(g.equipment.offhand,undefined);
  accept=true;
  g.motion.startSwing(0,.42,.14,.62);
  g.frameForTest(()=>g.updatePanel(0));
  g.motion.advanceTimers(1);
  g.frameForTest(()=>{g.updatePanel(0);g.mode='play'});
  assert.equal(writes,1);
  g.mode='panel';
  g.frameForTest(()=>{g.updatePanel(0);g.updatePanel(0);assert.equal(writes,1)});
  assert.equal(writes,2);
  assert.equal(g.equipment.offhand,'wood_shield');
  g.frameForTest(()=>{g.updatePanel(0);g.gear.grantWeapon('apprentice_sword')});
  assert.equal(writes,2);
  assert.equal(g.equipment.offhand,'wood_shield');
});
