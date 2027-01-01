import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const {module:{templateClips,templates}}=await runnerImport('./tools/workbench/live/sword-templates.js',{configFile:false});
const {bindHero,bindResidentLibrary}=await load('assets');
const {sampleActorRig}=await load('animation');
const {canEquipShield,WEAPONS}=await load('data');
const {module:{weaponBranch}}=await runnerImport('./tools/workbench/live/weapon-branches.js',{configFile:false});

test('同分支共享招式，双刃和其他握法隔离，未知装备不自动分配',()=>{
  const single=weaponBranch('iron_sword');
  assert.deepEqual(single,weaponBranch('apprentice_sword'));
  assert.deepEqual(single.forms,['breakthrough','pursuit','starfall','base']);
  assert.notEqual(weaponBranch('gale_dualblade').key,single.key);
  assert.equal(weaponBranch('unknown'),undefined);
  for(const w of WEAPONS){
    const branch=weaponBranch(w.id);
    assert.ok(branch.name);
    assert.equal(branch.forms.includes('pursuit'),canEquipShield(w.id));
    for(const id of branch.forms)assert.ok(id==='base'||Object.hasOwn(templates,id));
  }
});

test('追击保留审片时序，换装备按攻速缩放，挥空无停顿',()=>{
  const clips=templateClips(templates.pursuit,.86);
  const miss=templateClips(templates.pursuit,.86,true);
  const fast=templateClips(templates.pursuit,1);
  assert.deepEqual(clips.map(c=>Math.round(c.duration*1000)),[345,314,412,846]);
  for(const [i,c] of clips.entries()){
    assert.ok(Math.abs(fast[i].duration-c.duration*.86)<1e-9);
    assert.equal(c.phase((c.hitAt+c.trait.hold/2)/(c.dur+c.trait.hold)),0);
    assert.ok(miss[i].phase((c.hitAt+.001)/c.dur)>0);
    assert.equal(miss[i].trait.hold,0);
    assert.ok(c.trait.hold>0);
    assert.equal(c.offset(0).x,c.distance);
    assert.equal(c.offset(1).x,c.distance);
    for(const dir of ['up','down','right','se','ne','left','sw','nw']){
      const end=c.motion(dir,1),start=clips[(i+1)%4].motion(dir,-1);
      assert.deepEqual(end.frames.at(-1),start.frames[0]);
    }
  }
});

test('候选四段共用交接姿态，逐段接触停顿，切换段数不改变原始模板',()=>{
  const template=templates.starfall;
  const clips=templateClips(template,.86);
  assert.equal(clips.length,4);
  assert.equal(templateClips({...template,steps:template.steps.slice(0,2)},1).length,2);
  for(const [i,c] of clips.entries()){
    assert.equal(c.phase(0),-1);
    assert.ok(Math.abs(c.phase(1)-1)<1e-8);
    assert.equal(c.phase((c.hitAt+c.trait.hold*.5)/(c.dur+c.trait.hold)),0);
    for(const dir of ['up','down','right','se','ne','left','sw','nw']){
      const end=c.motion(dir,1),start=clips[(i+1)%clips.length].motion(dir,-1);
      assert.deepEqual(end.frames.at(-1),start.frames[0]);
      assert.deepEqual(end.body,start.body);
      assert.equal(end.blade,start.blade);
    }
  }
});

test('星落八向重新采样稳定，剑尖、盾握点和主角居民骨骼均有效',t=>{
  const before=globalThis.document;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const hero=bindHero({width:384,height:384});
  const npc=bindResidentLibrary(hero)[2];
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,cast:atlas,skill:atlas,production:atlas,skins:[hero,null,npc]};
  const views=['right','se','down','sw','left','nw','up','ne'];
  for(const c of Object.values(templates).flatMap(t=>templateClips(t,1)))for(const [i,dir] of views.entries()){
    for(const cell of [0,2]){
      const sample=strike=>sampleActorRig(sheets,cell,{dir:'down',weapon:'iron_sword',offhand:'wood_shield',
        aimAngle:i*Math.PI/4,strike,stage:c.stage,swordMotion:c.motion(dir,strike),
        moving:false,phase:0,stride:0,time:1},{x:0,y:0},2.35).live;
      const contact=sample(0);
      for(let n=0;n<=40;n++){
        const rig=sample(n/20-1);
        assert.ok(Number.isFinite(rig.tip.x+rig.tip.y));
        assert.ok(rig.layers.every(l=>Number.isFinite(l.x+l.y+l.rotation)));
        const shield=rig.layers.find(l=>l.name==='offhand-shield');
        assert.deepEqual({x:shield.x,y:shield.y},rig.farHand);
        assert.equal(rig.echoes.length,0);
      }
      assert.deepEqual(sample(0).tip,contact.tip);
    }
  }
});

test('审片追击逐刀前进，接触后不滑回，重劈离地再落地',async()=>{
  const {advance,travel,footwork}=await import('../../art-source/animation/combat/sword/advance.mjs');
  let stance=0;
  for(const [i,distance] of travel.entries()){
    let prev=0;
    for(let k=-100;k<=100;k++){
      const phase=k/100,{x,y}=advance(i,phase);
      assert.ok(x>=prev&&x<=distance&&y<=0);
      if(k>=0)assert.ok(x===distance&&Math.abs(y)<1e-8);
      prev=x;
    }
    const start={},end={};
    footwork(i,-1,start);footwork(i,1,end);
    assert.ok(Math.abs(start.stride-stance)<1e-8);
    stance=end.stride;
  }
  assert.equal(stance,0);
  assert.ok(advance(3,-.4).y < -18);
});

test('额外剑招按稳定文件名入库，错误时序和覆盖基础招式均拒绝',async()=>{
  const {module:{registerForms}}=await runnerImport('./art-source/animation/combat/templates.mjs',{configFile:false});
  const form=structuredClone(templates.starfall);
  for(const step of form.steps)step.distance=16;
  const batch=Object.fromEntries(Array.from({length:100},(_,i)=>['./sword/sample-'+i+'.json',form]));
  const table=registerForms(batch);
  assert.equal(Object.keys(table).length,Object.keys(templates).length+100);
  assert.equal(table['sample-99'].steps.length,4);
  assert.throws(()=>registerForms({'base.json':form}),/非法/);
  form.steps[0].keys[2][0]=-1;
  assert.throws(()=>registerForms({'invalid.json':form}),/时序/);
});
