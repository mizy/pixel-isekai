import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),B03=path.join(root,'../B03'),dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],frames={},results={};
const rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,p=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),sha=b=>createHash('sha256').update(b).digest('hex');
const times=[0,160,280,360,400,440,480,520,560,640,800,960,1120];const first=400,last=560;
const config={down:[8,9],se:[10,7],right:[12,7],ne:[9,6],up:[7,7]};
for(const dir of dirs){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),side=canon==='right';
 const orig=path.join(B03,dir),b=JSON.parse(fs.readFileSync(path.join(orig,'project.json'))),tmp=path.join(root,'.source-'+dir),proj=path.join(root,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(proj))throw Error('project exists '+dir);
 const remove=new Set(['staff','charge','projectile','tail','dummy','impact','embers','smoke']);
 const bones=Object.fromEntries(Object.entries(b.rig.bones).filter(([id])=>!remove.has(id))),parts=[],sourceHashes={};
 for(const v of b.parts.filter(q=>!remove.has(q.id))){
  const file=path.join(orig,v.texture);fs.copyFileSync(file,path.join(tmp,v.id+'.png'));sourceHashes[v.id]=sha(fs.readFileSync(file));parts.push({id:v.id,path:v.id+'.png',pivot:v.pivot,license:'Pixel Isekai same exact B03 Luna body'});
 }
 const shoulder=bones.nearUpper.slice(1),elbow=bones.nearGlove.slice(1),gripLocal=[b.rig.bones.staff[1]-elbow[0],b.rig.bones.staff[2]-elbow[1]],a=[elbow[0]-shoulder[0],elbow[1]-shoulder[1]],L1=Math.hypot(...a),L2=Math.hypot(...gripLocal),a0=deg(Math.atan2(a[1],a[0])),b0=deg(Math.atan2(gripLocal[1],gripLocal[0]));
 const C=config[canon],center=[shoulder[0]+sign*C[0],shoulder[1]+C[1]],scaleBook=.36,scaleLectern=.35;
 // Fix original book on original lectern. Facing right points to the left star, facing left to the right moon.
 const target=[center[0]+(mirror?16:-14)*scaleBook,center[1]-6*scaleBook];
 for(const [id,pivot] of [['lectern',[58.5,30]],['tome',[42,30]]]){const file=path.join(source,id+'.png');fs.copyFileSync(file,path.join(tmp,id+'.png'));bones[id]=['root',...center];parts.push({id,path:id+'.png',pivot,license:'Pixel Isekai existing original tower prop'});}
 const lean=[0,0,1,2,3,3,3,3,3,2,0,-1,0].map(x=>x*sign),nod=[0,1,4,6,8,8,8,8,8,5,-5,-9,0].map(x=>x*sign);
 const dests=times.map(t=>t>=first&&t<=last?target:t===360?[target[0],target[1]-1]:t===280?[target[0]-sign*2,target[1]+3]:t===640?[target[0]+sign*2,target[1]+5]:[shoulder[0]+sign*2,shoulder[1]+12]);
 const u=[],v=[];
 for(let i=0;i<times.length;i++){
  const s=p([bones.chest[1],bones.chest[2],lean[i]],shoulder[0]-bones.chest[1],shoulder[1]-bones.chest[2]),g=dests[i],dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);
  if(R>L1+L2-.02||R<Math.abs(L1-L2)+.02)throw Error('unreachable '+dir+' '+times[i]+' '+JSON.stringify({R,L1,L2,s,g}));
  const t1=Math.atan2(dy,dx)+sign*Math.acos((R*R+L1*L1-L2*L2)/(2*R*L1)),e=[s[0]+L1*Math.cos(t1),s[1]+L1*Math.sin(t1)],t2=Math.atan2(g[1]-e[1],g[0]-e[0]),A=deg(t1)-a0,B=deg(t2)-b0;u.push(A-lean[i]);v.push(B-A);
 }
 function unwrap(a){for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360;}return a}
 const track=a=>times.map((t,i)=>[t,a[i]]);
 const actor={'chest.r':track(lean),'head.r':track(nod),'nearUpper.r':track(unwrap(u)),'nearGlove.r':track(unwrap(v)),'farUpper.r':track([0,0,0,0,0,0,0,0,0,0,-14,-26,0].map(x=>x*sign)),'farGlove.r':track([0,0,0,0,0,0,0,0,0,0,-8,-15,0].map(x=>x*sign))};
 const props={'lectern.scaleX':[[0,scaleLectern]],'lectern.scaleY':[[0,scaleLectern]],'tome.scaleX':[[0,scaleBook]],'tome.scaleY':[[0,scaleBook]]};
 const cancel=Object.fromEntries(Object.entries(actor).map(([k,v])=>[k,[[0,v[0][1]],[160,v[1][1]],[280,v[2][1]],[520,v[0][1]]]]));
 const body=b.rig.layers.filter(id=>!remove.has(id)&&!['nearUpper','nearGlove','head'].includes(id)),station=['lectern','tome'];
 const layers=back?[...station,...body,'nearUpper','nearGlove','head']:[...body,...station,'nearUpper','nearGlove','head'];
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers},clips:{
  read_explain:{duration:1160,loop:false,tracks:{...actor,...props},events:[{name:'point_to_diagram',tick:first},{name:'look_up',tick:800}]},
  read_cancel:{duration:560,loop:false,tracks:{...cancel,...props},events:[{name:'cancel',tick:280}]}
 }};
 const made=await command('new',{project:proj,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project:proj,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(proj,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(proj,q.texture))]))),sdk=review(j,images,createCanvas);
 if(sdk.issues.length)throw Error(JSON.stringify(sdk));let gap=0;for(let t=first;t<=last;t+=5){const pose=sample(j,'read_explain',t),finger=p(pose.bones.nearGlove,...gripLocal);gap=Math.max(gap,hyp(finger,target))}if(gap>1e-4)throw Error(dir+' pointing gap '+gap);
 const cv=createCanvas(...size),ctx=cv.getContext('2d'),receipts={};frames[dir]={};
 for(const [name,clip] of Object.entries(j.clips)){const imgs=[],set=new Set(),initial=sample(j,name,0);let drift=0,minCancelGap=Infinity;for(let t=0;t<clip.duration;t+=40){const pose=sample(j,name,t);for(const f of ['farBoot','nearBoot','lectern','tome'])drift=Math.max(drift,hyp(initial.bones[f],pose.bones[f]));if(name==='read_cancel')minCancelGap=Math.min(minCancelGap,hyp(p(pose.bones.nearGlove,...gripLocal),target));draw(ctx,j,images,pose);const bytes=cv.toBuffer('image/png');set.add(sha(bytes));imgs.push(bytes.toString('base64'));}
  if(drift>1e-5||(name==='read_cancel'&&minCancelGap<1))throw Error(JSON.stringify({dir,name,drift,minCancelGap}));
  frames[dir][name]={frames:imgs,duration:clip.duration,fps:25};receipts[name]={frames:imgs.length,unique:set.size,drift,minCancelGap:name==='read_cancel'?minCancelGap:null};
 }
 results[dir]={sdk:sdk.metrics,sourceHashes,center,target,pointGapPx:gap,clips:receipts};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',source:'B03 exact eight-direction Luna original textures; original tower teaching lectern and open tome',first,last,directions:results},null,2)+'\n');fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));console.log('D04 eight independent read/teach projects',Object.keys(results).length);
