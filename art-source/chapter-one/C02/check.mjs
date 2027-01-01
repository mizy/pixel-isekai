import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {runnerImport} from 'vite';
const out=path.dirname(fileURLToPath(import.meta.url));
const {sideRoute}=(await runnerImport(path.resolve('src/quests/steps.ts'),{configFile:false})).module;
const {createWorldQuery}=(await runnerImport(path.resolve('src/world/generation/layout.ts'),{configFile:false})).module;
const {TILE,ST,PLACES}=(await runnerImport(path.resolve('src/data/index.ts'),{configFile:false})).module;
const raw=JSON.parse(fs.readFileSync(path.join(out,'quest.json'))),route=sideRoute(raw);
assert.equal(route.minStage,ST.GEAR);
const world=createWorldQuery('full'),garden=PLACES.herbGarden;
const spots=world.objectInteractables.filter(x=>x.kind==='herb').map(x=>({id:x.id,x:x.x,y:x.y,r:x.r,tile:[Math.floor(x.x/TILE),Math.floor(x.y/TILE)],herbActive:x.herbActive}));
assert.deepEqual(spots.map(s=>s.id),['herb_0','herb_1','herb_2']);
assert.deepEqual(spots.map(s=>s.tile),[[143,186],[146,188],[144,190]]);
const vera=world.npcSpawns.find(x=>x.id==='vera');
assert(vera);
const center=t=>t*TILE+TILE/2,position=p=>[center(p[0]),center(p[1])],bounds={x:138,y:182,w:17,h:15};
function walkable(p){const [x,y]=position(p);return !world.circleBlocked(x,y,5)}
function bfs(from,to){
 const id=p=>p.join(','),q=[from],prev=new Map([[id(from),null]]);
 assert(walkable(from)&&walkable(to),'source or target blocked');
 for(let i=0;i<q.length;i++){const p=q[i];if(id(p)===id(to))return (function(){const r=[];let a=p;while(a){r.unshift(a);a=prev.get(id(a));}return r})();
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[p[0]+dx,p[1]+dy]; if(n[0]<bounds.x||n[0]>=bounds.x+bounds.w||n[1]<bounds.y||n[1]>=bounds.y+bounds.h||prev.has(id(n))||!walkable(n))continue;prev.set(id(n),p);q.push(n)}
 }
 throw Error('no route '+from+' '+to)
}
const east=[151,188],south=[145,195],target=spots.map(s=>s.tile);
const visit=[east,...target,east],routeTiles=[];
for(let i=1;i<visit.length;i++)routeTiles.push(bfs(visit[i-1],visit[i]));
const southEntry=bfs(south,target[2]);
const terrain=[];
for(let y=bounds.y;y<bounds.y+bounds.h;y++){const row=[];for(let x=bounds.x;x<bounds.x+bounds.w;x++)row.push({surface:world.surfaceAt(x,y),blocked:!walkable([x,y])});terrain.push(row)}
const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]],checks=[];
const step=(id,event,stage=ST.GEAR)=>route.advance(id,event,stage);
for(const order of permutations){
 let id=route.start;
 const before=step(id,'herb_'+order[0]);assert.equal(before.accepted,false);assert.equal(before.id,id);
 assert.equal(step(id,'accept',ST.WAKE).accepted,false);
 id=step(id,'accept').id;assert.equal(id,'collect_0');
 const timeline=[id];
 for(const i of order){
  assert.equal(step(id,'handover_3').accepted,false);
  const got=step(id,'herb_'+i);assert(got.accepted);id=got.id;timeline.push(id);
  const repeat=step(id,'herb_'+i);assert(!repeat.accepted);assert.equal(repeat.id,id);
  assert.equal(step(id,'revisit').accepted,false);
 }
 assert.equal(id,'collect_7');
 assert.equal(step(id,'handover_short').accepted,false);
 assert.equal(step(id,'handover_3',ST.WAKE).accepted,false);
 const hand=step(id,'handover_3');assert(hand.accepted&&!hand.completed&&hand.id==='returned');
 assert.equal(step('returned','handover_3').accepted,false);
 const done=step('returned','revisit');assert(done.accepted&&done.completed&&done.id==='closed');
 for(const ev of Object.keys(raw.labels)){const after=step('closed',ev);assert(!after.accepted&&after.id==='closed');}
 checks.push({order,timeline,complete:done.id,negative:'preaccept, gate, early handover, repeated harvest, early revisit, shortage, duplicate handover, post-complete all denied'});
}
// Actual source location and route graph, not an invented room or an actual game playthrough.
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const source=['src/quests/steps.ts','src/world/generation/spawns.ts','src/world/generation/settlement.ts','src/application/sessions/interaction.ts','src/data/dialogues/town.ts','public/assets/ai/portraits-hd/vera.png'];
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',sourceHashes:Object.fromEntries(source.map(f=>[f,hash(f)])),actualRoute:{garden,vera:{id:vera.id,tx:vera.tx,tz:vera.tz},spots,east,south,routeTiles,southEntry,bounds,terrain,collisionRadius:5},checks,ownership:'Only actual successful pickup from the active existing herb interactable dispatches its event. Handover requires 3 current inventory herbs and one atomic save by game owner; no reward or spend in this candidate. The factory does not write game saves.'},null,2)+'\n');
console.log('C02',checks.length,'orders and negative paths; native world collision both entrances and all three original herbs verified');
