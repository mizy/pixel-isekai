import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport(resolve('src',name,'index.ts'),{configFile:false})).module;
const data=await load('data'),equipment=await load('equipment');
function retained(id){
  const gear=equipment.createEquipment();
  const items=['coat','trousers'].map((part,i)=>({
    style:id+'-'+part, slot:i+1, traits:{attack:1,haste:4,critical:3}, rank:2, locked:true,
  }));
  const kit={items,marks:3,armor:1,ring:2};
  const before=gear.read();
  gear.restore({...before,equipment:{...before.equipment,kit}});
  assert.deepEqual(gear.read().equipment.kit,kit);
  return gear;
}
const saves=await load('saves'),loot=await load('loot');
const removed=['relay','rime','spindle','well','halo','compass','huntstar','mirror','swarm','sundial'];

test('retired spells leave the catalog and legacy equipment stays wearable',()=>{
  assert.deepEqual(data.ACTIVE_SKILL_IDS,['fire','rewrite','jump_slash','starlight','gust','crescent','parry','dodge',...data.templateIds]);
  for(const id of removed)assert.equal(data.isActiveSkillId(id),false);
  assert.equal(new Set(data.ACTIVE_SKILL_IDS).size,data.ACTIVE_SKILL_IDS.length);
  assert.equal(new Set(Object.values(data.garments).map(g=>g.id)).size,data.KIT_STYLES.length);
  assert.deepEqual(data.KIT_STYLES.slice(0,4),['银鬃甲','银鬃戒','星火甲','星火戒']);
  for(const id of removed)for(const suffix of ['coat','trousers']){
    const key=id+'-'+suffix;
    assert.ok(data.garments[key]);
    assert.equal(data.isClothingPattern(key),false);
    assert.equal(data.garments[key].effect,undefined);
  }
  assert.equal(loot.rollMonsterDrops({kind:'slime'},()=>.1).filter(d=>d.kind==='gel').length,2);
});

test('v8/v9 refund paid ranks once, remove obsolete cooldowns and repair both presets',()=>{
  for(const version of [8,9]){
    const slots=['stone','relay','fire'];
    const weapon=data.DEFAULT_WEAPON_ID;
    const saved=saves.normalizeSave({version,player:{level:4},skillPoints:4,
      skills:{...Object.fromEntries(removed.map(id=>[id,2])),stone:3,unknown:3},
      ...(version===9?{lessons:[...removed,'stone']}:{}),
      skillSlots:slots,skillCooldowns:{stone:1,relay:2},
      equipment:{sword:true,weapon,loadouts:{A:{skills:slots,weapon},B:{skills:['rime','dodge','parry'],weapon}}}});
    assert.equal(saved.skillPoints,24);
    assert.equal(saved.skills.stone,3);
    assert.deepEqual(saved.skillCooldowns,{stone:1});
    assert.deepEqual(saved.skillSlots,['stone','starlight','fire']);
    assert.deepEqual(saved.equipment.loadouts.A.skills,saved.skillSlots);
    assert.deepEqual(saved.equipment.loadouts.B.skills,['fire','dodge','parry']);
    for(const id of removed){
      assert.ok(!saved.lessons.includes(id));
      assert.ok(!Object.hasOwn(saved.skills,id));
    }
    assert.equal(saves.normalizeSave(saved).skillPoints,24);
  }
});
test('different loadouts and full bags preserve instance identity',()=>{
  const g=retained('relay');
  g.grantWeapon();
  g.selectKit(2);
  const slots=['stone','fire','dodge'];
  assert.ok(g.setLoadout('A',slots));
  assert.equal(g.workOnKit('wear',()=>0),'');
  assert.ok(g.setLoadout('B',slots));
  for(const key of ['A','B','A','B']){
    assert.ok(g.useLoadout(key));
    assert.equal(!!g.read().equipment.kit.ring,key==='A');
  }
  const style=Object.keys(data.clothingPatterns)[0];
  for(let i=0;i<4;i++)assert.equal(g.workOnKit(style,()=>0),'');
  const before=g.read();
  assert.match(g.workOnKit(style,()=>0),/已满/);
  assert.equal(before,g.read());
});

import {setup} from './equipment-fixture.mjs';
test('only ordinary clothing recipes are reachable through the town furnace, errors do not spend or roll',t=>{
  let key='d';
  const g=setup(t,true,{takeClick:()=>null,wasPressed:k=>k===key});
  const initial=g.gear.read();
  g.updateForge();
  const first=g.forgeSel;
  assert.equal(first,9);
  const rows=g.forgeView().labels.slice(first);
  assert.equal(rows.length,Object.keys(data.clothingPatterns).length);
  for(const index of [15,21,27,0,9]){
    g.updateForge();
    assert.equal(g.forgeSel,index);
  }
  key='enter';
  for(const [i,row] of rows.entries()){
    g.gear.restore(initial);
    g.inventory.grant({gel:1});
    g.focus.select('forge',first+i);
    const {tip,details,rows:cost}=g.forgeView();
    const piece=Object.values(data.clothingPatterns).find(w=>row.endsWith(w.name));
    assert.ok(piece&&tip.includes(piece.name));
    assert.ok(details[0].includes(piece.name));
    assert.equal(details[1],piece.slot==='coat'?'上装':'下装');
    assert.equal(cost[0].need,1);
    const gel=g.items.gel;
    g.updateForge();
    assert.equal(g.equipment.kit.items[0].style,piece.id);
    assert.equal(g.items.gel,gel-1);
  }
  const before=g.gear.read(),rolls=g.rng.gearRolls(),gel=g.items.gel;
  g.slots={writeSlot(){return false}};
  g.updateForge();
  assert.deepEqual(g.gear.read(),before);
  assert.deepEqual(g.rng.gearRolls(),rolls);
  assert.equal(g.items.gel,gel);
  g.inventory.prepare({...g.items,gel:0}).apply();
  assert.match(g.forgeView().error,/缺凝胶/);
  g.updateForge();
  assert.deepEqual(g.rng.gearRolls(),rolls);
  assert.deepEqual(g.gear.read(),before);
});
