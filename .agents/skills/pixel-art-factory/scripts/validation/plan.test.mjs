import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {select,checkPlan} from '../generate/plan.mjs';
import {assemble} from '../generate/build.mjs';

test('partial repair preserves order, original and IDs, rejects missing or duplicate choices',()=>{
  const src=JSON.parse(readFileSync('scripts/art-factory/batch.json'));
  const before=structuredClone(src);
  const sample=select(src,['bar','dawn']);
  assert.deepEqual(sample.items.map(x=>x.id),['dawn','bar']);
  assert.deepEqual(src,before);
  checkPlan(sample);
  assert.throws(()=>select(src,['no_such']),/selection/);
  assert.throws(()=>select(src,['bar','bar']),/selection/);
  sample.items[1].anchor[1]--;
  assert.throws(()=>checkPlan(sample),/changed/);
});
test('changed master is refused before rendering, including bound equipment',async t=>{
  const dir=mkdtempSync('.art-plan-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'grip.png'),file=join(dir,'sample.json'),out=join(dir,'out');
  mkdirSync(out);
  writeFileSync(path,'first');
  const src={version:1,items:[{id:'sword',type:'rig',ops:[{op:'bindImage',image:path}]}]};
  writeFileSync(file,JSON.stringify(select(src)));
  writeFileSync(path,'changed');
  await assert.rejects(assemble(file,out),/changed/);
  assert.deepEqual(readdirSync(out),[]);
});
