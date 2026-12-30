import test from 'node:test';
import assert from 'node:assert/strict';
import {matrix,validate} from './dashboard.mjs';
test('矩阵只接受完整同口径全量结果，公开失败和未知',()=>{
  const rows=[{id:'PHY-001',status:'FAIL',reason:'a|b\nc'},{id:'PHY-002',status:'UNKNOWN'}];
  const r={version:1,suite:'test',changed:false,rules:'a',rows};
  validate(r,rows,'test');
  assert.match(matrix(r),/FAIL\|a b c/);
  assert.match(matrix(r),/PHY-002.*UNKNOWN/);
  for(const patch of [{changed:true},{rows:rows.slice(1)},{suite:'other'},{rows:[rows[0],rows[0]]}])
    assert.throws(()=>validate({...r,...patch},rows,'test'));
});

test('入库矩阵可由同一份证据复现',async()=>{
  const {readFileSync}=await import('node:fs');
  const saved=JSON.parse(readFileSync('benchmarks/snapshot.json','utf8'));
  assert.equal(saved.changed,false);
  assert.equal(new Set(saved.rows.map(t=>t.id)).size,saved.rows.length);
  assert.equal(matrix(saved),readFileSync('benchmarks/MATRIX.md','utf8'));
});

import {promote,assess} from './dashboard.mjs';
import {priorities} from './handoff.mjs';
test('失败、退化、删除用例与未对照的结果不能改变认可基线',()=>{
  const base={suite:'x',rules:'old',rows:[{id:'PHY-001',status:'PASS'}]};
  const next={...base,rules:'new',baseline:'old'};
  assert.equal(promote(next,base).rules,'new');
  for(const status of ['FAIL','UNKNOWN','UNSUPPORTED','PARTIAL','REGRESSION']){
    const r={...next,rows:[{id:'PHY-001',status}]};
    assert.equal(assess(r,base).counts.REGRESSION,1);
    assert.throws(()=>promote(r,base));
  }
  for(const patch of [{baseline:null},{changed:true},{rows:[]},{suite:'other'}])
    assert.throws(()=>promote({...next,...patch}));
  assert.equal(base.rows[0].status,'PASS');
});
test('缺口对应仍有效任务，删除任务后不推荐旧编号',()=>{
  const routes={PHY:['K02','pixel-world-rules']};
  const rows=[{id:'PHY-001',status:'UNKNOWN'},{id:'PHY-002',status:'REGRESSION'}];
  assert.equal(priorities(rows,'',routes)[0].task,'待关联');
  assert.equal(priorities(rows,'| 🟡 K02 动作',routes)[0].id,'PHY-002');
});
