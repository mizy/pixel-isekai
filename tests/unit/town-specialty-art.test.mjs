import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {specialtyAsset,specialtyManifest,SPECIALTY_ASSETS,SPECIALTY_SCALE,writeSpecialtyKit} from '../../scripts/town-specialty-art.mjs';
import {specialtyPreviewHTML} from '../../scripts/town-specialty-preview.mjs';
import {townManifest} from '../../scripts/town-interior-art.mjs';
import {scaleNearest} from '../../scripts/pixel-buffer.mjs';
const dir='public/assets/environments/town-specialties';
const pixel=(p,x,y)=>Array.from(p.data.subarray((p.w*y+x)*4,(p.w*y+x)*4+4));
const sha=b=>createHash('sha256').update(b).digest('hex');
test('eight tavern and eight smithy art assets reference unchanged common kit without duplicating files',()=>{
 const m=specialtyManifest();assert.equal(m.logicalTileSize,16);assert.equal(m.hdScale,3);
 assert.equal(m.scope,'standalone-art-only');
 assert.equal(m.assets.length,16);assert.equal(m.assets.filter(a=>a.group==='tavern').length,8);assert.equal(m.assets.filter(a=>a.group==='smithy').length,8);
 assert.deepEqual(JSON.parse(readFileSync(join(dir,'town-specialty-art.json'),'utf8')),m);
 const shared=JSON.parse(readFileSync(join(dir,m.sharedKit.manifest),'utf8'));
 assert.deepEqual(shared,townManifest());assert.ok(m.sharedKit.exactReuse);assert.equal(shared.assets.filter(a=>a.group===m.sharedKit.group).length,18);
 for(const a of m.assets){
  assert.equal(a.collision,'not-defined');assert.equal(a.ox,-a.anchor.x||0);assert.equal(a.oy,-a.anchor.y||0);
  assert.ok(a.anchor.x>=0&&a.anchor.x<=a.logicalWidth&&a.anchor.y>=0&&a.anchor.y<=a.logicalHeight);
  assert.ok(!shared.assets.some(s=>s.id===a.id||s.file===a.file));
  const b=specialtyAsset(a.id);assert.deepEqual([b.w,b.h],[a.logicalWidth,a.logicalHeight]);
  const p=readFileSync(join(dir,a.file));assert.deepEqual([p.readUInt32BE(16),p.readUInt32BE(20)],[b.w*3,b.h*3]);
 }
 assert.throws(()=>specialtyAsset('unknown'),RangeError);
});
test('each unique specialty silhouette preserves safety margins, ground anchors and exact 3x pixels',()=>{
 const hashes=new Set();
 for(const a of SPECIALTY_ASSETS){
  const p=specialtyAsset(a.id);hashes.add(sha(p.data));
  let n=0,blank=0,minX=p.w,minY=p.h,maxX=-1,maxY=-1;
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){
   const b=pixel(p,x,y);if(b[3]){n++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
   else{blank++;assert.deepEqual(b,[0,0,0,0]);}
  }
  assert.ok(minX>=1&&minY>=1&&maxX<=p.w-2&&maxY<=p.h-2,a.id+' box '+[minX,minY,maxX,maxY]);
  assert.ok(n>=30&&blank>=20,a.id);
  assert.ok(a.anchor[1]>=maxY&&a.anchor[1]-maxY<=4,a.id);
  const hd=scaleNearest(p,SPECIALTY_SCALE);
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)for(let j=0;j<3;j++)for(let i=0;i<3;i++)assert.deepEqual(pixel(hd,x*3+i,y*3+j),pixel(p,x,y));
 }
 assert.equal(hashes.size,16);
});
test('canonical specialty assets regenerate byte-identically, self-contained review contains exact shared PNGs',()=>{
 const p=mkdtempSync(join(tmpdir(),'town-specialty-art-'));
 try{
  writeSpecialtyKit(p);assert.deepEqual(readdirSync(p).sort(),readdirSync(dir).sort());
  for(const file of readdirSync(p))assert.deepEqual(readFileSync(join(p,file)),readFileSync(join(dir,file)),file);
  const html=specialtyPreviewHTML(dir);assert.ok(html.includes('id="tavern"')&&html.includes('id="smithy"')&&html.includes('非游戏实装'));
  const assets=townManifest().assets.filter(a=>a.group==='town_common');
  for(const a of assets){const png=readFileSync(join(dir,'../town-interiors',a.file));assert.ok(html.includes('data:image/png;base64,'+png.toString('base64')),a.id);}
  for(const a of SPECIALTY_ASSETS)assert.ok(html.includes('"id":"'+a.id+'"'));
 }finally{rmSync(p,{recursive:true,force:true});}
});
