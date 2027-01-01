import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createCanvas, loadImage} from '@napi-rs/canvas';
import {runnerImport} from 'vite';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
const atlasPath='public/assets/actors/residents/2-parts.png',atlas=await loadImage(atlasPath),{bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindResidentSkin(atlas,2),dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],base=[192,192],offset=[144,98],frames={},results={};
const r=a=>a*Math.PI/180,d=a=>a*180/Math.PI,p=(b,x,y)=>[b[0]+x*Math.cos(r(b[2]))-y*Math.sin(r(b[2])),b[1]+x*Math.sin(r(b[2]))+y*Math.cos(r(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const keyTimes=[0,160,240,320,440,520,600,680,760,840,960,1120,1280];
const times=[...new Set([...keyTimes,...Array.from({length:25},(_,i)=>520+i*10)])].sort((a,b)=>a-b);
const inter=a=>times.map(t=>{const k=keyTimes.findIndex(x=>x>=t);if(k===0||keyTimes[k]===t)return a[k];const f=(t-keyTimes[k-1])/(keyTimes[k]-keyTimes[k-1]);return a[k-1]*(1-f)+a[k]*f;});
const first=240,pageStart=520,pageEnd=760,clear=840;
const pageScale=inter([.55,.55,.55,.55,.55,.55,.36,.22,.55,.55,.55,.55,.55]);
const pageAngle=inter([0,0,0,0,0,10,-30,-100,-155,-155,-155,-155,-155]);
const cfg={down:{offset:[5,11],lift:0,rest:[2,14]},se:{offset:[6,8],lift:1,rest:[2,13]},right:{offset:[6,8],lift:1,rest:[2,13]},ne:{offset:[5,8],lift:-1,rest:[3,11]},up:{offset:[3,8],lift:-2,rest:[2,10]}};
for(const dir of dirs){
 const mirror=['left','nw','sw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',nw:'ne',sw:'se'})[dir]??dir,C=cfg[canon];
 const back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 const tmp=path.join(root,'.source-'+dir),proj=path.join(root,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(proj))throw Error('project exists '+dir);
 const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
 const addFile=(id,parent,file,anchor,pivot)=>{fs.copyFileSync(file,path.join(tmp,id+'.png'));bones[id]=[parent,...anchor];parts.push({id,path:id+'.png',pivot,license:'Pixel Isekai original profession candidate'})};
 function add(id,parent,part,at=null,texture=atlas){
  const c=createCanvas(part.width+2,part.height+2),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(part.width+2,0);ctx.scale(-1,1);}
  ctx.drawImage(texture,part.x,part.y,part.width,part.height,1,1,part.width,part.height);
  const [u,v]=at??[part.u,part.v],anchor=[offset[0]+(mirror?96-u:u),offset[1]+v];
  bones[id]=[parent,...anchor];fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));
  parts.push({id,path:id+'.png',pivot:[1+(mirror?part.width-part.pivotX:part.pivotX),1+part.pivotY],license:'Pixel Isekai original resident parts'});
 }
 let gripLocal,bodyLayers,nearLayer,headLayer,feet;
 if(canon==='down'){
  // Use original frozen front art split from the approved HD original, never paint over it.
  const m=meta.frozenFrontParts;
  for(const [id,parent,resource] of [['leftLeg','root','leg'],['rightLeg','root','boot'],['torso','chest','body'],['coat','hip','skirt'],['nearUpper','chest','right-upper'],['nearGlove','nearUpper','right-glove'],['farUpper','chest','left-upper'],['farGlove','farUpper','left-glove'],['head','chest','head']]){
   const q=m[resource];addFile(id,parent,path.join(source,'front-'+resource+'.png'),q.anchor,q.pivot);
  }
  gripLocal=m['right-glove'].gripLocal;bodyLayers=['leftLeg','rightLeg','torso','coat','farUpper','farGlove'];nearLayer=['nearUpper','nearGlove'];headLayer=['head'];feet=['leftLeg','rightLeg'];
 }else{
  let view=side?skin.side:back?skin.back:skin.front,headSheet=atlas;
  if(diagonal){
   headSheet=await loadImage(path.join(source,back?'head-ne.png':'head-se.png'));
   const mv=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});
   view={...view,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:headSheet.width/2,pivotY:headSheet.height-2,u:49,v:53},torso:mv(view.torso,1,0),coat:mv(view.coat,1,0),near:{upper:mv(view.near.upper,-3,1),glove:mv(view.near.glove,-3,1),thigh:mv(view.near.thigh,-2,0),boot:mv(view.near.boot,-1,0)},far:{upper:mv(view.far.upper,3,-1),glove:mv(view.far.glove,3,-1),thigh:mv(view.far.thigh,2,0),boot:mv(view.far.boot,1,0)}};
  }
  for(const k of ['far','near']){const q=view[k],dx=side?(k==='far'?-2:2):0;add(k+'Thigh','root',q.thigh,[q.thigh.u+dx,q.thigh.v]);add(k+'Boot',k+'Thigh',q.boot,[q.boot.u+dx,q.boot.v]);}
  for(const k of ['near','far']){add(k+'Upper','chest',view[k].upper);add(k+'Glove',k+'Upper',view[k].glove);}
  add('scarf','chest',view.scarf);add('coat','hip',view.coat);add('torso','chest',view.torso);add('head','chest',view.head,null,headSheet);
  gripLocal=[0,view.near.glove.height-view.near.glove.pivotY-3];
  bodyLayers=['farThigh','farBoot','nearThigh','nearBoot','farUpper','farGlove','coat','torso','scarf'];nearLayer=['nearUpper','nearGlove'];headLayer=['head'];feet=['nearBoot','farBoot'];
 }
 const shoulder=bones.nearUpper.slice(1),elbow=bones.nearGlove.slice(1),a=[elbow[0]-shoulder[0],elbow[1]-shoulder[1]],L1=Math.hypot(...a),L2=Math.hypot(...gripLocal),a0=d(Math.atan2(a[1],a[0])),b0=d(Math.atan2(gripLocal[1],gripLocal[0]));
 const center=[shoulder[0]+sign*C.offset[0],shoulder[1]+C.offset[1]];
 // Fixed book spine and desk support point, before action solving.
 const scaleBook=.8,scaleCounter=.30,scaleClosed=.50;
 for(const [id,pivot,anchor] of [
  ['counter',[162,52],center],['ledger-closed',meta['ledger-closed'].pivot,center],
  ['ledger-open',meta['ledger-open'].pivot,center],['quill',meta.quill.pivot,[center[0]+sign*19,center[1]-8]],
  ['ledger-page',meta['ledger-page'].pivot,center]
 ]) {
  if(id==='ledger-page'&&mirror){const img=await loadImage(path.join(source,id+'.png')),canvas=createCanvas(img.width,img.height),ctx=canvas.getContext('2d');ctx.translate(img.width,0);ctx.scale(-1,1);ctx.drawImage(img,0,0);const file=path.join(tmp,'page-mirror.png');fs.writeFileSync(file,canvas.toBuffer('image/png'));addFile(id,'root',file,anchor,[img.width-pivot[0],pivot[1]]);}
  else addFile(id,'root',path.join(source,id+'.png'),anchor,pivot);
 }
 const pageTip=[sign*(meta['ledger-page'].size[0]-3-meta['ledger-page'].pivot[0]),3-meta['ledger-page'].pivot[1]];
 const flipAngles=pageAngle.map(x=>x*sign),destinations=[];
 for(let i=0;i<times.length;i++){
  const t=times[i];let dest=[shoulder[0]+sign*C.rest[0],shoulder[1]+C.rest[1]];
  if(t===160)dest=[center[0]+sign*4,center[1]+3];
  if(t===first)dest=[center[0]+sign*4,center[1]];
  if(t===320||t===440)dest=[center[0]+sign*3,center[1]-2];
  if(t>=pageStart&&t<=pageEnd)dest=p([...center,flipAngles[i]],pageTip[0]*pageScale[i],pageTip[1]*.45);
  if(t===840)dest=[center[0]-sign*2,center[1]+3];
  if(t===960)dest=[shoulder[0]+sign*3,shoulder[1]+8];
  destinations.push(dest);
 }
 const chestAngles=inter([0,0,1,2,2,2,1,0,0,0,-1,0,0]).map(x=>x*sign),headAngles=inter([0,0,3,5,5,4,3,2,1,0,-3,-1,0]).map(x=>x*sign);
 const upper=[],lower=[],actualDest=[];
 for(let i=0;i<times.length;i++){
  const s=p([bones.chest[1],bones.chest[2],chestAngles[i]],shoulder[0]-bones.chest[1],shoulder[1]-bones.chest[2]),g=destinations[i];
  const dx=g[0]-s[0],dy=g[1]-s[1],rad=Math.hypot(dx,dy);
  if(rad>L1+L2-.02||rad<Math.abs(L1-L2)+.02)throw Error('unreachable '+dir+' '+times[i]+' '+JSON.stringify({rad,L1,L2,s,g}));
  const t1=Math.atan2(dy,dx)+sign*Math.acos((rad*rad+L1*L1-L2*L2)/(2*rad*L1)),e=[s[0]+L1*Math.cos(t1),s[1]+L1*Math.sin(t1)];
  const t2=Math.atan2(g[1]-e[1],g[0]-e[0]),u=d(t1)-a0,v=d(t2)-b0;upper.push(u-chestAngles[i]);lower.push(v-u);actualDest.push(g);
 }
 const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360;}return a};
 const track=a=>times.map((t,i)=>[t,a[i]]);
 const actorTracks={'chest.r':track(chestAngles),'head.r':track(headAngles),'nearUpper.r':track(unwrap(upper)),'nearGlove.r':track(unwrap(lower))};
 const props={
  'counter.scaleX':[[0,scaleCounter]],'counter.scaleY':[[0,scaleCounter]],
  'quill.scaleX':[[0,.45]],'quill.scaleY':[[0,.45]],
  'ledger-open.scaleX':[[0,scaleBook]],'ledger-open.scaleY':[[0,scaleBook]],
  'ledger-closed.scaleY':[[0,scaleClosed]],'ledger-closed.scaleX':[[0,scaleClosed],[first,scaleClosed],[320,.12]],
  'ledger-closed.alpha':[[0,1,'step'],[320,0,'step']],
  'ledger-open.alpha':[[0,0,'step'],[320,1,'step']],
  'ledger-page.alpha':[[0,0,'step'],[pageStart,1,'step'],[pageEnd,1],[clear,0,'step']],
  'ledger-page.scaleX':track(pageScale),'ledger-page.scaleY':[[0,.45]],'ledger-page.r':track(flipAngles),
 };
 const cancel={};
 for(const [k,v] of Object.entries(actorTracks))cancel[k]=[[0,v[0][1]],[160,v[1][1]],[200,v[1][1]],[480,v[0][1]]];
 const clip1={duration:1320,loop:false,tracks:{...actorTracks,...props},events:[{name:'cover_contact',tick:first},{name:'page_contact',tick:pageStart},{name:'page_turned',tick:pageEnd}]};
 const clip2={duration:520,loop:false,tracks:{...cancel,...props,'ledger-closed.scaleX':[[0,scaleClosed]],'ledger-closed.alpha':[[0,1]],'ledger-open.alpha':[[0,0]],'ledger-page.alpha':[[0,0]],'ledger-page.scaleX':[[0,.55]],'ledger-page.r':[[0,0]]},events:[{name:'cancel',tick:200}]};
 const propLayers=['counter','ledger-closed','ledger-open','quill','ledger-page'];
 const layers=back||side?[...propLayers,...bodyLayers,...nearLayer,...headLayer]:[...bodyLayers,...propLayers,...nearLayer,...headLayer];
 const input={template:'custom',fps:25,parts,rig:{size,bones,layers},clips:{ledger_turn:clip1,ledger_cancel:clip2}};
 const made=await command('new',{project:proj,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));
 const bound=await command('bind',{project:proj,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(proj,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(proj,q.texture))])));
 const sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const visible=(pose,id)=>pose.layers.some(l=>l.id===id&&l.color[3]>.001);
 let maxGap=0;
 for(let i=0;i<times.length;i++)if(times[i]>=pageStart&&times[i]<=pageEnd){const pose=sample(j,'ledger_turn',times[i]),finger=p(pose.bones.nearGlove,...gripLocal),expect=p(pose.bones['ledger-page'],pageTip[0]*pageScale[i],pageTip[1]*.45);maxGap=Math.max(maxGap,hyp(finger,expect));}
 if(maxGap>1e-5)throw Error('page contact '+dir+' '+maxGap);
 let continuousGap=0;for(let t=pageStart;t<=pageEnd;t+=5){const pose=sample(j,'ledger_turn',t),finger=p(pose.bones.nearGlove,...gripLocal),layer=pose.layers.find(l=>l.id==='ledger-page'),expect=p(pose.bones['ledger-page'],pageTip[0]*layer.matrix[0],pageTip[1]*layer.matrix[3]);continuousGap=Math.max(continuousGap,hyp(finger,expect));}if(continuousGap>.75)throw Error('page interpolation gap '+dir+' '+continuousGap);
 const c=createCanvas(...size),ctx=c.getContext('2d'),reports={};frames[dir]={};
 for(const [name,clip] of Object.entries(j.clips)){
  const imagesOut=[],unique=new Set(),pose0=sample(j,name,0);let drift=0,illegal=0;
  for(let t=0;t<clip.duration;t+=40){const pose=sample(j,name,t);
   for(const f of [...feet,'counter','ledger-closed','ledger-open','quill'])drift=Math.max(drift,hyp(pose0.bones[f],pose.bones[f]));
   if((name==='ledger_cancel'||t<pageStart||t>=clear)&&visible(pose,'ledger-page'))illegal++;
   if(name==='ledger_cancel'&&visible(pose,'ledger-open'))illegal++;
   draw(ctx,j,images,pose);const b=c.toBuffer('image/png');imagesOut.push(b.toString('base64'));unique.add(sha(b));
  }
  if(drift>1e-5||illegal)throw Error(JSON.stringify({dir,name,drift,illegal}));
  frames[dir][name]={frames:imagesOut,duration:clip.duration,fps:25};reports[name]={frames:imagesOut.length,unique:unique.size,drift,illegal};
 }
 results[dir]={sdk:sdk.metrics,maxPageContactGapPx:maxGap,continuousGapPx:continuousGap,desk:center,clips:reports};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',source:atlasPath,contact:[pageStart,560,600,640,680,720,pageEnd],directions:results},null,2)+'\n');
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frames));
console.log('D01 editable eight projects',Object.keys(results).length);
