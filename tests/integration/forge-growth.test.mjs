import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile:false })).module;
const { createSession } = await load('application');
const { ST } = await load('story');
const { drawForge } = await load('ui');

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
test('强化非当前装备：同一目标前后数值，不把换武器显示成升级，显示成功后自动换装',t=>{
  const g=setup(t);
  g.focus.select('forge',3);
  const view=g.forgeView();
  assert.equal(view.details[0],'当前目标：铁剑  攻+5  速×0.86  暴12%');
  assert.equal(view.details[1],'强化后：铁剑 +1  攻+7  速×0.86  暴12%');
  assert.match(view.footer,/现装备：疾风双刃 · 成功后切换至目标武器/);
  assert.equal(g.weaponDef().id,'gale_dualblade'); assert.equal(g.levels.iron_sword,0);
  assert.equal(g.transact({kind:'upgrade',id:'iron_sword'}),'铁剑 +1 · 已装备');
  assert.equal(g.weaponDef().id,'iron_sword');assert.equal(g.weaponDef().atkBonus,7);
  assert.deepEqual([g.items.coin,g.items.ear,g.items.gel],[92,10,10]);
});
test('双刃先升一级，缺草保留理论预览但不消费，取得材料后再升且封顶不虚报',t=>{
  const g=setup(t);
  g.focus.select('forge',4);
  const start=g.forgeView();
  assert.equal(start.details[0],'当前目标：疾风双刃  攻+3  速×1.28  暴22%');
  assert.match(start.details[1],/强化后：疾风双刃 \+1 .*暴30%/);
  assert.match(start.rows.find(r=>r.name==='月光草').source,/药园.*钓鱼/);
  g.transact({kind:'upgrade',id:'gale_dualblade'});
  assert.equal(g.levels.gale_dualblade,1);
  assert.equal(Math.round(g.weaponDef().crit*100),30);
  const missing=g.forgeView();
  assert.match(missing.details[1],/疾风双刃 \+2 .*暴38%/);
  assert.equal(missing.error,'缺 月光草1');
  const before={...g.items};
  assert.equal(g.transact({kind:'upgrade',id:'gale_dualblade'}),'缺 月光草1');
  assert.deepEqual(g.items,before);
  g.inventory.grant({herb:1});
  assert.equal(g.forgeView().error,'');
  g.transact({kind:'upgrade',id:'gale_dualblade'});
  assert.equal(g.levels.gale_dualblade,2);
  assert.equal(Math.round(g.weaponDef().crit*100),38);
  assert.deepEqual([g.items.coin,g.items.herb,g.items.gel],[76,0,8]);
  const max=g.forgeView();assert.equal(max.details[1],'已满级 · 无下一等级');assert.equal(max.error,'已强化至满级');assert.deepEqual(max.rows,[]);assert.equal(max.footer,'已满级 · 不会消耗材料');
  const final={...g.items};g.transact({kind:'upgrade',id:'gale_dualblade'});assert.deepEqual(g.items,final);
});
test('未持有的强化目标不展示虚假的升级收益；实际绘制保持缺料和切换目标提醒',t=>{
  const g=setup(t,false);g.focus.select('forge',3);
  const view=g.forgeView();assert.equal(view.details[0],'当前目标：未持有');assert.equal(view.details[1],'先取得该武器');assert.equal(view.error,'先取得这把武器');
  const drawn=[];
  const ctx={globalAlpha:1,fillRect(){},strokeRect(){},drawImage(){},strokeText(){},measureText:text=>({width:[...text].length*5}),fillText(text){drawn.push(text)}};
  drawForge(ctx,{panel:{}},view);
  assert.ok(drawn.includes('暂不可制作'));assert.ok(drawn.includes('先取得该武器'));
  assert.ok(drawn.some(x=>x.includes('当前目标：未持有')));
  assert.equal(g.weaponDef().id,'gale_dualblade');
});

test('狼牙强化保留编号，单把独立等级，复战不重复发狼牙，满级不扣料',t=>{
  const g=setup(t);
  g.gear.collectSpear(()=>0,'wolfKing');
  g.gear.cycleWeapon(0);
  g.focus.select('forge',8);
  const view=g.forgeView();
  assert.match(view.tip,/#7 · 单把强化/);
  assert.match(view.details[1],/狼牙·旅者长枪 \+1/);
  const upgrade={kind:'upgrade',id:'traveler_spear'};
  const power=g.weaponDef().atkBonus;
  const serial=g.equipment.finds.selectedSerial;
  g.transact(upgrade);
  assert.equal(g.weaponDef().atkBonus,power+1);
  assert.deepEqual([g.items.coin,g.items.ear,g.items.gel],[92,10,10]);
  g.gear.collectSpear(()=>0,'wolfKing');
  assert.equal(g.equipment.finds.selectedSerial,serial);
  assert.deepEqual(g.equipment.finds.rolls.filter(r=>r==='fang'),['fang']);
  assert.equal(g.equipment.finds.rolls.length,2);
  g.gear.cycleWeapon(0);
  assert.notEqual(g.equipment.finds.selectedSerial,serial);
  assert.equal(g.levels.traveler_spear,0);
  assert.doesNotMatch(g.weaponDef().name,/\+1/);
  g.transact(upgrade);
  assert.equal(g.levels.traveler_spear,1);
  g.gear.cycleWeapon(0);
  assert.equal(g.equipment.finds.selectedSerial,serial);
  assert.equal(g.weaponDef().atkBonus,power+1);
  g.transact(upgrade);
  assert.equal(g.weaponDef().atkBonus,power+2);
  assert.equal(g.transact(upgrade),'已强化至满级');
  assert.deepEqual([g.items.coin,g.items.ear,g.items.gel],[68,7,6]);
});

test('分解两把备用长枪可支付一次强化的凝胶，满库存保留原枪',t=>{
  let click;
  const g=setup(t,true,{takeClick:()=>click,wasPressed:()=>false});
  g.inventory.spend({gel:12});
  g.gear.collectSpear(()=>0,'wind');
  g.gear.cycleWeapon(0);
  g.gear.collectSpear(()=>0,'wind');
  g.gear.collectSpear(()=>0,'edge');
  g.debugPanel(2);
  function tap(x,y){click={x,y};g.updatePanel(0);}
  function salvage(){
    tap(34,159);
    tap(286,235);
    assert.ok(g.gear.pendingRemoval());
    tap(372,176);
  }
  const upgrade={kind:'upgrade',id:'traveler_spear'};
  for(const count of [1,2]){
    assert.match(g.transact(upgrade),/缺.*凝胶/);
    salvage();
    assert.equal(g.items.gel,count);
    assert.equal(g.equipment.finds.selectedSerial,1);
    assert.equal(g.equipment.finds.instances.length,3-count);
  }
  g.transact(upgrade);
  assert.deepEqual([g.items.gel,g.items.coin,g.items.ear,g.levels.traveler_spear],[0,92,10,1]);
  g.gear.collectSpear(()=>0,'elite');
  g.inventory.grant({gel:9999});
  const before=g.gear.read();
  salvage();
  assert.equal(g.panelMsg,'凝胶已满，已保留长枪');
  assert.equal(g.items.gel,9999);
  assert.equal(g.gear.read(),before);
  assert.equal(g.gear.pendingRemoval(),undefined);
});

test('定向打造检查资格、满栏和存档，失败保留材料与原装备',t=>{
  const g=setup(t);
  const action={kind:'temper',branch:'edge'};
  const funds=g.items;
  assert.equal(g.transact(action),'先取得旅者长枪');
  assert.equal(g.items,funds);
  g.gear.grantWeapon('traveler_spear',false);
  g.focus.select('forge',10);
  const before=g.gear.read();
  assert.deepEqual(g.forgeView().rows.map(r=>r.need),[2,2,12]);
  assert.equal(g.items,funds);
  assert.equal(g.gear.read(),before);
  g.slots={writeSlot:()=>false};
  assert.equal(g.transact(action),'保存失败，已退还材料');
  assert.deepEqual(g.items,funds);
  assert.deepEqual(g.gear.read(),before);
  g.slots={writeSlot:()=>true};
  assert.match(g.transact(action),/锋锐/);
  assert.equal(g.weaponDef().id,'gale_dualblade');
  assert.deepEqual([g.items.coin,g.items.ear,g.items.gel],[88,9,10]);
  for(let i=0;i<5;i++)g.gear.collectSpear(()=>0,'wind');
  const full=g.gear.read(),items=g.items;
  assert.match(g.forgeView().error,/已满/);
  assert.match(g.transact(action),/已满/);
  assert.equal(g.gear.read(),full);
  assert.equal(g.items,items);
});

test('定向预览与拒绝不抽品阶，打造不改变下一次战斗或掉落',t=>{
  const g=setup(t);
  const control=setup(t);
  const action={kind:'temper',branch:'wind'};
  g.focus.select('forge',9);
  g.forgeView();
  assert.equal(g.transact(action),'先取得旅者长枪');
  g.gear.grantWeapon('traveler_spear',false);
  g.forgeView();
  g.forgeView();
  const rank=Math.floor(control.rng.forge()*3)+1;
  g.transact(action);
  assert.equal(g.equipment.finds.rolls[0],'wind'+rank);
  assert.equal(g.rng.forge(),control.rng.forge());
  assert.equal(g.rng.loot(),control.rng.loot());
  assert.equal(g.rng.combat(),control.rng.combat());
});

test('旧编号档按原共享等级恢复，切回基础款、分解及重用空位不串级',async t=>{
  const g=setup(t);
  const {normalizeSave}=await load('saves');
  g.gear.grantWeapon('traveler_spear');
  const old=g.collectSave(0);
  old.levels.traveler_spear=1;
  old.equipment.finds={instances:[1,2].map(serial=>({serial,roll:'edge1'})),selectedSerial:2};
  g.applySave(normalizeSave(old));
  const upgrade={kind:'upgrade',id:'traveler_spear'};
  const power=g.swordDamage();
  assert.deepEqual(g.equipment.finds.instances.map(i=>i.rank),[1,1]);
  assert.equal(g.equipment.finds.baseRank,1);
  const before=g.gear.read(),funds=g.items;
  g.slots={writeSlot:()=>false};
  assert.match(g.transact(upgrade),/已撤销强化/);
  assert.equal(g.gear.read(),before);
  assert.deepEqual(g.items,funds);
  g.slots={writeSlot:()=>true};
  g.transact(upgrade);
  assert.equal(g.swordDamage(),power+1);
  assert.equal(g.gear.preview(0).atkBonus,g.weaponDef().atkBonus-1);
  g.gear.cycleWeapon(0);
  assert.equal(g.swordDamage(),power);
  assert.equal(g.equipment.finds.selectedSerial,1);
  const save=normalizeSave(JSON.parse(JSON.stringify(g.collectSave(0))));
  g.applySave(save);
  assert.deepEqual(g.equipment.finds.instances.map(i=>i.rank),[1,2]);
  assert.ok(g.gear.requestRemoval(2)&&g.gear.confirmRemoval(2));
  const fresh=g.gear.collectSpear(()=>0,'edge');
  assert.equal(g.gear.optionSerial(0),2);
  assert.deepEqual(g.gear.preview(0),fresh);
  assert.equal(fresh.atkBonus,g.weaponDef().atkBonus-1);
  g.gear.cycleWeapon(1);
  assert.equal(g.equipment.finds.selectedSerial,undefined);
  assert.equal(g.levels.traveler_spear,1);
  g.transact(upgrade);
  assert.equal(g.equipment.finds.baseRank,2);
  g.gear.cycleWeapon(0);
  assert.equal(g.levels.traveler_spear,0);
});

test('实例档不信任伪造的投影等级和越界强化',t=>{
  const g=setup(t);
  g.gear.grantWeapon('traveler_spear');
  const before=g.gear.read();
  for(const rank of [-1,3,1.1,'2',Infinity]){
    g.gear.restore({...before,levels:{...before.levels,traveler_spear:2},equipment:{...before.equipment,
      finds:{baseRank:rank,instances:[{serial:1,roll:'edge2',rank}],selectedSerial:1}}});
    assert.equal(g.levels.traveler_spear,0);
    assert.equal(g.equipment.finds.baseRank,0);
    assert.equal(g.gear.prepare({...before,levels:{...before.levels,traveler_spear:rank}}).valid(),false);
  }
});

for(const id of ['iron_sword','gale_dualblade']) test(id+' 旧档基础款和两把新铸实例分别强化、换装、恢复',async t=>{
  // Identical affixes still need independent identities and ranks.
  const g=setup(t,true,{},()=>.2);
  const {normalizeSave}=await load('saves');
  const old=g.collectSave(0);
  old.levels[id]=2;
  old.equipment.weapon=id;
  g.applySave(normalizeSave(old));
  g.inventory.grant({herb:20,gel:20,ear:20});
  const base=g.weaponDef();
  const {planCraft}=await load('crafting');
  const forge=()=>planCraft(g.economy(),id==='iron_sword'?1:2).action;
  const upgrade={kind:'upgrade',id};
  const before=g.gear.read(), funds=g.items;
  g.slots={writeSlot:()=>false};
  assert.match(g.transact({kind:'forge',id}),/已经持有/);
  const firstOrder=forge();
  assert.match(g.transact(firstOrder),/已撤销锻造/);
  assert.equal(g.gear.read(),before);
  assert.deepEqual(g.items,funds);
  g.slots={writeSlot:()=>true};
  assert.match(g.transact(firstOrder),/#8/);
  const remaining=g.items;
  assert.match(g.transact(firstOrder),/备用格已变化/);
  assert.deepEqual(g.items,remaining);
  assert.equal(g.levels[id],0);
  const first=g.weaponDef();
  g.transact(upgrade);
  const improved=g.weaponDef();
  assert.equal(g.levels[id],1);
  if(id==='iron_sword')assert.equal(improved.atkBonus,first.atkBonus+2);
  else assert.equal(improved.crit,first.crit+.08);
  assert.match(g.transact(forge()),/#9/);
  assert.deepEqual(g.weaponDef(),first);
  const saved=g.collectSave(0);
  saved.levels[id]=2;
  g.applySave(normalizeSave(saved));
  assert.equal(g.levels[id],0);
  assert.equal(g.gear.requestRemoval(9),false);
  assert.deepEqual(g.gear.preview(0),base);
  g.gear.cycleWeapon(0);
  assert.deepEqual(g.weaponDef(),base);
  g.gear.cycleWeapon(1);
  assert.deepEqual(g.weaponDef(),improved);
  assert.equal(g.equipment.copies.selected,8);
  g.gear.collectSpear(()=>0,'elite');
  g.gear.cycleWeapon(0);
  assert.equal(g.equipment.copies.selected,undefined);
  assert.equal(g.levels[id],2);
  g.gear.cycleWeapon(2);
  assert.equal(g.equipment.copies.selected,8);
  assert.equal(g.equipment.finds.selectedSerial,undefined);
  assert.deepEqual(g.weaponDef(),improved);
});

test('备用格满拒绝交易，旧确认失效，分解后复用空位，不占长枪格',t=>{
  const g=setup(t);
  g.inventory.grant({ear:30,gel:20});
  const make=()=>g.transact({kind:'forge',id:'iron_sword',copySlot:g.gear.copySlot()??null});
  for(let i=0;i<6;i++)assert.match(make(),/新铸/);
  const funds=g.items;
  assert.match(make(),/栏已满/);
  assert.deepEqual(g.items,funds);
  assert.equal(g.gear.spearFull(),false);
  assert.ok(g.gear.requestRemoval(8));
  g.gear.cycleWeapon(0);
  assert.equal(g.gear.confirmRemoval(8),false);
  assert.ok(g.gear.requestRemoval(8));
  assert.ok(g.gear.confirmRemoval(8));
  assert.match(make(),/#8/);
  assert.equal(g.equipment.copies.items.length,6);
});

test('拒绝冲突编号、越界等级和无所有权的实例',async()=>{
  const {weaponCopies}=await load('data');
  const item={id:'iron_sword',serial:8,rank:9};
  const raw={items:[item,item,{...item,serial:7},{...item,serial:9,id:'gale_dualblade'}],selected:8,base:{}};
  const clean=weaponCopies(raw,['iron_sword'],'apprentice_sword');
  assert.deepEqual(clean.items,[{...item,rank:0}]);
  assert.ok(Object.isFrozen(clean.items[0]));
  assert.equal(clean.selected,undefined);
  assert.equal(weaponCopies(raw,[],'iron_sword'),undefined);
});

test('分解备用铁剑只返一份凝胶，原铁剑、狼牙和当前武器不变',t=>{
  let click;
  const g=setup(t,true,{takeClick:()=>click,wasPressed:()=>false});
  const tap=(x,y)=>{click={x,y};g.updatePanel(0);};
  g.transact({kind:'upgrade',id:'iron_sword'});
  g.transact({kind:'forge',id:'iron_sword',copySlot:g.gear.copySlot()??null});
  g.gear.collectSpear(()=>0,'wolfKing');
  g.gear.cycleWeapon(0);
  g.debugPanel(2);
  assert.equal(g.gear.requestRemoval(7),false);
  const gel=g.items.gel;
  assert.equal(g.gear.optionSerial(1),8);
  tap(80,159);
  tap(286,235);
  assert.equal(g.gear.pendingRemoval(),8);
  tap(372,176);
  assert.equal(g.items.gel,gel+1);
  assert.equal(g.equipment.copies,undefined);
  assert.equal(g.equipment.finds.selectedSerial,7);
  assert.equal(g.levels.iron_sword,1);
  assert.ok(g.ownedWeapons.includes('iron_sword'));
});

test('五级品质的全部区间、组合分布、极值及实战暴击阈值',async()=>{
  const {forgeTraits,forgeQuality,weaponStage,resolveWeaponStats}=await load('data');
  const {swingImpact}=await load('combat');
  const counts={普通:0,精良:0,稀有:0,史诗:0,传奇:0}, combinations=new Map();
  for(let i=0;i<2400;i++){
    const traits=forgeTraits((i+.5)/2400);
    assert.ok(Object.isFrozen(traits));
    const {attack,haste,critical}=traits;
    assert.ok([0,1,2].includes(attack)&&[0,4,8,10].includes(haste)&&[0,3,6].includes(critical));
    const count=Object.values(traits).filter(Boolean).length;
    const quality=forgeQuality(traits);
    assert.equal(quality,haste===10?'传奇':['普通','精良','稀有','史诗'][count]);
    if(quality==='传奇')assert.deepEqual(traits,{attack:2,haste:10,critical:6});
    counts[quality]++;
    const key=JSON.stringify(traits);
    combinations.set(key,(combinations.get(key)??0)+1);
    for(const id of ['iron_sword','gale_dualblade'])for(const rank of [0,1,2]){
      const levels={[id]:rank};
      const plain=resolveWeaponStats(id,levels);
      const w=resolveWeaponStats(id,levels,undefined,{id,serial:8,rank,traits});
      assert.equal(w.atkBonus,plain.atkBonus+attack);
      assert.ok(Math.abs(w.speed-plain.speed-haste/100)<1e-9);
      assert.ok(Math.abs(w.crit-plain.crit-critical/100)<1e-9);
      assert.ok(w.atkBonus<=11&&w.crit<=.44&&w.speed<=(quality==='传奇'?1.38:1.36));
      const stage=weaponStage(w,0);
      assert.equal(swingImpact(0,stage,w,10,w.crit).options.crit,false);
      assert.equal(swingImpact(0,stage,w,10,w.crit-1e-6).options.crit,true);
    }
  }
  assert.deepEqual(counts,{普通:240,精良:1200,稀有:720,史诗:216,传奇:24});
  assert.equal(combinations.size,28);
  for(const [key,n] of combinations){
    const item=JSON.parse(key);
    assert.equal(n,item.haste===10?24:[240,200,60,27][Object.values(item).filter(Boolean).length]);
  }
  for(const [start,name] of [[0,'普通'],[.1,'精良'],[.6,'稀有'],[.9,'史诗'],[.99,'传奇']]){
    assert.equal(forgeQuality(forgeTraits(start)),name);
    if(start)assert.notEqual(forgeQuality(forgeTraits(start-1e-8)),name);
  }
  for(const n of [-1,1,NaN])assert.throws(()=>forgeTraits(n),RangeError);
});

test('再铸单次抽取，预览与过期订单不抽，强化预览与读档保留全部词条',async t=>{
  let draws=0;
  const g=setup(t,true,{},()=>{draws++;return .9999});
  const control=setup(t);
  const {normalizeSave}=await load('saves');
  const order={kind:'forge',id:'iron_sword',copySlot:8};
  g.focus.select('forge',1);
  assert.match(g.forgeView().details[0],/普通10% +精良50% +稀有30% +史诗9% +传奇1%/);
  assert.equal(draws,0);
  assert.match(g.transact(order),/传奇/);
  g.transact(order);
  g.focus.select('forge',3);
  assert.match(g.forgeView().details[1],/攻\+9.*0\.96.*18%/);
  g.transact({kind:'upgrade',id:'iron_sword'});
  const w=g.weaponDef();
  assert.deepEqual(w.traits,{attack:2,haste:10,critical:6});
  assert.equal(w.atkBonus,9);
  assert.equal(draws,1);
  assert.equal(g.rng.combat(),control.rng.combat());
  assert.equal(g.rng.loot(),control.rng.loot());
  const save=g.collectSave(0);
  g.applySave(normalizeSave(save));
  assert.deepEqual(g.weaponDef(),w);
  g.gear.cycleWeapon(0);
  assert.equal(g.weaponDef().traits,undefined);
  assert.deepEqual(g.gear.preview(0),w);
  for(const traits of [undefined,{attack:1,haste:10,critical:6},{attack:3,haste:8,critical:6},{attack:1,haste:-1,critical:0},null]){
    const legacy=JSON.parse(JSON.stringify(save));
    legacy.equipment.copies.items[0].traits=traits;
    g.applySave(normalizeSave(legacy));
    assert.equal(g.weaponDef().traits,undefined);
    assert.equal(g.weaponDef().atkBonus,7);
    assert.equal(g.equipment.copies.selected,8);
  }
});

test('五级再铸保存后保持属性，旧满值史诗不重掷或升级',async t=>{
  const g=setup(t);
  const {normalizeSave}=await load('saves');
  const {forgeQuality}=await load('data');
  g.transact({kind:'forge',id:'iron_sword',copySlot:8});
  const fixture=JSON.stringify(g.collectSave(0));
  for(const [quality,attack,haste,critical] of [
    ['普通',0,0,0],['精良',0,4,0],['稀有',2,0,6],['史诗',2,8,6],['传奇',2,10,6],
  ]){
    const old=JSON.parse(fixture);
    old.equipment.copies.items[0].traits={attack,haste,critical,quality:'传奇'};
    g.applySave(normalizeSave(old));
    g.applySave(normalizeSave(g.collectSave(0)));
    const traits=g.weaponDef().traits;
    assert.equal(forgeQuality(traits),quality);
    assert.deepEqual(traits,{attack,haste,critical});
  }
});

test('锁定跟随独立实例，取消旧确认，读档、解锁与重用编号不串锁',t=>{
  const g=setup(t);
  for(let i=0;i<2;i++)g.gear.collectSpear(()=>0,'elite');
  for(let i=0;i<2;i++)g.transact({kind:'forge',id:'iron_sword',copySlot:g.gear.copySlot()??null});
  assert.equal(g.gear.setLocked(13,true),false);
  for(const serial of [1,8]){
    assert.ok(g.gear.requestRemoval(serial));
    assert.ok(g.gear.setLocked(serial,true));
    assert.equal(g.gear.confirmRemoval(serial),false);
    assert.equal(g.gear.requestRemoval(serial),false);
    assert.equal(g.gear.isLocked(serial+1),false);
  }
  const save=JSON.parse(JSON.stringify(g.collectSave(0)));
  g.applySave(save);
  for(const serial of [1,8]){
    assert.ok(g.gear.isLocked(serial));
    assert.equal(g.gear.requestRemoval(serial),false);
    assert.ok(g.gear.setLocked(serial,false));
    assert.ok(g.gear.requestRemoval(serial)&&g.gear.confirmRemoval(serial));
  }
  g.gear.collectSpear(()=>0,'elite');
  assert.equal(g.gear.isLocked(1),false);
  assert.equal(g.gear.copySlot(),8);
});
test('装备页锁定与解锁均在写盘失败时恢复，锁定拒绝分解',t=>{
  let click,ok=false;
  const g=setup(t,true,{takeClick:()=>click,wasPressed:()=>false});
  g.slots={writeSlot(){return ok}};
  g.gear.collectSpear(()=>0,'elite');
  g.debugPanel(2);
  const tap=(x,y)=>{click={x,y};g.updatePanel(0);};
  tap(34,159);
  assert.equal(g.gear.optionSerial(g.weaponChoice),1);
  tap(430,235);
  assert.equal(g.gear.isLocked(1),false);
  ok=true;
  tap(430,235);
  assert.ok(g.gear.isLocked(1));
  ok=false;
  tap(430,235);
  tap(286,235);
  assert.ok(g.gear.isLocked(1));
  assert.equal(g.gear.pendingRemoval(),undefined);
});
