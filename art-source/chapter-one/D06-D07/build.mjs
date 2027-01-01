import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;globalThis.document={createElement:()=>createCanvas(1,1)};
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],base=[192,192],offset=[144,98],results={},frames={};
const rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,p=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),sha=b=>createHash('sha256').update(b).digest('hex');
const configs={lily:{cell:9,table:'stall-counter',tableScale:[.56,.56],clips:['arrange_goods','offer_goods','cancel_goods']},rosa:{cell:6,table:'round-table',tableScale:[.43,.40],clips:['wipe_table','serve_tray','cancel_service']}};
const T0=320,T1=880,times=Array.from({length:121},(_,i)=>i*10),lerp=(a,b,t)=>a+(b-a)*t;
function fromKeys(keys,t){if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q));}return keys.at(-1).slice(1)}
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);
 if(R>L1+L2+1e-7||R<Math.abs(L1-L2)+1e-7)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));
 const t1=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(t1),s[1]+L1*Math.sin(t1)],t2=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(t1)-a0,deg(t2)-b0]}
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360;}return a};
for(const [actor,C] of Object.entries(configs)){
 frames[actor]={};results[actor]={};const atlasPath='public/assets/actors/residents/'+C.cell+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,C.cell);
 for(const dir of dirs){
  const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
  let view=side?skin.side:back?skin.back:skin.front,headSheet=atlas;
  if(diagonal){const id=actor+'-'+canon;headSheet=await loadImage(path.join(source,id+'.png'));const move=(q,dx,dy)=>({...q,u:q.u+dx,v:q.v+dy});view={...view,head:{x:0,y:0,width:headSheet.width,height:headSheet.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},torso:move(view.torso,1,0),coat:move(view.coat,1,0),near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
  const tmp=path.join(root,'.source-'+actor+'-'+dir),proj=path.join(root,actor,dir);fs.mkdirSync(tmp,{recursive:true});fs.mkdirSync(path.dirname(proj),{recursive:true});if(fs.existsSync(proj))throw Error('project exists '+actor+' '+dir);
  const bones={root:[null,...base],hip:['root',192,166],chest:['hip',192,166]},parts=[];
  const pos=(u,v)=>[offset[0]+(mirror?96-u:u),offset[1]+v];
  function add(id,parent,q,at=null,texture=atlas){const c=createCanvas(q.width+2,q.height+2),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}ctx.drawImage(texture,q.x,q.y,q.width,q.height,1,1,q.width,q.height);const [u,v]=at??[q.u,q.v];bones[id]=[parent,...pos(u,v)];fs.writeFileSync(path.join(tmp,id+'.png'),c.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original resident/true angle'});}
  function palm(q){const c=createCanvas(q.width,q.height),ctx=c.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const a=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,n=0;for(let j=4;j<q.height;j++)for(let i=0;i<q.width;i++){const k=(j*q.width+i)*4,R=a[k],G=a[k+1],B=a[k+2];if(a[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=i;y+=j;n++;}}if(!n)throw Error('visible palm missing '+actor+' '+dir);return [sign*(x/n-q.pivotX),y/n-q.pivotY];}
  const grips={near:palm(view.near.glove),far:palm(view.far.glove)},arms={};
  for(const k of ['far','near']){const q=view[k],spread=side?(k==='far'?-3:3):0;add(k+'Thigh','root',q.thigh,[q.thigh.u+spread,q.thigh.v]);add(k+'Boot',k+'Thigh',q.boot,[q.boot.u+spread,q.boot.v]);add(k+'Upper','chest',q.upper);add(k+'Glove',k+'Upper',q.glove);const sh=bones[k+'Upper'].slice(1),el=bones[k+'Glove'].slice(1);arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:grips[k]};}
  add('coat','hip',view.coat);add('torso','chest',view.torso);add('scarf','chest',view.scarf);add('head','chest',view.head,null,headSheet);
  const isLily=actor==='lily',tableAnchor=[192+sign*(side?9:4),169],sn0=arms.near.sh,sf0=arms.far.sh;
  const A=[sn0[0]+sign*2,sn0[1]+10],B=[A[0]-sign*5,A[1]+1],Coffer=[A[0]+sign*3,A[1]+2],W=[A[0]-sign*8,A[1]+1];
  const trayStart=[192+sign*(side?2:1),166],trayEnd=[trayStart[0]+sign*(side?1:0),trayStart[1]+0.5];
  const tx=side?.21:.34,ty=.42,nearHandle=[(side?-1:1)*sign*34*tx,-.5],farHandle=[-nearHandle[0],-.5];
  function prop(id,parent,anchor,pivot=meta[id].pivot,file=id){fs.copyFileSync(path.join(source,file+'.png'),path.join(tmp,id+'.png'));bones[id]=[parent,...anchor];parts.push({id,path:id+'.png',pivot,license:'Pixel Isekai original station or authored cloth'});}
  prop('table','root',tableAnchor,meta[C.table].pivot,C.table);
  if(isLily)prop('bundle','root',A);
  else{prop('wipe-cloth','root',A);prop('tray','root',trayStart);prop('steam','tray',[trayStart[0]-5,trayStart[1]-7]);}
  const receipts={},tests={};
  function make(name){
   const cancel=name.startsWith('cancel'),offer=name==='offer_goods',wipe=name==='wipe_table',serve=name==='serve_tray',arrange=name==='arrange_goods';
   const active=serve?'tray':isLily?'bundle':'wipe-cloth';
   const duration=cancel?600:1240,ticks=times.filter(t=>t<duration),r={};
   const objectKeys=cancel?[[0,...(isLily?A:trayStart)]]:serve?[[0,...trayStart],[320,...trayStart],[480,trayStart[0],trayStart[1]-5],[640,trayEnd[0],trayEnd[1]-5],[880,...trayEnd],[1200,...trayEnd]]:wipe?[[0,...A],[320,...A],[440,...B],[560,...W],[680,...B],[800,...A],[880,...A],[1200,...A]]:arrange?[[0,...A],[320,...A],[480,A[0],A[1]-5],[640,B[0],B[1]-5],[880,...B],[1200,...B]]:[[0,...A],[320,...A],[480,A[0],A[1]-6],[640,Coffer[0],Coffer[1]-6],[880,...Coffer],[1200,...Coffer]];
   const pathPts=ticks.map(t=>fromKeys(objectKeys,t)),lean=ticks.map(t=>sign*fromKeys(cancel?[[0,0],[200,2],[400,1],[580,0]]:[[0,0],[200,2],[320,3],[640,1],[880,3],[1120,0]],t)[0]),head=ticks.map(t=>sign*fromKeys(cancel?[[0,0],[200,2],[580,0]]:[[0,0],[200,3],[320,5],[640,2],[880,4],[1120,-2],[1200,0]],t)[0]);
   const addTrack=(k,a)=>r[k]=ticks.map((t,i)=>[t,a[i]]);
   addTrack('chest.r',lean);addTrack('head.r',head);
   r['table.scaleX']=[[0,C.tableScale[0]]];r['table.scaleY']=[[0,C.tableScale[1]]];
   if(isLily){r['bundle.scaleX']=[[0,.82]];r['bundle.scaleY']=[[0,.82]]}
   else{r['wipe-cloth.scaleX']=[[0,.8]];r['wipe-cloth.scaleY']=[[0,.8]];r['tray.scaleX']=[[0,tx]];r['tray.scaleY']=[[0,ty]];r['steam.scaleX']=[[0,.55]];r['steam.scaleY']=[[0,.55]];r['steam.alpha']=[[0,wipe?0:.35],[Math.min(300,duration-20),wipe?0:.55],[Math.min(580,duration-10),wipe?0:.25]];r['steam.y']=[[0,0],[Math.min(580,duration-10),-7]];r['tray.alpha']=[[0,wipe?0:1]];r['wipe-cloth.alpha']=[[0,wipe?1:0]];}
   const baseObject=bones[active].slice(1);
   addTrack(active+'.x',pathPts.map(a=>a[0]-baseObject[0]));addTrack(active+'.y',pathPts.map(a=>a[1]-baseObject[1]));
   const nu=[],ng=[],fu=[],fg=[];
   for(let i=0;i<ticks.length;i++){
    const t=ticks[i],ch=[192,166,lean[i]],sn=p(ch,arms.near.sh[0]-192,arms.near.sh[1]-166),sf=p(ch,arms.far.sh[0]-192,arms.far.sh[1]-166),obj=pathPts[i];
    const restN=[sn[0]+sign*2,sn[1]+9],restF=[sf[0]-sign*2,sf[1]+9];
    let near=restN,far=restF;const nGoal=serve?[obj[0]+nearHandle[0],obj[1]+nearHandle[1]]:obj,fGoal=[obj[0]+farHandle[0],obj[1]+farHandle[1]];
    if(cancel){const u=t<200?t/200:Math.max(0,(400-t)/200);near=[restN[0]+sign*2*u,restN[1]-3*u];}
    else if(t>=T0&&t<=T1){near=nGoal;if(serve)far=fGoal;}
    else if(t<T0){const u=t/T0;near=[lerp(restN[0],nGoal[0],u),lerp(restN[1],nGoal[1],u)];if(serve)far=[lerp(restF[0],fGoal[0],u),lerp(restF[1],fGoal[1],u)];}
    else{const u=Math.min(1,(t-T1)/240);near=[lerp(nGoal[0],restN[0],u),lerp(nGoal[1],restN[1],u)];if(serve)far=[lerp(fGoal[0],restF[0],u),lerp(fGoal[1],restF[1],u)];}
    if(isLily&&offer&&t>=440&&t<=760){const approach=[obj[0]+(side?sign*7:-sign*11.5),obj[1]+1],z=t<520?(t-440)/80:t<=640?1:(760-t)/120;far=[lerp(restF[0],approach[0],z),lerp(restF[1],approach[1],z)];}
    const [a,b]=solve(sn,near,arms.near.A,arms.near.B,sign,actor+' '+dir+' '+name+' near '+t),[c,d]=solve(sf,far,arms.far.A,arms.far.B,-sign,actor+' '+dir+' '+name+' far '+t);
    nu.push(a-lean[i]);ng.push(b-a);fu.push(c-lean[i]);fg.push(d-c);
   }
   addTrack('nearUpper.r',unwrap(nu));addTrack('nearGlove.r',unwrap(ng));addTrack('farUpper.r',unwrap(fu));addTrack('farGlove.r',unwrap(fg));
   tests[name]={active,cancel,serve,nearHandle:serve?nearHandle:[0,0],farHandle:serve?farHandle:offer?[(side?sign*7:-sign*11.5),1]:null,offer,start:pathPts[0],end:pathPts.at(-1)};
   const events=cancel?[{name:'cancel',tick:320}]:[{name:'surface_contact',tick:T0},{name:offer?'offer_at_counter':serve?'tray_at_service_edge':wipe?'wipe_return':'goods_arranged',tick:T1}];
   return {duration,loop:false,tracks:r,events};
  }
  const clips=Object.fromEntries(C.clips.map(n=>[n,make(n)]));
  const body=['farThigh','farBoot','nearThigh','nearBoot','farUpper','coat','torso','scarf','nearUpper'],items=isLily?['bundle']:['tray','steam','wipe-cloth'];
  const layers=back?['table',...body,...items,'farGlove','nearGlove','head']:[...body,'table',...items,'farGlove','nearGlove','head'];
  const input={template:'custom',fps:25,parts,rig:{size,bones,layers},clips};
  const made=await command('new',{project:proj,root:tmp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project:proj,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
  const j=JSON.parse(fs.readFileSync(path.join(proj,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(proj,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
  frames[actor][dir]={};const cv=createCanvas(...size),ctx=cv.getContext('2d');
  for(const [name,clip] of Object.entries(j.clips)){
   const t=tests[name],first=sample(j,name,0),last=sample(j,name,clip.duration-40),imgs=[],uniq=new Set();let gap=0,farGap=0,drift=0,early=0,cancelGap=0;
   for(let ms=0;ms<clip.duration;ms+=5){const pose=sample(j,name,ms),obj=pose.bones[t.active];for(const f of ['table','nearBoot','farBoot'])drift=Math.max(drift,hyp(first.bones[f],pose.bones[f]));if(t.cancel)cancelGap=Math.max(cancelGap,hyp(first.bones[t.active],obj));else if(ms>=T0&&ms<=T1){gap=Math.max(gap,hyp(p(pose.bones.nearGlove,...grips.near),[obj[0]+t.nearHandle[0],obj[1]+t.nearHandle[1]]));if(t.serve||(t.offer&&ms>=520&&ms<=640))farGap=Math.max(farGap,hyp(p(pose.bones.farGlove,...grips.far),[obj[0]+t.farHandle[0],obj[1]+t.farHandle[1]]));}else if(ms<T0)early=Math.max(early,hyp(first.bones[t.active],obj));}
   if(gap>.5||farGap>.5||drift>1e-5||early>1e-5||cancelGap>1e-5)throw Error(JSON.stringify({actor,dir,name,gap,farGap,drift,early,cancelGap}));
   for(let ms=0;ms<clip.duration;ms+=40){draw(ctx,j,images,sample(j,name,ms));const bytes=cv.toBuffer('image/png');uniq.add(sha(bytes));imgs.push(bytes.toString('base64'));}
   frames[actor][dir][name]={frames:imgs,duration:clip.duration,fps:25};receipts[name]={frames:imgs.length,unique:uniq.size,contactGapPx:gap,farGapPx:farGap,drift,early,cancelGap,start:t.start,end:t.end};
  }
  results[actor][dir]={sdk:sdk.metrics,atlas:atlasPath,grips,clips:receipts};fs.rmSync(tmp,{recursive:true});
 }
}
for(const [actor,rows] of Object.entries(frames))fs.writeFileSync(path.join(root,actor,'.frames.json'),JSON.stringify(rows));
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',contact:[T0,T1],actors:results},null,2)+'\n');console.log('D06/D07',Object.values(results).reduce((n,a)=>n+Object.keys(a).length,0),'editable direction projects');
