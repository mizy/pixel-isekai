import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
const {sideRoute}=await load('src/quests/steps.ts'),{createMoonDeerRoom}=await load('src/world/interiors/inn.ts'),{createWorldQuery}=await load('src/world/generation/layout.ts'),{TILE,ST}=await load('src/data/index.ts'),{townRoutes}=await load('src/data/characters/routes.ts');
const raw=JSON.parse(fs.readFileSync(path.join(root,'quest.json'))),r=sideRoute(raw),layout=JSON.parse(fs.readFileSync('src/world/interiors/moon-deer-layout.json'));
assert.equal(r.minStage,ST.GEAR);const room=createMoonDeerRoom(),q=createWorldQuery('full'),pack=layout.props.find(p=>p.id==='tavern_traveler_pack');
assert.deepEqual(pack.at,[36,215]);const nodes={entry:[120,205],rosa:[211,180],pip:[94,182],inspect:[52,214],exit:[120,218]};
assert.equal(room.target({x:211,y:180}),'rosa');assert.equal(room.target({x:94,y:182}),'pip');assert.equal(room.target({x:52,y:214}),null);assert.equal(room.target({x:120,y:218}),'exit');assert(room.circleBlocked(...pack.at,5));assert(Math.hypot(nodes.inspect[0]-pack.at[0],nodes.inspect[1]-pack.at[1])<=18);
const walkable=p=>!room.circleBlocked(...p,5);
function pathfind(a,b,ok,bounds,step){
 const key=p=>p.join(','),queue=[a],prev=new Map([[key(a),null]]);
 assert(ok(a)&&ok(b));for(let i=0;i<queue.length;i++){const p=queue[i];if(key(p)===key(b)){const seq=[];let z=p;while(z){seq.unshift(z);z=prev.get(key(z))}return seq}
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[p[0]+dx*step,p[1]+dy*step];if(n[0]<bounds[0]||n[0]>bounds[2]||n[1]<bounds[1]||n[1]>bounds[3]||prev.has(key(n))||!ok(n))continue;prev.set(key(n),p);queue.push(n)}
 }
 throw Error('no legal route '+a+' to '+b);
}
const inside=Object.entries({entry_to_rosa:['entry','rosa'],rosa_to_pip:['rosa','pip'],entry_to_pip:['entry','pip'],pip_to_pack:['pip','inspect'],pip_to_exit:['pip','exit'],entry_to_pack:['entry','inspect'],pack_to_rosa:['inspect','rosa'],rosa_to_exit:['rosa','exit']}).map(([key,[a,b]])=>({key,route:pathfind(nodes[a],nodes[b],walkable,[20,80,268,220],1)}));
const tom=q.npcSpawns.find(x=>x.id==='tom');assert(tom&&townRoutes.tom.stops.length);
const door=q.objectInteractables.find(x=>x.id==='tavern_door');assert(door);
const outsideA=[Math.floor(door.x/TILE),Math.floor(door.y/TILE)],outsideB=townRoutes.tom.stops[1],valid=([x,z])=>!q.circleBlocked((x+.5)*TILE,(z+.5)*TILE,5);
const outside=pathfind(outsideA,outsideB,valid,[140,135,183,194],1);
const checks=[],step=(id,event,stage=ST.GEAR)=>r.advance(id,event,stage);
for(const order of [['ask_pip','ask_tom'],['ask_tom','ask_pip']]){
 let id=r.start;const timeline=[id];for(const v of ['ask_pip','ask_tom','inspect_pack','return_clasp','revisit'])assert(!step(id,v).accepted);
 assert(!step(id,'accept',ST.WAKE).accepted);id=step(id,'accept').id;timeline.push(id);
 for(const ev of order){assert(!step(id,'inspect_pack').accepted&&!step(id,'return_clasp').accepted);const result=step(id,ev);assert(result.accepted);id=result.id;timeline.push(id);assert(!step(id,ev).accepted);}
 assert.equal(id,'ask_3');assert(!step(id,'return_clasp').accepted&&!step(id,'inspect_cancel').accepted&&!step(id,'inspect_wrong_place').accepted);
 id=step(id,'inspect_pack').id;assert.equal(id,'found');timeline.push(id);assert(!step(id,'inspect_pack').accepted&&!step(id,'return_missing_clasp').accepted&&!step(id,'revisit').accepted);
 const ret=step(id,'return_clasp');assert(ret.accepted&&!ret.completed);id=ret.id;timeline.push(id);assert(!step(id,'return_clasp').accepted);
 const done=step(id,'revisit');assert(done.accepted&&done.completed);timeline.push(done.id);for(const k of Object.keys(labels(raw)))assert(!step(done.id,k).accepted);
 checks.push({order,timeline,completed:done.id,negative:'stage, premature, repeated ask/search, cancellation, wrong place, missing item, duplicate return, duplicate after completion'});
}
function labels(raw){return raw.labels}
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const src=['src/world/interiors/moon-deer-layout.json','src/world/interiors/inn.ts','src/data/characters/routes.ts','src/quests/steps.ts','public/assets/ai/interiors/moon-deer/tavern_traveler_pack.webp'];
fs.writeFileSync(path.join(root,process.env.DOT_REPORT_FILE||'report.json'),JSON.stringify({base:process.env.DOT_BASE_SHA||'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',sourceHashes:Object.fromEntries(src.map(f=>[f,hash(f)])),nodes,pack:pack.at,inside,outside:{start:outsideA,tomRouteStop:outsideB,route:outside},checks,rewards:'No reward or item system in candidate. Recommend existing gold only if owner approves amount; actual successful inspect event and single atomic return/save by game owner; decorative pack unchanged.'},null,2)+'\n');
console.log('C03 two inquiry orders, positive and negative paths, actual tavern and town collision passed');
