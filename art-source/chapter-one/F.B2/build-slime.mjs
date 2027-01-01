import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),a=creatureSources().slime,orig=a.rig,file='art-source/creatures/'+a.file,image=await loadImage(file),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(fs.readFileSync(file)),a.hash);
// The gel creature is volumetrically symmetric; three-quarter views are
// reassembled from original transparent material parts, with distinct depth
// order, core, rim, cap and highlight projections, not rotated full sprites.
function diagonal(back){
 const v=orig.views[back?'up':'down'].map(b=>({...b})),side=back?-1:1;
 for(const b of v){
  if(b.id==='core'){b.x=side*1.1;b.y=-5.05;b.angle=back?-6:8;b.part=back?'up_core':'right_core';}
  if(b.id==='cap'){b.x=.2;b.y=-1.15;b.angle=back?-3.2:3.6;}
  if(b.id==='wallL'){b.x=-4.15;b.y=-.25;b.angle=-9;b.z=3;b.part=back?'up_wallL':'down_wallL';}
  if(b.id==='wallR'){b.x=4.85;b.y=.1;b.angle=8;b.z=back?3.5:2.5;b.part='right_wallR';}
  if(b.id==='skirt'){b.x=.25;b.y=1.5;b.angle=back?-1:1.8;}
  if(b.id==='shine'){b.x=back?-1.85:-3.2;b.y=back?-6.3:-6.8;b.angle=back?7:-5;b.part=back?'up_glint':'right_glint';}
 }
 return v;
}
const se=diagonal(false),ne=diagonal(true),mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip})),views={se,ne,sw:mirror(se),nw:mirror(ne)},fps=30,frames=48,keys=[];
const moments=[0,7,15,24,32,41,47],tracks={
 core:[[0,0,0],[-.7,-.2,-3],[-1.45,-.65,-7],[.2,-.2,1],[1.5,-.65,7],[.8,-.25,4],[0,0,0]],
 cap:[[0,0,0],[-.12,-.22,-1],[-.26,-.48,-3],[.02,-.15,0],[.25,-.4,3],[.12,-.18,1],[0,0,0]],
 wallL:[[0,0,0],[-.12,0,1],[-.27,.15,3],[0,0,0],[.3,.1,-2],[.1,.04,-1],[0,0,0]],
 wallR:[[0,0,0],[-.3,.1,2],[-.45,.15,3],[0,0,0],[.3,.1,-3],[.15,0,-1],[0,0,0]],
 shine:[[0,0,0],[-.1,-.1,-2],[-.28,-.1,-4],[0,0,0],[.28,-.1,3],[.13,-.06,1],[0,0,0]]
};
for(const [bone,values] of Object.entries(tracks))for(const [i,[x,y,angle]] of values.entries())keys.push({bone,frame:moments[i],x,y,angle});
for(const dir of ['sw','nw'])for(const k of keys.filter(k=>!k.view))keys.push({...k,view:dir,x:-2*k.x,angle:-2*k.angle,y:0});
const observe={id:'observe',frames,fps,loop:false,keys},config={views,clips:[observe]},rig={...orig,views:{...orig.views,...views},clips:[...orig.clips,observe]},skin={kind:'slime',rig,image},oldSkin={kind:'slime',rig:orig,image},directions=['down','se','right','ne','up','nw','left','sw'],takes={},data={};
const pose=(dir,clip,frame)=>({dir:dir==='se'||dir==='ne'?'right':dir==='sw'||dir==='nw'?'left':dir,...(['se','ne','sw','nw'].includes(dir)?{diagonal:dir==='sw'?'se':dir==='nw'?'ne':dir}:{}),clip,frame});
function render(s,dir,clip,frame){const cv=createCanvas(132,96),ctx=cv.getContext('2d');paintCreature(ctx,s,pose(dir,clip,frame),66,74,3.6);return cv.toBuffer('image/png')}
let rootDrift=0,footDrift=0,cardinalChanges=0;const clipIds=['idle','jump','land_spread','observe'];const originalHashes=Object.fromEntries(orig.clips.map(c=>[c.id,sha(JSON.stringify(c))]));
for(const d of directions){takes[d]={};data[d]={};for(const id of clipIds){const c=rig.clips.find(v=>v.id===id),frames=[],unique=new Set(),core=[];for(let f=0;f<c.frames;f++){const p=pose(d,id,f),n=sampleCreature(rig,p),r=n.find(n=>n.bone.id==='root'),skirt=n.find(n=>n.bone.id==='skirt');rootDrift=Math.max(rootDrift,Math.hypot(r.x,r.y));if(id==='observe')footDrift=Math.max(footDrift,Math.abs(skirt.y-sampleCreature(rig,pose(d,id,0)).find(n=>n.bone.id==='skirt').y));const o=render(skin,d,id,f);frames.push(o.toString('base64'));unique.add(sha(o));core.push(n.find(n=>n.bone.id==='core').x);}
 if(id==='observe'){assert.equal(frames[0],frames.at(-1));assert(unique.size>18);assert(Math.max(...core)-Math.min(...core)>2.5)}
 takes[d][id]={count:frames.length,unique:unique.size,fps:c.fps,coreTravel:Math.max(...core)-Math.min(...core),start:sha(Buffer.from(frames[0],'base64')),middle:sha(Buffer.from(frames[Math.floor(frames.length/2)],'base64'))};data[d][id]={frames,fps:c.fps,count:frames.length};
}
 if(['down','left','right','up'].includes(d))for(const c of orig.clips)for(const f of [0,Math.floor(c.frames/2),c.frames-1])if(!render(skin,d,c.id,f).equals(render(oldSkin,d,c.id,f)))cardinalChanges++;
}
assert.equal(rootDrift,0);assert(footDrift<1e-9);assert.equal(cardinalChanges,0);for(const id of clipIds)assert.equal(new Set(directions.map(d=>takes[d][id].middle)).size,8,id);
assert.deepEqual(Object.fromEntries(rig.clips.filter(c=>c.id!=='observe').map(c=>[c.id,sha(JSON.stringify(c))])),originalHashes);
// The production selector retains original combat priority with independent
// observation candidate present. Runtime idle chooses existing idle as before.
const neutral={kind:'slime',x:0,y:0,targetX:10,targetY:0,dir:'right',castT:0,attackT:0,hurtT:0,moving:false,animT:0},priority={idle:creaturePose(rig,neutral,.5).clip,attack:creaturePose(rig,{...neutral,attackT:.1},.5).clip,hurt:creaturePose(rig,{...neutral,hurtT:.1},.5).clip};assert.equal(priority.idle,'idle');assert.equal(priority.attack,'attack');assert.equal(priority.hurt,'hurt');
fs.writeFileSync(path.join(root,'slime.json'),JSON.stringify(config,null,2)+'\n');fs.writeFileSync(path.join(root,'slime-report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:file,sha256:a.hash,rootDrift,footDrift,cardinalChanges,originalHashes,priority,takes,scope:'Observed candidate independent clip only; jump and landing are original unchanged. True separate three-quarter gel surface projection; no new AI or state mapping.'},null,2)+'\n');fs.writeFileSync(path.join(root,'.slime-frames.json'),JSON.stringify(data));console.log('SLIME actual eight',clipIds,rootDrift,footDrift,cardinalChanges,priority);
