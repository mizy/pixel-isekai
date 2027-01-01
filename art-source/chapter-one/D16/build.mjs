import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],offset=[144,98],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t;
const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));const a=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(a),s[1]+L1*Math.sin(a)],b=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(a)-a0,deg(b)-b0]}
for(const [actor,n] of [['ranger',11]]){
const atlasPath='public/assets/actors/residents/'+n+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,n),out=path.join(root,actor),frames={},results={};fs.mkdirSync(out,{recursive:true});
for(const [di,dir] of dirs.entries()){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 let view=side?skin.side:back?skin.back:skin.front,head=atlas;
 if(diagonal){const id=actor+'-'+canon;head=await loadImage(path.join(source,id+'.png'));const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,head:{x:0,y:0,width:head.width,height:head.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},scarf:move(view.scarf,1,0),coat:move(view.coat,1,0),torso:move(view.torso,1,0),near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-'+actor+'-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,q,at=null,sheet=atlas){const cv=createCanvas(q.width+2,q.height+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}ctx.drawImage(sheet,q.x,q.y,q.width,q.height,1,1,q.width,q.height);const [u,v]=at??[q.u,q.v];bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+v];fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original resident parts and authentic diagonal head'});}
 function palm(q){const cv=createCanvas(q.width,q.height),ctx=cv.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const d=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,n=0;for(let i=5;i<q.height;i++)for(let j=0;j<q.width;j++){const k=(i*q.width+j)*4,R=d[k],G=d[k+1],B=d[k+2];if(d[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=j;y+=i;n++}}if(!n){for(let i=Math.floor(q.height*.55);i<q.height;i++)for(let j=0;j<q.width;j++){const k=(i*q.width+j)*4;if(d[k+3]>150){x+=j;y+=i;n++}}}if(!n)throw Error('palm missing '+dir);return [sign*(x/n-q.pivotX),y/n-q.pivotY]}
 const legs={},arms={};
 for(const k of ['far','near']){const q=view[k],spread=side?(k==='far'?-3:3):0,b=q.boot,split=10,t=q.thigh;add(k+'Thigh','hip',t,[t.u+spread,t.v]);add(k+'Shin',k+'Thigh',{...b,height:split},[b.u+spread,b.v]);add(k+'Foot','root',{...b,y:b.y+split,height:b.height-split,pivotY:0},[b.u+spread,b.v+split-b.pivotY]);legs[k]={hip:bones[k+'Thigh'].slice(1),knee:bones[k+'Shin'].slice(1),ankle:bones[k+'Foot'].slice(1)};
  add(k+'Upper','chest',q.upper);add(k+'Glove',k+'Upper',q.glove);const sh=bones[k+'Upper'].slice(1),el=bones[k+'Glove'].slice(1);arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:palm(q.glove)};
 }
 add('coat','hip',view.coat);add('torso','chest',view.torso);add('scarf','chest',view.scarf);add('head','chest',view.head,null,head);
 const heading=[90,45,0,-45,-90,-135,180,135][di],direction=[Math.cos(rad(heading)),Math.sin(rad(heading))],delta=direction.map((a,i)=>a*(i===0?14:8));
 const body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','coat','torso','scarf','nearUpper'],layers=back?['farGlove',...body,'nearGlove','head']:[...body,'farGlove','nearGlove','head'];
 const pointArm=side?'far':'near',proofs={};
 function make(kind){const duration=kind==='point_cancel'?1000:1440,ticks=Array.from({length:Math.floor(duration/10)+1},(_,i)=>i*10),tracks={},values={},put=(k,x)=>(values[k]??=[]).push(x);let targets=[];
 const uAt=t=>kind==='trail_point'?curve([[0,0],[200,0],[480,1],[840,1],[1160,0],[1440,0]],t)[0]:kind==='point_cancel'?curve([[0,0],[200,0],[360,.3],[620,0],[1000,0]],t)[0]:0;
 for(const t of ticks){const u=uAt(t),watch=kind==='watch',guard=kind==='guard_ready';
  const weight=watch?curve([[0,0],[300,2],[600,0],[900,-2],[1440,0]],t)[0]:u*2+(guard?curve([[0,0],[320,2],[760,2],[1180,0],[1440,0]],t)[0]:0),dip=2+(guard?weight:0),lean=sign*(watch?weight*1.5:u*6+(guard?weight*1.8:0));
  const shift=[direction[0]*weight*.5,direction[1]*weight*.3];put('actorRoot.x',shift[0]);put('actorRoot.y',shift[1]);put('hip.y',dip);put('chest.r',lean);
  const headTilt=watch?sign*curve([[0,0],[200,-5],[440,5],[720,0],[980,-4],[1440,0]],t)[0]:guard?sign*curve([[0,0],[360,-5],[900,-3],[1440,0]],t)[0]:-sign*u*2;
  put('head.r',headTilt);put('coat.r',-lean*.22);put('scarf.r',-lean*.28);
  for(const k of ['near','far']){const l=legs[k],hip=[l.hip[0]+shift[0],l.hip[1]+shift[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],bend=side?sign:k==='near'?sign:-sign;
   const [a,b]=solve(hip,l.ankle,A,B,bend,actor+' '+dir+' '+kind+' foot '+k+' '+t);put(k+'Thigh.r',a);put(k+'Shin.r',b-a);put(k+'Foot.x',0);put(k+'Foot.y',0);}
  const chest=[192+shift[0],166+shift[1]+dip,lean];
  for(const k of ['near','far']){const a=arms[k],sh=point(chest,a.sh[0]-192,a.sh[1]-166),rest=point([...sh,lean],a.A[0]+a.B[0],a.A[1]+a.B[1]),L=Math.hypot(...a.A)+Math.hypot(...a.B);
   let goal=rest;
   if(k===pointArm&&u){const lateral=direction[0]||sign;const aim=[sh[0]+Math.sign(lateral)*L*.94,sh[1]+(direction[1]>0?L*.42:direction[1]<0?-L*.29:L*.32)];goal=[lerp(rest[0],aim[0],u),lerp(rest[1],aim[1],u)];}
   if(guard){const v=curve([[0,0],[320,1],[880,1],[1180,0],[1440,0]],t)[0],a0=[sh[0]+(k==='near'?sign:-sign)*L*.38,sh[1]+L*.32];goal=[lerp(rest[0],a0[0],v),lerp(rest[1],a0[1],v)];}
   const min=Math.abs(Math.hypot(...a.A)-Math.hypot(...a.B))+.02,max=L-.02,d=hyp(sh,goal);if(d>max||d<min){const v=clamp((d-min)/(max-min))*(max-min)+min,ang=d>1e-9?Math.atan2(goal[1]-sh[1],goal[0]-sh[0]):0;goal=[sh[0]+Math.cos(ang)*v,sh[1]+Math.sin(ang)*v]}
   const [a1,a2]=solve(sh,goal,a.A,a.B,k==='near'?sign:-sign,actor+' '+dir+' '+kind+' '+k+' '+t);put(k+'Upper.r',a1-lean);put(k+'Glove.r',a2-a1);
   if(k===pointArm)targets.push({t,goal,rest});
  }
 }
 for(const [k,a] of Object.entries(values)){const nums=k.endsWith('.r')?unwrap(a.slice()):a;tracks[k]=ticks.map((t,i)=>[t,nums[i]])}
 proofs[kind]=targets;return {duration,loop:false,tracks,events:kind==='trail_point'?[{name:'point',tick:480},{name:'lower',tick:1160}]:kind==='point_cancel'?[{name:'cancel',tick:360}]:[]};
 }
 const clips=Object.fromEntries(['watch','guard_ready','trail_point','point_cancel'].map(k=>[k,make(k)]));
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){const imgs=[],unique=new Set();let foot=0,support=0,palmError=0,handExcursion=0;
  for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));support=Math.max(support,hyp(f,l.ankle));}
   const palm=point(p.bones[pointArm+'Glove'],...arms[pointArm].B),i=Math.floor(t/10),v=proofs[name][i],next=proofs[name][i+1]??v,u=(t-v.t)/10,target=v.goal.map((a,k)=>lerp(a,next.goal[k],u)),rest=v.rest.map((a,k)=>lerp(a,next.rest[k],u));palmError=Math.max(palmError,hyp(palm,target));handExcursion=Math.max(handExcursion,hyp(palm,rest));
  }
  if(foot>.82||support>1e-6||palmError>.8)throw Error(JSON.stringify({dir,name,foot,support,palmError}));for(let t=0;t<c.duration;t+=40){ctx.imageSmoothingEnabled=false;draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'))}
  frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,foot,support,palmError,handExcursion};
 }
 if(!(rs.trail_point.handExcursion>rs.point_cancel.handExcursion+1))throw Error('cancel does not shorten point '+dir);
 results[dir]={sdk:sdk.metrics,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,sourceSha256:sha(fs.readFileSync(atlasPath)),base:'044b3a342ed512b6daf0f3629c3009b348b70e58',directions:results},null,2)+'\n');console.log(actor,'8 direction projects');
}
