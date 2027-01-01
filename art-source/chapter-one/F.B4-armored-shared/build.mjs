import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const here=path.dirname(fileURLToPath(import.meta.url)),kind=process.argv[2],names={goblin_king:['F.B4-goblin-king','哥布林王','goblin-king-eight-v1'],broken_thread_knight:['F.B4-knight','残线骑士','broken-knight-eight-v1'],stone_guardian:['F.B4-stone-guardian','古代石像守护者','stone-guardian-eight-v1'],moon_water_demon:['F.B4-moon-water','月水妖','moon-water-eight-v1'],faceless_puppet:['F.B4-faceless','无面傀儡','faceless-eight-v1'],chroma_devourer:['F.B4-chroma','噬色兽','chroma-eight-v1'],unfinished_self:['F.B4-unfinished','未完成之我','unfinished-eight-v1']},[folder,title,version]=names[kind],root=path.join(here,'..',folder),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),{sampleRigKey}=await load('src/animation/skeletal/tracks.ts'),a=creatureSources()[kind],orig=a.rig,file='art-source/creatures/'+a.file,image=await loadImage(file),newImg=await loadImage(path.join(root,'atlas.png')),sha=b=>createHash('sha256').update(b).digest('hex'),parts=JSON.parse(fs.readFileSync(path.join(root,'atlas-parts.json')));assert.equal(sha(fs.readFileSync(file)),a.hash);
const knee=['LThigh','RThigh','LBoot','RBoot'],rad=x=>x*Math.PI/180,angleMix=(a,b,w)=>a+(((b-a+540)%360)-180)*w;
function diag(back){
 const v=orig.views.right.map(b=>({...b})),card=Object.fromEntries(orig.views[back?'up':'down'].map(b=>[b.id,b])),d=back?'ne':'se';
 for(const b of v){const f=card[b.id];if(!f)continue;const n=b.id;
  if(['head','chest','mask','skirtTop'].includes(n)){b.part=d+'_'+n;b.x=.65*b.x+.35*f.x;b.y=.8*b.y+.2*f.y;}
  if(['LUpper','RUpper','LThigh','RThigh','earL','earR'].includes(n)){b.x=.55*b.x+.65*f.x;b.y=.8*b.y+.2*f.y+(n[0]==='L'?.12:0);b.angle=angleMix(b.angle,f.angle,.35);}
  if(['LFore','RFore','LBoot','RBoot'].includes(n))b.angle=angleMix(b.angle,f.angle,.25);
  if(kind==='moon_water_demon'){
    if(['skirtMid','skirtTail','tailFin','collar','clasp','finL','finR'].includes(n)){b.x=.65*b.x+.35*f.x;b.angle=angleMix(b.angle,f.angle,.28);if(back||n==='collar')b.part=f.part;if(back&&n.startsWith('fin'))b.z=f.z;}
    if(n==='crown'){b.part=f.part;b.x=.5*b.x+.5*f.x;}
  }
  if(kind==='chroma_devourer'){
    if(['skull','shoulder','pelvis'].includes(n)){b.part=d+'_'+n;b.x=.72*b.x+.28*f.x;b.y=.60*b.y+.40*f.y;if(back)b.z=f.z;}
    if(['neck','throat','ruff','loin','tail','upperjaw','lowerjaw','sacRed','sacGold','sacCyan','FLU','FLL','FRU','FRL','HLU','HLL','HRU','HRL'].includes(n)){b.x=.68*b.x+.47*f.x;b.y=.65*b.y+.35*f.y;b.angle=angleMix(b.angle,f.angle,.33);if(back&&['throat','ruff','lowerjaw','upperjaw','tail'].includes(n)){b.part=f.part;b.z=f.z;}if(back&&['FLU','FLL','FRU','FRL','HLU','HLL','HRU','HRL'].includes(n))b.z=(b.z+f.z)/2;}
    if(n==='sacRed'){b.x=back?-1.0:-2.5;b.y=back?-2.3:-1.8;b.z=10;}if(n==='sacGold'){b.x=-2.4;b.y=.85;b.z=11;}if(n==='sacCyan'){b.x=back?-4.65:-.5;b.y=back?.4:.1;b.z=10;}
  }
  if(kind==='unfinished_self'){
    if(n==='hair')delete b.part;
    if(n==='capeTop')delete b.part;
    if(['LLower','RLower'].includes(n))b.angle=angleMix(b.angle,f.angle,.25);
    if(n==='paperEdge'){b.part=f.part;b.x=.65*b.x+.35*f.x;}
    if(n==='band'){b.part=f.part;b.x=.6*b.x+.4*f.x;}
  }
  if(kind==='faceless_puppet'){
    if(['bar','strings','collar','pelvis'].includes(n)){b.part=f.part;b.x=.65*b.x+.35*f.x;b.angle=angleMix(b.angle,f.angle,.28);}
    if(['LShin','RShin','LFoot','RFoot','LLower','RLower'].includes(n))b.angle=angleMix(b.angle,f.angle,.23);
  }
  if(n==='crown'){b.part=f.part;b.x=.4;b.y=f.y;}
  if(n==='mantle'){b.part=f.part;b.x=back?-.5:0;b.z=back?8:3;}
  if(n==='medallion'){if(back)delete b.part;else{b.part=f.part;b.x=.55;b.y=f.y;}}
  if(n==='hammer'){b.x=.58*b.x+.42*f.x;b.y=.75*b.y+.25*f.y;b.angle=angleMix(b.angle,f.angle,.32);b.z=back?5.8:9;}
  if(n==='hammerHead')b.z=back?6:9.1;
  if(kind==='goblin_king'&&back&&n==='LHand')b.z=6.2;
  if(n.startsWith('cape')){b.x=.55*b.x+.45*f.x;b.angle=angleMix(b.angle,f.angle,.35);b.z=back?7: b.z;if(back)b.part=f.part;}
  if(kind==='unfinished_self'&&n==='capeTop')delete b.part;
  if(n==='hilt'){b.angle=angleMix(b.angle,f.angle,.45);if(back)b.z=5.7;}
  if(n==='blade'&&back)b.z=5.6;
  if(n==='core'){if(back)delete b.part;else{b.part='down_core';b.x=.7;}}
  if(n==='back'&&back){b.part=f.part;b.x=-.25;b.z=7;}
  if(n==='plaque'){b.x=.65*b.x+.35*f.x; if(back)b.z=5;}
 }
 return v;
}
const se=diag(false),ne=diag(true),mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip})),views={se,ne,sw:mirror(se),nw:mirror(ne)},dirs=['down','se','right','ne','up','nw','left','sw'];
const changedBy={goblin_king:['charge_windup','volley_windup','charge_stop','volley_attack','phase_roar'],broken_thread_knight:['miss','parried','rear_hit'],stone_guardian:['ring_windup','slam_windup','recovery'],moon_water_demon:['windup','attack','ebb_recoil'],faceless_puppet:['recovery','sword_windup','staff_windup'],chroma_devourer:['windup','phase2_windup','stagger'],unfinished_self:['phase2_sword_windup','phase2_staff_windup','recovery']},changed=changedBy[kind],card=['down','right','up'];
function tweak(name,bone,view,f,n){const h=f===0||f===n-1?0:Math.sin(Math.PI*f/(n-1))**1.35,side=view==='right',pitch=side?1:.27,frontal=!side;let x=0,y=0,angle=0;
 if(kind==='goblin_king'){
  if(name==='charge_windup'){if(bone==='chest'){angle=12*pitch*h;x=side?.65*h:0;y=.6*h;}if(bone==='hammer')angle=48*h;if(bone==='head'){angle=6*pitch*h;y=.6*h;}if(bone==='mantle')angle=-8*pitch*h;}
  if(name==='volley_windup'){if(bone==='chest'){angle=-8*pitch*h;y=-.55*h;}if(bone==='hammer')angle=-36*h;if(bone==='head'){angle=-8*pitch*h;y=-.8*h;}if(bone==='mantle')angle=6*pitch*h;}
  if(name==='charge_stop'){if(bone==='chest'){angle=15*pitch*h;x=side?1.1*h:0;y=.9*h;}if(bone==='hammer')angle=29*h;if(bone==='head'){angle=12*pitch*h;y=.75*h;}if(bone==='mantle')angle=-12*pitch*h;}
  if(name==='volley_attack'){if(bone==='chest'){angle=-11*pitch*h;y=-.6*h;x=side?-.65*h:0;}if(bone==='head'){angle=-8*pitch*h;y=-.5*h;}if(bone==='hammer')angle=-25*h;if(bone==='mantle')angle=10*pitch*h;}
  if(name==='phase_roar'){if(bone==='chest'){angle=-5*pitch*h;y=-1.05*h;}if(bone==='head'){y=-1.2*h;angle=-13*pitch*h;}if(bone==='hammer')angle=16*h;if(bone==='crown')angle=-3*pitch*h;}
 }
 if(kind==='broken_thread_knight'){
  if(name==='miss'){if(bone==='chest'){angle=13*pitch*h;x=side?1.15*h:0;y=.48*h;}if(bone==='head')angle=7*pitch*h;if(bone==='RUpper')angle=-22*(side?1:.58)*h;if(bone==='RFore')angle=-8*h;if(bone==='hilt')angle=12*h;if(bone==='capeMid')angle=-13*pitch*h;if(bone==='capeTail')angle=-16*pitch*h;}
  if(name==='parried'){if(bone==='chest'){angle=-16*pitch*h;x=side?-1.0*h:0;y=-.32*h;}if(bone==='head')angle=-9*pitch*h;if(bone==='RUpper')angle=12*h;if(bone==='RFore')angle=-29*h;if(bone==='hilt')angle=-37*h;if(bone==='capeMid')angle=15*pitch*h;if(bone==='capeTail')angle=21*pitch*h;}
  if(name==='rear_hit'){if(bone==='chest'){angle=11*pitch*h;x=side?.8*h:0;y=.8*h;}if(bone==='head'){angle=8*pitch*h;y=.55*h;}if(bone==='capeMid')angle=-11*pitch*h;if(bone==='RUpper')angle=-8*h;}
 }
 if(kind==='stone_guardian'){
  if(name==='ring_windup'){if(bone==='LUpper')angle=(side?24:74)*h;if(bone==='RUpper')angle=(side?20:-74)*h;if(bone==='LFore')angle=(side?10:14)*h;if(bone==='RFore')angle=(side?9:-14)*h;if(bone==='head')angle=-4*pitch*h;if(bone==='chest')y=-.45*h;}
  if(name==='slam_windup'){if(bone==='LUpper')angle=(side?-37:-43)*h;if(bone==='RUpper')angle=(side?-38:43)*h;if(bone==='LFore')angle=-13*h;if(bone==='RFore')angle=(side?-13:13)*h;if(bone==='head'){angle=8*pitch*h;y=.35*h;}if(bone==='chest')angle=6*pitch*h;}
  if(name==='recovery'){if(bone==='chest'){angle=5*pitch*h;y=.65*h;}if(bone==='head'){angle=5*pitch*h;y=.55*h;}if(bone==='LUpper')angle=5*h;if(bone==='RUpper')angle=-5*h;}
 }
 if(kind==='moon_water_demon'){
  if(name==='windup'){if(bone==='head')angle=-5*pitch*h;if(bone==='chest'){y=-.65*h;angle=-8*pitch*h;}if(bone==='LUpper')angle=(side?-20:25)*h;if(bone==='RUpper')angle=(side?-32:-25)*h;if(bone==='skirtMid')angle=4*pitch*h;}
  if(name==='attack'){if(bone==='chest'){angle=9*pitch*h;y=.55*h;}if(bone==='head')angle=7*pitch*h;if(bone==='LUpper')angle=(side?15:35)*h;if(bone==='RUpper')angle=(side?25:-35)*h;if(bone==='skirtTail')angle=-9*pitch*h;}
  if(name==='ebb_recoil'){if(bone==='body')y=1.6*h;if(bone==='chest')angle=12*pitch*h;if(bone==='head'){angle=8*pitch*h;y=.6*h;}if(bone==='skirtTail')angle=11*pitch*h;}
 }
 if(kind==='faceless_puppet'){
  if(name==='recovery'){if(bone==='mask')angle=7*pitch*h;if(bone==='chest')angle=-4*pitch*h;}
  if(name==='sword_windup'){if(bone==='mask')angle=-8*pitch*h;if(bone==='chest')angle=5*pitch*h;if(bone==='LUpper')angle=(side?-15:15)*h;if(bone==='RUpper')angle=(side?-15:-15)*h;}
  if(name==='staff_windup'){if(bone==='mask')angle=10*pitch*h;if(bone==='chest')y=.55*h;}
 }
 if(kind==='chroma_devourer'){
  if(name==='windup'){if(bone==='skull')angle=-7*pitch*h;if(bone==='upperjaw')angle=-9*h;if(bone==='lowerjaw')angle=14*h;if(bone==='neck')y=-.4*h;}
  if(name==='phase2_windup'){if(bone==='skull')angle=-10*pitch*h;if(bone==='upperjaw')angle=-15*h;if(bone==='lowerjaw')angle=24*h;if(bone==='neck')y=-.8*h;}
  if(name==='stagger'){if(bone==='skull')angle=14*pitch*h;if(bone==='neck')y=1.0*h;if(bone==='lowerjaw')angle=9*h;}
 }
 if(kind==='unfinished_self'){
  if(name==='phase2_sword_windup'){if(bone==='chest')angle=-7*pitch*h;if(bone==='head')angle=-5*pitch*h;if(bone==='RUpper')angle=-11*h;if(bone==='RLower')angle=8*h;}
  if(name==='phase2_staff_windup'){if(bone==='LUpper')angle=14*h;if(bone==='LLower')angle=-12*h;if(bone==='head')angle=5*pitch*h;if(bone==='chest')angle=6*pitch*h;}
  if(name==='recovery'){if(bone==='chest')angle=8*pitch*h;if(bone==='head')angle=5*pitch*h;}
 }
 return {x,y,angle};
}
function local(c,bone,f,v){const q=sampleRigKey(c,bone,f,v),t=changed.includes(c.id)?tweak(c.id,bone,v,f,c.frames):{x:0,y:0,angle:0};return {x:q.x+t.x,y:q.y+t.y,angle:q.angle+t.angle};}
function blended(c,bone,f,v){const back=v==='ne',r=local(c,bone,f,'right'),a=local(c,bone,f,back?'up':'down');let angle=r.angle*.70+a.angle*.30;if(kind==='stone_guardian'&&['ring_windup','slam_windup'].includes(c.id)&&['LUpper','RUpper','LFore','RFore'].includes(bone)){const h=f===0||f===c.frames-1?0:Math.sin(Math.PI*f/(c.frames-1))**1.35,ar=sampleRigKey(c,bone,f,'right').angle,af=sampleRigKey(c,bone,f,back?'up':'down').angle;const shift=c.id==='ring_windup'?{LUpper:55,RUpper:-55,LFore:5,RFore:-5}:{LUpper:-50,RUpper:-60,LFore:-20,RFore:-18};angle=ar*.70+af*.30+shift[bone]*h;}return {x:r.x*.72+a.x*.28,y:r.y*.72+a.y*.28,angle};}
const motionBones=orig.views.right.map(b=>b.id),clips=orig.clips.map(c=>{
 const keys=c.keys.filter(k=>!changed.includes(c.id)||!k.view).map(k=>({...k}));
 if(changed.includes(c.id))for(const v of card)for(const bone of motionBones){if(bone==='root')continue;for(let f=0;f<c.frames;f++)keys.push({bone,frame:f,view:v,...local(c,bone,f,v)});}
 for(const v of ['se','ne','sw','nw'])for(const bone of motionBones){if(bone==='root')continue;const west=v.endsWith('w'),east=west?(v==='sw'?'se':'ne'):v;for(let f=0;f<c.frames;f++){const n=blended(c,bone,f,east),s=sampleRigKey(c,bone,f);const q=west?{x:-n.x-2*s.x,y:n.y,angle:-n.angle-2*s.angle}:n;keys.push({bone,frame:f,view:v,...q});}}
 return {...c,keys};
});
const cfg={parts,views,clips},rig={...orig,parts,views:{...orig.views,...views},clips},skin={kind,rig,image:newImg},old={kind,rig:orig,image},pose=(d,id,frame)=>({clip:id,frame,dir:['sw','nw'].includes(d)?'left':['se','ne'].includes(d)?'right':d,diagonal:['se','sw'].includes(d)?'se':['ne','nw'].includes(d)?'ne':undefined});
const armFit={before:0,after:0,keys:0,unreachable:0,maxExcess:0};
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
if(kind==='goblin_king'){
 for(const c of clips)for(const v of ['down','right','up','se','ne','sw','nw']){
  const cardinal=['down','right','up'].includes(v);if(cardinal&&!changed.includes(c.id))continue;
  const updates=new Map(),prior={},priorAngle={};for(let f=0;f<c.frames;f++){
   if(cardinal&&(f===0||f===c.frames-1))continue;
   const state=sampleCreature(rig,pose(v,c.id,f)),m=Object.fromEntries(state.map(x=>[x.bone.id,x]));const weight=cardinal?Math.min(1,f/2,(c.frames-1-f)/2):1;
   for(const side of ['L','R']){const upper=m[side+'Upper'],fore=m[side+'Fore'],hand=m[side+'Hand'],part=parts[fore.bone.part],length=(part.height-part.pivotY)/rig.density-1.0;
    const ax=fore.x-upper.x,ay=fore.y-upper.y,l1=Math.hypot(ax,ay),baseAngle=Math.atan2(ay,ax)-upper.rotation,tx=hand.x-upper.x,ty=hand.y-upper.y,d=Math.hypot(tx,ty),theta=Math.atan2(ty,tx),lo=Math.abs(l1-length)+.001,hi=l1+length-.001,reach=Math.min(hi,Math.max(lo,d));assert(l1>0&&length>0);
    const bend=Math.acos(Math.max(-1,Math.min(1,(reach*reach+l1*l1-length*length)/(2*reach*l1))));const options=[theta+bend,theta-bend].map(t=>{const x=upper.x+l1*Math.cos(t),y=upper.y+l1*Math.sin(t);return {t,x,y,cost:Math.hypot(x-fore.x,y-fore.y)+(prior[side]?4*Math.hypot(x-prior[side][0],y-prior[side][1]):0)};}).sort((a,b)=>a.cost-b.cost);const choice=options[0];prior[side]=[choice.x,choice.y];const target=[upper.x+reach*Math.cos(theta),upper.y+reach*Math.sin(theta)],wantUpper=choice.t-baseAngle,wantFore=Math.atan2(target[1]-choice.y,target[0]-choice.x)-Math.PI/2,du=wrap(wantUpper-upper.rotation)*weight,df=wrap(wantFore-fore.rotation-du)*weight;
    armFit.before=Math.max(armFit.before,Math.hypot(fore.x-Math.sin(fore.rotation)*length-hand.x,fore.y+Math.cos(fore.rotation)*length-hand.y));if(d>hi||d<lo){armFit.unreachable++;armFit.maxExcess=Math.max(armFit.maxExcess,Math.abs(d-reach));}
    for(const [id,delta]of [[side+'Upper',du],[side+'Fore',df]]){const key=c.keys.find(k=>k.view===v&&k.bone===id&&k.frame===f);assert(key,[c.id,v,id,f]);let angle=key.angle+delta*180/Math.PI;if(priorAngle[id]!==undefined){while(angle-priorAngle[id]>180)angle-=360;while(angle-priorAngle[id]<-180)angle+=360;}priorAngle[id]=angle;updates.set(key,angle);armFit.keys++;}
   }
  }
  for(const [k,val]of updates)k.angle=val;
 }
}
const W=270,H=220,X=135,Y=kind==='moon_water_demon'?135:175,S=kind==='moon_water_demon'?2.65:3.45,cv=createCanvas(W,H),ctx=cv.getContext('2d');function render(s,d,id,f){ctx.clearRect(0,0,W,H);paintCreature(ctx,s,pose(d,id,f),X,Y,S);return cv.toBuffer('image/png');}
function sheet(ids,out){const c=createCanvas(8*180,ids.length*184),cc=c.getContext('2d');cc.fillStyle='#223548';cc.fillRect(0,0,c.width,c.height);cc.font='12px sans-serif';cc.fillStyle='#edf8ff';for(const [j,id]of ids.entries())for(const [i,d]of dirs.entries()){const clip=rig.clips.find(x=>x.id===id);paintCreature(cc,skin,pose(d,id,Math.floor((clip.frames-1)/2)),i*180+90,j*184+146,3.0);cc.fillText(id+' '+d,i*180+5,j*184+13);}fs.writeFileSync(path.join(root,out),c.toBuffer('image/png'));}
const selected=['idle',...changed];sheet(selected,'native-preview.png');if(process.env.PREVIEW==='1')process.exit(0);
const takes={},data={},originalPixels={untouched:0,changed:0,targetEndpoints:0,targetEndpointMismatches:0},posture={},weapon={maxHiltDistance:0,maxHammerHandLateral:0,maxHammerHandAxial:0},rootMaxs={root:0,maxUntouchedBootChange:0};
for(const d of dirs){takes[d]={};data[d]={};posture[d]={};for(const c of rig.clips){const f=[],unique=new Set(),bb=[W,H,0,0];let minY=Infinity,maxY=-Infinity,mid;const cardinal=['down','right','up','left'].includes(d),isTarget=changed.includes(c.id);
 for(let n=0;n<c.frames;n++){const q=pose(d,c.id,n),state=sampleCreature(rig,q),m=Object.fromEntries(state.map(p=>[p.bone.id,p])),rr=m.root;rootMaxs.root=Math.max(rootMaxs.root,Math.hypot(rr.x,rr.y));minY=Math.min(minY,(m.head??m.mask??m.skull).y);maxY=Math.max(maxY,(m.head??m.mask??m.skull).y);
  if(kind==='broken_thread_knight')weapon.maxHiltDistance=Math.max(weapon.maxHiltDistance,Math.hypot(m.hilt.x-m.RHand.x,m.hilt.y-m.RHand.y));
  if(kind==='goblin_king'&&(!cardinal||isTarget&&n>0&&n<c.frames-1))for(const side of ['L','R']){const fore=m[side+'Fore'],hand=m[side+'Hand'],part=parts[fore.bone.part],length=(part.height-part.pivotY)/rig.density-1.0;armFit.after=Math.max(armFit.after,Math.hypot(fore.x-Math.sin(fore.rotation)*length-hand.x,fore.y+Math.cos(fore.rotation)*length-hand.y));}
  if(kind==='goblin_king')for(const id of ['LHand','RHand']){const h=m.hammer,l=m[id],x=l.x-h.x,y=l.y-h.y,lateral=Math.abs(Math.cos(h.rotation)*x+Math.sin(h.rotation)*y),axial=-Math.sin(h.rotation)*x+Math.cos(h.rotation)*y;weapon.maxHammerHandLateral=Math.max(weapon.maxHammerHandLateral,lateral);weapon.maxHammerHandAxial=Math.max(weapon.maxHammerHandAxial,Math.abs(axial-(id==='LHand'?-2:2)));}
  if(n===Math.floor((c.frames-1)/2))mid=Object.fromEntries(['head','chest','hammer','hilt','RUpper','LUpper','RFist','LFist','RHand','LHand'].filter(k=>m[k]).map(k=>[k,[m[k].x,m[k].y,m[k].rotation]]));
  const b=render(skin,d,c.id,n),raw=ctx.getImageData(0,0,W,H).data;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(raw[(y*W+x)*4+3]>1){bb[0]=Math.min(bb[0],x);bb[1]=Math.min(bb[1],y);bb[2]=Math.max(bb[2],x+1);bb[3]=Math.max(bb[3],y+1);}f.push(b.toString('base64'));unique.add(sha(b));
  if(cardinal){if(isTarget){const original=Object.fromEntries(sampleCreature(orig,q).map(p=>[p.bone.id,p]));for(const k of ['LBoot','RBoot','LFoot','RFoot'].filter(k=>m[k]&&original[k]))rootMaxs.maxUntouchedBootChange=Math.max(rootMaxs.maxUntouchedBootChange,Math.hypot(m[k].x-original[k].x,m[k].y-original[k].y));if(n===0||n===c.frames-1){originalPixels.targetEndpoints++;if(!render(old,d,c.id,n).equals(b))originalPixels.targetEndpointMismatches++;}}
   else{originalPixels.untouched++;if(!render(old,d,c.id,n).equals(b))originalPixels.changed++;}}
 }
 assert(unique.size>=3,[kind,d,c.id,unique.size]);assert(bb[0]>1&&bb[1]>1&&bb[2]<W-1&&bb[3]<H-1,[kind,d,c.id,bb]);takes[d][c.id]={frames:c.frames,fps:c.fps,unique:unique.size,mid:sha(Buffer.from(f[Math.floor((f.length-1)/2)],'base64')),bbox:bb,headYRange:[minY,maxY]};data[d][c.id]={frames:f,fps:c.fps,count:f.length};if(isTarget)posture[d][c.id]=mid;
 }}
assert.equal(rootMaxs.root,0);assert(rootMaxs.maxUntouchedBootChange<1e-8,JSON.stringify(rootMaxs));assert.equal(originalPixels.changed,0);assert.equal(originalPixels.targetEndpointMismatches,0,JSON.stringify(originalPixels));for(const c of orig.clips){const n=rig.clips.find(v=>v.id===c.id);assert.deepEqual([n.frames,n.fps,n.loop],[c.frames,c.fps,c.loop]);assert.equal(new Set(dirs.map(d=>takes[d][c.id].mid)).size,8,[c.id,dirs.map(d=>takes[d][c.id].mid)]);}
const comp=createCanvas(1100,changed.length*2*170),cc=comp.getContext('2d');cc.fillStyle='#233549';cc.fillRect(0,0,comp.width,comp.height);cc.fillStyle='#f2f6fa';cc.font='13px sans-serif';
for(const [i,id]of changed.entries()){const c=rig.clips.find(z=>z.id===id);for(const [j,t]of [0,.25,.5,.75,1].entries()){const f=Math.round((c.frames-1)*t);for(const [k,s]of [old,skin].entries()){const row=i*2+k;paintCreature(cc,s,pose('right',id,f),110+j*220,142+row*170,3.4);cc.fillText((k?'New':'Old')+' '+id+' '+f,6+j*220,15+row*170);}}}
fs.writeFileSync(path.join(root,'native-comparison.png'),comp.toBuffer('image/png'));fs.writeFileSync(path.join(root,'candidate.json'),JSON.stringify(cfg,null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(data));fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',kind,source:file,sha:a.hash,atlas:sha(fs.readFileSync(path.join(root,'atlas.png'))),rootMaxs,originalPixels,weapon,armFit,takes,posture,changed,scope:'Original all cardinal clips retained except named visual posture curves; actual separate diagonal head/chest source. No gameplay or clock changes.'},null,2)+'\n');fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify([{factory:'actor',target:kind,name:'F.B4 '+title+' · 八向招式辨识',kind:'creature',version,file:'candidate.json',image:'atlas.png'}],null,2)+'\n');console.log(kind,'PASS',Object.values(takes).flatMap(Object.values).reduce((s,v)=>s+v.frames,0),originalPixels,rootMaxs,weapon);
