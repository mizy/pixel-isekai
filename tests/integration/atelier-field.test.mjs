import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import fs from 'node:fs';import{createHash}from'node:crypto';import {runnerImport} from 'vite';
const {ATELIER_LAYOUTS,createAtelierRoom,ATELIER_ART_SOURCES,atelierResourceIds}=(await runnerImport(resolve('src/world/index.ts'),{configFile:false})).module;
const graph={foyer:['valley','gallery'],gallery:['foyer','deep'],deep:['gallery','finale'],finale:['deep']};
const at=(d,inward,lateral)=>{const [x,y]=d.at;return d.side==='north'?{x:x+lateral,y:y+inward}:d.side==='south'?{x:x+lateral,y:y-inward}:d.side==='east'?{x:x-inward,y:y+lateral}:{x:x+inward,y:y+lateral}};
const routes=[];
// The source is the real production eight-point and X/Y collision implementation.
// Every reconstructed point is replayed through that same movement function.
function walk(room,start,end,r=6){
 const n=room.width+1,idx=(x,y)=>y*n+x,xy=i=>({x:i%n,y:Math.floor(i/n)}),a=idx(start.x,start.y),goal=idx(end.x,end.y),queue=[a],prev=new Map([[a,null]]);
 assert.ok(!room.circleBlocked(start.x,start.y,r));assert.ok(!room.circleBlocked(end.x,end.y,r));
 for(let i=0;i<queue.length&&!prev.has(goal);i++){const p=xy(queue[i]);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=p.x+dx,ny=p.y+dy;if(nx<0||ny<0||nx>=room.width||ny>=room.height)continue;const j=idx(nx,ny);if(!prev.has(j)&&!room.circleBlocked(nx,ny,r)){prev.set(j,queue[i]);queue.push(j);}}}
 assert.ok(prev.has(goal),`${room.key} disconnected ${JSON.stringify(start)} -> ${JSON.stringify(end)}`);
 const path=[];for(let j=goal;j!==a;j=prev.get(j))path.push(xy(j));path.reverse();const p={...start};
 for(const v of path){room.moveWithCollision(p,v.x-p.x,v.y-p.y,r);assert.deepEqual(p,v);}assert.deepEqual(p,end);routes.push({room:room.key,start,end,r,steps:path.length});return path;
}
// The available center-to-center span perpendicular to each actual movement
// segment, sampled at every logical pixel with the real radius-6 collision.
function narrowest(room,start,path,r=6){let min=Infinity,at=null,prev=start;for(const p of path){const dx=p.x-prev.x,dy=p.y-prev.y,px=dy===0?0:1,py=dx===0?0:1;let width=1;for(const sign of [-1,1])for(let k=1;k<=Math.max(room.width,room.height)&&!room.circleBlocked(p.x+px*k*sign,p.y+py*k*sign,r);k++)width++;if(width<min){min=width;at=p;}prev=p;}return {min,at};}
test('213: one frozen adjacent graph, valley is only exterior candidate, invalid keys never create portals',()=>{
 assert.deepEqual(Object.keys(ATELIER_LAYOUTS),Object.keys(graph));assert.throws(()=>createAtelierRoom('invalid'));
 for(const [key,neighbors] of Object.entries(graph)){const r=createAtelierRoom(key);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.layout)&&Object.isFrozen(r.layout.props[0].foot));assert.deepEqual(r.layout.doors.map(d=>d.to),neighbors);assert.equal(new Set(neighbors).size,neighbors.length);
 for(const k of [...Object.keys(graph),'valley','invalid','toString'])if(!neighbors.includes(k))assert.equal(r.entryFrom(k),null);
 for(const d of r.layout.doors){if(d.to==='valley'){assert.equal(key,'foyer');assert.deepEqual(d.externalCandidate,[1144,776]);}else{assert.equal(createAtelierRoom(d.to).layout.doors.filter(n=>n.to===key).length,1);assert.equal(d.externalCandidate,undefined);}}}
});
test('214–215: foyer arrival positions distinct, actual table left and right and forward door walkable',()=>{
 const r=createAtelierRoom('foyer'),v=r.entryFrom('valley'),g=r.entryFrom('gallery');assert.notDeepEqual(v,g);for(const p of [v,g]){assert.equal(r.portalAt(p),null);assert.equal(r.circleBlocked(p.x,p.y,6),false);assert.equal(r.portalAt(p),null);}
 for(const p of [{x:38,y:170},{x:101,y:164},{x:144,y:93}])walk(r,v,p);walk(r,g,v);assert.ok(r.circleBlocked(14,160,6));const p={x:24,y:160};r.moveWithCollision(p,-5,0,6);assert.deepEqual(p,{x:24,y:160});
});
test('216: actual L elbow both ways and no diagonal across inner walls',()=>{
 const r=createAtelierRoom('gallery'),a=r.entryFrom('foyer'),b=r.entryFrom('deep');walk(r,a,b);walk(r,b,a);walk(r,a,{x:164,y:130});assert.ok(r.circleBlocked(182,152,6));const p={x:164,y:146};assert.equal(r.circleBlocked(p.x,p.y,6),false);r.moveWithCollision(p,9,0,6);assert.deepEqual(p,{x:164,y:146});
});
test('218: deep central reserve and perimeter retreat, final portrait only one exit and side paths',()=>{
 const r=createAtelierRoom('deep'),a=r.entryFrom('gallery'),b=r.entryFrom('finale'),routes=[[a,{x:240,y:148}],[b,{x:240,y:148}],[b,{x:420,y:194}],[{x:420,y:194},a],[a,{x:146,y:190}],[{x:146,y:190},b]];const clearance=routes.map(([s,e])=>narrowest(r,s,walk(r,s,e)));const least=clearance.sort((a,b)=>a.min-b.min)[0];assert.ok(least.min>=14);console.log('deep narrowest contiguous radius-6 center span',least);
 // Central actual open span at y=148, measuring physical unobstructed feet.
 let run=0,max=0;for(let x=48;x<432;x++){if(!r.circleBlocked(x,148,6)){run++;max=Math.max(max,run);}else run=0;}assert.ok(max>=176);console.log('deep central foot corridor (diameter 12) max width',max);
 const f=createAtelierRoom('finale'),s=f.entryFrom('deep');for(const p of [{x:191,y:105},{x:291,y:105},{x:240,y:136}]){walk(f,s,p);walk(f,p,s);assert.equal(f.portalAt(p),null);}assert.equal(f.layout.doors.length,1);assert.ok(f.circleBlocked(240,90,6));
});
test('221–222: portal bounds and every directed arrival reciprocal, no actual teleport',()=>{
 for(const key of Object.keys(graph)){const r=createAtelierRoom(key);for(const d of r.layout.doors){for(const lateral of [0,-d.width/2,d.width/2])assert.equal(r.portalAt(at(d,8,lateral)),d,`${key}:${d.to}:${lateral}`);for(const p of [at(d,8,-d.width/2-1),at(d,8,d.width/2+1),at(d,-1,0),at(d,d.depth+1,0),{x:NaN,y:0},{x:Infinity,y:0}])assert.equal(r.portalAt(p),null);const s=r.entryFrom(d.to);assert.equal(r.circleBlocked(s.x,s.y,6),false);assert.equal(r.portalAt(s),null);assert.ok(Object.isFrozen(s));walk(r,s,at(d,8,0));for(const other of r.layout.doors.filter(o=>o!==d))walk(r,s,at(other,8,0));}}
 console.log('replayed actual paths',routes.length,'steps',routes.reduce((n,r)=>n+r.steps,0));
});

test('224: each caller resource maps to original, hashed PNG and is stable per frozen room',()=>{
 const all=new Set();for(const key of Object.keys(graph)){const room=createAtelierRoom(key),ids=atelierResourceIds(room);assert.equal(ids,atelierResourceIds(room));assert.ok(Object.isFrozen(ids));for(const id of ids){all.add(id);const a=ATELIER_ART_SOURCES[id],content=fs.readFileSync('public/'+a.path);assert.equal(content.length,a.bytes);assert.equal(createHash('sha256').update(content).digest('hex'),a.sha256);assert.equal(content.readUInt32BE(16),a.width*3);assert.equal(content.readUInt32BE(20),a.height*3);}}
 assert.deepEqual([...all].sort(),Object.keys(ATELIER_ART_SOURCES).sort());assert.ok(Object.isFrozen(ATELIER_ART_SOURCES));console.log('actual source bytes',Object.values(ATELIER_ART_SOURCES).reduce((n,a)=>n+a.bytes,0));
});
const {atelierWallSegments}=(await runnerImport(resolve('src/world/interiors/atelier-painting.ts'),{configFile:false})).module;
test('221: visible wall cutout is the same exact door interval rather than whole-tile rounding',()=>{
 for(const k of Object.keys(graph)){const room=createAtelierRoom(k),walls=atelierWallSegments(room);assert.equal(walls,atelierWallSegments(room));assert.ok(Object.isFrozen(walls));for(const d of room.layout.doors){const h=d.side==='north'||d.side==='south',e=d.at[h?1:0],at=d.at[h?0:1],lo=at-d.width/2,hi=at+d.width/2,matching=walls.filter(w=>w.side===d.side&&w.edge===e);assert.ok(matching.length);assert.ok(matching.every(w=>w.end<=lo||w.start>=hi));assert.ok(matching.some(w=>w.end===lo),`${k} ${d.to} left edge`);assert.ok(matching.some(w=>w.start===hi),`${k} ${d.to} right edge`);}}
});
