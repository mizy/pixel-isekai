import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createDungeonQuery}=await load('src/world/dungeons/layout.ts');
const {interiorFloorCells,paintDungeonInterior}=await load('src/world/dungeons/interior-art.ts');
const query=createDungeonQuery();
const open=(x,z)=>x>=0&&x<32&&z>=0&&z<20&&!query.isSolidAt(x*16+8,z*16+8);
test('interior decorations are scoped to real walkable entrance and prison floor',()=>{
 const cells=interiorFloorCells(open);
 assert.ok(cells.length>=55);
 assert.equal(cells.length,new Set(cells.map(c=>c.x+','+c.z)).size);
 const kinds=new Set(cells.map(c=>c.mark));assert.deepEqual([...kinds].sort(),['damp','drain','entry-wear','inlay','iron']);
 for(const {x,z} of cells){
  assert.ok(open(x,z));
  assert.ok(!query.circleBlocked(x*16+8,z*16+8,5));
  assert.ok((x>=3&&x<=9)||(x>=13&&x<=21));
  assert.ok(z<9||z>11,'no painting the central fight corridor');
 }
 for(const p of [query.spawn,query.exit,query.bossSpawn]){
  const x=Math.floor(p.x/16),z=Math.floor(p.y/16);
  assert.ok(!cells.some(c=>c.x===x&&c.z===z));
 }
 assert.equal(query.monsterSpawns.length,7);
});
test('every decoration rectangle is deterministic and contained by one real open cell',()=>{
 const cells=interiorFloorCells(open),keys=new Set(cells.map(c=>c.x+','+c.z));
 const paint=(fn)=>{const rects=[];paintDungeonInterior((...p)=>rects.push(p),fn);return rects;};
 const a=paint(open),b=paint(open);assert.deepEqual(a,b);assert.ok(a.length>300);
 for(const [x,y,w,h,color] of a){
  const tx=Math.floor(x/16),tz=Math.floor(y/16);
  assert.ok(keys.has(tx+','+tz)&&w>0&&h>0);
  assert.ok(x+w<=(tx+1)*16&&y+h<=(tz+1)*16);
  assert.ok(/^#[0-9a-f]{6}([0-9a-f]{2})?$/.test(color));
 }
});
test('closed or removed cells are skipped at the art boundary, no geometry ownership',()=>{
 const before=JSON.stringify({rooms:query.rooms,spawn:query.spawn,exit:query.exit,boss:query.bossSpawn,monsters:query.monsterSpawns});
 const blocked=(x,z)=>open(x,z)&&!(x===5&&z===7)&&!(x===13&&z===5);
 const all=[];paintDungeonInterior((...p)=>all.push(p),blocked);
 assert.ok(!all.some(([x,y])=>(Math.floor(x/16)===5&&Math.floor(y/16)===7)||(Math.floor(x/16)===13&&Math.floor(y/16)===5)));
 const none=[];paintDungeonInterior((...p)=>none.push(p),()=>false);assert.deepEqual(none,[]);
 assert.equal(before,JSON.stringify({rooms:query.rooms,spawn:query.spawn,exit:query.exit,boss:query.bossSpawn,monsters:query.monsterSpawns}));
});
