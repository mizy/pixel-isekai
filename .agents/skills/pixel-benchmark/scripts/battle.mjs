import assert from 'node:assert/strict';
import { decode } from '../../../../tools/replay/decoder.mjs';
import { measureDuel,weaponDuel } from '../../../../scripts/simulation/weapon-trial.mjs';
import { data } from '../../../../scripts/simulation/rules.mjs';

const duel=(type='wolf_king',hero={},enemy={},seconds=3)=>({seed:1,seconds,units:[
  {team:'A',type:'hero',ai:'human',at:[240,160],...hero},
  {team:'B',type,at:[277,160],...enemy},
]});
const actions=(r,k)=>r.events.filter(e=>e.kind===k&&e.actor===0);
const entry=(id,title,run,sample=false)=>({id,title,scope:'竞技场',run,sample});
const stoneSpec=action=>({seed:10,map:'world',seconds:1,units:[
  {team:'A',type:'hero',at:[3148,2504],skillSlots:['stone','parry','dodge'],input:[[1,0,0,action]]},
  {team:'B',type:'goblin',ai:'dummy',at:[3208,2504]},
]});
export const battle=[
  entry('SIM-001','固定输入逐帧复算',({play,compare,metrics})=>{
    const spec=duel(),a=play(spec);
    play({...spec,seed:77});
    compare(a,play(spec));
    metrics.frames=a.frames.length;
    assert.ok(a.events.some(e=>e.kind==='hit'));
  }),
  entry('SIM-002','不开录制时施法与踢石的实际受伤、命中次数一致',({simulate,metrics})=>{
    for(const action of ['stone','kick']){
      const r=simulate(stoneSpec(action));
      metrics[action]={hits:r.units[0].hits,taken:r.units[1].taken};
      assert.equal(metrics[action].hits,1);
      assert.ok(metrics[action].taken>0);
    }
    assert.deepEqual(metrics.stone,metrics.kick);
  }),
  entry('PHY-001','施法与踢石命中头部，实伤与击退一致',({play,metrics})=>{
    const samples=['stone','kick'].map(action=>{
      const r=play(stoneSpec(action)),hits=actions(r,'physical');
      assert.equal(hits.length,1);
      assert.equal(hits[0].value.part,'head');
      const damage=r.result.units[1].taken;
      const dx=decode(r).seek(r.frames.length-1)[1].x-3208;
      metrics[action]={damage,dx,tick:hits[0].tick};
      assert.ok(damage>0&&dx>0);
      return {damage,dx,contact:hits[0].value};
    });
    assert.deepEqual(...samples);
  },true),
  entry('CBT-001','英雄与同伴共用武器资格，拒绝弓配剑技',({play,reject})=>{
    for(const type of ['hero','npc:nico']){
      const spec=skill=>duel('wolf_king',{type,level:3,weapon:'hunting_bow',skillSlots:['parry','dodge',skill]});
      assert.throws(()=>reject(spec('crescent')),/locked skill slots/);
      assert.equal(play(spec('fire')).roster[0].skillSlots[2],'fire');
    }
  }),
  entry('CBT-002','盾反只结算一次，强化提升反击伤害',({play,metrics})=>{
    const trial=hero=>play(duel('slime_king',hero,{at:[254,160]},2));
    const bare=trial({skillSlots:[]});
    const tick=bare.events.find(e=>e.kind==='hit'&&e.target===0).tick;
    metrics.counter=[0,1,2].map(parry=>{
      const r=trial({skillSlots:['parry','dodge','crescent'],skillRanks:{parry}});
      assert.deepEqual(actions(r,'parry').map(e=>e.tick),[tick]);
      assert.equal(r.result.units[0].taken,0);
      const hits=actions(r,'hit').filter(e=>e.tick===tick);
      assert.equal(hits.length,1);
      return hits[0].value;
    });
    assert.deepEqual(metrics.counter,[12,16,20]);
  }),
  entry('CBT-003','立柱拦箭，无遮挡才受伤',({play,metrics})=>{
    const spec=duel('hero',{ai:'ranged',weapon:'hunting_bow',at:[156,120]},{ai:'dummy',at:[224,120]},1);
    for(const map of ['open','pillars'])metrics[map]=play({...spec,map}).result.units[1].taken;
    assert.ok(metrics.open>0 && metrics.pillars===0);
  }),
  entry('CBT-004','冰环等级资格与真实前摇',({play,reject,metrics})=>{
    const spec=level=>duel('goblin',{level,skillSlots:['frost','fire','dodge']},{at:[270,160]},2);
    assert.throws(()=>reject(spec(2)),/locked skill slots/);
    const r=play(spec(3));
    const at=k=>actions(r,k).find(e=>e.value==='frost').tick;
    metrics.windup=at('release')-at('skill');
    assert.equal(metrics.windup,Math.ceil(data.ACTIVE_SKILL_BY_ID.frost.windup*r.hz));
    assert.ok(actions(r,'hit').some(e=>e.tick===at('release')&&e.value>0));
  }),
  entry('CBT-008','同一套投石输入，未装技能不得产生伤害或消耗',({play,metrics})=>{
    const spec=stoneSpec('stone');
    spec.units[0].skillSlots=[];
    const r=play(spec),reader=decode(r);
    metrics.taken=r.result.units[1].taken;
    assert.equal(metrics.taken,0);
    assert.ok(actions(r,'rejected').length>0);
    assert.equal(reader.seek(0)[0].mp,reader.seek(r.frames.length-1)[0].mp);
    assert.equal(actions(r,'physical').length,0);
  }),
  entry('AI-001','L1 接敌造成实伤，跨武器、种子和出生侧',({play,metrics})=>{
    const samples=[];
    for(const id of ['apprentice_sword','traveler_spear',...data.HUNT_WEAPONS])
      for(const seed of [1,2])for(const mirror of [false,true]){
        const row=measureDuel(play(weaponDuel('slime_king',id,seed,mirror)));
        assert.ok(row.dealt>0 && row.hits>0,id+' seed '+seed+' mirror '+mirror);
        samples.push(row);
      }
    metrics.runs=samples.length;
    metrics.wins=samples.filter(r=>r.end==='win').length;
  }),
  entry('AI-002','L2 识别震地后闪出，和已出手样本对照',({play,metrics})=>{
    const spec=duel('slime_king',{skillSlots:[]},{at:[254,160]},2);
    const a=play(spec),b=play({...spec,seed:2});
    metrics.taken=[a,b].map(r=>r.result.units[0].taken);
    assert.deepEqual([a,b].map(r=>actions(r,'decision')[0].value.action),['attack','evade']);
    assert.ok(metrics.taken[0]>0 && metrics.taken[1]===0);
  },true),
  entry('AI-003','L3 弓手保持远距并输出',({play,metrics})=>{
    const r=play(weaponDuel('slime_king','hunting_bow',1,false));
    const row=measureDuel(r);
    metrics.meanRange=row.distance;
    metrics.safeSeconds=row.safe;
    assert.ok(row.dealt>0&&row.distance>44&&row.safe>0);
  }),
  entry('AI-004','L4 主动战技后完成三段连击',({play,metrics})=>{
    const r=play(duel('wolf_king',{},{},8));
    const release=actions(r,'release')[0];
    assert.equal(release.value,'crescent');
    metrics.chain=actions(r,'swing').filter(e=>e.tick>=release.tick).slice(0,3).map(e=>e.value);
    assert.deepEqual(metrics.chain,[0,1,2]);
  }),
  entry('AI-005','L5 障碍物后位置不泄漏，离开遮挡后接战',({play})=>{
    const run=at=>play({...duel('hero',{weapon:'oak_staff',at:[256,160]},{ai:'dummy',at},6),map:'pillars'});
    const a=run([370,185]),b=run([390,160]),x=decode(a),y=decode(b);
    for(let i=0;i<=45;i++)assert.deepEqual(x.seek(i)[0],y.seek(i)[0]);
    assert.ok(a.result.units[0].damage>0);
  }),
  entry('AI-006','L6 同伴自主治疗且不误伤',({play,metrics})=>{
    const spec=duel('goblin_king',{ai:'dummy'},{},6);
    spec.units.push({type:'npc:vera',team:'A',ai:'healer',weapon:'hunting_bow',at:[205,156]});
    const r=play(spec);
    metrics.healing=r.result.units[2].healing;
    assert.ok(metrics.healing>0);
    for(const e of r.events.filter(e=>['hit','crit'].includes(e.kind)))
      assert.notEqual(r.roster[e.actor].team,r.roster[e.target].team);
  }),
];

battle.push({
  id:'AI-007',title:'L7 根据已观察的进攻和防守改变战术',scope:'决策规则与竞技场',sample:true,
  async run({metrics,play}){
    const {habitTrial}=await import('./resident-trials.mjs');
    habitTrial({metrics,play});
    const {remember,formation}=await import('../../../../scripts/simulation/formation.mjs');
    for(const signal of ['striking','shield']){
      const actor={x:100,y:100,hp:10,maxHp:10,mind:{},weapon:{family:'sword'},style:'adaptive'};
      const b={id:1,x:132,y:100};
      const plan=clock=>formation(actor,{clock,allies:[]},{b},{clear:()=>true},()=>false,36);
      for(const clock of [1,2,3,4]){
        remember(actor.mind,{clock,enemies:[{...b,[signal]:clock!==3}]});
        const move=plan(clock);
        if(clock<4)assert.equal(move,undefined);
        else {
          metrics[signal]=move.reason;
          assert.equal(move.reason,signal==='striking'?'space':'drawGuard');
          assert.ok(move.point.x<actor.x);
        }
      }
      remember(actor.mind,{clock:250,enemies:[]});
      assert.equal(plan(250),undefined);
    }
  },
});

battle.push(
  entry('AI-009','自由混战按独立阵营行动，统计实际命中',({metrics,play})=>{
    const r=play({seed:1,seconds:4,ffa:true,units:[
      {type:'hero',count:3,weapon:'hunting_bow'},{type:'slime',count:3},
    ]});
    const teams=new Set(r.roster.map(v=>v.team));
    assert.equal(teams.size,6);
    metrics.hits=r.events.filter(e=>['hit','crit'].includes(e.kind)).length;
    assert.ok(metrics.hits>0);
  }),
  entry('CBT-007','实装首领、精英与普通怪逐一参战',async({metrics,play})=>{
    const {bosses,elites,species}=await import('../../../../scripts/simulation/units.mjs');
    const ids=[...bosses,...elites,...species];
    assert.ok(bosses.length>=9&&elites.length>=4&&species.length>=22);
    metrics.encounters=ids.length;
    metrics.noDamage=[];
    for(const type of ids){
      const r=play(duel(type,{ai:'dummy'}));
      assert.equal(r.roster[1].type,type);
      assert.ok(r.result.units.every(u=>Number.isFinite(u.hp+u.distance)));
      if(!r.result.units[1].damage)metrics.noDamage.push(type);
    }
    for(const id of metrics.noDamage)assert.ok(['ink_moth','ruin_acolyte','hourglass'].includes(id),id);
  }),
);

battle.push(
  entry('SIM-003','独立竞技场同种子一致，取消后重新开局无串扰',async({play,compare,metrics})=>{
    const {createSimulator}=await import('../../../../scripts/simulation/engine.mjs');
    const spec=duel('wolf_king',{},{},6);
    const a=play(spec);
    const other=createSimulator();
    const short=other.run({...spec,seconds:1},{replay:true}).replay;
    assert.equal(short.result.reason,'timeout');
    const b=other.run(spec,{replay:true}).replay;
    compare(a,b);
    metrics.frames=b.frames.length;
  }),
  entry('SIM-004','回放序列化与真实动作复算一致，覆盖物理事件',({play,compare,metrics})=>{
    const r=play(stoneSpec('stone'));
    const saved=JSON.parse(JSON.stringify(r));
    assert.ok(decode(saved).seek(saved.frames.length-1).length>=2);
    const second=JSON.parse(JSON.stringify(play(saved.spec)));
    compare(saved,second);
    metrics.bodyEvents=saved.bodyEvents?.length??0;
    assert.ok(metrics.bodyEvents>0);
  }),
  entry('SIM-005','非法行动与越界出生必须显式拒绝',({reject,play})=>{
    const s=stoneSpec('stone');
    assert.throws(()=>reject(stoneSpec('invalid')),/movement input/);
    assert.throws(()=>reject({...s,seconds:0}));
    assert.throws(()=>reject({...s,units:[{...s.units[0],at:[-999,-999]},s.units[1]]}));
    assert.ok(play(s).result.units[1].taken>0);
  }),
);
