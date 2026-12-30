import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare, evaluate, runSuite } from './runner.mjs';

test('退化包含删除和不再可测，恢复通过才清除标记',()=>{
  const old=[{id:'A',status:'PASS'},{id:'B',status:'PASS'},{id:'C',status:'PARTIAL'}];
  const rows=compare([{id:'A',status:'UNKNOWN'},{id:'C',status:'PASS'}],old);
  assert.deepEqual(rows.map(r=>r.status),['REGRESSION','PASS','REGRESSION']);
  assert.equal(compare([{id:'A',status:'PASS'}],rows)[0].status,'PASS');
});
test('未测量目标不会假通过，重复 ID 拒绝执行',async()=>{
  const goal={id:'AI-001',title:'目标',gap:'未测'};
  assert.equal((await evaluate(goal)).status,'UNKNOWN');
  await assert.rejects(runSuite([goal,goal],null,'.'),/Invalid case/);
});
test('故意制造失败，保存本机可解码、能逐帧复算的回放与输入',async t=>{
  const {createSimulator}=await import('../../../../scripts/simulation/engine.mjs');
  const {decode}=await import('../../../../tools/replay/decoder.mjs');
  const {firstDifference}=await import('../../../../scripts/simulation/evidence.mjs');
  const dir=await mkdtemp(join(tmpdir(),'arena-bench-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const sim=createSimulator();
  const spec={seed:1,seconds:1,units:[{type:'hero',team:'A'},{type:'slime',team:'B'}]};
  const r=await evaluate({id:'ERR-001',run({play}){play(spec);assert.fail('controlled')}},sim,dir,'test');
  assert.equal(r.status,'FAIL');
  assert.equal(r.reason,'controlled');
  assert.deepEqual(r.inputs,[spec]);
  const replay=JSON.parse(await readFile(join(dir,r.evidence[0]),'utf8'));
  assert.equal(decode(replay).seek(0).length,2);
  assert.equal(firstDifference(replay,JSON.parse(JSON.stringify(sim.run(spec,{replay:true}).replay))),null);
});

test('相同口径回归可重现，拒绝自覆盖与不同分组对比',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'pixel-benchmark-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const a=join(dir,'a'),b=join(dir,'b'),baseline=join(a,'report.json');
  const test={id:'SIM-999',title:'受控状态',scope:'测试',run(){}};
  const first=await runSuite([test],null,a);
  assert.equal(first.counts.PASS,1);
  const bad={...test,run(){assert.fail('regression')}};
  const second=await runSuite([bad],null,b,baseline);
  assert.equal(second.counts.REGRESSION,1);
  assert.equal(second.rows[0].observed,'FAIL');
  await assert.rejects(runSuite([bad],null,a,baseline),/覆盖基线/);
  await assert.rejects(runSuite([{...test,id:'SIM-998'}],null,b,baseline),/不能比较/);
});

test('物理事实单独变化时也能定位首处分歧',async()=>{
  const base={frames:[0,1,2,3].map(clock=>({clock})),events:[],bodyEvents:[{frame:1},{frame:2}]};
  const r=await evaluate({id:'SIM-999',run({compare}){
    compare(base,{...base,bodyEvents:[{frame:1},{frame:3}]});
  }});
  assert.equal(r.status,'FAIL');
  assert.deepEqual(JSON.parse(r.reason.slice(r.reason.indexOf('{'))),{field:'bodyEvent',tick:2,body:1});
});
