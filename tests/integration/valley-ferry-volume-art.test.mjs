import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const source='art-source/valley-ferry-volume-v1',manifest=JSON.parse(fs.readFileSync(source+'/manifest.json')),env=JSON.parse(fs.readFileSync('public/assets/ai/env/env.json')),sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('original transparent sources and native 3x ferry choices are independently preserved and registered',()=>{
 for(const [k,v] of Object.entries(manifest.sources)){
  assert.equal(sha(k==='flag'?'art-source/'+v.file:source+'/source/'+v.file),v.sha256);
 }
 assert.equal(manifest.hdScale,3);assert.equal(manifest.assets.length,5);
 for(const a of manifest.assets){
  const ep=env.props['valley-ferry-volume-'+a.id][0];assert.deepEqual([ep.ox,ep.oy],a.anchor);assert.equal(ep.file,a.file);
  assert.equal(sha('public/assets/ai/env/'+ep.file),a.runtimeSHA256);
  assert.equal(sha(source+'/baked/'+a.id+'.png'),a.sourceSHA256);
  assert.equal(sha(source+'/baked/'+a.id+'.webp'),a.runtimeSHA256);
 }
 for(const [a,b] of [['lamp-faded','lamp-lit'],['boat-faded','boat-restored']]){
  const x=manifest.assets.find(v=>v.id===a),y=manifest.assets.find(v=>v.id===b);
  assert.equal(x.alphaSHA256,y.alphaSHA256);assert.deepEqual(x.anchor,y.anchor);assert.deepEqual([x.width,x.height],[y.width,y.height]);assert.notEqual(x.runtimeSHA256,y.runtimeSHA256);
 }
});
