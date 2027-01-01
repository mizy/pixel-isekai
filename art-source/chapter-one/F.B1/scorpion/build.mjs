import {creatureSources} from '../../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import assert from 'node:assert/strict';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature}=await load('src/animation/skeletal/creature.ts'),{departure,sampleDeparture,paintDeparture}=await load('src/animation/transitions/departure.ts'),base=creatureSources().cave_scorpion,orig=base.rig,file='art-source/creatures/'+base.file,oldImg=await loadImage(file),img=await loadImage(path.join(root,'extended-rig.png')),parts=JSON.parse(fs.readFileSync(path.join(root,'parts.json'))),sha=b=>createHash('sha256').update(b).digest('hex'),dirs=['down','se','right','ne','up','nw','left','sw'],canonical=['down','right','up','se','ne','sw','nw'],rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI,rot=(p,a)=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a)],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],dist=(a,b)=>Math.hypot(...sub(a,b)),clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),smooth=x=>x*x*(3-2*x),wrap=x=>((x+540)%360)-180;
function diag(back){const v=orig.views[back?'up':'down'].map(b=>({...b})),a=rad(back?34:-34);for(const b of v){
 if(/^[lr][0-3]$/.test(b.id)){const p=rot([b.x,b.y],a);b.x=p[0]*.98;b.y=p[1]*.85;b.angle+=back?34:-34;b.z=b.y<0?-4.8:-3.5;}
 if(b.id==='lclaw'||b.id==='rclaw'){const p=rot([b.x,b.y],a);b.x=p[0]*.92;b.y=p[1]*.95;b.angle+=back?34:-34;b.z=back?(b.y>0?1:-3):(b.y>0?4:1);}
 if(b.id==='head'){b.part=back?'headNE':'headSE';b.x=2.5;b.y=back?-3:2.55;b.z=back?3:4.5;}
 if(b.id==='tail'){b.x=-1.8;b.y=back?1.1:-1.1;b.angle=back?-110:-140;b.z=back?5:2;}
 if(b.id==='sting'||b.id==='tip'){b.z=back?5:2;if(b.id==='sting')b.angle=back?105:112;}
 }return v;}
const se=diag(false),ne=diag(true),mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip})),views={se,ne,sw:mirror(se),nw:mirror(ne)},allViews={...orig.views,...views},baseRig={...orig,parts,views:allViews},oldSkin={kind:'cave_scorpion',rig:orig,image:oldImg},baseSkin={kind:'cave_scorpion',rig:baseRig,image:img},frameCount=36,fps=30,keys=[],goalData={};
const actualDir=d=>d==='se'||d==='ne'?'right':d==='sw'||d==='nw'?'left':d,diagonal=d=>d==='se'||d==='sw'?'se':d==='ne'||d==='nw'?'ne':undefined,pose=(d,clip,frame)=>({dir:actualDir(d),...(diagonal(d)?{diagonal:diagonal(d)}:{}),clip,frame});
const legs=['l0','l1','l2','l3','r0','r1','r2','r3'];
function forward(view,u={}){const o={};for(const b of view){const p=o[b.parent],q=u[b.id]??{},a=p?.a??0;o[b.id]={b,p:add(p?.p??[0,0],rot([b.x+(q.x??0),b.y+(q.y??0)],a)),a:a+rad(b.angle+(q.angle??0))}}return o}
const at=(node,v)=>add(node.p,rot(v,node.a));
function distal(partId,flip){const p=parts[partId],c=createCanvas(p.width,p.height),g=c.getContext('2d');g.drawImage(img,p.x,p.y,p.width,p.height,0,0,p.width,p.height);const z=g.getImageData(0,0,p.width,p.height).data,pts=[];for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++)if(z[(y*p.width+x)*4+3]>120)pts.push([x+.5,y+.5]);const x=Math.max(...pts.map(p=>p[0])),q=pts.filter(p=>p[0]>=x-2);const mean=i=>q.reduce((a,b)=>a+b[i],0)/q.length;return [(mean(0)-p.pivotX)*(flip?-1:1)/orig.density,(mean(1)-p.pivotY)/orig.density];}
const canvas=createCanvas(960,2*200),ctx=canvas.getContext('2d');ctx.fillStyle='#2f3d3e';ctx.fillRect(0,0,960,400);ctx.font='13px sans-serif';ctx.fillStyle='#e3e9e0';for(const [i,d] of dirs.entries()){paintCreature(ctx,baseSkin,pose(d,'idle',0),i%4*240+120,Math.floor(i/4)*200+145,3.2);ctx.fillText(d,i%4*240+5,Math.floor(i/4)*200+15)}fs.writeFileSync(path.join(root,'native-idle.png'),canvas.toBuffer('image/png'));if(process.argv.includes('--base-only'))process.exit(0);
for(const name of canonical){const v=allViews[name],rest=forward(v),sg=name==='sw'||name==='nw'?-1:1,side=name==='right'||['se','ne','sw','nw'].includes(name),lookup=Object.fromEntries(v.map(b=>[b.id,b])),pins=Object.fromEntries(legs.map(id=>{const tip=distal(lookup[id].part,lookup[id].flip);return[id,{tip,start:at(rest[id],tip)}]})),clawTips=Object.fromEntries(['lclaw','rclaw'].map(id=>[id,distal(lookup[id].part,lookup[id].flip)]));
 const oldSpan=dist(at(rest.lclaw,clawTips.lclaw),at(rest.rclaw,clawTips.rclaw)),targetSpan=Math.max(3,oldSpan*.62),best={cost:Infinity};
 const offsets=Object.fromEntries(['lclaw','rclaw'].map(id=>{const b=lookup[id];return[id,{x:-b.x*.19,y:-b.y*.09+.25}]}));
 for(let l=-60;l<=60;l+=5)for(let r=-60;r<=60;r+=5){const u={lclaw:{...offsets.lclaw,angle:l},rclaw:{...offsets.rclaw,angle:r}},f=forward(v,u),span=dist(at(f.lclaw,clawTips.lclaw),at(f.rclaw,clawTips.rclaw)),cost=Math.abs(span-targetSpan)+.015*(Math.abs(l)+Math.abs(r));if(cost<best.cost)Object.assign(best,{cost,span,l,r})}
 assert(best.span<oldSpan*.8,JSON.stringify({name,oldSpan,best}));
 goalData[name]={pins,clawTips,samples:[]};
 for(let fi=0;fi<frameCount;fi++){const f=fi,fall=smooth(clamp((f-2)/12,0,1)),settle=smooth(clamp((f-13)/12,0,1)),jolt=f<4?Math.sin(f/4*Math.PI)*1.3:0,drop=2.65*fall+.3*settle,u={body:{x:0,y:drop,angle:0},head:{y:.2*fall,angle:sg*(2*jolt+3*settle)}};
  // Root never moves. Real four-piece tail and needle unfold backward toward
  // the ground; the sting remains parented, and the tip is the native endpoint.
  const a=lookup.tail.angle,finalTail=(name==='sw'||name==='nw')?145:-145,finalSting=(name==='sw'||name==='nw')?85:-85;
  u.tail={x:0,y:.2*settle,angle:wrap(finalTail-a)*fall+sg*1.5*jolt};u.sting={angle:wrap(finalSting-lookup.sting.angle)*fall+sg*2*jolt};
  const relaxed=smooth(clamp((f-4)/15,0,1));
  for(const id of ['lclaw','rclaw']){const off=offsets[id];u[id]={x:off.x*relaxed,y:off.y*relaxed,angle:(id==='lclaw'?best.l:best.r)*relaxed+sg*(id==='lclaw'?1:-1)*1.2*jolt};}
  const goals={};let maxPivot=0;
  for(const id of legs){const pin=pins[id],b=lookup[id],q=forward(v,u),parent=q[b.parent],a=q[id],p0=pin.start,target=[p0[0]*(1-.12*settle),p0[1]+.1*settle];goals[id]=target;
   if(f===0){u[id]={x:0,y:0,angle:0};continue}
   // Aim the rigid original leg toward the original anchored distal toe.
   // Translate the proximal joint only by the minimum length difference.
   const d=sub(target,a.p),A=Math.atan2(d[1],d[0])-Math.atan2(pin.tip[1],pin.tip[0]),key=wrap(deg(A-(parent?.a??0))-b.angle),end=add(a.p,rot(pin.tip,A)),off=rot(sub(target,end),-(parent?.a??0));u[id]={x:off[0],y:off[1],angle:key};maxPivot=Math.max(maxPivot,Math.hypot(...off));
  }
  assert(maxPivot<3.2,JSON.stringify({name,f,maxPivot}));goalData[name].samples.push({goals,maxPivot,fall,settle});
  for(const [bone,k] of Object.entries(u))keys.push({bone,view:name,frame:f,x:k.x??0,y:k.y??0,angle:k.angle??0});
 }
}
const death={id:'death',frames:frameCount,fps,loop:false,keys},rig={...baseRig,clips:[...orig.clips,death]},skin={kind:'cave_scorpion',rig,image:img},subject={kind:'cave_scorpion',x:0,y:0,dir:'down'},data={},takes={},origHashes=Object.fromEntries(orig.clips.map(c=>[c.id,sha(JSON.stringify(c))]));assert.equal(departure(subject,oldSkin),undefined);
function paintRaw(s,d,clip,f){const cv=createCanvas(240,200),ctx=cv.getContext('2d');paintCreature(ctx,s,pose(d,clip,f),120,145,3.2);return cv.toBuffer('image/png')}
let cardChanges=0;
for(const d of dirs){const take=departure({...subject,dir:actualDir(d)},skin,diagonal(d));assert(take&&take.clip==='death');assert.equal(sampleDeparture(take,take.duration),undefined);assert.equal(sampleDeparture(take,-.1),undefined);
 const vName=d==='left'?'right':d,g=goalData[vName],flip=d==='left'?-1:1,frames=[],unique=new Set(),body=[],tail=[],clawSpan=[],alphas=[],foot=[];let rootDrift=0,maxToeError=0,maxEarlyContact=0,maxPivot=0;
 for(let i=0;i<frameCount;i++){
  const out=sampleDeparture(take,i/fps),nodes=sampleCreature(rig,pose(d,'death',i)),n=id=>nodes.find(x=>x.bone.id===id),p=id=>({p:[n(id).x,n(id).y],a:n(id).rotation});assert(out);
  rootDrift=Math.max(rootDrift,Math.hypot(n('root').x,n('root').y));body.push(n('body').y);tail.push(n('tip').y);alphas.push(out.alpha);maxPivot=Math.max(maxPivot,g.samples[i].maxPivot);
  const claws=['lclaw','rclaw'].map(k=>at(p(k),[g.clawTips[k][0]*flip,g.clawTips[k][1]]));clawSpan.push(dist(...claws));
  let e=0;for(const id of legs){const tip=g.pins[id].tip,point=at(p(id),[tip[0]*flip,tip[1]]),goal=g.samples[i].goals[id],error=dist(point,[goal[0]*flip,goal[1]]);e=Math.max(e,error);if(i<=13)maxEarlyContact=Math.max(maxEarlyContact,error);}
  maxToeError=Math.max(maxToeError,e);foot.push(e);
  const cv=createCanvas(240,200),ctx=cv.getContext('2d');ctx.translate(120,145);ctx.scale(3.2,3.2);paintDeparture(ctx,{},out,0,0,skin);const ar=ctx.getImageData(0,0,240,200).data;for(let y=0;y<200;y++)for(let x=0;x<240;x++)if(x<4||x>=236||y<4||y>=196)assert(ar[(y*240+x)*4+3]===0,d+' crop '+i);const b=cv.toBuffer('image/png');frames.push(b.toString('base64'));unique.add(sha(b));
 }
 assert.equal(rootDrift,0);assert(maxToeError<1e-6);assert(maxEarlyContact<1e-6);assert(body[13]-body[0]>2.4);assert(tail[24]-tail[0]>10,JSON.stringify({d,tail}));assert(clawSpan[24]<clawSpan[0]*.8,JSON.stringify({d,clawSpan}));assert.equal(alphas[14],1);assert(alphas.at(-1)<.01);assert(unique.size>=30);
 // The existing four-direction action samples remain byte-identical, even
 // after the local atlas gained two new independent head pieces.
 if(['down','right','up','left'].includes(d))for(const c of orig.clips)for(const f of [0,Math.floor(c.frames/2),c.frames-1])if(!paintRaw(skin,d,c.id,f).equals(paintRaw(oldSkin,d,c.id,f)))cardChanges++;
 const refDir=['se','sw'].includes(d)?'down':['ne','nw'].includes(d)?'up':d;data[d]={frames,fps,count:frames.length,reference:paintRaw(oldSkin,refDir,'hurt',orig.clips.find(c=>c.id==='hurt').frames-1).toString('base64'),refDir};
 takes[d]={frames:frameCount,unique:unique.size,rootDrift,bodyStart:body[0],bodyContact:body[13],tailStart:tail[0],tailRest:tail[24],clawStart:clawSpan[0],clawSettled:clawSpan[24],maxToeError,maxEarlyContact,maxPivot,alphaAtContact:alphas[14],alphaEnd:alphas.at(-1),endClears:true,middle:sha(Buffer.from(frames[13],'base64'))};
}
assert.equal(cardChanges,0);assert.equal(new Set(dirs.map(d=>takes[d].middle)).size,8);assert.deepEqual(Object.fromEntries(rig.clips.filter(c=>c.id!=='death').map(c=>[c.id,sha(JSON.stringify(c))])),origHashes);
fs.writeFileSync(path.join(root,'candidate.json'),JSON.stringify({density:orig.density,parts,views,clips:[death]},null,2)+'\n');fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',source:file,sourceSha256:base.hash,originalClipHashes:origHashes,oldHasDeath:false,cardinalChanges:cardChanges,takes,scope:'actual native departure and independent candidate only, not game integration or death dispatch'},null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(data));console.log('SCORPION',Object.fromEntries(Object.entries(takes).map(([d,v])=>[d,{body:v.bodyContact-v.bodyStart,tail:v.tailRest-v.tailStart,claws:[v.clawStart,v.clawSettled],toe:v.maxToeError,pivot:v.maxPivot}])));
