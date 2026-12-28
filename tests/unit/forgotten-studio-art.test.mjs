import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {studioAsset,studioManifest,STUDIO_ASSETS,STUDIO_SCALE,writeStudioKit} from '../../scripts/forgotten-studio-art.mjs';
import {previewHTML} from '../../scripts/forgotten-studio-preview.mjs';
import {scaleNearest} from '../../scripts/pixel-buffer.mjs';

const dir='public/assets/environments/forgotten-studio';
const pixel=(p,x,y)=>Array.from(p.data.subarray((p.w*y+x)*4,(p.w*y+x)*4+4));
const sha=b=>createHash('sha256').update(b).digest('hex');

test('studio art kit contains 19 independent original pieces with explicit native anchor and no collision protocol',()=>{
 const m=studioManifest();
 assert.equal(m.logicalTileSize,16);assert.equal(m.hdScale,3);assert.equal(m.scope,'standalone-art-only');
 assert.equal(m.assets.length,19);assert.equal(new Set(m.assets.map(a=>a.id)).size,19);
 assert.deepEqual(JSON.parse(readFileSync(join(dir,'studio-art.json'),'utf8')),m);
 for(const a of m.assets){
  assert.equal(a.collision,'not-defined');assert.equal(a.ox,(-a.anchor.x||0));assert.equal(a.oy,(-a.anchor.y||0));
  assert.ok(a.anchor.x>=0&&a.anchor.x<=a.logicalWidth&&a.anchor.y>=0&&a.anchor.y<=a.logicalHeight);
  const b=studioAsset(a.id);assert.deepEqual([b.w,b.h],[a.logicalWidth,a.logicalHeight]);
  const p=readFileSync(join(dir,a.file));assert.deepEqual([p.readUInt32BE(16),p.readUInt32BE(20)],[b.w*3,b.h*3]);
 }
 assert.throws(()=>studioAsset('invented-mechanic'),RangeError);
});
test('every independent prop and decal has transparent safety margin and meaningful native silhouette',()=>{
 const pieces=STUDIO_ASSETS.filter(a=>!['tile','wall-tile'].includes(a.kind));
 const hashes=new Set();
 for(const a of pieces){
  const b=studioAsset(a.id);hashes.add(sha(b.data));
  let opaque=0,trans=0,minX=b.w,minY=b.h,maxX=-1,maxY=-1;
  for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++){
   const c=pixel(b,x,y);if(c[3]){
    opaque++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
   }else{trans++;assert.deepEqual(c,[0,0,0,0],'transparent RGB fringe '+a.id);}
  }
  assert.ok(minX>=1&&minY>=1&&maxX<=b.w-2&&maxY<=b.h-2,a.id+' margin '+[minX,minY,maxX,maxY]);
  assert.ok(opaque>=40&&trans>=20,a.id+' flat or blank asset');
  assert.ok(a.anchor[1]>=maxY&&a.anchor[1]-maxY<=4,a.id+' foot/anchor '+[a.anchor[1],maxY]);
  const hd=scaleNearest(b,STUDIO_SCALE);
  for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)
   assert.deepEqual(pixel(hd,x*3+dx,y*3+dy),pixel(b,x,y));
 }
 assert.equal(hashes.size,pieces.length);
 const door=studioAsset('door_trim');
 for(let y=20;y<37;y++)for(let x=12;x<36;x++)assert.equal(pixel(door,x,y)[3],0,'transparent arch aperture');
});
test('floor variants share exact opaque boundaries and repeat without artificial grid seams',()=>{
 const tiles=['paper_floor','paper_crease','paper_pigment'].map(studioAsset);
 const first=tiles[0],hashes=new Set(tiles.map(b=>sha(b.data)));assert.equal(hashes.size,3);
 for(const t of tiles)for(let i=0;i<16;i++){
  for(const [x,y] of [[i,0],[0,i],[15,i],[i,15]])assert.deepEqual(pixel(t,x,y),pixel(first,0,0));
 }
 for(const t of tiles)assert.ok(t.data.every((x,i)=>i%4!==3||x===255));
 const wall=studioAsset('wall');
 for(let y=0;y<wall.h;y++)assert.deepEqual(pixel(wall,0,y),pixel(wall,wall.w-1,y));
});
test('generated PNGs and metadata are identical to committed files and preview covers all IDs',()=>{
 const tmp=mkdtempSync(join(tmpdir(),'forgotten-studio-'));
 try{
  writeStudioKit(tmp);
  assert.deepEqual(readdirSync(tmp).sort(),readdirSync(dir).sort());
  for(const file of readdirSync(tmp))assert.deepEqual(readFileSync(join(tmp,file)),readFileSync(join(dir,file)),file);
  const html=previewHTML(dir);assert.ok(html.includes('非游戏实装'));assert.ok(html.includes('width="480" height="270"'));
  for(const a of STUDIO_ASSETS)assert.ok(html.includes('"id":"'+a.id+'"'));
 }finally{rmSync(tmp,{recursive:true,force:true});}
});
