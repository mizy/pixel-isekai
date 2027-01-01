import assert from 'node:assert/strict';
import test from 'node:test';
import {load} from './load.mjs';

const {createEquipment}=await load('equipment');
const {defaultSave,normalizeSave}=await load('saves');
const {WEAPONS,weaponBase,DEFAULT_SKILL_SLOTS}=await load('data');
const {sampleActorRig}=await load('animation');
import {readFileSync} from 'node:fs';
const {bindHero,bindResidentLibrary,loadAssembly}=await load('assets');

test('单手剑可空手或装盾，双刃和双手武器不能占用副手，配装独立保存',()=>{
  const gear=createEquipment(), current=()=>gear.read().equipment;
  assert.equal(gear.toggleShield(),false);
  gear.grantWeapon();
  assert.equal(current().offhand,undefined);
  assert.ok(gear.setLoadout('A',DEFAULT_SKILL_SLOTS));
  assert.ok(gear.toggleShield());
  gear.grantWeapon('iron_sword');
  assert.equal(current().offhand,'wood_shield');
  assert.ok(gear.setLoadout('B',DEFAULT_SKILL_SLOTS));
  gear.toggleWeapon();
  assert.equal(gear.toggleShield(),false);
  gear.toggleWeapon();
  assert.equal(current().offhand,'wood_shield');
  for(const {id} of WEAPONS){
    gear.grantWeapon(id);
    if(['iron_sword','apprentice_sword'].includes(weaponBase(id))){
      assert.equal(current().offhand,'wood_shield',id);
      assert.ok(gear.toggleShield(),id);
      assert.equal(current().offhand,undefined,id);
      assert.ok(gear.toggleShield(),id);
    }else{
      assert.equal(current().offhand,undefined,id);
      assert.equal(gear.toggleShield(),false,id);
    }
    assert.ok(gear.useLoadout('B'));
    assert.equal(current().offhand,'wood_shield');
  }
  const save=JSON.parse(JSON.stringify({...defaultSave(),...gear.read()}));
  const clean=normalizeSave(save);
  assert.equal(clean.equipment.offhand,'wood_shield');
  gear.restore(clean);
  assert.ok(gear.useLoadout('A'));
  assert.equal(current().offhand,undefined);
  assert.ok(gear.useLoadout('B'));
  assert.equal(current().offhand,'wood_shield');
  save.equipment.weapon='gale_dualblade';
  save.equipment.loadouts.B.offhand='unknown';
  const bad=normalizeSave(save);
  assert.equal(bad.equipment.offhand,undefined);
  assert.equal(bad.equipment.loadouts.B.offhand,undefined);
  assert.equal(normalizeSave(defaultSave()).equipment.offhand,undefined);
});

test('主角与居民八向共用剑盾，空副手和双刃不画盾，格挡举盾且保留主手握点',async t=>{
  const before=globalThis.document;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const hero=bindHero({width:384,height:384});
  const npc=bindResidentLibrary(hero)[2];
  const atlas={width:4096,height:4096};
  const assembly=await loadAssembly(()=>atlas,path=>JSON.parse(readFileSync("public/assets/"+path)));
  const sheets={assembly,hero:atlas,cast:atlas,skill:atlas,production:atlas,skins:[hero,null,npc]};
  for(const id of [0,2])for(let i=0;i<8;i++){
    const sample=(extra)=>sampleActorRig(sheets,id,{weapon:'iron_sword',offhand:'wood_shield',
      dir:'down',aimAngle:i*Math.PI/4,phase:0,stride:0,moving:false,time:0,...extra},{x:100,y:100},1).live;
    const shield=r=>r.layers.find(l=>l.name==='offhand-shield');
    assert.equal(shield(sample({offhand:undefined})),undefined);
    assert.equal(shield(sample({weapon:'gale_dualblade'})),undefined);
    // In front view the return cut used to cross the boss. On guard the two
    // wrists used to converge, projecting the sword out through the shield.
    function clearance(rig){
      const a=rig.nearHand,b=rig.tip,h=rig.farHand;
      const dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((h.x-a.x)*dx+(h.y-a.y)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(a.x+t*dx-h.x,a.y+t*dy-h.y)/shield(rig).scaleY;
    }
    for(let n=0;n<=100;n++){
      const frame=sample({defense:{kind:'guard',progress:n/100}});
      assert.ok(clearance(frame)>15,'guard '+[id,i,n]);
      const blade=frame.layers.find(l=>l.name==='near-blade');
      assert.deepEqual({x:blade.x,y:blade.y},frame.nearHand);
      if(i===2)for(const stage of [0,1,2]){
        assert.ok(clearance(sample({stage,strike:n/50-1}))>20,'front '+[id,stage,n]);
      }
    }
    const guard=sample({defense:{kind:'guard',progress:1}});
    assert.ok(shield(guard));
    assert.notDeepEqual(guard.farHand,sample({}).farHand);
    for(const stage of [0,1,2])for(const strike of [-1,-.3,0,.3,1]){
      const rig=sample({stage,strike}), part=shield(rig);
      assert.ok(part && Number.isFinite(part.x+part.y));
      assert.deepEqual({x:part.x,y:part.y},rig.farHand);
      assert.deepEqual(rig.nearHand,sample({stage,strike,offhand:undefined}).nearHand);
    }
  }
});
