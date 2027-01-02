import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
import {setup} from './run-fixture.mjs';
import {load} from './load.mjs';
import {createCanvas} from '@napi-rs/canvas';
import {checkCandidate,draftSkill} from '../../tools/workbench/skill-register.mjs';
const {runSkillTrial}=(await runnerImport(resolve('tools/workbench/live/skill-trial.js'),{configFile:false})).module;
const {createProgression,skillUnlocked}=await load('progression');
const {normalizeSave}=await load('saves');
const D=await load('data');
const fx=await load('effects');
const {presentationFor,worldSceneFor}=(await runnerImport(resolve('src/application/sessions/presentation.ts'),{configFile:false})).module;
const firstTen=['jump_slash','parry','dodge','gust','crescent','fire','stone','starlight','frost','rewrite'];

test('level alone never grants an active skill; failed, duplicate and wrong lessons leave state intact',()=>{
  const p=createProgression();
  const learn=(who,ids,pass=true)=>p.study(who,ids,()=>pass);
  assert.equal(learn('luna',['frost']),false);
  assert.equal(learn('geln',['stone']),false);
  assert.equal(learn('luna',['stone'],false),false);
  assert.deepEqual(p.read().lessons,[]);
  p.prepareExperience(106).commit();
  assert.equal(p.read().level,3);
  const access={level:3,sword:true,family:'sword',hasFireball:false,rewriteUnlocked:false};
  for(const id of D.ACTIVE_SKILL_IDS)assert.equal(skillUnlocked(D.ACTIVE_SKILL_RANK_KEY[id],access),false,id);
  for(const who of ['geln','luna']){
    const due=p.availableLessons(who);
    assert.ok(learn(who,due));
    assert.equal(learn(who,due),false);
  }
  const learned={...access,lessons:p.read().lessons,hasFireball:true,rewriteUnlocked:true};
  assert.equal(firstTen.filter(id=>skillUnlocked(D.ACTIVE_SKILL_RANK_KEY[id],learned)).length,10);
  assert.equal(p.assign('crescent',0,{...learned,family:'bow'}).kind,'locked');
  assert.equal(p.upgrade('crescent',{...learned,family:'bow'}).kind,'upgrade');
});

test('v8 skills survive migration without granting uncompleted story lessons',()=>{
  const v=normalizeSave({version:8,skills:{stone:2},player:{level:1}});
  assert.ok(v.lessons.includes('stone')&&!v.lessons.includes('relay'));
  assert.ok(!v.lessons.includes('fire')&&!v.lessons.includes('rewrite')&&!v.lessons.includes('frost'));
  assert.deepEqual(normalizeSave(v).lessons,v.lessons);
  assert.equal(v.skills.stone,2);
  for(const {id} of D.templateSkills)if(!firstTen.includes(id))assert.ok(!v.lessons.includes(id));
  assert.deepEqual(normalizeSave({version:9,player:{level:3}}).lessons,[]);
});

for(const row of D.templateSkills.filter(s=>firstTen.includes(s.id))){
  const {id}=row;
  test(id+' · trial and adventure settle at the same tick, preserve costs, cancel and block',t=>{
    const g=setup(t).current().game;
    g.mode='play';g.resetScene();g.gainExp(106);
    assert.equal(g.tryActiveSkill(id,0),'invalid');
    assert.equal(g.player.skillCd[id],0);
    assert.equal(g.assignSkillSlot(g.buildInventory().skills.findIndex(s=>s.id===id),0),false);
    assert.ok(g.progression.study('luna',[id],()=>true));
    assert.ok(g.assignSkillSlot(g.buildInventory().skills.findIndex(s=>s.id===id),0));
    const slot=g.buildInventory().skills.findIndex(s=>s.id===id);
    assert.ok(g.tryUpgradeSkill(slot));
    const saved=normalizeSave(g.collectSave(0));
    assert.ok(saved.lessons.includes(id));
    assert.equal(saved.skills[id],1);
    assert.equal(saved.skillSlots[0],id);
    const trial=runSkillTrial(id,{rank:1,practice:saved.practice});
    const dt=1/trial.hz;
    const enemy=g.debugSpawnMonster('goblin',id==='stone'?60:36,0,100);
    const hits=[];
    const view=presentationFor(g);
    let witnessed=false;
    let tick=0;
    const off=g.onDamage(e=>hits.push([tick,e.applied]));
    for(tick=1;tick<=trial.hz;tick++){
      g.tickPlayerTimers(dt);g.updateCombat(dt);
      if(tick===1){
        g.actions.lock(enemy);
        const before=g.player.mp;
        assert.equal(g.tryActiveSkill(id,0),'accepted');
        assert.equal(before-g.player.mp,trial.spent);
        assert.equal(g.player.skillCd[id],trial.frames[0].cooldown);
      }
      if(tick===1)assert.ok(view.arcFx.some(a=>a.kind===(id==='stone'?'rockCharge':'coldCharge')));
      g.updateProjectiles(dt);
      if(hits.length&&!witnessed){
        const impact=trial.hits[0];
        const wanted=fx.skillContact(trial.target,id==='stone'?'physical':'ice',impact.physical,impact.stun);
        const cue=view.arcFx.find(a=>a.kind===wanted.cue.kind);
        assert.ok(cue,id);
        assert.ok(Math.abs(cue.x-g.player.x-(wanted.cue.x-trial.x))<.01);
        assert.equal(cue.maxT,wanted.cue.maxT);
        assert.ok(worldSceneFor(g).skillLights.length);
        witnessed=true;
      }
    }
    off();
    assert.deepEqual(hits,trial.hits.map(h=>[h.tick,h.damage]));
    assert.equal(hits.length,1);
    assert.ok(witnessed);
    g.resetScene();
    assert.deepEqual(view.arcFx,[]);
    assert.equal(runSkillTrial(id,{learned:false}).result,'locked');
    assert.equal(runSkillTrial(id,{interrupt:true}).release,null);
    assert.equal(runSkillTrial(id,{blocked:true}).hits.length,0);
    const draft=draftSkill(id,'trial_'+id);
    assert.equal(checkCandidate(draft).hits.length,1);
    assert.throws(()=>checkCandidate({...draft,pair:true}));
    assert.throws(()=>checkCandidate({...draft,windup:-1}));
    assert.throws(()=>checkCandidate(row));
  });
}
test('ice range is strict and trial tuning never changes the next session',()=>{
  assert.equal(runSkillTrial('frost',{distance:47}).hits.length,1);
  assert.equal(runSkillTrial('frost',{distance:48}).hits.length,0);
  assert.equal(runSkillTrial('frost',{boss:true}).hits[0].stun,0);
  assert.equal(runSkillTrial('frost',{candidate:{mp:2,cooldown:4,windup:.2,recover:.1,radius:20}}).hits.length,0);
  assert.equal(runSkillTrial('frost').hits.length,1);
});

test('actual town lessons grant only on completion, revisit after level up and restore',t=>{
  const runs=setup(t),g=runs.current().game;
  g.mode='play';g.activeSlot=0;g.resetScene();
  const talk=(id,finish=true)=>{
    g.openNpcDialogue({id,name:D.teachers[id],portrait:1,x:80,y:100});
    assert.equal(g.mode,'dialogue');
    g.closeDialogue(finish);
  };
  g.story.learnFire();
  talk('luna',false);
  assert.equal(g.activeSkillUnlocked('stone'),false);
  talk('luna');
  assert.equal(g.activeSkillUnlocked('stone'),true);
  assert.equal(g.activeSkillUnlocked('frost'),false);
  g.gear.grantWeapon();
  talk('geln');
  assert.equal(g.activeSkillUnlocked('dodge'),true);
  g.gainExp(106);
  assert.equal(g.activeSkillUnlocked('frost'),false);
  assert.equal(g.activeSkillUnlocked('crescent'),false);
  talk('luna');talk('geln');
  assert.equal(g.activeSkillUnlocked('frost'),true);
  assert.equal(g.activeSkillUnlocked('crescent'),true);
  const save=normalizeSave(g.collectSave(0));
  assert.deepEqual(save.lessons.filter(id=>firstTen.includes(id)).sort(),firstTen.filter(id=>!['fire','rewrite'].includes(id)).sort());
  g.applySave(save);
  const restored=runs.current().game;
  assert.notEqual(restored,g);
  assert.deepEqual(restored.progression.read().lessons,save.lessons);
  assert.ok(restored.activeSkillUnlocked('frost'));
});

test('registered templates reach the skill menu, save and next session via catalog IDs',t=>{
  for(const {id,teacher,level} of D.templateSkills){
    const runs=setup(t);
    const initial=normalizeSave({version:9,player:{level},skillPoints:1});
    runs.current().game.applySave(initial);
    const g=runs.current().game;
    g.mode='play';
    assert.equal(g.activeSkillUnlocked(id),false);
    assert.ok(g.progression.availableLessons(teacher).includes(id));
    assert.ok(g.progression.study(teacher,[id],g.saveNow));
    const index=g.buildInventory().skills.findIndex(s=>s.id===id);
    assert.ok(index>=0);
    assert.ok(g.assignSkillSlot(index,0));
    assert.ok(g.tryUpgradeSkill(index));
    g.applySave(normalizeSave(g.collectSave(0)));
    const restored=runs.current().game;
    assert.equal(restored.skillSlots[0],id);
    assert.equal(restored.skillRank(id),1);
    assert.ok(restored.activeSkillUnlocked(id));
  }
});

test('arena and workbench agree on release and damage with identical growth',async()=>{
  const {proveSkills}=await import('../../tools/workbench/skill-proof.mjs');
  for(const id of ['stone','frost']){
    const [arena]=proveSkills(id);
    const trial=runSkillTrial(id);
    assert.equal(arena.release,trial.release);
    assert.deepEqual(arena.contacts,trial.hits.map(({tick,damage})=>({tick,damage})));
  }
});

test('presentation samples preserve canvas state, expire and never invent enemy hits',()=>{
  const ctx=createCanvas(180,180).getContext('2d');
  const at={x:90,y:90};
  const stone=runSkillTrial('stone');
  const hit=stone.hits[0].physical;
  const contact=fx.skillContact(at,'physical',hit);
  assert.equal(contact.cue.y,hit.point.y-hit.point.z);
  assert.ok(fx.skillContact(at,'physical',{...hit,normalSpeed:40}).shake.magnitude<contact.shake.magnitude);
  assert.equal(fx.skillContact(at,'fire'),undefined);
  assert.equal(fx.skillContact(at,'ice',undefined,0).cue.kind,'iceChip');
  assert.equal(fx.skillCharge(at,true,0,.12),undefined);
  for(const option of [{blocked:true},{distance:160},{interrupt:true}]){
    const trial=runSkillTrial('stone',option);
    assert.equal(trial.hits.length,0);
    const terrain=trial.terrain.map(e=>fx.terrainCue(e.event)).filter(Boolean);
    assert.deepEqual(terrain.map(c=>c.kind),option.interrupt?[]:['rockDust']);
  }
  for(const low of [true,false])for(const cue of [fx.skillRelease(at,48),fx.skillRelease(at),
    {...contact.cue,...at},fx.skillContact(at,'ice',undefined,1.2).cue]){
    ctx.clearRect(0,0,180,180);
    const lit=()=>ctx.getImageData(0,0,180,180).data.some(v=>v);
    fx.paintSkillCue(ctx,{...cue,t:0},0,0,low);
    assert.ok(!lit());
    fx.paintSkillCue(ctx,{...cue,t:cue.maxT-.1},0,0,low);
    assert.ok(lit());
    assert.equal(ctx.globalAlpha,1);
    assert.equal(ctx.getTransform().e,0);
  }
});

test('ice wave clips against the wall observed at release; cancelled casts have no wave',()=>{
  const wall=runSkillTrial('frost',{blocked:true});
  const open=runSkillTrial('frost');
  assert.equal(wall.hits.length,0);
  assert.ok(Object.isFrozen(wall.releaseCue.boundary));
  assert.equal(open.releaseCue.boundary,undefined);
  assert.equal(runSkillTrial('frost',{interrupt:true}).releaseCue,undefined);
  const ctx=createCanvas(160,160).getContext('2d');
  const read=trial=>{
    ctx.clearRect(0,0,160,160);
    fx.paintSkillCue(ctx,{...trial.releaseCue,t:.55},120,120);
    assert.ok(ctx.getImageData(25,50,35,60).data.some(v=>v));
    return ctx.getImageData(105,50,35,60).data.some(v=>v);
  };
  assert.ok(!read(wall));
  assert.ok(read(open));
});

test('火球只在实际接触点爆炸一次，徒手起势不依赖星杖',t=>{
  const g=setup(t).current().game;
  g.mode='play';g.resetScene();g.story.learnFire();
  const view=presentationFor(g);
  const enemy=g.debugSpawnMonster('goblin',56,0,100);
  g.actions.lock(enemy);
  assert.equal(g.tryActiveSkill('fire',0),'accepted');
  assert.ok(view.flameCast);
  assert.equal(view.starStaff,undefined);
  const dt=1/60;
  for(let tick=0;tick<6;tick++){g.tickPlayerTimers(dt);g.updateCombat(dt);}
  assert.equal(view.arcFx.filter(a=>a.kind==='fireThrow').length,1);
  assert.ok(!view.arcFx.some(a=>a.kind==='fireBurst'));
  const shot=g.projectiles[0];
  for(let n=0;n<40;n++)g.updateProjectiles(dt);
  const bursts=view.arcFx.filter(a=>a.kind==='fireBurst');
  assert.equal(bursts.length,1);
  assert.equal(bursts[0].x,shot.x);
  assert.equal(bursts[0].y,shot.y);
  assert.ok(enemy.hp<100);
  assert.ok(fx.skillLight(bursts[0]));
  g.resetScene();
  assert.ok(!view.arcFx.some(a=>a.kind==='fireBurst'));
});

test('火球命中亮芯、烟和火星稳定可重放，低细节仍可见，余势结束清空',()=>{
  const c=createCanvas(128,128).getContext('2d');
  const cue=fx.flameCue({x:64,y:64},.23,true);
  function draw(age,low=false){
    c.clearRect(0,0,128,128);
    fx.paintSkillCue(c,{...cue,t:cue.maxT-age},0,0,low);
    assert.equal(c.globalAlpha,1);
    return c.getImageData(0,0,128,128).data;
  }
  const hot=draw(.045),cool=draw(.28);
  assert.ok(hot.some(Boolean)&&cool.some(Boolean)&&draw(.08,true).some(Boolean));
  assert.notDeepEqual(hot,cool);
  assert.deepEqual(draw(.045),hot);
  assert.ok(!draw(cue.maxT).some(Boolean));
});
