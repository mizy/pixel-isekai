import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {banditCampCells,paintBanditCampCell}=await load('src/world/generation/bandit-camp-ground.ts');
const {banditCollapsedArt,banditLifeDetails,wolfKingGroundQuiet}=await load('src/world/generation/bandit-life-art.ts');
const {wildernessCampPoiArt}=await load('src/world/generation/camp-poi-art.ts');
const {drawPoiSprite}=await load('src/world/index.ts');
const w=worldLayout('full'),src='art-source/bandit-life-v1',dest='public/assets/ai/env';
const m=JSON.parse(fs.readFileSync(src+'/baked/manifest.json','utf8')),manifest=JSON.parse(fs.readFileSync(dest+'/env.json','utf8'));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const env={hdScale:3,props:{}};
for(const a of m.assets)env.props['bandit-life-'+a.id]=[{img:{naturalWidth:a.logicalWidth*3,naturalHeight:a.logicalHeight*3,id:a.id},ox:a.ox,oy:a.oy}];
test('nine new original environment resources valid, only three existing camps get authored tents',()=>{
 assert.equal(m.assets.length,9);assert.equal(sha(src+'/original-atlas.png'),m.originalSha256);
 for(const a of m.assets){const k='bandit-life-'+a.id,r=manifest.props[k][0];assert.deepEqual(r,{file:'bandit-life/'+a.id+'.webp',ox:a.ox,oy:a.oy});
  assert.equal(sha(src+'/baked/'+a.id+'.png'),a.sourceSha256);assert.equal(sha(dest+'/'+r.file),a.runtimeSha256);assert.equal(a.alphaExact,true);}
 assert.ok(m.assets.reduce((n,a)=>n+a.bytes,0)<50000);
 const kinds=['camp_south','camp_west','camp_bandit'].map(id=>wildernessCampPoiArt(env,id));
 assert.deepEqual(kinds.map(a=>a.tent.img.id),['river-bivouac','creek-bivouac','bandit-bivouac']);
 assert.ok(kinds.every(a=>a.hearth.img.id==='dark-hearth'));
 assert.equal(wildernessCampPoiArt(env,'camp_north'),undefined);assert.equal(wildernessCampPoiArt(null,'camp_south'),undefined);
});
test('camp flame draw path remains identical per frame across native fallback and authored materials',()=>{
 const ctx=()=>({rects:[],images:[],save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},
  fillRect(...p){this.rects.push([this.fillStyle,...p])},drawImage(...p){this.images.push(p)}});
 for(const t of [0,.125,.25]){
  const old=ctx(),nu=ctx();
  drawPoiSprite(old,'camp',40,48,false,t);drawPoiSprite(nu,'camp',40,48,false,t,wildernessCampPoiArt(env,'camp_bandit'));
  assert.deepEqual(nu.rects.slice(-3),old.rects.slice(-3));assert.equal(nu.images.length,2);
  assert.ok(nu.images.every(x=>x[1]>0&&x[2]>0&&x[1]+x[3]<80&&x[2]+x[4]<80));
 }
});
test('real collapsed tent replaces only its two old cells and all other ground detail is flat',()=>{
 const c=banditCollapsedArt(env,w);assert.ok(c);assert.ok(c.x0>=302*16&&c.x1<=304*16);
 assert.equal(banditCollapsedArt(null,w),null);
 const cells=banditCampCells(w),cloth=cells.filter(x=>x.mark.startsWith('cloth'));assert.equal(cloth.length,2);
 const f=()=>({rects:[],fillRect(...p){this.rects.push(p)}}),before=f(),after=f();
 for(const cell of cloth){paintBanditCampCell(before,cell,()=>false);paintBanditCampCell(after,cell,()=>false,true);}
 assert.ok(after.rects.length>0&&after.rects.length<before.rects.length);
 const jobs=banditLifeDetails(env,w);assert.ok(jobs.length>=6);assert.ok(jobs.every(x=>x.ground&&x.radius===0));
 for(const j of jobs){const x=(j.x0+j.x1)/2;assert.ok(!w.query.circleBlocked(x,j.y,6));}
 assert.equal(wolfKingGroundQuiet(292,163),true);assert.equal(wolfKingGroundQuiet(288,163),false);
 assert.equal(wolfKingGroundQuiet(300,176),false);
});
