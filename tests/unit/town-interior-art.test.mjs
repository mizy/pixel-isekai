import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {townAsset,townManifest,TOWN_ASSETS,TOWN_SCALE,writeTownKit} from '../../scripts/town-interior-art.mjs';
import {townPreviewHTML} from '../../scripts/town-interior-preview.mjs';
import {scaleNearest} from '../../scripts/pixel-buffer.mjs';
const dir='public/assets/environments/town-interiors';
const pixel=(p,x,y)=>Array.from(p.data.subarray((p.w*y+x)*4,(p.w*y+x)*4+4));
const sha=b=>createHash('sha256').update(b).digest('hex');
test('town common pieces and six guild accents use independent 16px/3x art contract, no collision semantics',()=>{
 const m=townManifest();assert.equal(m.logicalTileSize,16);assert.equal(m.hdScale,3);assert.equal(m.scope,'standalone-art-only');
 assert.equal(m.assets.length,24);assert.equal(new Set(m.assets.map(a=>a.id)).size,24);
 assert.equal(m.assets.filter(a=>a.group==='town_common').length,18);
 assert.equal(m.assets.filter(a=>a.group==='guild').length,6);
 assert.deepEqual(JSON.parse(readFileSync(join(dir,'town-interior-art.json'),'utf8')),m);
 for(const a of m.assets){
  assert.equal(a.collision,'not-defined');assert.equal(a.ox,-a.anchor.x||0);assert.equal(a.oy,-a.anchor.y||0);
  assert.ok(a.anchor.x>=0&&a.anchor.x<=a.logicalWidth&&a.anchor.y>=0&&a.anchor.y<=a.logicalHeight);
  const b=townAsset(a.id);assert.deepEqual([b.w,b.h],[a.logicalWidth,a.logicalHeight]);
  const p=readFileSync(join(dir,a.file));assert.deepEqual([p.readUInt32BE(16),p.readUInt32BE(20)],[b.w*3,b.h*3]);
 }
 assert.throws(()=>townAsset('unknown'),RangeError);
});
test('all furniture and accents have transparent margins, independent silhouettes and fixed anchors',()=>{
 const assets=TOWN_ASSETS.filter(a=>!['tile','wall-tile'].includes(a.kind));
 const hashes=new Set();
 for(const a of assets){
  const p=townAsset(a.id);hashes.add(sha(p.data));
  let n=0,blank=0,minX=p.w,minY=p.h,maxX=-1,maxY=-1;
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){
   const b=pixel(p,x,y);if(b[3]){n++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
   else{blank++;assert.deepEqual(b,[0,0,0,0]);}
  }
  assert.ok(minX>=1&&minY>=1&&maxX<=p.w-2&&maxY<=p.h-2,a.id+' box '+[minX,minY,maxX,maxY]);
  assert.ok(n>=30&&blank>=20,a.id);
  assert.ok(a.anchor[1]>=maxY&&a.anchor[1]-maxY<=4,a.id+' anchor '+[a.anchor[1],maxY]);
  const hd=scaleNearest(p,TOWN_SCALE);
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)for(let j=0;j<3;j++)for(let i=0;i<3;i++)
   assert.deepEqual(pixel(hd,x*3+i,y*3+j),pixel(p,x,y));
 }
 assert.equal(hashes.size,assets.length);
 const doorway=townAsset('arch_trim');
 for(let y=20;y<37;y++)for(let x=12;x<36;x++)assert.equal(pixel(doorway,x,y)[3],0);
});
test('wood and stone variants preserve both opposing edges, shared boundaries and opaque repeats',()=>{
 for(const ids of [['wood_floor','wood_floor_worn','wood_floor_knot'],['stone_floor','stone_floor_crack']]){
  const tiles=ids.map(townAsset);assert.equal(new Set(tiles.map(p=>sha(p.data))).size,ids.length);
  for(const t of tiles){
   assert.ok(t.data.every((v,i)=>i%4!==3||v===255));
   for(let i=0;i<16;i++){
    assert.deepEqual(pixel(t,i,0),pixel(t,i,15));assert.deepEqual(pixel(t,0,i),pixel(t,15,i));
    for(const [x,y] of [[i,0],[i,15],[0,i],[15,i]])assert.deepEqual(pixel(t,x,y),pixel(tiles[0],x,y));
   }
  }
 }
 const wall=townAsset('timber_wall');
 for(let y=0;y<wall.h;y++)assert.deepEqual(pixel(wall,0,y),pixel(wall,15,y));
});
test('canonical assets regenerate byte-identically and self-contained review includes both room samples',()=>{
 const p=mkdtempSync(join(tmpdir(),'town-interior-art-'));
 try{
  writeTownKit(p);assert.deepEqual(readdirSync(p).sort(),readdirSync(dir).sort());
  for(const file of readdirSync(p))assert.deepEqual(readFileSync(join(p,file)),readFileSync(join(dir,file)),file);
  const html=townPreviewHTML(dir);assert.ok(html.includes('id="guild"'));assert.ok(html.includes('id="common"'));assert.ok(html.includes('非游戏实装'));
  for(const a of TOWN_ASSETS)assert.ok(html.includes('"id":"'+a.id+'"'));
 }finally{rmSync(p,{recursive:true,force:true});}
});
