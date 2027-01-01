import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';
const root='art-source/chapter-one/C07',load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module;
const {sideRoute}=await load('src/quests/steps.ts'),{createWorldQuery}=await load('src/world/generation/layout.ts'),{T,tileToWorld,NS}=await load('src/world/generation/tiles.ts'),{ST}=await load('src/data/index.ts');
const raw=JSON.parse(fs.readFileSync(path.join(root,'quest.json'))),route=sideRoute(raw),world=createWorldQuery('full'),balo=world.npcSpawns.find(x=>x.id==='balo'),boars=world.monsterSpawns.filter(x=>x.kind==='bristle_boar'),target=boars.filter(x=>x.tx===254&&x.tz===194);
assert.equal(raw.minStage,ST.CLEAR);assert(balo);assert.equal(target.length,1);assert(!target[0].elite);assert(boars.length>=1);
const pos=[target[0].tx,target[0].tz],pass=(p)=>p.every(v=>v>=0&&v<NS)&&!world.circleBlocked(tileToWorld(p[0]),tileToWorld(p[1]),5);
const start=[Math.round(balo.tx),Math.round(balo.tz)],goal=pos;assert(pass(start)&&pass(goal));
const key=p=>p[0]+p[1]*NS,prev=new Map([[key(start),null]]),q=[start];
for(let i=0;i<q.length&&!prev.has(key(goal));i++){const p=q[i];for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=[p[0]+dx,p[1]+dz],k=key(n);if(prev.has(k)||!pass(n))continue;let clear=true;for(let s=0;s<=4;s++)if(!pass([p[0]+dx*s/4,p[1]+dz*s/4])){clear=false;break}if(clear){prev.set(k,p);q.push(n)}}}
assert(prev.has(key(goal)));let cells=[goal];while(prev.get(key(cells.at(-1))))cells.push(prev.get(key(cells.at(-1))));cells.reverse();
// Illustrative pure adapter contract for the main owner; not wired to runtime.
// Confirm a real death, not proximity, injury, home-less spawn, or another boar.
const exact=(e)=>e.confirmedDeath===true&&e.kind==='bristle_boar'&&e.homeX===tileToWorld(pos[0])&&e.homeY===tileToWorld(pos[1]);
const event=(e)=>exact(e)?'target_defeated':'unmatched',kill={kind:'bristle_boar',homeX:tileToWorld(pos[0]),homeY:tileToWorld(pos[1]),confirmedDeath:true};
const audit=[];
function step(s,e,want,accepted,stage=ST.CLEAR){const a=route.advance(s,e,stage);assert.equal(a.id,want);assert.equal(a.accepted,accepted);audit.push({from:s,event:e,to:a.id,accepted:a.accepted,completed:a.completed,stage});return a}
step('offer','accept','offer',false,ST.REPORT);
step('offer',event(kill),'offer',false);
step('offer','report','offer',false);
step('offer','accept','hunt',true);
step('hunt','report','hunt',false);
step('hunt',event({...kill,homeX:tileToWorld(100),homeY:tileToWorld(140)}),'hunt',false);
step('hunt',event({...kill,kind:'slime'}),'hunt',false);
step('hunt',event({...kill,confirmedDeath:false}),'hunt',false);
step('hunt','player_died','hunt',false);
step('hunt','cancel','hunt',false);
step('hunt','target_defeated','hunt',false,ST.REPORT);
step('hunt',event(kill),'report_ready',true);
step('report_ready',event(kill),'report_ready',false);
step('report_ready','report','report_ready',false,ST.REPORT);
step('report_ready','report','returned',true);
step('returned','report','returned',false);step('returned',event(kill),'returned',false);
step('returned','revisit','closed',true);
for(const e of Object.keys(raw.labels))step('closed',e,'closed',false);
const bounds={x:Math.min(...cells.map(p=>p[0]))-2,z:Math.min(...cells.map(p=>p[1]))-2,w:Math.max(...cells.map(p=>p[0]))-Math.min(...cells.map(p=>p[0]))+5,h:Math.max(...cells.map(p=>p[1]))-Math.min(...cells.map(p=>p[1]))+5},terrain=[];
for(let z=bounds.z;z<bounds.z+bounds.h;z++){const row=[];for(let x=bounds.x;x<bounds.x+bounds.w;x++)row.push({t:world.surfaceAt(x,z),b:!pass([x,z])});terrain.push(row)}
const files=['src/quests/steps.ts','src/world/generation/spawns.ts','src/data/maps/places.ts','src/dialogue/town.ts','src/application/sessions/townDialogue.ts','src/application/sessions/monsterActivity.ts','src/data/quests/main.ts'];const hashes=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(fs.readFileSync(f)).digest('hex')]));
const report={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',balo,target:target[0],otherBoars:boars.filter(x=>x!==target[0]),killContract:kill,collisionRadius:5,staticRoute:{start,goal,cells,bounds,terrain},checks:audit,sourceHashes:hashes,scope:'Static original world + real sideRoute graph; no live battle, no game state changes. Only the owner may dispatch the verified real defeat using kind and original home anchor, preserve progression and shop; ordinary respawn, main counts and drops remain unchanged.'};
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('C07 original route',cells.length,'cells, real graph',audit.length,'cases');
