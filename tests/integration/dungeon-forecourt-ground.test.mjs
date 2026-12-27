import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {worldLayout}=await load('src/world/generation/layout.ts');
const {drawDungeon}=await load('src/world/generation/monuments.ts');
const {T}=await load('src/world/generation/tiles.ts');
const {dungeonForecourtCells,createDungeonForecourtPainter}=await load('src/world/generation/dungeon-forecourt-ground.ts');
const {STRONGHOLD_BY_ID,PLACES}=await load('src/data/index.ts');
const center=v=>v*16+8;
test('forecourt is actual dry reachable ground leading from original road to exactly one original dungeon',()=>{
 for(const mode of ['full','streets','base']){
  const w=worldLayout(mode),marks=dungeonForecourtCells(w),q=w.query;
  assert.equal(marks.length,20);
  assert.equal(new Set(marks.map(m=>m.x+','+m.z)).size,20);
  for(let z=157;z<=159;z++)for(let x=317;x<=319;x++){
   assert.ok(marks.some(m=>m.x===x&&m.z===z&&m.mark==='path'));
   assert.ok(!q.circleBlocked(center(x),center(z),6));
  }
  for(const m of marks){
   assert.equal(w.getG(m.x,m.z),m.tile);
   assert.ok(!q.circleBlocked(center(m.x),center(m.z),6));
  }
  for(let z=160;z<=162;z++)assert.ok(!q.circleBlocked(center(318),center(z),6));
  assert.ok(marks.every(m=>m.x<=321&&m.z<=159));
  const door=q.objectInteractables.filter(o=>o.id==='dungeon');
  assert.equal(door.length,1);assert.deepEqual([door[0].x,door[0].y,door[0].r],[5096,2534.4,26]);
  assert.deepEqual(PLACES.dungeonReturn,{tx:318,tz:159.6});
  assert.equal(q.circleBlocked(5096,2553.6,6),false);
  const gate=STRONGHOLD_BY_ID.gate;
  assert.deepEqual([gate.tx,gate.tz,gate.guardCount],[324.6,159.6,2]);
  assert.ok(q.monsterSpawns.some(m=>m.kind==='goblin'&&m.tx===310&&m.tz===162));
  assert.equal(w.buildings.filter(b=>b.kind==='dungeon').length,1);
 }
});
test('forecourt painter skips blocked or wet cells and stays in each exact tile',()=>{
 const w=worldLayout('full'),marks=dungeonForecourtCells(w),paint=createDungeonForecourtPainter(w),rects=[],ctx={fillRect:(...r)=>rects.push(r)};
 for(const m of marks){
  rects.length=0;paint(ctx,m.x,m.z,m.tile);assert.ok(rects.length>=4);
  for(const [x,y,a,b] of rects)assert.ok(x>=m.x*16&&y>=m.z*16&&x+a<=(m.x+1)*16&&y+b<=(m.z+1)*16&&a>0&&b>0);
  rects.length=0;paint(ctx,m.x,m.z,T.WATER);assert.equal(rects.length,0);
 }
 for(const [x,z] of [[318,156],[318,160],[324,159],[310,162],[0,0]]){
  rects.length=0;paint(ctx,x,z,w.getG(x,z));assert.equal(rects.length,0);
 }
 const q={getG:(x,z)=>x===318&&z===158?T.WATER:T.FOREST,query:{circleBlocked:(x,y)=>x===center(319)&&y===center(159)}};
 const legal=dungeonForecourtCells(q);
 assert.ok(!legal.some(c=>c.x===318&&c.z===158||c.x===319&&c.z===159));
});
test('procedural fallback original arch and torches remain inside original footprint and old shadow extent',()=>{
 const w=worldLayout('full'),b=w.buildings.find(t=>t.kind==='dungeon');
 const calls=[],ctx={fillStyle:'',fillRect(...v){calls.push([this.fillStyle,...v]);}};
 drawDungeon(ctx,b);
 const x=b.tx*16,y=b.tz*16,base=y+b.th*16-2,ax=x+b.tw*8-22,ay=base-46;
 assert.ok(calls.length>=95);
 for(const [color,a,j,ww,hh] of calls){
  assert.ok(ww>0&&hh>0&&a>=x&&j>=y&&a+ww<=x+b.tw*16+6&&j+hh<=y+b.th*16+8,JSON.stringify([color,a,j,ww,hh]));
 }
 assert.ok(calls.some(c=>JSON.stringify(c)===JSON.stringify(['#07060f',ax+8,ay+20,28,26])));
 assert.equal(calls.filter(c=>c[0]==='#ffb04a').length,2);
 assert.ok(calls.some(c=>c[0]==='#7fe7ff'&&c[1]===x+b.tw*8-2&&c[2]===ay+18));
});
