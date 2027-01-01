import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
const out=path.dirname(fileURLToPath(import.meta.url));
const {sampleCreature,paintCreature}=(await runnerImport(path.resolve('src/animation/skeletal/creature.ts'),{configFile:false})).module;
const {departure,sampleDeparture,paintDeparture}=(await runnerImport(path.resolve('src/animation/transitions/departure.ts'),{configFile:false})).module;
const base=creatureSources().cave_bat;
const source='art-source/creatures/'+base.file;
const originalImage=await loadImage(source);
const image=await loadImage(path.join(out,'diagonal/extended-rig.png'));
const subject={kind:'cave_bat',x:72,y:80,dir:'down'};
const fps=30,frames=32,keys=[];
const times=[0,3,6,9,12,15,18,22,27,31];
// [rotation, x, y] offsets in the existing native bone spaces; root remains at ground.
const ease={
 body:[[0,0,0],[-4,0,-1],[4,0,1],[9,0,4],[12,0,7],[16,0,7],[12,0,6],[13,0,7],[13,0,7],[13,0,7]],
 lwing:[[0,0,0],[16,0,0],[-18,0,0],[-42,0,-1],[-73,1,-2],[-69,1,-2],[-76,1,-2],[-74,1,-2],[-74,1,-2],[-74,1,-2]],
 ltip:[[0,0,0],[-8,0,0],[-3,0,0],[-24,1,-1],[-28,3,3],[-25,3,3],[-31,3,3],[-30,3,3],[-30,3,3],[-30,3,3]],
 rwing:[[0,0,0],[-20,0,0],[21,0,0],[45,0,-1],[70,-1,-2],[74,-1,-2],[76,-1,-2],[73,-1,-2],[73,-1,-2],[73,-1,-2]],
 rtip:[[0,0,0],[9,0,0],[6,0,0],[25,-1,-1],[24,-3,3],[25,-3,3],[31,-3,3],[29,-3,3],[29,-3,3],[29,-3,3]],
 head:[[0,0,0],[-2,0,0],[5,0,0],[7,0,0],[8,0,1],[10,0,1],[7,0,1],[8,0,1],[8,0,1],[8,0,1]],
 lear:[[0,0,0],[6,0,0],[-7,0,0],[-15,0,0],[-35,0,0],[-43,0,0],[-38,0,0],[-42,0,0],[-42,0,0],[-42,0,0]],
 rear:[[0,0,0],[-6,0,0],[7,0,0],[14,0,0],[32,0,0],[40,0,0],[35,0,0],[38,0,0],[38,0,0],[38,0,0]],
};
for(const [bone,values] of Object.entries(ease)) for(let i=0;i<times.length;i++){
 const [angle,x,y]=values[i];keys.push({bone,frame:times[i],angle,x,y});
}
// Real three-quarter views: different featherless head textures, wing projections, and depth planes.
const threeQuarter=(away)=>base.rig.views[away?'up':'down'].map(b=>{
  const q={...b};
  const offsets=away?{
    lwing:[-3,-.5,1,-14],ltip:[-7.5,-4.4,1,-2],rwing:[2.5,-1.4,-3,11],rtip:[7.2,-5.3,-3,4],
    head:[3,-2,4,0],lear:[-3,-2.4,3,-10],rear:[2.3,-2,3,12]
  }:{
    lwing:[-2.3,-1.5,-3,-9],ltip:[-7.3,-5.3,-3,-3],rwing:[3.4,-.5,1,12],rtip:[8.4,-4.4,1,3],
    head:[2.8,-2,4,0],lear:[-2.8,-2.5,3,-10],rear:[2.2,-2,3,12]
  };
  if(offsets[b.id]) [q.x,q.y,q.z,q.angle]=offsets[b.id];
  if(b.id==='head')q.part=away?'headNE':'headSE';
  return q;
});
const se=threeQuarter(false),ne=threeQuarter(true);
const mirror=nodes=>nodes.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip}));
const views={se,ne,sw:mirror(se),nw:mirror(ne)};
for(const view of ['sw','nw'])for(const k of [...keys].filter(k=>!k.view))keys.push({...k,view,angle:-2*k.angle,x:-2*k.x,y:0});
const clip={id:'death',loop:false,fps,frames,keys};
const parts={...base.rig.parts,headSE:{x:0,y:320,width:160,height:160,pivotX:80,pivotY:80},headNE:{x:160,y:320,width:160,height:160,pivotX:80,pivotY:80}};
const config={density:base.rig.density,parts,views,clips:[clip]},rig={...base.rig,...config,views:{...base.rig.views,...views},clips:[...base.rig.clips,clip]};
const skin={kind:'cave_bat',rig,image},original={kind:'cave_bat',rig:base.rig,image:originalImage};
const old=departure(subject,original);if(old!==undefined)throw Error('Expected original missing native death');
const takes={}, data={}, hash=b=>createHash('sha256').update(b).digest('hex');
const render=(d,frame,mode)=>{
 const c=createCanvas(144,100),ctx=c.getContext('2d');
 if(mode==='before'){const referenceDir=['se','sw'].includes(d)?'down':['ne','nw'].includes(d)?'up':d;paintCreature(ctx,original,{clip:'hurt',frame:16,dir:referenceDir},72,80,2.4);}
 if(mode==='candidate'){
  const take=departure({...subject,x:0,y:0,dir:d},skin), sampled=sampleDeparture(take,frame/fps);
  ctx.translate(72,80);ctx.scale(2.4,2.4);
  if(sampled)paintDeparture(ctx,{},sampled,0,0,skin);
 }
 return c.toBuffer('image/png');
};
for(const d of ['down','se','right','ne','up','nw','left','sw']){
 const take=departure({...subject,dir:d},skin);
 if(!take||take.clip!=='death'||sampleDeparture(take,take.duration)!==undefined)throw Error('bad departure');
 const unique=new Set(), sequence=[],bodyYs=[],wingWidths=[],alphas=[];
 for(let i=0;i<frames;i++){
  const png=render(d,i,'candidate');unique.add(hash(png));sequence.push(png.toString('base64'));
  const nodes=sampleCreature(rig,{dir:d,clip:'death',frame:i});
  if(nodes.some(n=>!Number.isFinite(n.x)||!Number.isFinite(n.y)||!Number.isFinite(n.rotation)))throw Error('nonfinite');
  const root=nodes.find(n=>n.bone.id==='root'),body=nodes.find(n=>n.bone.id==='body');
  if(root.x!==0||root.y!==0)throw Error('root moved');
  bodyYs.push(body.y);const l=nodes.find(n=>n.bone.id==='ltip'),r=nodes.find(n=>n.bone.id==='rtip');
  wingWidths.push(Math.abs(r.x-l.x));alphas.push(sampleDeparture(take,i/fps).alpha);
 }
 data[d]={frames:sequence,reference:render(d,0,'before').toString('base64')};
 takes[d]={unique:unique.size,frames,fps,bodyStartY:bodyYs[0],bodyContactY:bodyYs[12],bodySettleY:bodyYs[31],wingStartWidth:wingWidths[0],wingFoldedWidth:wingWidths[22],alphaAtContact:alphas[12],alphaLast:alphas[31],rootAnchor:[0,0],oldHasDeath:false,endClears:true};
 if(takes[d].bodyContactY<=takes[d].bodyStartY||takes[d].wingFoldedWidth>=takes[d].wingStartWidth*.72||unique.size<=2)throw Error('death movement insufficient');
}
fs.writeFileSync(path.join(out,'death.json'),JSON.stringify(config,null,2)+'\n');
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source,sha256:hash(fs.readFileSync(source)),clip:'death',frames,fps,oldHasDeath:false,extendedAtlasSha256:hash(fs.readFileSync(path.join(out,'diagonal/extended-rig.png'))),takes},null,2)+'\n');
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(data));
console.log(takes);
