import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createValleyQuery}=await load('src/world/index.ts');
const {valleyLifeCells,createValleyLifePainter}=await load('src/world/generation/valley-life-art.ts');
const {T}=await load('src/world/generation/tiles.ts');
const raw={grass:T.GRASS,dirt:T.DIRT,cobble:T.COBBLE,stone:T.STONE,sand:T.SAND,ruin:T.RUIN_FLOOR,water:T.WATER,bridge:T.BRIDGE,void:T.VOID_A,forest:T.FOREST};
const input=(restored)=>{const q=createValleyQuery(restored);return {query:q,getG:(x,z)=>raw[q.tileKindAt(x,z)]??T.VOID_A}};
const src='art-source/valley-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,props:{}};
for(const a of m.assets)env.props['valley-life-'+a.id]=[{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3,id:a.id},ox:a.ox,oy:a.oy}];
test('nine new neutral source images and full alpha provenance, one tile each',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){const k='valley-life-'+a.id,r=manifest.props[k][0];assert.deepEqual(r,{file:'valley-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);assert.ok(a.logicalWidth<=16&&a.logicalHeight<=16);}
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<20000);
});
test('untouched original water and local route; draft stump only before repair, nail seams only on actual repaired span',()=>{
 const a=input(false),b=input(true),d=valleyLifeCells(a,false),r=valleyLifeCells(b,true);
 assert.equal(d.length,12);assert.equal(r.length,13);
 assert.ok(d.every(m=>m.tile!==T.WATER&&m.tile!==T.BRIDGE&&m.tile!==T.VOID_A));
 assert.equal(d.filter(m=>m.id==='bridge-stump').length,2);assert.equal(r.filter(m=>m.id==='wood-seam').length,3);
 assert.ok(r.filter(m=>m.bridge).every(m=>m.tile===T.BRIDGE&&m.x>=44&&m.x<=51&&m.z===49));
 assert.deepEqual(d.filter(m=>!m.draft),r.filter(m=>!m.bridge));
 for(const x of [44,47,51]){assert.ok(a.query.circleBlocked(x*16+8,49*16+8,6));assert.ok(!b.query.circleBlocked(x*16+8,49*16+8,6));}
 for(const m of [...d,...r]){assert.ok(!((m.x===19&&m.z===63)));assert.ok(!m.draft||m.x===43||m.x===52);}
});
test('new native terrain detail is contained within corresponding true tile and only paints its exact state',()=>{
 for(const restored of [false,true]){
  const q=input(restored),cells=valleyLifeCells(q,restored),p=createValleyLifePainter(env,q,restored);
  for(const m of cells){const a=[],c={save(){},restore(){},drawImage(...args){a.push(args)}};p(c,m.x,m.z,m.tile);assert.equal(a.length,1);
   const [,x,y,w,h]=a[0];assert.ok(x>=m.x*16&&y>=m.z*16&&x+w<=(m.x+1)*16&&y+h<=(m.z+1)*16);p(c,m.x,m.z,T.WATER);assert.equal(a.length,1);}
 }
});
