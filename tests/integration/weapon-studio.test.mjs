import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import {load} from './load.mjs';

const {WEAPONS,weaponStage}=await load('data');
const {sampleActorRig}=await load('animation');
const {bindHero}=await load('assets');
const studio=async file=>(await runnerImport('./tools/workbench/live/'+file+'.js',{configFile:false})).module;
const {weaponBranch}=await studio('weapon-branches');
const {templateClips}=await studio('sword-templates');
const {weaponForm}=await studio('weapon-moves');
const {aligned,practiceUnit}=await studio('sparring');
const dirs=['right','se','down','sw','left','nw','up','ne'];
test('各分支基础攻击沿用武器时序，空挥不停顿，换段首尾姿态相接',()=>{
  for(const def of WEAPONS){
    const branch=weaponBranch(def.id);
    for(const id of branch.forms){
      const form=weaponForm(def,branch.key,id);
      const moves=templateClips(form,def.speed);
      const misses=templateClips(form,def.speed,true);
      assert.equal(moves.length,id==='base'?3:4);
      for(const [i,c] of moves.entries()){
        if(id==='base'){
          assert.equal(c.hitAt,weaponStage(def,i).hitAt);
          assert.equal(c.dur,weaponStage(def,i).dur);
        }
        assert.equal(misses[i].trait.hold,0);
        assert.equal(c.phase((c.hitAt+c.trait.hold/2)/(c.dur+c.trait.hold)),0);
        if(branch.key==='bow'){
          assert.equal(c.distance,0);
          assert.ok(c.flight>0&&c.hitAt+c.flight<c.dur);
        }else assert.ok(c.distance>0);
        const next=moves[(i+1)%moves.length];
        if(!c.last)assert.equal(c.recoil,next.distance);
        for(const dir of dirs){
          assert.deepEqual(c.motion(dir,1).frames.at(-1),next.motion(dir,-1).frames[0],def.id+' '+dir+' '+i);
        }
      }
    }
  }
});
test('八向对练正前方可接招，侧后方与距离外不触发',()=>{
  for(const def of WEAPONS){
    const branch=weaponBranch(def.id);
    for(const c of weaponForm(def,branch.key,'base').steps){
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        const d=practiceUnit*(c.reach+c.distance),x=d*Math.cos(a),y=d*Math.sin(a);
        assert.ok(aligned(x,y,a,c));
        assert.ok(!aligned(-x,-y,a,c));
        assert.ok(!aligned(y,-x,a,c));
        assert.ok(!aligned(2*x,2*y,a,c));
      }
    }
  }
});
test('八把武器八向骨架、双手、箭与握点采样均有效',t=>{
  const before=globalThis.document;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,skill:atlas,production:atlas,skins:[bindHero({width:384,height:384})]};
  for(const def of WEAPONS){
    const form=weaponForm(def,weaponBranch(def.id).key,'base');
    for(const clip of templateClips(form,def.speed)){
      for(const [i,dir] of dirs.entries())for(const strike of [-1,-.45,0,.22,.6,1]){
        const pose={dir:'down',aimAngle:i*Math.PI/4,weapon:def.id,strike,stage:clip.stage,
          swordMotion:clip.motion(dir,strike),moving:false,phase:0,stride:0,time:0};
        const rig=sampleActorRig(sheets,0,pose,{x:0,y:0},2.6).live;
        assert.ok(rig.layers.every(l=>Number.isFinite(l.x+l.y+l.rotation)));
        assert.ok(Number.isFinite(rig.tip.x+rig.tip.y+rig.farHand.x+rig.farHand.y));
        const blade=rig.layers.find(l=>l.name==='near-blade');
        assert.equal(blade.x,rig.nearHand.x);
        assert.equal(blade.y,rig.nearHand.y);
      }
    }
  }
});

test('双持两把单尖短剑、两手竖持长兵，枪棍八向换步时两只手始终分开且共线',t=>{
  const before=globalThis.document;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,skill:atlas,production:atlas,skins:[bindHero({width:384,height:384})]};
  for(const [i,dir] of dirs.entries()){
    const at=(weapon,strike,stage=0)=>sampleActorRig(sheets,0,{
      dir:'down',aimAngle:i*Math.PI/4,weapon,strike,stage,moving:false,phase:0,stride:0,time:0,
    },{x:0,y:0},2.6).live;
    const dual=at('gale_dualblade');
    const swords=dual.layers.filter(l=>l.name.endsWith('-blade'));
    assert.equal(swords.length,2);
    assert.ok(Math.hypot(dual.nearHand.x-dual.farHand.x,dual.nearHand.y-dual.farHand.y)>4);
    for(const blade of swords){
      const wrist=blade.name==='near-blade'?dual.nearHand:dual.farHand;
      assert.deepEqual({x:blade.x,y:blade.y},wrist);
      assert.ok(Math.sin(blade.rotation)*Math.cos(i*Math.PI/4)-Math.cos(blade.rotation)*Math.sin(i*Math.PI/4)>0,dir);
    }
    for(const weapon of ['traveler_spear','oak_staff']){
      const idle=at(weapon);
      const shaft=idle.layers.find(l=>l.name==='near-blade');
      assert.ok(Math.abs(shaft.rotation)<1e-6);
      assert.ok((shaft.part.tipLength+12)*shaft.scaleY>95);
      for(const stage of [0,1,2])for(let k=-10;k<=10;k++){
        const rig=at(weapon,k/10,stage),blade=rig.layers.find(l=>l.name==='near-blade');
        const dx=rig.nearHand.x-rig.farHand.x,dy=rig.nearHand.y-rig.farHand.y;
        assert.ok(Math.hypot(dx,dy)>4,weapon+dir);
        assert.ok(Math.abs(dx*Math.cos(blade.rotation)+dy*Math.sin(blade.rotation))<1e-5,[dir,weapon,stage,k,dx,dy,blade.rotation,rig.layers.map(l=>l.name)].join(" "));
        assert.ok(Math.hypot(dx,dy)<=13*blade.scaleY+.001);
        assert.ok(rig.tip.y<=0);
      }
    }
  }
});

test('浮空随体型和重量变化，首领免疫，起落地高度均为零',async()=>{
  const {airborneHeight,LAUNCH_TIME}=await load('data');
  const peak=kind=>airborneHeight({kind,launchT:LAUNCH_TIME/2});
  assert.deepEqual(['slime','goblin','bristle_boar','goblin_king'].map(peak),[30,18,6,0]);
  assert.equal(airborneHeight({kind:'forest_wolf',wolfKing:true,launchT:LAUNCH_TIME/2}),0);
  for(const kind of ['slime','goblin','bristle_boar']){
    for(const launchT of [0,LAUNCH_TIME])assert.equal(airborneHeight({kind,launchT}),0);
  }
});

test('跳砸八向抬拳再下压，空跳保持原姿，拳套紧跟腕点',t=>{
  const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,skill:atlas,production:atlas,skins:[bindHero({width:384,height:384})]};
  for(const [i,dir] of dirs.entries()){
    const at=(jump,jumpAttack)=>sampleActorRig(sheets,0,{
      dir:'down',aimAngle:i*Math.PI/4,weapon:'boxing_gloves',phase:0,time:0,jump,jumpAttack,
    },{x:0,y:0},2.6).live;
    const raised=at(.4,true),slam=at(.93,true);
    assert.ok(raised.nearHand.y<slam.nearHand.y,dir);
    assert.notDeepEqual(raised.nearHand,at(.4,false).nearHand);
    for(const rig of [raised,slam])for(const key of ['near','far']){
      const glove=rig.layers.find(l=>l.name===key+'-blade');
      assert.equal(glove.x,rig[key+'Hand'].x);
      assert.equal(glove.y,rig[key+'Hand'].y);
    }
  }
});

test('跳砸保持起跳时钟，晚按缩短前冲，落地前不结算',async()=>{
  const {JUMP_SECONDS}=await load('combat');
  const {sparring}=await studio('sparring');
  const def=WEAPONS.find(w=>w.id==='boxing_gloves');
  const {creatureSkin,loadCreatureSheets}=await load('assets');
  const skin=creatureSkin(await loadCreatureSheets('',async()=>({naturalWidth:4096,naturalHeight:4096}),'goblin'),'goblin');
  const target=sparring(skin,templateClips(weaponForm(def,'fist','base'),def.speed),[],()=>false,()=>false);
  target.reset(220,267,'right');
  const early=target.jumpAttack(220,267,'right',.03),late=target.jumpAttack(220,267,'right',JUMP_SECONDS-.02);
  assert.equal(early.hitAt,JUMP_SECONDS);
  assert.equal(early.hit,undefined);
  assert.equal(early.offset(early.phase(.03/early.duration)).x,0);
  assert.ok(late.offset(1).x<early.offset(1).x);
  const ctx=new Proxy({},{get:()=>()=>{}});
  for(const [clip,expected] of [[late,false],[early,true]]){
    const px=220+clip.offset(1).x*practiceUnit;
    target.draw(ctx,clip,(clip.hitAt-.01)/clip.duration,1,px,267);
    assert.equal(clip.hit,undefined);
    target.draw(ctx,clip,(clip.hitAt+.01)/clip.duration,1.02,px,267);
    assert.equal(clip.hit,expected);
  }
});

test('两把弓八向三段前推后拉，箭尾与弦跟随后手，离弦后独立回弹',t=>{
  const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,skill:atlas,production:atlas,skins:[bindHero({width:384,height:384})]};
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const layer=(rig,name)=>rig.layers.find(l=>l.name===name);
  for(const def of WEAPONS.filter(w=>w.family==='bow')){
    for(const clip of templateClips(weaponForm(def,'bow','base'),def.speed)){
      for(const [i,dir] of dirs.entries()){
        const at=strike=>sampleActorRig(sheets,0,{
          dir:'down',aimAngle:i*Math.PI/4,weapon:def.id,phase:0,time:0,stage:clip.stage,
          strike,swordMotion:clip.motion(dir,strike),
        },{x:0,y:0},2.6).live;
        const start=at(-.68),full=at(0),released=at(.16);
        const info=def.id+' '+dir+' '+clip.stage;
        for(const r of [start,full]){
          for(const name of ['bow-top','bow-bottom','shaft'])assert.ok(dist(layer(r,name),r.farHand)<1e-5,info);
          assert.equal(dist(layer(r,'near-blade'),r.nearHand),0);
        }
        assert.ok(dist(full.nearHand,full.farHand)>dist(start.nearHand,start.farHand)+3,info);
        assert.ok(dist(full.nearHand,full.joints.nearShoulder)>15,info);
        assert.ok(dist(released.farHand,layer(released,'bow-top'))>4,info);
        assert.equal(layer(released,'shaft'),undefined);
        assert.ok(layer(full,'near-blade').scaleY<layer(released,'near-blade').scaleY);
      }
    }
  }
});

test('魔杖复用遗物与技能，火球向前、冰环按半径，八向杖尖跟随握点',async t=>{
  const {staffClip}=await studio('wand');
  const {ACTION_SAMPLING,ACTIVE_SKILL_BY_ID,FROST_RADIUS}=await load('data');
  const before=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(before)globalThis.document=before;else delete globalThis.document});
  const atlas={width:4096,height:4096};
  const sheets={hero:atlas,skill:atlas,production:atlas,skins:[bindHero({width:384,height:384})]};
  assert.deepEqual(weaponBranch('star_staff').forms,['fire','frost']);
  assert.equal(WEAPONS.some(w=>w.id==='star_staff'),false);
  for(const id of ['fire','frost']){
    const clip=staffClip(id);
    assert.equal(clip.hitAt,ACTIVE_SKILL_BY_ID[id].windup);
    assert.equal(aligned(-22*practiceUnit,0,0,clip),id==='frost');
    assert.equal(aligned(0,FROST_RADIUS*practiceUnit,0,clip),false);
    assert.ok(aligned(clip.reach*practiceUnit,0,0,clip));
    for(let i=0;i<8;i++)for(const cast of [0,.35,.55,ACTION_SAMPLING.castWindup,.82,.99]){
      const rig=sampleActorRig(sheets,0,{dir:'down',aimAngle:i*Math.PI/4,starStaff:clip.spell,
        cast,phase:0,time:0,weapon:'hunting_bow'},{x:0,y:0},2.6);
      const staff=rig.live.layers.find(l=>l.name==='near-blade');
      assert.equal(staff.x,rig.live.nearHand.x);
      assert.equal(staff.y,rig.live.nearHand.y);
      assert.ok(!rig.live.layers.some(l=>l.name==='bow-top'));
      const length=staff.part.tipLength*staff.scaleY;
      const tip=rig.attachment('cast');
      assert.ok(Math.abs(tip.x-staff.x-Math.sin(staff.rotation)*length)<1e-6);
      assert.ok(Math.abs(tip.y-staff.y+Math.cos(staff.rotation)*length)<1e-6);
      assert.ok(tip.y<=.001);
      if(id==='frost'&&cast===ACTION_SAMPLING.castWindup)assert.ok(tip.y>-8);
    }
  }
});

test('重击只在阈值后释放，短按不消费重击，蓄满后继续按住不再位移或叠加',async()=>{
  const {heavyStroke}=await studio('heavy');
  const {HEAVY_HOLD,heavyProfile}=await load('data');
  for(const def of WEAPONS){
    const branch=weaponBranch(def.id);
    const move=heavyStroke(def,branch.key,false);
    assert.equal(move.release(HEAVY_HOLD-.001),undefined);
    const early=move.release(HEAVY_HOLD);
    const full=move.release(5);
    assert.ok(early.power>0&&early.power<full.power);
    assert.equal(full.power,1);
    assert.equal(full.phase(0),move.prepare(5).phase());
    assert.ok(Math.abs(full.phase(0)-heavyProfile(def.id).ready)<1e-8);
    assert.ok(Math.abs(full.phase(full.hitAt/(full.dur+full.trait.hold)))<1e-8);
    assert.equal(full.offset(full.phase(0)).x,0);
    assert.equal(full.offset(0).x,full.distance);
    if(branch.key==='bow')assert.equal(full.distance,0);
    if(branch.key==='spear')assert.equal(full.effect,'thrust');
    if(branch.key==='staff')assert.equal(full.effect,'arc');
    if(branch.key==='single')assert.ok(heavyStroke(def,branch.key,true).release(5).distance<full.distance);
  }
});
