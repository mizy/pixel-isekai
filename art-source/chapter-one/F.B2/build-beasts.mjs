import {creatureSources} from '../../creatures/source.mjs';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';import assert from 'node:assert/strict';
const root=path.dirname(fileURLToPath(import.meta.url)),load=async p=>(await runnerImport(path.resolve(p),{configFile:false})).module,{sampleCreature,paintCreature,creaturePose}=await load('src/animation/skeletal/creature.ts'),registry=creatureSources(),sha=b=>createHash('sha256').update(b).digest('hex'),directions=['down','se','right','ne','up','nw','left','sw'],canonical=['down','right','up','se','ne','sw','nw'],deg=r=>r*180/Math.PI,rad=d=>d*Math.PI/180,clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),wrap=d=>((d+540)%360)-180,rot=(v,a)=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a)],add=(a,b)=>[a[0]+b[0],a[1]+b[1]],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),smooth=x=>x*x*(3-2*x);
const pose=(dir,clip,frame)=>({dir:dir==='se'||dir==='ne'?'right':dir==='sw'||dir==='nw'?'left':dir,...(['se','ne','sw','nw'].includes(dir)?{diagonal:dir==='sw'?'se':dir==='nw'?'ne':dir}:{}),clip,frame});
const render=(skin,dir,clip,f,size=[176,140],scale=3.6)=>{const cv=createCanvas(...size),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=true;paintCreature(ctx,skin,pose(dir,clip,f),size[0]/2,size[1]-26,scale);return cv.toBuffer('image/png')};
function cloneView(orig,slug,back){
 const d=back?'ne':'se',v=orig.views.right.map(b=>({...b})),n=Object.fromEntries(v.map(b=>[b.id,b])),dir=back?-1:1,apply=(id,fields)=>Object.assign(n[id],fields);
 if(slug==='wolf'){
  apply('pelvis',{x:-3.65,y:-dir*1.6,z:back?4:2,part:d+'_pelvis'});apply('shoulder',{x:2.9,y:dir*1.05-.55,z:back?2:5,part:d+'_shoulder'});apply('loin',{x:-.3,y:-.25,part:d+'_loin'});apply('head',{x:3.25,y:-1.8+dir*1.15,z:back?3.4:11,part:d+'_head'});
  apply('ruff',{x:1.85,y:dir*.4,z:back?3:8,part:back?'up_ruff':'down_ruff',angle:dir*11});
  apply('tailBase',{x:-2.4,y:-dir*1.4,angle:dir*25-5,z:back?5:0});apply('tailTip',{x:-4.05,y:.6,angle:-8,z:back?5.1:-1});
  apply('earL',{x:1.25,y:-2.65,z:back?3.2:9,angle:back?5:-18});apply('earR',{x:-.95,y:-2.65,z:back?4.1:12,angle:back?-13:-21});
 }else if(slug==='boar'){
  apply('pelvis',{x:-3.25,y:-dir*1.45,z:back?4:1,part:d+'_pelvis'});apply('shoulder',{x:2.55,y:dir*1.1-.3,z:back?2:5,part:d+'_shoulder'});apply('head',{x:3.25,y:-.5+dir*.75,z:back?3.3:9,part:d+'_head'});
  apply('muzzle',{x:2.9,y:1.65+dir*.8,z:back?3.5:11,part:d+'_muzzle'});apply('tuskL',{x:3.0,y:2.0+dir*.55,z:back?3.2:8,angle:-8});apply('tuskR',{x:2.4,y:3.0+dir*.5,z:back?3.4:12,angle:9});
  apply('spineRear',{x:-1.0,y:-3.5,z:back?6:3,angle:dir*9});apply('spineMid',{x:0,y:-4.7,z:back?5:6,angle:dir*8});apply('spineFront',{x:-.5,y:-3.3,z:back?4:10,angle:dir*8});
 }else{
  apply('pelvis',{part:d+'_waist'});apply('chest',{part:d+'_chest',x:.13});apply('head',{part:d+'_head',x:.25,y:-7.6});
  apply('patch',{part:back?'up_patch':'down_patch',x:-.65,y:-4.9,z:back?4.5:5});apply('earL',{x:-2.25,y:-4.1,z:8,angle:-12});apply('earR',{x:1.4,y:-3.85,z:11,angle:-12});
  apply('LThigh',{x:-1.65,angle:3});apply('RThigh',{x:1.7,angle:-5});apply('LUpper',{x:-2.45,y:-5.3,z:back?5:-5,angle:1});apply('RUpper',{x:2.9,y:-5.3,z:back?3.5:7,angle:9});apply('LFore',{z:back?5.1:-4.9});apply('RFore',{z:back?3.6:7.1});apply('LHand',{z:back?5.2:-3});apply('RHand',{z:back?3.7:9});apply('blade',{z:back?3.65:8,angle:back?34:42});return v;
 }
 // Legs retain the original real upper/lower limb materials and segment length.
 const leg={
 FLU:{x:back?-1.55:1.55,y:slug==='boar'?2.25:1.8,z:back?-4:-6},
 FRU:{x:back?1.4:-1.55,y:slug==='boar'?3.75:3.1,z:7},
 HLU:{x:back?-1.7:1.1,y:slug==='boar'?1.95:1.65,z:-7},
 HRU:{x:back?1.0:-1.7,y:slug==='boar'?3.5:2.75,z:6},
 };
 for(const [id,fields] of Object.entries(leg)){apply(id,fields);apply(id.slice(0,-1)+'L',{z:fields.z+.1})}
 return v;
}
const mirror=v=>v.map(b=>({...b,x:-b.x,angle:-b.angle,flip:!b.flip}));
function forward(view,u={}){const out={};for(const b of view){const par=out[b.parent],q=u[b.id]??{},a=par?.a??0,p=add(par?.p??[0,0],rot([b.x+(q.x??0),b.y+(q.y??0)],a));out[b.id]={p,a:a+rad(b.angle+(q.angle??0)),b}}return out}
const put=(u,id,q)=>u[id]={...(u[id]??{}),...q};
function lerpKeys(points,t){for(let i=1;i<points.length;i++)if(t<=points[i][0]){const [a,x]=points[i-1],[b,y]=points[i];return x+(y-x)*smooth(clamp((t-a)/(b-a),0,1))}return points.at(-1)[1]}
function alphaTip(img,part,flip,density,type='foot'){
 const cv=createCanvas(part.width,part.height),ctx=cv.getContext('2d');ctx.drawImage(img,part.x,part.y,part.width,part.height,0,0,part.width,part.height);const rgba=ctx.getImageData(0,0,part.width,part.height).data;const pts=[];
 for(let y=0;y<part.height;y++)for(let x=0;x<part.width;x++)if(rgba[(y*part.width+x)*4+3]>100)pts.push([x+.5,y+.5]);
 assert(pts.length>10,'empty part');let subset;
 if(type==='noseRight'){const x=Math.max(...pts.map(p=>p[0]));subset=pts.filter(p=>p[0]>=x-2)}
 else {const y=Math.max(...pts.map(p=>p[1]));subset=pts.filter(p=>p[1]>=y-1.5)}
 const avg=k=>subset.reduce((s,p)=>s+p[k],0)/subset.length;
 return [(avg(0)-part.pivotX)*(flip?-1:1)/density,(avg(1)-part.pivotY)/density];
}
function targetAt(node,v){return add(node.p,rot(v,node.a))}
function ik(view,u,upper,lower,tip,target,rest,last){
 const f=forward(view,u),a=f[upper],b=f[lower],parent=f[a.b.parent],A=[b.b.x,b.b.y],B=tip,L1=Math.hypot(...A),L2=Math.hypot(...B),dx=target[0]-a.p[0],dy=target[1]-a.p[1],D=Math.hypot(dx,dy);
 if(D>L1+L2+1e-5||D<Math.abs(L1-L2)-1e-5)throw Error(`unreachable ${upper} ${D.toFixed(5)} outside ${L1},${L2}`);
 const ang=Math.atan2(dy,dx),bend=Math.acos(clamp((L1*L1+D*D-L2*L2)/(2*L1*D),-1,1)),choices=[];
 for(const sign of [-1,1]){
  const seg=ang+sign*bend,elbow=add(a.p,[L1*Math.cos(seg),L1*Math.sin(seg)]),U=seg-Math.atan2(A[1],A[0]),V=Math.atan2(target[1]-elbow[1],target[0]-elbow[0])-Math.atan2(B[1],B[0]);
  const ua=wrap(deg(U-(parent?.a??0))-a.b.angle),la=wrap(deg(V-U)-b.b.angle);
  const cost=(last?Math.abs(wrap(ua-last[0]))+Math.abs(wrap(la-last[1])):0)+.24*(Math.abs(ua)+Math.abs(la));choices.push({ua,la,cost});
 }
 choices.sort((a,b)=>a.cost-b.cost);const q=choices[0];put(u,upper,{angle:q.ua});put(u,lower,{angle:q.la});return [q.ua,q.la];
}
const targets={
 wolf:{id:'forest_wolf',clips:['sniff','crouch_watch'],reuse:['idle','landing_slide']},
 boar:{id:'bristle_boar',clips:['root_ground','hoof_scrape'],reuse:['idle','crash_stop']},
 goblin:{id:'goblin',clips:['look_around'],reuse:['idle','alert_peek']}
};
for(const slug of process.argv.slice(2).filter(x=>!x.startsWith('--')).length?process.argv.slice(2).filter(x=>!x.startsWith('--')):Object.keys(targets)){
 const spec=targets[slug],dir=path.join(root,slug),orig=registry[spec.id].rig,partJSON=JSON.parse(fs.readFileSync(path.join(dir,'parts.json'))),originalFile='art-source/creatures/'+registry[spec.id].file,originalImage=await loadImage(originalFile),image=await loadImage(path.join(dir,'extended-rig.png')),se=cloneView(orig,slug,false),ne=cloneView(orig,slug,true),views={se,ne,sw:mirror(se),nw:mirror(ne)},allViews={...orig.views,...views},baseRig={...orig,parts:partJSON,views:allViews},baseSkin={kind:spec.id,rig:baseRig,image},oldSkin={kind:spec.id,rig:orig,image:originalImage};
 const montage=createCanvas(4*176,2*140),mc=montage.getContext('2d');mc.fillStyle='#30433e';mc.fillRect(0,0,montage.width,montage.height);mc.font='13px sans-serif';mc.fillStyle='#e0ebd9';
 for(const [i,d] of directions.entries()){const b=await loadImage(render(baseSkin,d,'idle',0));mc.drawImage(b,i%4*176,Math.floor(i/4)*140);mc.fillText(d,i%4*176+8,Math.floor(i/4)*140+16)}
 fs.writeFileSync(path.join(dir,'native-idle.png'),montage.toBuffer('image/png'));if(process.argv.includes('--base-only'))continue;
 const legs=slug==='goblin'?[['LThigh','LBoot'],['RThigh','RBoot']]:[['FLU','FLL'],['FRU','FRL'],['HLU','HLL'],['HRU','HRL']],clips=[],contract={};
 for(const name of spec.clips){const frames=name==='crouch_watch'?60:48,fps=30,keys=[],expected={};
  for(const viewName of canonical){const view=allViews[viewName],base=forward(view),lookup=Object.fromEntries(view.map(b=>[b.id,b])),st=Object.fromEntries(legs.map(([a,b])=>{const def=lookup[b],tip=alphaTip(image,partJSON[def.part],def.flip,orig.density);return [a,{b,tip,target:targetAt(base[b],tip)}]})),last={};
   const sign=['sw','nw'].includes(viewName)?-1:1,isSide=!['down','up'].includes(viewName),front=['down','se','sw'].includes(viewName),rear=['up','ne','nw'].includes(viewName);
   const noseId=slug==='wolf'?'head':slug==='boar'?(lookup.muzzle.part?'muzzle':'head'):null,noseTip=noseId?alphaTip(image,partJSON[lookup[noseId].part],lookup[noseId].flip,orig.density,isSide&&!rear?'noseRight':'foot'):null,
    nose0=noseId?targetAt(base[noseId],noseTip):null,
    visibleMuzzle=slug==='boar'&&!!lookup.muzzle?.part,
    muzzleBottom=visibleMuzzle?alphaTip(image,partJSON[lookup.muzzle.part],lookup.muzzle.flip,orig.density,'foot'):null,
    projectedGround=visibleMuzzle?(viewName==='down'?Math.max(st.FLU.target[1],st.FRU.target[1])+1.5:rear?Math.min(st.FLU.target[1],st.FRU.target[1])+.3:Math.max(st.FLU.target[1],st.FRU.target[1])):null;
    expected[viewName]={samples:[],support:st,noseId,noseTip,nose0,visibleMuzzle,muzzleBottom,projectedGround};
   for(let fi=0;fi<frames;fi++){
    const t=fi/(frames-1),u={},dip=lerpKeys([[0,0],[.16,0],[.4,1],[.72,1],[.92,0],[1,0]],t),breath=Math.sin(t*Math.PI*8)*dip;
    if(name==='sniff'){
     put(u,'body',{y:.9*dip});put(u,'head',{y:1.5*dip+.16*breath,angle:sign*(isSide?18*timeEase(dip):2*breath)});
     put(u,'earL',{angle:sign*(-9*dip+3*breath)});put(u,'earR',{angle:sign*(8*dip-3*breath)});put(u,'tailBase',{angle:sign*5*breath});put(u,'tailTip',{angle:sign*9*breath});
    }else if(name==='crouch_watch'){
     put(u,'body',{y:2.0*dip});put(u,'head',{y:.5*dip,angle:sign*(isSide?11*dip:0)});put(u,'earL',{angle:sign*(-12*dip+2*breath)});put(u,'earR',{angle:sign*(10*dip-2*breath)});put(u,'tailBase',{angle:sign*9*dip});put(u,'tailTip',{angle:sign*6*dip});
    }else if(name==='root_ground'){
     const sideProfile=viewName==='right',downView=viewName==='down';
     put(u,'body',{y:(downView?.65:sideProfile?2.1:rear?1.9:1.0)*dip});put(u,'head',{y:(downView?1.08:sideProfile?3.05:rear?3:1.78)*dip+.12*breath,angle:sign*(isSide?(sideProfile?43:rear?38:21)*dip:0)});put(u,'spineFront',{angle:sign*4*breath});put(u,'spineMid',{angle:sign*2*breath});
    }else if(name==='hoof_scrape'){
     put(u,'body',{y:.55*dip});put(u,'head',{y:.5*dip,angle:sign*(isSide?6*dip:0)});put(u,'spineFront',{angle:sign*3*breath});put(u,'spineMid',{angle:sign*2*breath});
    }else if(name==='look_around'){
     const turn=lerpKeys([[0,0],[.15,-1],[.34,-1],[.52,.9],[.72,.9],[.9,0],[1,0]],t);
     put(u,'head',{x:sign*.7*turn,angle:sign*9*turn,y:-.18*Math.abs(turn)});put(u,'earL',{angle:sign*8*turn});put(u,'earR',{angle:sign*5*turn});put(u,'chest',{angle:sign*2.3*turn});put(u,'LUpper',{angle:sign*3*turn});
    }
    const goals={};for(const [a,b] of legs){const s=st[a],goal=s.target.slice();if(name==='hoof_scrape'&&a==='FRU'){
      const phase=t<=.15||t>=.86?0:clamp((t-.15)/.71,0,1);
      const lift=phase>0&&phase<.52?Math.sin(phase/.52*Math.PI)*1.55:0;
      let dx=phase===0?0:phase<.52?lerpKeys([[0,0],[.5,1.65],[1,1.05]],phase/.52):lerpKeys([[0,1.05],[.5,-1.5],[1,0]],(phase-.52)/.48);
      // A ground sweep is lateral when the front/back projection is square.
      goal[0]+=dx*sign*(isSide?1:.78);goal[1]-=lift;
      const f=forward(view,u),a0=f[a],b0=f[b],L1=Math.hypot(b0.b.x,b0.b.y),L2=Math.hypot(...s.tip),dy=goal[1]-a0.p[1],maxDx=Math.sqrt(Math.max(0,(L1+L2-1e-6)**2-dy**2));goal[0]=clamp(goal[0],a0.p[0]-maxDx,a0.p[0]+maxDx);
    }
    goals[a]=goal;
    if(slug==='goblin'||fi===0||fi===frames-1){put(u,a,{angle:0});put(u,b,{angle:0});last[a]=[0,0];}
    else {try{last[a]=ik(view,u,a,b,s.tip,goal,base,last[a])}catch(e){throw Error(slug+' '+name+' '+viewName+' frame '+fi+' '+e.message)}}
    }
    // The original sprite anchor remains unmoved. Keep every key local to
    // its actual view (no accidental shared transform plus mirrored layer).
    for(const [bone,q] of Object.entries(u))keys.push({bone,view:viewName,frame:fi,x:q.x??0,y:q.y??0,angle:q.angle??0});
    expected[viewName].samples.push({goals,dip});
   }
  }
  clips.push({id:name,frames,fps,loop:false,keys});contract[name]=expected;
 }
 const rig={...baseRig,clips:[...orig.clips,...clips]},skin={kind:spec.id,rig,image},config={parts:partJSON,density:orig.density,views,clips},notes={},data={},origHashes=Object.fromEntries(orig.clips.map(c=>[c.id,sha(JSON.stringify(c))]));let anchors=0,cardinalChanges=0;
 for(const d of directions){notes[d]={};data[d]={};for(const name of [...spec.reuse,...spec.clips]){const c=rig.clips.find(c=>c.id===name),frames=[],unique=new Set();let support=0,scrape=0,lift=0,noseDrop=0,rootDrift=0,footMove=0,contactGap=Infinity,contactSamples=0;
  for(let f=0;f<c.frames;f++){
   const po=pose(d,name,f),parts=sampleCreature(rig,po),r=parts.find(n=>n.bone.id==='root');rootDrift=Math.max(rootDrift,Math.hypot(r.x,r.y));if(spec.clips.includes(name)){
    const vn=d==='left'?'right':d,e=contract[name][vn],mirrorSign=d==='left'?-1:1,s=e.samples[f];
    for(const [upper,{b,tip,target}] of Object.entries(e.support)){const n=parts.find(n=>n.bone.id===b),v=targetAt({p:[n.x,n.y],a:n.rotation},[tip[0]*mirrorSign,tip[1]]),g=[s.goals[upper][0]*mirrorSign,s.goals[upper][1]],gap=dist(v,g);if(name==='hoof_scrape'&&upper==='FRU'){scrape=Math.max(scrape,Math.abs(v[0]-target[0]*mirrorSign));lift=Math.max(lift,target[1]-v[1]);footMove=Math.max(footMove,gap)}else support=Math.max(support,gap)}
    if(e.noseId){const n=parts.find(n=>n.bone.id===e.noseId),v=targetAt({p:[n.x,n.y],a:n.rotation},[e.noseTip[0]*mirrorSign,e.noseTip[1]]);noseDrop=Math.max(noseDrop,v[1]-e.nose0[1])}
    if(name==='root_ground'&&e.visibleMuzzle&&s.dip>.95){const n=parts.find(n=>n.bone.id==='muzzle'),v=targetAt({p:[n.x,n.y],a:n.rotation},[e.muzzleBottom[0]*mirrorSign,e.muzzleBottom[1]]);contactGap=Math.min(contactGap,Math.abs(v[1]-e.projectedGround));contactSamples++;}
   }
   const b=render(skin,d,name,f);frames.push(b.toString('base64'));unique.add(sha(b));
  }
  if(spec.clips.includes(name)){assert.equal(frames[0],frames.at(-1),slug+' '+d+' '+name+' loop endpoints');assert(support<1e-4,JSON.stringify({slug,d,name,support}));assert.equal(rootDrift,0);assert(unique.size>20);if(name==='sniff'||name==='root_ground')assert(noseDrop>1.5,JSON.stringify({slug,d,name,noseDrop}));if(name==='root_ground'&&contactSamples)assert(contactGap<.95,JSON.stringify({slug,d,name,contactGap}));if(name==='hoof_scrape'){assert(scrape>.35&&lift>.45&&footMove<1e-4,JSON.stringify({slug,d,name,scrape,lift,footMove}));}anchors=Math.max(anchors,support);}
  data[d][name]={frames,fps:c.fps,count:c.frames};notes[d][name]={count:c.frames,unique:unique.size,fps:c.fps,rootDrift,support,footMove,scrape,lift,noseDrop,visibleMuzzleContactGap:Number.isFinite(contactGap)?contactGap:null,contactSamples,start:sha(Buffer.from(frames[0],'base64')),middle:sha(Buffer.from(frames[Math.floor(frames.length/2)],'base64'))};
 }
 if(['down','right','up','left'].includes(d))for(const c of orig.clips)for(const f of [0,Math.floor(c.frames/2),c.frames-1])if(!render(skin,d,c.id,f).equals(render(oldSkin,d,c.id,f)))cardinalChanges++;
 }
 assert.equal(cardinalChanges,0);for(const name of spec.clips)assert.equal(new Set(directions.map(d=>notes[d][name].middle)).size,8,name);
 assert.deepEqual(Object.fromEntries(rig.clips.filter(c=>!spec.clips.includes(c.id)).map(c=>[c.id,sha(JSON.stringify(c))])),origHashes);
 const neutral={kind:spec.id,x:0,y:0,targetX:10,targetY:0,dir:'right',castT:0,attackT:0,hurtT:0,moving:false,animT:0},priority={idle:creaturePose(rig,neutral,.5).clip,attack:creaturePose(rig,{...neutral,attackT:.1},.5).clip,hurt:creaturePose(rig,{...neutral,hurtT:.1},.5).clip};assert.equal(priority.idle,'idle');assert.equal(priority.attack,'attack');
 fs.writeFileSync(path.join(dir,'candidate.json'),JSON.stringify(config,null,2)+'\n');fs.writeFileSync(path.join(dir,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',id:spec.id,source:originalFile,origHashes,cardinalChanges,anchors,priority,takes:notes,scope:'Independent role visual clips, original native rig/part preservation; not automatic AI or actual gameplay wiring.'},null,2)+'\n');fs.writeFileSync(path.join(dir,'.frames.json'),JSON.stringify(data));console.log(slug,spec.clips,anchors,cardinalChanges,priority);
}
function timeEase(d){return d}
