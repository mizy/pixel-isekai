import assert from 'node:assert/strict';
import test from 'node:test';
import {runnerImport} from 'vite';
import {resolve} from 'node:path';
import {load} from './load.mjs';
import {createSimulator} from '../../scripts/simulation/engine.mjs';

const D=await load('data');
const {createProgression,practiceAction}=await load('progression');
const {defaultSave,parseSaveJson}=await load('saves');
const {createBattleActions,planStarlight,planCrescent}=await load('combat');
const S=async name=>(await runnerImport(resolve('src/application/sessions/'+name+'.ts'),{configFile:false})).module;
const {createPlayerRuntime}=await S('initialActors');
const {receiveStrike,absorbProjectile}=await S('receiveStrike');
const {createCpuArena}=await load('memory');
const history=(...recent)=>({from:1,encounters:recent.length,recent});
const sim=createSimulator();
const settle=(p,n=1)=>p.prepareExperience(n).commit();

test('有效操作按比例入账，零经验、过期提交、群攻、多发、长按均不重复',()=>{
  const p=createProgression(),a=p.training;
  const hit=practiceAction('weapon');
  const of=p.prepareExperience(40);
  assert.ok(a.credit(hit));
  assert.equal(a.credit(hit),false);
  const volley=[{},{},{}];
  a.group(volley,practiceAction('spell',.3));
  for(const shot of volley)a.credit(a.shot(shot));
  a.begin('shield',practiceAction('defense',.1));
  for(let i=0;i<20;i++)a.credit(a.action('shield'));
  settle(p,0);
  assert.throws(of.commit,/Stale/);
  assert.deepEqual(a.pending(),[6,3,1]);
  settle(p,40);
  const before=p.read();
  assert.deepEqual(before.practice,history([6,3,1]));
  assert.deepEqual(before.growth.share,[.6,.3,.1]);
  assert.equal(a.credit(hit),false);
  assert.deepEqual(a.pending(),[0,0,0]);
  settle(p,1);
  assert.deepEqual(p.read().practice,before.practice);
  assert.throws(()=>{before.practice.recent[0][0]=0});
  assert.throws(()=>{before.growth.share[1]=1});
});

test('读档和离场使未命中弹体脱离原动作，同一弹体可被下一场重新登记',()=>{
  const p=createProgression(),a=p.training,projectile={};
  for(const reset of [()=>p.restore(p.read()),a.clear,()=>p.reset()]){
    a.group([projectile],practiceAction('spell'));
    a.begin('shield',practiceAction('defense'));
    a.dodge(0,.3);
    reset();
    assert.equal(a.shot(projectile),undefined);
    assert.equal(a.action('shield'),undefined);
    a.evade();
    assert.deepEqual(a.pending(),[0,0,0]);
    a.group([projectile],practiceAction('weapon',.2));
    assert.ok(a.credit(a.shot(projectile)));
    assert.deepEqual(a.pending(),[2,0,0]);
  }
});

test('等权短窗口会改变打法，拖战有界，换槽不清除未结行动，无操作时均衡',()=>{
  const p=createProgression(),a=p.training;
  settle(p,106);
  assert.deepEqual(p.read().growth.share,[1/3,1/3,1/3]);
  for(let i=0;i<300;i++)a.credit(practiceAction('spell'));
  const {skills,skillSlots,skillPoints}=p.read();
  p.restore({skills,skillSlots:[...skillSlots].reverse(),skillPoints});
  assert.deepEqual(a.pending(),[0,12,0]);
  settle(p);
  assert.equal(p.read().growth.spell,2);
  for(let i=1;i<=6;i++){
    a.credit(practiceAction('weapon',.2));settle(p);
    const {practice,growth}=p.read();
    assert.equal(growth.share[0],i/Math.min(i+1,6));
    assert.equal(growth.budget,2);
    assert.equal(practice.encounters,i+1);
  }
  assert.equal(p.read().growth.spell,0);
  assert.equal(p.read().growth.weapon,2);
  p.reset();
  assert.deepEqual(p.read().practice,history());
});

test('旧档不追溯成长，历史输入受限，存档循环与额外技能点不发第二份收益',()=>{
  const legacy={...defaultSave(0),skillPoints:5};
  legacy.player.level=8;legacy.skills.guard=3;legacy.skills.power=1;
  const restored=(raw)=>{
    const {ok,data}=parseSaveJson(JSON.stringify(raw),0);assert.ok(ok);
    const p=createProgression();
    p.restore({...data,...data.player});
    return p;
  };
  for(const bad of [null,{},history([0,0,0]),history([1,13,1]),history([1,2,-1]),history([1,.3,0]),
    {...history(),from:9},{...history(),encounters:1},history(...Array(7).fill([1,0,0]))]){
    const p=restored({...legacy,practice:bad});
    assert.equal(p.read().growth.budget,0);assert.equal(p.read().practice.from,8);
    assert.equal(p.read().skillPoints,5);assert.equal(p.read().skills.guard,3);
  }
  const p=restored(legacy);
  p.training.credit(practiceAction('defense'));settle(p,p.read().expNext);
  const after=p.read();
  assert.equal(after.level,9);assert.equal(after.growth.guard,1);
  const next=restored({...legacy,...after,player:{...legacy.player,level:9}});
  next.grantPoints(1);
  assert.deepEqual(next.read().growth,after.growth);
  assert.equal(next.read().skillPoints,7);
});

test('真实防守顺序，盾反和屏障各一份，长按不重复，空翻和既有无敌不计',()=>{
  const runtime=createPlayerRuntime(createCpuArena(4096));
  try{
    const s={...runtime.reset({x:5,y:5}),actions:createBattleActions(),skills:{ward:0},audio:{play(){}},addFloater(){}};
    const a=s.progression.training;
    const receive=()=>receiveStrike(s,12,null,0,assert.fail);
    s.motion.interrupt(0);
    assert.equal(receive().impact.kind,'hurt');
    assert.deepEqual(a.pending(),[0,0,0]);
    a.dodge(1,.3);receive();a.advance(.31);
    assert.deepEqual(a.pending(),[0,0,0]);
    s.motion.interrupt(0);
    a.dodge(0,.3);s.motion.protect(.3);
    receive();receive();a.advance(.31);
    assert.deepEqual(a.pending(),[0,0,6]);
    settle(s.progression);
    a.begin('shield',practiceAction('defense'));
    s.motion.interrupt(0);s.actions.raiseShield();
    assert.equal(receive().kind,'parry');
    s.actions.advanceShield(.25,true);s.motion.interrupt(0);
    assert.equal(receive().dmg,5);
    assert.deepEqual(a.pending(),[0,0,6]);
    settle(s.progression);
    s.motion.interrupt(0);s.motion.barrier(2);
    a.begin('barrier',practiceAction('spell'));
    assert.equal(receive().impact.kind,'barrier');
    assert.deepEqual(a.pending(),[0,6,0]);
    s.motion.barrier(2);assert.ok(absorbProjectile(s));
    assert.deepEqual(a.pending(),[0,6,0]);
  }finally{runtime.dispose()}
});

test('穷举单场全部非零三元组与预算，面板与共享技能结算一致且无成长越界',()=>{
  let cases=0;
  for(let i=0;i<=12;i++)for(let j=0;j<=12;j++)for(let k=0;k<=12;k++){
    if(!i&&!j&&!k)continue;
    const row=history([i,j,k]);
    for(const level of [1,2,3,4,5,6,7,8,99]){
      const g=D.practiceGrowth(row,level);
      assert.ok(g.weapon<=6 && g.spell<=6 && g.guard<=3);
      assert.equal(g.budget,Math.min(level-1,6));
      assert.equal(g.weapon,Math.round(i*g.budget/(i+j+k)));
      assert.equal(g.spell,Math.round(j*g.budget/(i+j+k)));
      assert.equal(g.guard,Math.round(k*g.budget/(2*(i+j+k))));
      assert.equal(planStarlight(0,level,g).dmg,D.strikePower('starlight',0,level,0,g));
      assert.equal(planCrescent({rank:1,level,atkBonus:2,growth:g},1).dmg,D.strikePower('crescent',1,level,2,g));
      cases++;
    }
  }
  assert.equal(cases,19764);
});

test('仿真复用最近遭遇，首个月斩伤害与面板相符，拒绝伪造历史或给怪物配置成长',()=>{
  const trial=(practice,monster={})=>sim.run({seed:1,seconds:3,units:[
    {type:'hero',ai:'human',team:'A',at:[240,160],level:5,skillSlots:['parry','dodge','crescent'],practice},
    {type:'wolf_king',team:'B',at:[277,160],...monster}]},{replay:true}).replay;
  const a=trial(),b=trial(history([4,0,0]));
  const hit=r=>r.events.find(e=>e.kind==='hit'&&e.actor===0);
  assert.equal(hit(a).tick,hit(b).tick);
  assert.equal(hit(b).value-hit(a).value,4);
  assert.ok(b.result.units[0].contribution[0]>0);
  assert.deepEqual(b,trial(history([4,0,0])));
  assert.throws(()=>trial(history([40,0,0])),/practice/);
  assert.throws(()=>trial(undefined,{practice:history([1,0,0])}),/monster/);
});
