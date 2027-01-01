import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),a=creatureSources().slime_king,orig=a.rig,file='art-source/creatures/'+a.file,image=await loadImage(file),sha=b=>createHash('sha256').update(b).digest('hex');assert.equal(sha(fs.readFileSync(file)),a.hash);
function diagonal(back){const v=orig.views[back?'up':'down'].map(b=>({...b}));for(const b of v){
 if(b.id==='core'){b.x=back?-1.05:1.4;b.y=-8.3;b.angle=back?-5:6;b.part=back?'up_core':'right_core';}
 if(b.id==='inner'){b.x=back?-.55:.7;b.angle=back?-2:3;b.part=back?'up_inner':'right_inner';}
 if(b.id==='cap'){b.x=.24;b.y=-1.25;b.angle=back?-1.8:2.5;}
 if(b.id==='wallL'){b.x=-6.75;b.angle=-9;b.z+=back?.2:.5;b.part=back?'up_wallL':'down_wallL';}
 if(b.id==='wallR'){b.x=7.4;b.angle=9;b.z+=back?.8:.4;b.part='right_wallR';}
 if(b.id==='skirt'){b.x=.24;b.angle=back?-1.2:1.6;}
 if(b.id==='shine'){b.x=back?-2.7:-4.2;b.y=-10.15;b.angle=back?5:-4;b.part=back?'up_shine':'right_shine';}
 if(b.id==='crown'){b.x=back?-.8:1.05;b.y=-13.35;b.angle=back?-3:3;b.part=back?'up_crown':'right_crown';}
 }return v;}
const se=diagonal(false),ne=diagonal(true),mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip})),views={se,ne,sw:mirror(se),nw:mirror(ne)};
const revised=orig.clips.filter(c=>['crown_bounce','land_spread'].includes(c.id)).map(c=>JSON.parse(JSON.stringify(c)));
for(const clip of revised){
 const hit=clip.id==='land_spread';
 if(hit){
  for(const k of clip.keys){if(k.bone==='cap')k.y*=1.38;if(k.bone==='core'||k.bone==='inner')k.y*=1.3;if(k.bone==='wallL'||k.bone==='wallR'){k.x*=1.35;k.angle*=1.12;}if(k.bone==='skirt')k.y=0;}
  clip.keys=clip.keys.filter(k=>k.bone!=='crown');for(const [frame,x,y,angle]of [[0,0,-1.5,8],[4,0,-2,12],[8,0,-.7,-5],[14,0,-.2,-2],[20,0,0,0]])clip.keys.push({bone:'crown',frame,x,y,angle});
 }else{
  for(const [frame,y]of [[0,0],[3,-1.1],[6,-4.1],[9,-3.1],[12,-.3],[14,.2],[16,0]])clip.keys.push({bone:'gel',frame,x:0,y,angle:0});
  clip.keys=clip.keys.filter(k=>k.bone!=='crown');for(const [frame,x,y,angle]of [[0,0,0,0],[3,0,.45,-2],[6,0,-.35,-9],[9,0,-1.05,6],[12,0,.4,4],[14,0,-.22,-2],[16,0,0,0]])clip.keys.push({bone:'crown',frame,x,y,angle});
 }
 // explicit west-facing local delta correction mirrors only altered authored tracks
 for(const d of ['sw','nw'])for(const k of clip.keys.filter(k=>!k.view))if(k.x!==0||k.angle!==0)clip.keys.push({...k,view:d,x:-2*k.x,y:0,angle:-2*k.angle});
}
const cfg={views,clips:revised},rig={...orig,views:{...orig.views,...views},clips:[...revised,...orig.clips.filter(c=>!revised.some(a=>a.id===c.id))]},skin={kind:'slime_king',rig,image},old={kind:'slime_king',rig:orig,image},dirs=['down','se','right','ne','up','nw','left','sw'],takes={},data={},clips=['idle','crown_bounce','land_spread'];
const pose=(d,id,f)=>({dir:['se','ne'].includes(d)?'right':['sw','nw'].includes(d)?'left':d,...(['se','ne','sw','nw'].includes(d)?{diagonal:d==='sw'?'se':d==='nw'?'ne':d}:{}),clip:id,frame:f});
function render(s,d,id,f){const cv=createCanvas(180,148),ctx=cv.getContext('2d');paintCreature(ctx,s,pose(d,id,f),90,112,3.8);return cv.toBuffer('image/png');}
let rootMax=0,landSkirtDrift=0,originalChanged=0;
for(const d of dirs){takes[d]={};data[d]={};for(const id of clips){const c=rig.clips.find(v=>v.id===id),f=[],unique=new Set(),gel=[],crown=[];for(let n=0;n<c.frames;n++){const p=pose(d,id,n),state=sampleCreature(rig,p),root=state.find(x=>x.bone.id==='root'),g=state.find(x=>x.bone.id==='gel'),skirt=state.find(x=>x.bone.id==='skirt'),cr=state.find(x=>x.bone.id==='crown');rootMax=Math.max(rootMax,Math.hypot(root.x,root.y));if(id==='land_spread')landSkirtDrift=Math.max(landSkirtDrift,Math.abs(skirt.y-sampleCreature(rig,pose(d,id,0)).find(x=>x.bone.id==='skirt').y));gel.push(g.y);crown.push(cr.y-g.y);const b=render(skin,d,id,n);f.push(b.toString('base64'));unique.add(sha(b))}
 takes[d][id]={frames:c.frames,fps:c.fps,unique:unique.size,mid:sha(Buffer.from(f[Math.floor(f.length/2)],'base64')),gelExcursion:Math.max(...gel)-Math.min(...gel),crownRelativeExcursion:Math.max(...crown)-Math.min(...crown)};data[d][id]={frames:f,fps:c.fps,count:f.length};if(id==='crown_bounce')assert(takes[d][id].gelExcursion>=4);if(id==='land_spread')assert(takes[d][id].crownRelativeExcursion>=1.7)}
 if(['down','right','up','left'].includes(d))for(const c of orig.clips.filter(x=>!revised.some(y=>x.id===y.id)))for(const f of [0,Math.floor(c.frames/2),c.frames-1])if(!render(skin,d,c.id,f).equals(render(old,d,c.id,f)))originalChanged++;
}
assert.equal(rootMax,0);assert(landSkirtDrift<1e-8);assert.equal(originalChanged,0);
for(const id of clips)assert.equal(new Set(dirs.map(d=>takes[d][id].mid)).size,8,id);
for(const c of revised){const old=orig.clips.find(x=>x.id===c.id);assert.equal(c.frames,old.frames);assert.equal(c.fps,old.fps);assert.equal(c.loop,old.loop);}
const m={kind:'slime',fieldBoss:'slime_king',x:0,y:0,targetX:0,targetY:0,dir:'right',castT:0,attackT:0,hurtT:0,moving:false,animT:0,wildReaction:'settle',reactionAge:.10};
assert.equal(creaturePose(rig,m,0).clip,'land_spread');
const proof=createCanvas(1050,470),ctx=proof.getContext('2d');ctx.fillStyle='#24364b';ctx.fillRect(0,0,1050,470);ctx.fillStyle='#eff4ff';ctx.font='12px sans-serif';
for(const [i,id]of revised.map(c=>c.id).entries()){const c=rig.clips.find(z=>z.id===id),times=[0,.25,.5,.75,1];for(const [j,t]of times.entries()){const f=Math.round((c.frames-1)*t);for(const [k,s]of [old,skin].entries()){const row=i*2+k;paintCreature(ctx,s,pose('right',id,f),105+j*210,100+row*116,3.8);ctx.fillText((k?'New':'Old')+' '+id+' f'+f,5+j*210,14+row*116)}}}
fs.writeFileSync(path.join(root,'native-comparison.png'),proof.toBuffer('image/png'));
fs.writeFileSync(path.join(root,'candidate.json'),JSON.stringify(cfg,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(data));fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:file,sha:a.hash,rootMax,landSkirtDrift,originalChanged,takes,actualLandSelector:'land_spread',bounceSelector:'not currently directly selected by source; independent candidate only',scope:'Original source art, true assembled three-quarter projections; only two specified clips altered, timing unchanged'},null,2)+'\n');
console.log('8 views',clips,rootMax,landSkirtDrift,originalChanged);
