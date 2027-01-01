import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {runnerImport} from 'vite';
const load=async name=>(await runnerImport(resolve('src',name,'index.ts'),{configFile:false})).module;
const data=await load('data'),combat=await load('combat'),equipment=await load('equipment');
const mob=(x,y=0)=>({x,y,hp:50,dead:false});
const cast=(id,kit,enemies,clear=()=>true)=>combat.resonanceStrike(id,mob(0),null,enemies,kit,0,clear);
function sew(id){
  const gear=equipment.createEquipment();
  for(const style of [id+'-coat',id+'-trousers']){
    assert.deepEqual(data.kitCost(style),{coin:0,gel:1});
    assert.equal(gear.workOnKit(style,()=>.5),'');
    assert.equal(gear.workOnKit('wear',()=>.5),'');
  }
  return gear;
}
test('relay picks each visible target once, respects gap, unequip and hard cap',()=>{
  const gear=sew('relay'),kit=gear.read().equipment.kit;
  const enemies=[10,100,105,110,115,120,130].map(x=>mob(x));
  const strike=cast('relay',kit,[...enemies,...enemies]);
  assert.equal(strike.hits.length,6);
  assert.equal(strike.hits[0].stun,.5);
  assert.equal(strike.hits[5].damage,15);
  assert.equal(cast('relay',kit,enemies,()=>false).hits.length,0);
  assert.equal(gear.workOnKit('wear',()=>.5),'');
  assert.equal(cast('relay',gear.read().equipment.kit,enemies).hits.length,1);
});

const progression=await load('progression'),saves=await load('saves'),loot=await load('loot');
const access={level:1,sword:false,hasFireball:false,rewriteUnlocked:false};
const fixtures={
  relay:[mob(15),mob(105)],
  rime:[mob(14),mob(66)],
  spindle:[mob(16),mob(166)],
  well:[mob(31)],
  halo:[mob(28),mob(82)],
  compass:[mob(6,6),mob(60),mob(0,70)],
  huntstar:[{...mob(20),hp:12},mob(45),mob(70)],
  mirror:[mob(12),mob(-56)],
  swarm:[mob(12),mob(30),mob(60),mob(78)],
  sundial:[{...mob(70),castT:.3}],
};
test('new catalogue preserves nine original slots, brush and four legacy garments',()=>{
  const old=['fire','rewrite','jump_slash','starlight','gust','crescent','parry','dodge','frost','stone'];
  assert.deepEqual(data.ACTIVE_SKILL_IDS,[...old,...Object.keys(fixtures)]);
  assert.equal(new Set(data.ACTIVE_SKILL_IDS).size,20);
  assert.equal(new Set(Object.values(data.garments).map(g=>g.id)).size,24);
  assert.deepEqual(data.KIT_STYLES.slice(0,4),['银鬃甲','银鬃戒','星火甲','星火戒']);
  assert.equal(new Set(Object.values(data.weaves).map(w=>w.name)).size,20);
  assert.equal(loot.rollMonsterDrops({kind:'slime'},()=>.1).filter(d=>d.kind==='gel').length,2);
});
for(const [id,group] of Object.entries(fixtures)){
  test(id+' · slot, upgrade, forge, single pieces, pair, save, controls and caps',()=>{
    const gear=sew(id),kit=gear.read().equipment.kit;
    const p=progression.createProgression();
    p.grantPoints(1);
    assert.equal(p.assign(id,2,access).kind,'assign');
    assert.equal(p.upgrade(id,access).rank,1);
    assert.ok(combat.skillCooldownDuration(id,1)<combat.skillCooldownDuration(id,0));
    const saved=saves.normalizeSave({version:7,...p.read(),equipment:{kit},skillCooldowns:{[id]:1.2}});
    assert.equal(saved.skillSlots[2],id);
    assert.equal(saved.skills[id],1);
    assert.equal(saved.skillCooldowns[id],1.2);
    assert.deepEqual(saved.equipment.kit,kit);
    assert.equal(saves.normalizeSave({version:7,skills:{fire:2}}).skills[id],0);
    const bare=cast(id,undefined,group).hits;
    const full=cast(id,kit,group);
    assert.ok(full.pair&&full.hits.length&&full.marks.length);
    for(const part of ['armor','ring']){
      const one={...kit,[part]:undefined};
      const single=cast(id,one,group);
      assert.notDeepEqual(single.hits,bare,part);
      assert.deepEqual(single.proc,{coat:part==='ring',trousers:part==='armor'});
      assert.deepEqual(cast(id,one,[]).proc,{coat:false,trousers:false});
      assert.notDeepEqual(single.hits,full.hits);
      assert.ok(!single.pair);
      assert.deepEqual(cast(id,{...one,armor:undefined,ring:undefined},group).hits,bare);
      assert.deepEqual(cast(id,one,[mob(500)]).hits,[]);
      const other=id==='relay'?'well':'relay';
      assert.deepEqual(cast(other,one,group).hits,cast(other,undefined,group).hits);
    }
    const crowd=Array.from({length:40},(_,i)=>mob(i+1));
    const plan=cast(id,kit,crowd);
    assert.ok(plan.hits.length<=(id==='spindle'?16:8));
    assert.ok(plan.marks.length<=6);
    assert.ok(plan.hits.every(h=>plan.hits.filter(x=>x.target===h.target).length<=(id==='spindle'?2:1)));
    assert.equal(cast(id,kit,crowd,()=>false).hits.length,0);
    assert.equal(cast(id,kit,group.map(m=>({...m,dead:true}))).hits.length,0);
    assert.ok(cast(id,kit,group.map(m=>({...m,role:'boss'}))).hits.every(h=>!h.stun&&!h.kb));
  });
}

test('different loadouts and full bags preserve instance identity',()=>{
  const g=sew('relay');
  g.grantWeapon();
  const slots=['relay','rime','spindle'];
  assert.ok(g.setLoadout('A',slots));
  assert.equal(g.workOnKit('wear',()=>0),'');
  assert.ok(g.setLoadout('B',slots));
  for(const key of ['A','B','A','B']){
    assert.ok(g.useLoadout(key));
    assert.equal(!!cast('relay',g.read().equipment.kit,fixtures.relay).pair,key==='A');
  }
  for(let i=0;i<4;i++)assert.equal(g.workOnKit('well-coat',()=>0),'');
  const before=g.read();
  assert.match(g.workOnKit('rime-coat',()=>0),/已满/);
  assert.equal(before,g.read());
});

test('ray stops at a wall and armor conditions require the correct zone or enemy state',()=>{
  const open=(a,b)=>b.x<54;
  const strike=cast('spindle',undefined,[mob(15),mob(60)],open);
  assert.equal(strike.hits.length,2);
  assert.ok(strike.marks[0].radius<54);
  for(const [id,target] of [['well',mob(65)],['halo',mob(54)],['huntstar',mob(30)],
    ['compass',mob(0,60)],['sundial',mob(15)],['swarm',mob(12)],['mirror',mob(70)]]){
    assert.equal(cast(id,sew(id).read().equipment.kit,[target]).proc.coat,false,id);
  }
});

import {setup} from './equipment-fixture.mjs';
test('all twenty loom recipes are reachable through the town furnace, errors do not spend or roll',t=>{
  let key='d';
  const g=setup(t,true,{takeClick:()=>null,wasPressed:k=>k===key});
  const initial=g.gear.read();
  g.updateForge();
  const first=g.forgeSel;
  assert.equal(first,9);
  const rows=g.forgeView().labels.slice(first);
  assert.equal(rows.length,20);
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
    const piece=Object.values(data.weaves).find(w=>row.endsWith(w.name));
    assert.ok(piece&&tip.includes(piece.name));
    assert.ok(details[0].includes(piece.effect));
    assert.ok(details[1].includes(data.patterns[piece.skill].pair));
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
