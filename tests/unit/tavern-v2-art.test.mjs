import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir='art-source/tavern-v2/baked';
const m=JSON.parse(readFileSync(dir+'/tavern-art.json','utf8'));
test('V2 tavern is separate high-resolution art, not a runtime room; source plates authenticated by content hash',()=>{
 assert.equal(m.schema,'pixel-isekai.tavern-art-v2');assert.equal(m.scope,'standalone-art-only');
 assert.equal(m.hdScale,3);assert.equal(m.logicalTileSize,16);assert.equal(m.assets.length,11);
 assert.equal(m.assets.filter(a=>a.kind==='prop').length,8);
 assert.equal(new Set(m.assets.map(a=>a.id)).size,m.assets.length);
 assert.deepEqual(readdirSync(dir).sort(),['tavern-art.json',...m.assets.map(a=>a.file)].sort());
 for(const s of m.sources){assert.equal(createHash('sha256').update(readFileSync(s.path)).digest('hex'),s.sha256)}
 for(const a of m.assets){
  const b=readFileSync(dir+'/'+a.file);
  assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[a.logicalWidth*3,a.logicalHeight*3]);
  assert.equal(a.collision,'not-defined');assert.equal(a.ox,-a.anchor.x);assert.equal(a.oy,-a.anchor.y);
  assert.ok(a.anchor.x>=0&&a.anchor.x<=a.logicalWidth&&a.anchor.y>=0&&a.anchor.y<=a.logicalHeight);
 }
 for(const id of ['front_cutaway','room_shell']){const a=m.assets.find(a=>a.id===id);assert.deepEqual([a.logicalWidth,a.logicalHeight],[480,270]);}
});
test('crop rectangles and source IDs are unique and disjoint for all specialty sprites',()=>{
 const props=m.assets.filter(a=>a.kind==='prop');for(let i=0;i<props.length;i++){
  const [x,y,w,h]=props[i].sourceBBox;
  assert.ok(x>=0&&y>=0&&x+w<=1774&&y+h<=887&&w>0&&h>0);
  for(const b of props.slice(i+1)){const [u,v,bw,bh]=b.sourceBBox;assert.ok(x+w<=u||u+bw<=x||y+h<=v||v+bh<=y)}
 }
});
