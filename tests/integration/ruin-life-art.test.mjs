import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {ruinLifeDetails,paintDungeonFootTrim}=await load('src/world/generation/ruin-life-art.ts');
const w=worldLayout('full'),src='art-source/ruin-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,props:{},buildings:{dungeon:{img:{naturalWidth:336,naturalHeight:324},ox:0,oy:-8}}};
for(const a of m.assets)env.props['ruin-life-'+a.id]=[{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3,id:a.id},ox:a.ox,oy:a.oy}];
test('nine original stone art sources are identical to declared runtime artifacts',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){const k='ruin-life-'+a.id,r=manifest.props[k][0];assert.deepEqual(r,{file:'ruin-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);}
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<35000);
});
test('new fractured stone assets remain flat, legal, outside stone guardian safe hole and preserve entrance/return',()=>{
 const jobs=ruinLifeDetails(env,w);assert.ok(jobs.length>=12);
 for(const j of jobs){
  const x=(j.x0+j.x1)/2;assert.equal(j.radius,0);assert.equal(j.ground,true);assert.ok(!w.query.circleBlocked(x,j.y,6));
  assert.ok(Math.hypot(x-68.5*16,j.y-60.5*16)>32);
 }
 const door=w.query.objectInteractables.filter(o=>o.id==='dungeon');assert.equal(door.length,1);assert.deepEqual([door[0].x,door[0].y,door[0].r],[5096,2534.4,26]);
 assert.equal(w.query.circleBlocked(5096,2553.6,6),false);
 assert.ok(w.query.monsterSpawns.some(m=>m.fieldBoss==='stone_guardian'&&m.tx===68&&m.tz===60));
});
test('two trim shoes remain low on the existing authored arch foot rather than overlapping original flame or rune',()=>{
 const b=w.buildings.find(b=>b.kind==='dungeon'),calls=[];
 const ctx={save(){},restore(){},drawImage(...a){calls.push(a)}};
 paintDungeonFootTrim(ctx,b,env);assert.equal(calls.length,2);
 for(const [img,x,y,ww,hh] of calls){assert.equal(img.id,'torch-foot');assert.ok(x>=b.tx*16&&x+ww<(b.tx+b.tw)*16&&y>b.tz*16+65&&y+hh<(b.tz+b.th)*16);}
 paintDungeonFootTrim(ctx,b,null);paintDungeonFootTrim(ctx,{...b,tx:b.tx+1},env);assert.equal(calls.length,2);
});
