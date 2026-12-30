import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
import { world, chars, data } from '../../../../scripts/simulation/rules.mjs';

const check=(id,title,run)=>({id,title,scope:'生产规则',run});
const free=()=>false;
function scene(fn) {
  const s=world.createPhysicsScene();
  try {return fn(s)} finally {s.dispose()}
}
function throwAt(speed,dy=0,wall=false) {
  return scene(s=>{
    const point={x:160,y:100+dy,z:19};
    const hits=[];
    const stone=s.spawn(data.BODIES.stone,{x:100,y:100});
    assert.ok(s.impulse(stone,{x:speed,y:0,z:108},'actor'));
    const host={actors:[{target:'enemy',part:'head',radius:6,from:point,to:point}],
      blocked:x=>wall&&x>130,eligible:()=>true,
      settle:(_a,_b,hit,damage,kb)=>hits.push({part:hit.part,damage,kb})};
    for(let i=0;i<data.SIMULATION_HZ;i++)s.advance(world.STEP_SECONDS,host);
    return hits;
  });
}
const actor=(id,x,y)=>({id,x,y,homeX:x,homeY:y});
function garden() {
  const g=chars.createGarden();
  const herbs=world.createWorldQuery().objectInteractables.filter(p=>p.kind==='herb');
  assert.ok(herbs.length>=2);
  const picked={...herbs[1],herbActive:false,herbTimer:24};
  const vera=actor('vera',2436,3051),nico=actor('nico',2368,3088);
  const read=()=>g.snapshot([picked]);
  return {g,herbs,picked,vera,nico,read};
}
export const systems=[
  check('PHY-002','同重力不同初速度，冲击随速度上升',({metrics})=>{
    const a=throwAt(180),b=throwAt(240);
    assert.equal(a.length,1);assert.equal(b.length,1);
    metrics.speeds=[180,240];metrics.hits=[a[0],b[0]];
    assert.ok(b[0].damage>a[0].damage&&b[0].kb>a[0].kb);
  }),
  check('PHY-003','偏离或撞墙不穿透，同轨无遮挡只伤一次',()=>{
    assert.equal(throwAt(180).length,1);
    assert.equal(throwAt(180,15).length,0);
    assert.equal(throwAt(180,0,true).length,0);
  }),
  check('ENV-001','木箱可燃，石头不燃，浇水灭火',({metrics})=>scene(s=>{
    const events=metrics.effects=[];
    s.on(e=>{if(e.kind==='reaction')events.push(e.effect)});
    const a=s.spawn(data.BODIES.crate,{x:80,y:80}),b=s.spawn(data.BODIES.stone,{x:160,y:80});
    assert.equal(s.expose(b,'fire',0),false);
    assert.ok(s.expose(a,'fire',0)&&s.get(a).burning);
    assert.ok(s.expose(a,'water',0)&&s.get(a).wet&&!s.get(a).burning);
    assert.deepEqual(events,['ignite','extinguish']);
  })),
  check('ENV-002','湿物冻结后不能推动，解冻后可推动',()=>scene(s=>{
    const a=s.spawn(data.BODIES.stone,{x:80,y:80});
    const push=()=>s.impulse(a,{x:60,y:0,z:12},1);
    assert.equal(s.expose(a,'ice',1),false);
    assert.ok(s.expose(a,'water',1)&&s.expose(a,'ice',1));
    assert.ok(s.get(a).frozen&&!push());
    assert.ok(s.expose(a,'fire',1)&&!s.get(a).frozen&&push());
  })),
  check('ENV-003','放电沿湿物传播一次，干石断路',({metrics})=>{
    function wave(wet){
      return scene(s=>{
        const nodes=[0,1,2].map(i=>s.spawn(i===1?data.BODIES.stone:data.BODIES.coil,{x:100+i*30,y:100}));
        if(wet)s.expose(nodes[1],'water',0);
        const ids=[];
        s.on(e=>{if(e.effect==='conduct')ids.push(e.body.id)});
        assert.ok(s.expose(nodes[0],'shock',0));
        assert.equal(ids.length,new Set(ids).size);
        return ids.length;
      });
    }
    metrics.nodes=[wave(false),wave(true)];
    assert.deepEqual(metrics.nodes,[1,3]);
  }),
  check('CBT-005','三枚弹体共享一次成长，换场清理',async({metrics})=>{
    const {practiceAction,createProgression}=(await runnerImport(resolve('src/progression/index.ts'),{configFile:false})).module;
    const a=createProgression().training,shots=[{},{},{}];
    a.group(shots,practiceAction('weapon'));
    metrics.credits=shots.map(s=>a.credit(a.shot(s)));
    assert.deepEqual(metrics.credits,[true,false,false]);
    a.clear();assert.equal(a.shot(shots[0]),undefined);
  }),
  check('NPC-001','目击、遮挡、转述、遗忘分别生效',({metrics})=>{
    const {g,vera,nico,picked,read}=garden();
    g.picked(picked,picked,[vera,nico],x=>x>2400);
    assert.equal(read().vera.facts.length,0);
    assert.equal(read().nico.facts[0].source,'witness');
    assert.equal(g.exchange(nico,vera,free),undefined);
    const near=actor('vera',nico.x+10,nico.y);
    assert.equal(g.exchange(nico,near,()=>true),undefined);
    assert.ok(g.exchange(nico,near,free));
    metrics.source=read().vera.facts[0].source;
    assert.notEqual(metrics.source,'witness');
    assert.match(g.talk('vera'),/妮可说/);
    g.advance(61);
    assert.equal(read().vera.facts.length,0);
  }),
  check('NPC-002','守约与失约改变信任和行为，恢复后不重复计分',({metrics})=>{
    for(const keep of [true,false]){
      const {g,vera,herbs,picked,read}=garden();
      assert.ok(g.invite('vera'));g.answer('help');
      g.advance(keep?22:33);
      if(keep)g.talk('vera');
      g.restore(read());
      g.talk('vera');
      // At t=33 Vera is resting. Compare both outcomes at t=44, the same work phase.
      const immediate=g.decide('vera',vera,picked,10,herbs,free).chosen.action;
      if(!keep)assert.equal(immediate,'wait');
      g.advance(keep?22:11);
      const trust=read().vera.trust;
      const action=g.decide('vera',vera,picked,10,herbs,free).chosen.action;
      metrics[keep?'kept':'missed']={trust,immediate,action};
      assert.equal(trust,keep?2:-2);
      assert.equal(action,keep?'respond':'care');
    }
  }),
  check('NPC-003','玩家离开后两人继续日常行动',()=>{
    const {g,nico,vera,herbs}=garden();
    for(const expected of ['patrol','wait']){
      for(const who of [nico,vera])
        assert.equal(g.decide(who.id,who,{x:0,y:0},21,herbs,free).chosen.action,expected);
      g.advance(8);
    }
  }),
  check('WRD-001','昼夜周期跨日连续',()=>{
    for(const [time,light] of [[5,1],[6,.5],[7,0],[18,0],[19.5,.5],[21,1]])
      for(const day of [-1,0,1,10])assert.equal(world.nightFactorAt(time+day*24),light);
  }),
  check('WRD-002','据点收益只结算一次，不重复补发',()=>{
    const now={captured:true,anchorLevel:1,nextYieldAbs:4};
    const r=world.strongholdIncome(now,101);
    assert.deepEqual(r.reward,{ink:2,coin:2});
    assert.equal(world.strongholdIncome({...now,nextYieldAbs:r.nextYieldAbs},101),null);
    assert.equal(world.strongholdIncome({...now,captured:false},101),null);
  }),
];

systems.push({
  id:'PER-007',title:'千名居民自主行为与社会模拟',scope:'居民决策压力',
  run({metrics}){
    const {herbs,nico,vera}=garden();
    const pairs=Array.from({length:500},()=>chars.createGarden());
    const counts={};
    const start=performance.now();
    for(let i=0;i<30;i++){
      for(const g of pairs){
        for(const who of [nico,vera]){
          const key=g.decide(who.id,who,{x:0,y:0},21,herbs,free).chosen.action;
          counts[key]=(counts[key]??0)+1;
        }
        g.advance(1);
      }
    }
    metrics.elapsedMs=Math.round(performance.now()-start);
    metrics.actions=counts;
    assert.equal(Object.values(counts).reduce((a,b)=>a+b,0),30000);
    assert.ok(counts.patrol>0 && counts.wait>0);
  },
  gap:'500 个隔离双人组，未测千名独立居民共享地图、关系网络与寻路',
});

systems.push(
  check('PHY-005','材质、质量、部位与伤害上限',({metrics})=>{
    const base={normalSpeed:180,mass:1,material:'stone',part:'head',normal:{x:1,y:0,z:0}};
    const hit=props=>world.physicalImpact({...base,...props});
    const normal=hit({});
    metrics.damage=[normal,hit({part:'body'}),hit({material:'wood'}),hit({mass:2}),hit({mass:100})].map(h=>h.damage);
    assert.ok(metrics.damage[1]<normal.damage&&metrics.damage[2]<normal.damage&&metrics.damage[3]>normal.damage);
    assert.equal(metrics.damage[4],32);
    assert.deepEqual(hit({normalSpeed:0}),{damage:0,kb:0});
  }),
  check('ENV-005','销毁后旧实体和订阅失效，复用位置不串扰',()=>{
    const s=world.createPhysicsScene(1),events=[];
    const stop=s.on(e=>events.push(e.kind));
    try{
      const stone=s.spawn(data.BODIES.stone,{x:64,y:64});
      assert.ok(stone);
      assert.equal(s.spawn(data.BODIES.stone,{x:96,y:96}),null);
      assert.ok(s.remove(stone));
      stop();
      const next=s.spawn(data.BODIES.crate,{x:64,y:64});
      assert.ok(next);
      assert.equal(s.expose(stone,'fire',1),false);
      assert.ok(!s.get(next).burning);
      assert.deepEqual(events,['created','expired']);
    }finally{s.dispose()}
    assert.equal(s.size(),0);
  }),
  check('NPC-005','守约记忆经历长离开与存档序列化',({metrics})=>{
    const {g,read}=garden();
    assert.ok(g.invite('vera'));g.answer('help');
    g.advance(22);g.talk('vera');
    g.advance(5000);
    const restored=chars.createGarden();
    restored.restore(JSON.parse(JSON.stringify(read())));
    const state=restored.snapshot([]);
    metrics.trust=state.vera.trust;
    assert.equal(state.vera.result,'kept');
    assert.equal(metrics.trust,2);
    assert.equal(state.nico.trust,0);
  }),
);
