import assert from 'node:assert/strict';
import {world,data} from '../../../../scripts/simulation/rules.mjs';

const host={actors:[],blocked:()=>false,eligible:()=>true,settle:()=>assert.fail('unexpected contact')};
const at=i=>({x:32+(i%128)*32,y:32+Math.floor(i/128)*32});
function fresh(n,fn){
  const s=world.createPhysicsScene(n);
  try{return fn(s)}finally{s.dispose()}
}
const entity=(id,title,fn)=>({id,title,scope:'实体生命周期',run:({metrics})=>fresh(8,s=>fn(s,metrics))});
const spawn=(s,i)=>s.spawn(data.BODIES.stone,at(i));
const impulse={x:30,y:0,z:60};
export const entities=[
  entity('ECS-001','实体池满载拒绝，释放后可复用且不覆盖其他实体',(s,m)=>{
    const all=Array.from({length:8},(_,i)=>spawn(s,i));
    assert.ok(all.every(Boolean));
    const snapshot=s.read();
    assert.equal(spawn(s,8),null);
    assert.deepEqual(s.read(),snapshot);
    for(let i=0;i<8;i+=2)assert.ok(s.remove(all[i]));
    for(let i=0;i<8;i+=2)assert.ok(spawn(s,i+8));
    for(let i=1;i<8;i+=2)assert.equal(s.get(all[i]).x,at(i).x);
    m.live=s.size();assert.equal(m.live,8);
  }),
  entity('ECS-002','失效句柄不能控制复用后的实体',s=>{
    let ref=spawn(s,0);
    for(let i=0;i<128;i++){
      const old=ref;
      assert.ok(s.remove(old));
      ref=spawn(s,0);
      assert.equal(s.get(old),null);
      assert.equal(s.remove(old),false);
      assert.equal(s.impulse(old,impulse,1),false);
      assert.ok(!s.get(ref).flying);
    }
  }),
  entity('ECS-003','跨场景同序号与伪造句柄均无效',s=>fresh(8,other=>{
    const ref=spawn(s,0),peer=spawn(other,0);
    assert.equal(ref.id,peer.id);
    for(const x of [peer,{...ref}]){
      assert.equal(s.get(x),null);
      assert.equal(s.remove(x),false);
    }
    assert.equal(s.size(),1);
    assert.equal(other.size(),1);
  })),
  entity('ECS-004','只读快照在实体移动销毁后不变',s=>{
    const ref=spawn(s,0),before=s.read();
    assert.ok(Object.isFrozen(before)&&Object.isFrozen(before[0]));
    assert.ok(s.impulse(ref,impulse,1));
    s.advance(.1,host);
    assert.ok(s.get(ref).x>before[0].x);
    s.remove(ref);
    assert.equal(before[0].x,32);
    assert.equal(s.read().length,0);
  }),
  entity('ECS-005','同函数重复订阅、过期退订和销毁隔离',s=>{
    let count=0;
    const fn=()=>count++;
    const stale=s.on(fn);s.on(fn);spawn(s,0);
    assert.equal(count,1);
    s.off(fn);spawn(s,1);
    const stop=s.on(fn);stale();spawn(s,2);
    assert.equal(count,2);
    stop();spawn(s,3);s.dispose();
    assert.equal(spawn(s,4),null);
    assert.equal(count,2);
  }),
  entity('ECS-006','非法输入被拒绝时不改变现有状态',s=>{
    const ref=spawn(s,0),before=s.read();
    for(const bad of [NaN,Infinity,-Infinity]){
      assert.equal(s.impulse(ref,{...impulse,x:bad},0),false);
      assert.throws(()=>s.advance(bad,host),RangeError);
      assert.throws(()=>s.spawn({...data.BODIES.stone,mass:bad},at(1)),RangeError);
    }
    assert.deepEqual(s.read(),before);
  }),
  entity('ECS-007','固定时钟在拆帧与合帧下结果一致',(s,m)=>{
    const trace=(field,n)=>{
      const ref=spawn(field,0);
      assert.ok(field.impulse(ref,impulse,1));
      for(let i=0;i<n;i++)field.advance(.2/n,host);
      return [field.stats().tick,field.read()];
    };
    const state=trace(s,1);
    m.tick=state[0];assert.equal(m.tick,12);
    for(const count of [6,12,24,29])fresh(8,other=>assert.deepEqual(trace(other,count),state));
  }),
  entity('ECS-008','物体运动只更新活动对象',s=>{
    const refs=Array.from({length:8},(_,i)=>spawn(s,i));
    const before=s.read();
    for(let i=1;i<8;i+=2)s.impulse(refs[i],impulse,1);
    s.advance(.1,host);
    assert.equal(s.stats().moving,4);
    for(let i=0;i<8;i++)assert.equal(s.get(refs[i]).x>before[i].x,i%2===1);
  }),
];

// Public operations include snapshot allocation. Never compare these to raw column scans.
function micro(n,operation,measure){
  return fresh(n,s=>{
    let refs=[];
    const insert=()=>{for(let i=0;i<n;i++)refs.push(spawn(s,i))};
    if(operation!=='spawn')insert();
    let checksum=0;
    const start=performance.now();
    switch(operation){
      case 'spawn': insert(); break;
      case 'read': for(const b of s.read())checksum+=b.id;break;
      case 'lookup': for(let i=0;i<n;i++)checksum+=s.get(refs[(i*7919)%n]).id;break;
      case 'churn':
        for(let i=0;i<n;i+=4){
          const old=refs[i];s.remove(old);refs[i]=spawn(s,i);
          checksum+=Number(s.get(old)===null);
        }
        break;
      case 'destroy': for(const ref of refs)s.remove(ref);break;
      default: throw Error(operation);
    }
    const elapsed=performance.now()-start;
    assert.equal(s.size(),operation==='destroy'?0:n);
    assert.ok(refs.every(Boolean));
    if(['read','lookup'].includes(operation))assert.equal(checksum,n*(n+1)/2);
    if(operation==='churn')assert.equal(checksum,n/4);
    if(measure)return elapsed;
  });
}
for(const [i,[op,name]] of Object.entries([['spawn','批量创建'],['read','顺序快照'],['lookup','打散查找'],['churn','替换四分之一'],['destroy','批量销毁']])){
  entities.push({id:'MIC-00'+(+i+1),title:name,scope:'实体微基准',run({metrics}){
    for(const n of [1024,4096,10000]){
      micro(n,op,false);
      const times=Array.from({length:7},()=>micro(n,op,true)).sort((a,b)=>a-b);
      metrics[n]={medianMs:+times[3].toFixed(3),maxMs:+times[6].toFixed(3)};
    }
  }});
}

entities.push({
  id:'ECS-009', title:'跨区实体组合、同时推进与快照恢复',scope:'无渲染实体仿真',
  run({metrics}) {
    const advance=f=>f.select({moving:true}).map(e=>({
      id:e.id, position:{space:e.space,x:e.x+1,y:e.y},
    }));
    const observe=f=>f.select({watch:true}).map(e=>({
      id:e.id,traits:{lastX:f.related(e.id,'partner').x},
    }));
    const rows=Array.from({length:10000},(_,i)=>({
      id:'unit/'+i,space:i<5000?'east':'west',x:i%5000,y:0,
      traits:{moving:true,watch:i%2===0},links:{partner:'unit/'+(i^1)},
    }));
    const sim=world.createEntitySimulation({tick:0,rows},[advance,observe]);
    const start=performance.now();
    for(let i=0;i<10;i++) sim.step(sim.read());
    metrics.msPerTick=+( (performance.now()-start)/10 ).toFixed(2);
    metrics.advanced=sim.read().rows.length;
    const copy=world.createEntitySimulation(JSON.parse(JSON.stringify(sim.snapshot())),[observe,advance]);
    try {
      const next=sim.step(sim.read());
      assert.deepEqual(copy.step(copy.read()).rows,next.rows);
      assert.equal(next.get('unit/0').x,11);
      assert.equal(next.get('unit/0').traits.lastX,11);
      assert.deepEqual(next.nearby('unit/0',1,{}).map(e=>e.id),['unit/1']);
      assert.equal(next.get('unit/9999').x,5010);
    } finally {copy.dispose();sim.dispose()}
  },
});
