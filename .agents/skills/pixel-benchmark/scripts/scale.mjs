import assert from 'node:assert/strict';
import { data } from '../../../../scripts/simulation/rules.mjs';

const sizes=[[1,1],[4,8],[25,25],[250,250],[500,500],[50,50]];
export const scale=sizes.map(([a,b],i)=>({
  id:'PER-00'+(i===5?8:i+1),title:a+' 对 '+b+'，一秒满步、命中及复算',scope:'无渲染压力',
  run({simulate,metrics}){
    const spec={map:'large',seed:1,seconds:1,units:[
      {type:'slime',team:'A',count:a},{type:'goblin',team:'B',count:b},
    ]};
    if(a===1){
      spec.units[0].at=[500,320];spec.units[1].at=[524,320];
    }
    metrics.units=a+b;
    const result=simulate(spec); // warm-up and reference state
    const samples=[];
    for(let iteration=0;iteration<3;iteration++){
      const start=performance.now(),r=simulate(spec);
      samples.push(Math.round((performance.now()-start)*10)/10);
      assert.deepEqual(r,result);
    }
    metrics.samplesMs=samples;
    metrics.elapsedMs=[...samples].sort((x,y)=>x-y)[1];
    metrics.realtimeRatio=Number((metrics.elapsedMs/1000).toFixed(3));
    metrics.hits=result.units.reduce((sum,u)=>sum+u.hits,0);
    assert.equal(result.units.length,a+b);
    assert.equal(result.ticks,data.SIMULATION_HZ);
    assert.ok(metrics.hits>0,'一秒内无实际命中');
    if(metrics.elapsedMs>1000)return {status:'PARTIAL',reason:'可复算，但模拟一秒的三次耗时中位数超过一秒'};
  }
}));

scale.push({
  id:'PER-006',title:'一万单位混战',scope:'竞技场上限',
  run({simulate,metrics}){
    const units=Array.from({length:10},(_,i)=>({count:1000,type:'slime',team:i%2?'A':'B'}));
    metrics.requested=10000;
    // Ten legal groups distinguish the arena limit from a per-group limit.
    try {
      const r=simulate({seed:1,map:'large',seconds:1,units});
      metrics.admitted=r.units.length;
      assert.equal(metrics.admitted,10000);
      assert.equal(r.ticks,data.SIMULATION_HZ);
    } catch(error) {
      if(!/Maximum \d+ units/.test(error.message))throw error;
      return {status:'UNSUPPORTED',reason:error.message};
    }
  },
});
