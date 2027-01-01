import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),out=path.join(root,'balo'),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json'))),atlasPath='public/assets/actors/residents/8-parts.png',atlas=await loadImage(atlasPath);
globalThis.document={createElement:()=>createCanvas(1,1)};const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;const skin=bindResidentSkin(atlas,8);
const dirs=['down','se','right','ne','up','nw','left','sw'],frames={},results={},size=[384,384],offset=[144,98],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),lerp=(a,b,t)=>a+(b-a)*t;
const clamp=t=>Math.max(0,Math.min(1,t));const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));
 const t1=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(t1),s[1]+L1*Math.sin(t1)],t2=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(t1)-a0,deg(t2)-b0]}
fs.mkdirSync(out,{recursive:true});
const pick=480,walkStart=800,step2=960,walkEnd=1120,put=1360;
for(const dir of dirs){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 let view=side?skin.side:back?skin.back:skin.front,head=atlas;
 if(diagonal){const id='balo-'+canon;head=await loadImage(path.join(source,id+'.png'));const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,head:{x:0,y:0,width:head.width,height:head.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},scarf:move(view.scarf,1,0),coat:move(view.coat,1,0),torso:move(view.torso,1,0),near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-balo-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,q,at=null,sheet=atlas){const cv=createCanvas(q.width+2,q.height+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}ctx.drawImage(sheet,q.x,q.y,q.width,q.height,1,1,q.width,q.height);const [u,v]=at??[q.u,q.v];bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+v];fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original Balo parts/true angle'});}
 function palm(q){const cv=createCanvas(q.width,q.height),ctx=cv.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const d=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,n=0;for(let i=5;i<q.height;i++)for(let j=0;j<q.width;j++){const k=(i*q.width+j)*4,R=d[k],G=d[k+1],B=d[k+2];if(d[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=j;y+=i;n++}}if(!n)throw Error('palm missing '+dir);return [sign*(x/n-q.pivotX),y/n-q.pivotY]}
 const legs={},arms={};
 for(const k of ['far','near']){const q=view[k],spread=side?(k==='far'?-3:3):0,b=q.boot,split=10,t=q.thigh;add(k+'Thigh','hip',t,[t.u+spread,t.v]);add(k+'Shin',k+'Thigh',{...b,height:split},[b.u+spread,b.v]);add(k+'Foot','root',{...b,y:b.y+split,height:b.height-split,pivotY:0},[b.u+spread,b.v+split-b.pivotY]);legs[k]={hip:bones[k+'Thigh'].slice(1),knee:bones[k+'Shin'].slice(1),ankle:bones[k+'Foot'].slice(1)};
  add(k+'Upper','chest',q.upper);add(k+'Glove',k+'Upper',q.glove);const sh=bones[k+'Upper'].slice(1),el=bones[k+'Glove'].slice(1);arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:palm(q.glove)};
 }
 add('coat','hip',view.coat);add('torso','chest',view.torso);add('scarf','chest',view.scarf);add('head','chest',view.head,null,head);
 const sx=side?.20:.30,sy=.28,cratePivot=[42,40],groundY=192-(72-cratePivot[1])*sy,station=[192+sign*(side?2:2),groundY],delta=({down:[0,8],se:[8,6],right:[12,0],ne:[8,-6],up:[0,-8]})[canon].map((v,i)=>i===0?v*sign:v);
 const nearHandle=[(side?-sign:sign)*32*sx,0],farHandle=[-nearHandle[0],0];bones.crate=['root',...station];fs.copyFileSync(path.join(source,'apple-crate.png'),path.join(tmp,'crate.png'));parts.push({id:'crate',path:'crate.png',pivot:cratePivot,license:'Pixel Isekai original environment crate'});
 const feet=['nearFoot','farFoot'],body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','coat','torso','scarf','nearUpper'],layers=back?['crate',...body,'farGlove','nearGlove','head']:[...body,'farGlove','nearGlove','crate','head'];
 const proofs={};
 function make(kind){const carry=kind==='carry_goods',cancel=kind==='carry_cancel',duration=carry?1560:cancel?760:1120,ticks=Array.from({length:Math.floor(duration/10)},(_,i)=>i*10),tracks={},values={};const putv=(k,x)=>(values[k]??=[]).push(x);
  function step(t){const a=clamp((t-walkStart)/(walkEnd-walkStart));return [delta[0]*a,delta[1]*a]}
  const crateKeys=carry?[[0,...station],[pick,...station],[720,station[0],168],[walkStart,station[0],168],[walkEnd,station[0]+delta[0],168+delta[1]],[put,station[0]+delta[0],station[1]+delta[1]],[1560,station[0]+delta[0],station[1]+delta[1]]]:[[0,...station]];
  const dipKeys=carry?[[0,0],[200,5],[360,15],[pick,15],[720,2],[walkStart,6],[step2,6],[walkEnd,6],[put,15],[1440,8],[1540,0]]:cancel?[[0,0],[200,5],[320,9],[400,8],[560,3],[740,0]]:[[0,0],[200,5],[360,11],[480,11],[640,11],[800,3],[1000,0],[1110,0]];
  const leanKeys=carry?[[0,0],[240,3],[pick,5],[720,0],[walkEnd,0],[put,5],[1520,0]]:cancel?[[0,0],[300,4],[740,0]]:[[0,0],[360,4],[640,3],[1000,0]];
  const nearAt=(t,n)=>{const root=carry?step(t):[0,0],di=curve(dipKeys,t)[0],le=sign*curve(leanKeys,t)[0];return point([192+root[0],166+root[1]+di,le],arms[n].sh[0]-192,arms[n].sh[1]-166)};
  for(const t of ticks){
   const root=carry?step(t):[0,0],dip=curve(dipKeys,t)[0],lean=sign*curve(leanKeys,t)[0],crate=curve(crateKeys,t);
   putv('actorRoot.x',root[0]);putv('actorRoot.y',root[1]);putv('hip.y',dip);putv('chest.r',lean);putv('head.r',sign*(carry?Math.min(5,dip*.3):Math.min(6,dip*.5)));putv('crate.x',crate[0]-station[0]);putv('crate.y',crate[1]-station[1]);
   for(const k of ['near','far']){
    const l=legs[k],phase=carry?clamp((t-(k==='near'?walkStart:step2))/(step2-walkStart)):0,lift=phase>0&&phase<1?Math.sin(Math.PI*phase)*2:0,target=[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase-lift],hip=[l.hip[0]+root[0],l.hip[1]+root[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],bend=side?sign:k==='near'?sign:-sign;
    const [a,b]=solve(hip,target,A,B,bend,dir+' '+kind+' foot '+k+' '+t);putv(k+'Thigh.r',a);putv(k+'Shin.r',b-a);putv(k+'Foot.x',target[0]-l.ankle[0]);putv(k+'Foot.y',target[1]-l.ankle[1]);
   }
   for(const k of ['near','far']){
    const sh=nearAt(t,k),rest=[sh[0]+(k==='near'?sign:-sign)*2,sh[1]+10],handle=k==='near'?nearHandle:farHandle;let goal=rest;
    if(carry){const contact=[crate[0]+handle[0],crate[1]];
     if(t>=pick&&t<=put)goal=contact;
     else if(t>=280&&t<pick){const z=clamp((t-280)/(pick-280)),start=nearAt(pick,k),g0=[station[0]+handle[0]-start[0],station[1]-start[1]];goal=[sh[0]+lerp((k==='near'?sign:-sign)*2,g0[0],z),sh[1]+lerp(10,g0[1],z)];}
     else if(t>put){const z=clamp((t-put)/160),start=nearAt(put,k),g0=[station[0]+delta[0]+handle[0]-start[0],station[1]+delta[1]-start[1]];goal=[sh[0]+lerp(g0[0],(k==='near'?sign:-sign)*2,z),sh[1]+lerp(g0[1],10,z)];}
    }else if(!cancel&&k==='near'){
     const contact=[station[0]+sign*4,station[1]-5.6];if(t>=400&&t<=640)goal=contact;else if(t>=280&&t<400){const z=(t-280)/120;goal=[lerp(rest[0],contact[0],z),lerp(rest[1],contact[1],z)];}else if(t>640&&t<840){const z=(t-640)/200;goal=[lerp(contact[0],rest[0],z),lerp(contact[1],rest[1],z)];}
    }else if(cancel&&t>=280&&t<=400)goal=[sh[0]+(k==='near'?sign:-sign)*3,sh[1]+9];
    const [a,b]=solve(sh,goal,arms[k].A,arms[k].B,k==='near'?sign:-sign,dir+' '+kind+' '+k+' '+t);putv(k+'Upper.r',a-lean);putv(k+'Glove.r',b-a);
   }
  }
  for(const [k,a] of Object.entries(values))tracks[k]=ticks.map((t,i)=>[t,k.endsWith('.r')?unwrap(a.slice())[i]:a[i]]);
  tracks['crate.scaleX']=[[0,sx]];tracks['crate.scaleY']=[[0,sy]];
  proofs[kind]={carry,cancel};return {duration,loop:false,tracks,events:carry?[{name:'crate_grip',tick:pick},{name:'carry_start',tick:walkStart},{name:'crate_place',tick:put}]:cancel?[{name:'cancel',tick:400}]:[{name:'count_touch',tick:400}]};
 }
 const clips={count_goods:make('count_goods'),carry_goods:make('carry_goods'),carry_cancel:make('carry_cancel')};
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){const carry=proofs[name].carry,cancel=proofs[name].cancel,start=sample(j,name,0),imgs=[],unique=new Set();let contact=0,foot=0,fixed=0,early=0,support=0;
  for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));const phase=carry?clamp((t-(k==='near'?walkStart:step2))/(step2-walkStart)):0;if(phase===0||phase===1){const expect=[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase];support=Math.max(support,hyp(f,expect));}}
   if(carry&&t>=pick&&t<=put){for(const k of ['near','far']){const h=k==='near'?nearHandle:farHandle,obj=p.bones.crate;contact=Math.max(contact,hyp(point(p.bones[k+'Glove'],...arms[k].B),[obj[0]+h[0],obj[1]]));}}
   if(name==='count_goods'&&t>=400&&t<=640)contact=Math.max(contact,hyp(point(p.bones.nearGlove,...arms.near.B),[station[0]+sign*4,station[1]-5.6]));
   if(!carry||t<pick)early=Math.max(early,hyp(start.bones.crate,p.bones.crate));
  }
  if(contact>.5||foot>.8||support>1e-5||early>1e-5)throw Error(JSON.stringify({dir,name,contact,foot,support,early}));
  for(let t=0;t<c.duration;t+=40){draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'));}
  frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,contact,foot,support,early};
 }
 results[dir]={sdk:sdk.metrics,station,delta,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',pick,walkStart,step2,walkEnd,put,directions:results},null,2)+'\n');console.log('D09 Balo 8 editable direction projects');
