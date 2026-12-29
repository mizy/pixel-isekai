import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const {townLifeStallId,townLifeDistrictId,townLifeJob,paintTownFountainWater}=(await runnerImport(resolve('src/world/generation/town-life-art.ts'),{configFile:false})).module;
const source='art-source/town-life-v1',dest='public/assets/ai/env';
const manifest=JSON.parse(fs.readFileSync(source+'/baked/manifest.json','utf8'));
const env=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
test('original atlas and all nine transparently padded 3x sprites are retained and referenced',()=>{
 assert.equal(manifest.hdScale,3);assert.equal(manifest.assets.length,9);
 assert.equal(sha(source+'/original-atlas.png'),manifest.originalSha256);
 const ids=[...Array(4)].map((_,i)=>townLifeStallId(i)).concat([[4,150,153],[15,156.3,155.7],[5,155.7,166.5],[6,165.2,158.4],[4,157,179.4]].map(v=>townLifeDistrictId(...v)));
 assert.equal(new Set(ids).size,9);
 assert.deepEqual([...ids].sort(),manifest.assets.map(a=>a.id).sort());
 assert.equal(townLifeDistrictId(14,175,166),null,'preserve the real cart overlap fix');
 assert.equal(townLifeStallId(4),undefined);
 for(const a of manifest.assets){
  const [sprite]=env.props['town-life-'+a.id];
  assert.deepEqual(sprite,{file:'town-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(source+'/baked/'+a.id+'.png'),a.sourceSha256);
  assert.equal(sha(dest+'/'+sprite.file),a.runtimeSha256);
  assert.equal(a.ox,-a.logicalWidth/2);
  assert.equal(a.oy,-(a.logicalHeight-2));
 }
 assert.ok(manifest.assets.reduce((n,a)=>n+a.bytes,0)<300000);
});
const ctx=()=>{const calls=[];return {calls,save(){calls.push('save')},restore(){calls.push('restore')},drawImage(...x){calls.push(['image',...x.slice(1)])},fillRect(...x){calls.push(['fill',...x,this.globalAlpha])},beginPath(){},ellipse(...x){calls.push(['ellipse',...x,this.globalAlpha])},stroke(){},globalAlpha:1}};
test('town sprites preserve their foot and stable rectangle; ambient effects move without state or collisions',()=>{
 const props=Object.fromEntries(manifest.assets.map(a=>['town-life-'+a.id,[{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3},ox:a.ox,oy:a.oy}]]));
 for(const a of manifest.assets){
  const j=townLifeJob({hdScale:3,props},a.id,100,200);assert.equal(j.y,200);
  assert.equal(j.x0,100+a.ox);assert.equal(j.x1-j.x0,a.logicalWidth);
  assert.equal(j.y1,202);assert.equal(j.y1-j.y0,a.logicalHeight);
  const a0=ctx(),a1=ctx();j.draw(a0,0);j.draw(a1,1.5);
  assert.deepEqual(a0.calls.find(v=>v[0]==='image'),a1.calls.find(v=>v[0]==='image'));
  if(['alchemist-stall','florist-stall','herb-trough'].includes(a.id)){assert.equal(j.motion,'town');assert.notDeepEqual(a0.calls,a1.calls);}else assert.deepEqual(a0.calls,a1.calls);
 }
 assert.equal(townLifeJob(null,'guild-sign',1,2),null);
 const a=ctx(),b=ctx();paintTownFountainWater(a,100,200,1,0);paintTownFountainWater(b,100,200,1,.5);
 assert.notDeepEqual(a.calls,b.calls);
});
