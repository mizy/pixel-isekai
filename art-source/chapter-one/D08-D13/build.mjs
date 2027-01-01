import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;globalThis.document={createElement:()=>createCanvas(1,1)};
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],base=[192,192],offset=[144,98],results={},frames={};
const rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),sha=b=>createHash('sha256').update(b).digest('hex');
const pick=560,sortStart=1000,sortEnd=1120,rootY={down:193,se:193,right:191,ne:187,up:186};
const config={
 vera:{cell:10,dip:14,centerX:{down:12,se:9,right:9,ne:9,up:9},sort:true},
 nico:{cell:14,dip:14,centerX:{down:12,se:9,right:5,ne:8,up:9},sort:false}
};
const keyTimes=[0,160,280,400,480,520,560,600,680,760,840,920,1000,1040,1080,1120,1200,1320,1440];
const times=[...new Set([...keyTimes,...Array.from({length:73},(_,i)=>i*20),...Array.from({length:25},(_,i)=>480+i*10),...Array.from({length:13},(_,i)=>1000+i*10)])].sort((a,b)=>a-b);
const interp=(values,t)=>{const k=keyTimes.findIndex(x=>x>=t);if(k===0||keyTimes[k]===t)return values[k];const f=(t-keyTimes[k-1])/(keyTimes[k]-keyTimes[k-1]);return values[k-1]*(1-f)+values[k]*f};
const track=(a)=>times.map((t,i)=>[t,a[i]]);
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360;}return a};
function solve(s,g,A,B,elbowSign,label){
 const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);
 if(R>L1+L2+1e-6||R<Math.abs(L1-L2)-1e-6)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));
 const cos=Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)));
 const t1=Math.atan2(dy,dx)+elbowSign*Math.acos(cos),e=[s[0]+L1*Math.cos(t1),s[1]+L1*Math.sin(t1)],t2=Math.atan2(g[1]-e[1],g[0]-e[0]);
 return [deg(t1)-a0,deg(t2)-b0];
}
for(const [actor,C] of Object.entries(config)){
 results[actor]={};frames[actor]={};
 const atlasPath='public/assets/actors/residents/'+C.cell+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,C.cell);
 for(const dir of dirs){
  const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
  const tmp=path.join(root,'.source-'+actor+'-'+dir),proj=path.join(root,actor,dir);fs.mkdirSync(tmp,{recursive:true});fs.mkdirSync(path.dirname(proj),{recursive:true});if(fs.existsSync(proj))throw Error('project exists '+actor+' '+dir);
  const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
  let view=side?skin.side:back?skin.back:skin.front,headSheet=atlas;
  if(diagonal){
   const id=actor+'-'+canon;headSheet=await loadImage(path.join(source,id+'.png'));
   const mv=(q,dx,dy)=>({...q,u:q.u+dx,v:q.v+dy});
   view={...view,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},torso:mv(view.torso,1,0),coat:mv(view.coat,1,0),near:{upper:mv(view.near.upper,-3,1),glove:mv(view.near.glove,-3,1),thigh:mv(view.near.thigh,-2,0),boot:mv(view.near.boot,-1,0)},far:{upper:mv(view.far.upper,3,-1),glove:mv(view.far.glove,3,-1),thigh:mv(view.far.thigh,2,0),boot:mv(view.far.boot,1,0)}};
  }
  const pos=(u,v)=>[offset[0]+(mirror?96-u:u),offset[1]+v];
  function add(id,parent,q,at=null,texture=atlas){
   const c=createCanvas(q.width+2,q.height+2),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}
   ctx.drawImage(texture,q.x,q.y,q.width,q.height,1,1,q.width,q.height);
   const [u,v]=at??[q.u,q.v];bones[id]=[parent,...pos(u,v)];fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));
   parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original resident/approved angle'});
  }
  function palm(q){const c=createCanvas(q.width,q.height),ctx=c.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const a=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,n=0;for(let j=5;j<q.height;j++)for(let i=0;i<q.width;i++){const k=(j*q.width+i)*4,R=a[k],G=a[k+1],B=a[k+2];if(a[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=i;y+=j;n++;}}if(!n)throw Error('missing visible palm');return [sign*(x/n-q.pivotX),y/n-q.pivotY]}
  const grip={near:palm(view.near.glove),far:palm(view.far.glove)},legs={};
  for(const k of ['far','near']){
   const q=view[k],spread=side?(k==='far'?-3:3):0,t=q.thigh,boot=q.boot,split=10;
   add(k+'Thigh','hip',t,[t.u+spread,t.v]);
   add(k+'Shin',k+'Thigh',{...boot,height:split},[boot.u+spread,boot.v]);
   add(k+'Foot','root',{...boot,y:boot.y+split,height:boot.height-split,pivotY:0},[boot.u+spread,boot.v+split-boot.pivotY]);
   legs[k]={hip:bones[k+'Thigh'].slice(1),knee:bones[k+'Shin'].slice(1),ankle:bones[k+'Foot'].slice(1)};
  }
  for(const k of ['far','near']){add(k+'Upper','chest',view[k].upper);add(k+'Glove',k+'Upper',view[k].glove)}
  add('coat','hip',view.coat);add('torso','chest',view.torso);add('scarf','chest',view.scarf);add('head','chest',view.head,null,headSheet);
  const grassRoot=[192+sign*C.centerX[canon],rootY[canon]],grassPivot=meta['moonlight-grass'].pivot,gripOffset=[0,-10],target=[grassRoot[0],grassRoot[1]+gripOffset[1]];
  const plant=path.join(source,'moonlight-grass.png');
  fs.copyFileSync(path.join(source,'root-bed.png'),path.join(tmp,'rootBed.png'));bones.rootBed=['root',...grassRoot];parts.push({id:'rootBed',path:'rootBed.png',pivot:meta['root-bed'].pivot,license:'Pixel Isekai retained plant root cutout'});
  for(const [id,parent,anchor,pivot] of [['groundHerb','root',grassRoot,grassPivot],['heldHerb','nearGlove',[bones.nearGlove[1]+grip.near[0],bones.nearGlove[2]+grip.near[1]],[grassPivot[0],grassPivot[1]+gripOffset[1]]]]){
   fs.copyFileSync(plant,path.join(tmp,id+'.png'));bones[id]=[parent,...anchor];parts.push({id,path:id+'.png',pivot,license:'Pixel Isekai shared new moonlight grass texture'})
  }
  const su=bone=>bones[bone].slice(1),arms={};for(const k of ['near','far']){const sh=su(k+'Upper'),el=su(k+'Glove');arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:grip[k]}}
  const footBones=['farFoot','nearFoot'];
  function make(kind){
   const dur=kind==='gather'?1480:kind==='empty'?1120:760;
   const ticks=times.filter(t=>t<dur),curves={};
   const val=(arr,t)=>interp(arr,t);
   const dipKeys=kind==='gather'?[0,2,8,C.dip,C.dip,C.dip,C.dip,C.dip,C.dip-1,9,4,0,0,0,0,0,0,0,0]:kind==='empty'?[0,2,8,C.dip,C.dip,C.dip,C.dip,C.dip,8,4,0,0,0,0,0,0,0,0,0]:[0,2,8,10,8,6,4,2,0,0,0,0,0,0,0,0,0,0,0];
   const leanKeys=kind==='cancel'?[0,0,5,7,5,3,2,0,0,0,0,0,0,0,0,0,0,0,0]:[0,1,5,8,10,10,10,10,8,6,2,0,0,0,0,0,0,0,0];
   const dips=ticks.map(t=>val(dipKeys,t)),leans=ticks.map(t=>sign*val(leanKeys,t)),headAngles=ticks.map(t=>sign*(kind==='gather'&&t>=920? (t<1200?-2:0):val(leanKeys,t)*.5));
   const assign=(k,a)=>curves[k]=ticks.map((t,i)=>[t,a[i]]);
   assign('hip.y',dips);assign('chest.r',leans);assign('head.r',headAngles);assign('coat.scaleY',dips.map(z=>1-z*.037));
   for(const k of ['far','near']){
    const q=legs[k],A=[q.knee[0]-q.hip[0],q.knee[1]-q.hip[1]],B=[q.ankle[0]-q.knee[0],q.ankle[1]-q.knee[1]],u=[],v=[];
    for(let i=0;i<ticks.length;i++){const pos=[q.hip[0],q.hip[1]+dips[i]],bend=side?sign:k==='near'?sign:-sign,[a,b]=solve(pos,q.ankle,A,B,bend,actor+' '+dir+' '+kind+' leg '+ticks[i]);u.push(a);v.push(b-a);}
    assign(k+'Thigh.r',unwrap(u));assign(k+'Shin.r',unwrap(v));
   }
   const nU=[],nG=[],fU=[],fG=[];
   const nearKeys=[[0,11],[1,11],[3,10],[4,10],[0,0],[0,0],[0,0],[0,0],[2,7],[3,8],[3,6],[0,0],[0,0],[0,0],[0,0],[0,0],[2,7],[2,10],[2,10]];
   const gripHold=[192+sign*3,163];
   for(let i=0;i<ticks.length;i++){
    const t=ticks[i],chest=[192,166+dips[i],leans[i]],sn=point(chest,arms.near.sh[0]-192,arms.near.sh[1]-166),sf=point(chest,arms.far.sh[0]-192,arms.far.sh[1]-166);
    let hand=[sn[0]+sign*2,sn[1]+10],far=[sf[0]-sign*2,sf[1]+10];
    if(kind==='gather'||kind==='empty'){
     if(t>=480&&t<=600)hand=kind==='gather'?target:[target[0]-sign*2,target[1]-1];
     else if(t>600&&t<920){
      const z=(t-600)/320,at600=point([192,166+val(dipKeys,600),sign*val(leanKeys,600)],arms.near.sh[0]-192,arms.near.sh[1]-166),initial=kind==='gather'?target:[target[0]-sign*2,target[1]-1],end=kind==='gather'?[gripHold[0]-arms.near.sh[0],gripHold[1]-arms.near.sh[1]]:[sign*2,10];hand=[sn[0]+(initial[0]-at600[0])*(1-z)+end[0]*z,sn[1]+(initial[1]-at600[1])*(1-z)+end[1]*z];
     }else if(kind==='gather'&&t>=920)hand=gripHold;
     else if(t>=280&&t<480){
      const z=(t-280)/200;hand=[sn[0]+sign*2+(target[0]-sn[0]-sign*2)*z,sn[1]+10+(target[1]-sn[1]-10)*z];
     }
     if(kind==='gather'&&C.sort&&t>=sortStart&&t<=sortEnd)far=[gripHold[0]-sign*2,gripHold[1]+1];
     else if(kind==='gather'&&C.sort&&t>920&&t<sortStart){const z=(t-920)/(sortStart-920);far=[far[0]*(1-z)+(gripHold[0]-sign*2)*z,far[1]*(1-z)+(gripHold[1]+1)*z]}
     else if(kind==='gather'&&C.sort&&t>sortEnd&&t<1320){const z=(t-sortEnd)/(1320-sortEnd);far=[(gripHold[0]-sign*2)*(1-z)+far[0]*z,(gripHold[1]+1)*(1-z)+far[1]*z]}
    }else if(t>=280&&t<=480){hand=[sn[0]+sign*3,sn[1]+8];}
    const [a,b]=solve(sn,hand,arms.near.A,arms.near.B,sign,actor+' '+dir+' '+kind+' near '+t),[c,d]=solve(sf,far,arms.far.A,arms.far.B,-sign,actor+' '+dir+' '+kind+' far '+t);
    nU.push(a-leans[i]);nG.push(b-a);fU.push(c-leans[i]);fG.push(d-c);
   }
   assign('nearUpper.r',unwrap(nU));assign('nearGlove.r',unwrap(nG));assign('farUpper.r',unwrap(fU));assign('farGlove.r',unwrap(fG));
   const events=kind==='gather'?[{name:'herb_contact',tick:pick},{name:'herb_transfer',tick:pick},...(C.sort?[{name:'sort_herb',tick:sortStart}]:[])]:kind==='empty'?[{name:'empty_bed',tick:pick}]:[{name:'cancel',tick:400}];
   curves['groundHerb.alpha']=kind==='gather'?[[0,1,'step'],[pick,0,'step']]:[[0,kind==='empty'?0:1]];
   curves['heldHerb.alpha']=kind==='gather'?[[0,0,'step'],[pick,1,'step']]:[[0,0]];
   return {duration:dur,loop:false,tracks:curves,events}
  }
  const legsLayers=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot'],far=['farUpper','farGlove'],near=['nearUpper','nearGlove'],body=['coat','torso','scarf'],station=['rootBed','groundHerb'];
  const layers=back?[...station,...legsLayers,...far,...body,...near,'heldHerb','head']:[...legsLayers,...far,...body,...station,...near,'heldHerb','head'];
  const input={template:'custom',fps:25,parts,rig:{size,bones,layers},clips:{gather:make('gather'),empty_bed:make('empty'),gather_cancel:make('cancel')}};
  const created=await command('new',{project:proj,root:tmp,input});if(!created.ok)throw Error(JSON.stringify(created));const bound=await command('bind',{project:proj,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
  const j=JSON.parse(fs.readFileSync(path.join(proj,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(proj,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
  const vis=(p,id)=>p.layers.some(l=>l.id===id&&l.color[3]>.001);
  let gap=0,sortGap=0;for(let t=480;t<=600;t+=5){const p=sample(j,'gather',t);gap=Math.max(gap,distance(point(p.bones.nearGlove,...grip.near),target));}
  if(C.sort)for(let t=sortStart;t<=sortEnd;t+=5){const p=sample(j,'gather',t);sortGap=Math.max(sortGap,distance(point(p.bones.farGlove,...grip.far),[192+sign*1,164]));}
  if(gap>.5||sortGap>.5)throw Error('contact proof '+actor+' '+dir+' '+gap+' '+sortGap);
  const cv=createCanvas(...size),ctx=cv.getContext('2d'),clips={};frames[actor][dir]={};
  for(const [name,clip] of Object.entries(j.clips)){
   const imgs=[],unique=new Set(),start=sample(j,name,0);let fixed=0,footError=0,heldError=0,invalid=0;
   for(let t=0;t<clip.duration;t+=40){const p=sample(j,name,t);for(const q of [...footBones,'groundHerb','rootBed'])fixed=Math.max(fixed,distance(start.bones[q],p.bones[q]));
    for(const k of ['far','near']){const q=legs[k],B=[q.ankle[0]-q.knee[0],q.ankle[1]-q.knee[1]];footError=Math.max(footError,distance(point(p.bones[k+'Shin'],...B),p.bones[k+'Foot']));}
    const hold=vis(p,'heldHerb'),ground=vis(p,'groundHerb');if((name!=='gather'||t<pick)&&hold)invalid++;if(name==='gather'&&t>=pick&&(!hold||ground))invalid++;if(name==='empty_bed'&&ground)invalid++;if(name==='gather_cancel'&&!ground)invalid++;if(!vis(p,'rootBed'))invalid++;
    if(hold)heldError=Math.max(heldError,distance(point(p.bones.nearGlove,...grip.near),p.bones.heldHerb));
    draw(ctx,j,images,p);const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'));
   }
   if(fixed>1e-5||footError>.6||heldError>1e-5||invalid)throw Error(JSON.stringify({actor,dir,name,fixed,footError,heldError,invalid}));
   frames[actor][dir][name]={frames:imgs,duration:clip.duration,fps:25};clips[name]={frames:imgs.length,unique:unique.size,fixed,footError,heldError,invalid};
  }
  results[actor][dir]={sdk:sdk.metrics,source:atlasPath,grip,grassRoot,target,gap,sortGap,clips};fs.rmSync(tmp,{recursive:true});
 }
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',pick,sortStart,sortEnd,actors:results},null,2)+'\n');
for(const [actor,data] of Object.entries(frames))fs.writeFileSync(path.join(root,actor,'.frames.json'),JSON.stringify(data));
console.log('D08/D13',Object.values(results).reduce((n,x)=>n+Object.keys(x).length,0),'editable direction projects');
