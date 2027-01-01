import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t;
const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));const a=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(a),s[1]+L1*Math.sin(a)],b=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(a)-a0,deg(b)-b0]}
for(const [actor,n,scale] of [['vann',12,1]]){
const atlasPath='public/assets/actors/residents/'+n+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,n),out=path.join(root,actor),frames={},results={};fs.mkdirSync(out,{recursive:true});
for(const [di,dir] of dirs.entries()){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 let view=side?skin.side:back?skin.back:skin.front;
 if(diagonal){const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-'+actor+'-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const map=(u,v)=>[192+(mirror?48-u:u-48)*scale,192+(v-94)*scale],cx=192,cy=192-26*scale;
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',cx,cy],chest:['hip',cx,cy]},parts=[];
 function add(id,parent,q,at=null){const W=Math.max(2,Math.round(q.width*scale)),H=Math.max(2,Math.round(q.height*scale)),cv=createCanvas(W+2,H+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(W+2,0);ctx.scale(-1,1);}ctx.drawImage(atlas,q.x,q.y,q.width,q.height,1,1,W,H);
  if(id.endsWith('Upper')||id.endsWith('Glove')){const d=ctx.getImageData(0,0,cv.width,cv.height);for(let k=0;k<d.data.length;k+=4){const R=d.data[k],G=d.data[k+1],B=d.data[k+2];if(d.data[k+3]>0&&(id.endsWith('Upper')||Math.floor(k/4/cv.width)<5)&&Math.max(R,G,B)>50){const l=(R+G+B)/3;d.data[k]=Math.min(255,l*.38+18);d.data[k+1]=Math.min(255,l*.42+24);d.data[k+2]=Math.min(255,l*.54+32)}}ctx.putImageData(d,0,0)}
  if(/(Thigh|Shin|Foot)$/.test(id)){const d=ctx.getImageData(0,0,cv.width,cv.height);for(let k=0;k<d.data.length;k+=4){if(d.data[k+3]){const l=(d.data[k]+d.data[k+1]+d.data[k+2])/3;d.data[k]=Math.min(255,l*.78+33);d.data[k+1]=Math.min(255,l*.64+25);d.data[k+2]=Math.min(255,l*.52+19)}}ctx.putImageData(d,0,0)}
  const [u,v]=at??[q.u,q.v];bones[id]=[parent,...map(u,v)];fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?W-q.pivotX*W/q.width:q.pivotX*W/q.width),1+q.pivotY*H/q.height],license:'Pixel Isekai original limb textures, retargeted to new identity'});}
 function palm(q){const cv=createCanvas(q.width,q.height),ctx=cv.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const d=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,k0=0;for(let i=5;i<q.height;i++)for(let j=0;j<q.width;j++){const k=(i*q.width+j)*4,R=d[k],G=d[k+1],B=d[k+2];if(d[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=j;y+=i;k0++}}if(!k0)throw Error('palm missing '+actor+' '+dir);return [sign*(x/k0-q.pivotX)*scale,(y/k0-q.pivotY)*scale]}
 async function asset(id,parent,key,pos,reflect=false){const a=await loadImage(path.join(source,key+'.png')),m=meta[key],cv=createCanvas(a.width,a.height),ctx=cv.getContext('2d');if(reflect){ctx.translate(a.width,0);ctx.scale(-1,1)}ctx.drawImage(a,0,0);fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));bones[id]=[parent,...pos];parts.push({id,path:id+'.png',pivot:[reflect?a.width-m.pivot[0]:m.pivot[0],m.pivot[1]],license:'Original project sprite asset or new original render'});}
 const legs={},arms={};
 for(const k of ['far','near']){const q=view[k],spread=side?(k==='far'?-3:3):0,b=q.boot,split=10,t=q.thigh;add(k+'Thigh','hip',t,[t.u+spread,t.v]);add(k+'Shin',k+'Thigh',{...b,height:split},[b.u+spread,b.v]);add(k+'Foot','root',{...b,y:b.y+split,height:b.height-split,pivotY:0},[b.u+spread,b.v+split-b.pivotY]);legs[k]={hip:bones[k+'Thigh'].slice(1),knee:bones[k+'Shin'].slice(1),ankle:bones[k+'Foot'].slice(1)};
  add(k+'Upper','chest',q.upper);add(k+'Glove',k+'Upper',q.glove);const sh=bones[k+'Upper'].slice(1),el=bones[k+'Glove'].slice(1);arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:palm(q.glove)};
 }
 await asset('torso','chest',actor+'-torso-'+(side?'right':back?'up':'down'),map(diagonal?49:48,68),mirror);
 await asset('head','chest',actor+'-head-'+canon,map(diagonal?49:48,53),mirror);
 const heading=[90,45,0,-45,-90,-135,180,135][di],direction=[Math.cos(rad(heading)),Math.sin(rad(heading))],delta=direction.map((a,i)=>a*(i===0?12:8)*scale);

 const mapScale=side?.70:diagonal?.86:1,mapGrip=10*mapScale,gripSide=sign*(side?-1:1);
 const initialMap=[cx+direction[0]*5,cy-5];await asset('mapHeld','root','vann-map',initialMap,false);
 const body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','torso','nearUpper'];
 const layers=back?['mapHeld','farGlove','nearGlove',...body,'head']:[...body,'mapHeld','farGlove','nearGlove','head'];
 const walkStart=120,mid=400,walkEnd=680,proofs={};
 function make(kind){
 const walk=kind==='walk',rest=kind==='rest_sit',talk=kind==='talk',read=kind==='map_read',cancel=kind==='map_cancel',duration=walk?920:rest?1440:read?1440:cancel?920:talk?1080:1200,ticks=Array.from({length:Math.floor(duration/10)+1},(_,i)=>i*10),tracks={},values={},put=(k,x)=>(values[k]??=[]).push(x),samples=[];
 const mapProgress=t=>read?curve([[0,0],[160,.35],[320,1],[880,1],[1120,0],[1440,0]],t)[0]:cancel?curve([[0,0],[200,.25],[360,.35],[580,0],[920,0]],t)[0]:0;
 for(const t of ticks){
  const u=mapProgress(t),bend=rest?curve([[0,0],[240,.2],[560,1],[1000,1],[1280,0],[1440,0]],t)[0]:0,walkPhase=walk?clamp((t-walkStart)/(walkEnd-walkStart)):0,rootPos=delta.map(d=>d*walkPhase);
  const dip=walk?curve([[0,3],[120,4],[260,6],[400,4],[540,6],[680,4],[920,3]],t)[0]:2+9*bend+2*u+(kind==='idle'?Math.sin(t/1200*2*Math.PI)*.7:0),lean=sign*(rest?bend*7:read?u*4:cancel?u*3:talk?curve([[0,0],[320,3],[600,-1],[1080,0]],t)[0]:0);
  put('actorRoot.x',rootPos[0]);put('actorRoot.y',rootPos[1]);put('hip.y',dip);put('chest.r',lean);
  put('head.r',sign*(read||cancel?u*5:rest?bend*4:talk?curve([[0,0],[200,-4],[470,3],[1080,0]],t)[0]:kind==='idle'?Math.sin(t/1200*2*Math.PI)*1.5:0));
  for(const k of ['near','far']){const l=legs[k],p=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0,lift=p>0&&p<1?Math.sin(Math.PI*p)*3:0,target=[l.ankle[0]+delta[0]*p,l.ankle[1]+delta[1]*p-lift],hip=[l.hip[0]+rootPos[0],l.hip[1]+rootPos[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],kSign=side?sign:k==='near'?sign:-sign;
   const [a,b]=solve(hip,target,A,B,kSign,actor+' '+dir+' '+kind+' leg '+k+' '+t);put(k+'Thigh.r',a);put(k+'Shin.r',b-a);put(k+'Foot.x',target[0]-l.ankle[0]);put(k+'Foot.y',target[1]-l.ankle[1]);}
  const chest=[cx+rootPos[0],cy+rootPos[1]+dip,lean],joint={};
  for(const k of ['near','far']){const a=arms[k],sh=point(chest,a.sh[0]-cx,a.sh[1]-cy),rest=point([...sh,lean],a.A[0]+a.B[0],a.A[1]+a.B[1]),max=Math.hypot(...a.A)+Math.hypot(...a.B)-.08,min=Math.abs(Math.hypot(...a.A)-Math.hypot(...a.B))+.08;joint[k]={a,sh,rest,max,min};}
  // The map is a physical picture prop with a common center found inside both
  // arm reachable regions. No fake reading or clipping through hands.
  const ideal=[cx+rootPos[0]+direction[0]*9,cy+rootPos[1]+dip-5+direction[1]*3],grips={near:[gripSide*mapGrip,0],far:[-gripSide*mapGrip,0]};let best=null,cost=Infinity;
  for(let dy=-12;dy<=12;dy+=1)for(let dx=-14;dx<=14;dx+=1){const m=[ideal[0]+dx,ideal[1]+dy];if(['near','far'].every(k=>{const h=[m[0]+grips[k][0],m[1]],j=joint[k],d=hyp(h,j.sh);return d>=j.min&&d<=j.max})){const q=dx*dx+dy*dy;if(q<cost){cost=q;best=m}}}
  if(!best)throw Error('map grip impossible '+dir+' '+t);
  put('mapHeld.x',best[0]-initialMap[0]);put('mapHeld.y',best[1]-initialMap[1]);put('mapHeld.scaleX',mapScale);put('mapHeld.scaleY',.9);
  const expected={t,near:null,far:null,map:best,grips};
  for(const k of ['near','far']){const {a,sh,rest,max,min}=joint[k];let goal=rest;
   if(walk){const angle=sign*(k==='near'?1:-1)*Math.sin((t-walkStart)/(walkEnd-walkStart)*Math.PI*2)*25;put(k+'Upper.r',angle);put(k+'Glove.r',-angle*.45);continue}
   if(read||cancel)goal=[lerp(rest[0],best[0]+grips[k][0],u),lerp(rest[1],best[1],u)];
   else if(rest){goal=[lerp(rest[0],sh[0]+(k==='near'?sign:-sign)*max*.48,bend),lerp(rest[1],sh[1]+max*.66,bend)];}
   else if(talk&&k==='near'){const v=curve([[0,0],[220,.2],[420,1],[720,.7],[1080,0]],t)[0];goal=[lerp(rest[0],sh[0]+sign*max*.72,v),lerp(rest[1],sh[1]+max*.34,v)]}
   const d=hyp(sh,goal);if(d>max||d<min){const q=clamp((d-min)/(max-min))*(max-min)+min,ang=d>1e-9?Math.atan2(goal[1]-sh[1],goal[0]-sh[0]):0;goal=[sh[0]+Math.cos(ang)*q,sh[1]+Math.sin(ang)*q]}
   const [a1,a2]=solve(sh,goal,a.A,a.B,k==='near'?sign:-sign,actor+' '+dir+' '+kind+' arm '+k+' '+t);put(k+'Upper.r',a1-lean);put(k+'Glove.r',a2-a1);expected[k]=goal;
  }
  samples.push(expected);
 }
 for(const [k,a] of Object.entries(values)){const nums=k.endsWith('.r')?unwrap(a.slice()):a;tracks[k]=ticks.map((t,i)=>[t,nums[i]])}
 tracks['mapHeld.alpha']=read?[[0,0,'step'],[320,1,'step'],[880,1,'step'],[890,0,'step'],[1440,0,'step']]:[[0,0],[duration,0]];
 proofs[kind]={samples,walk,read,cancel};return {duration,loop:kind==='idle',tracks,events:read?[{name:'map_opened',tick:320},{name:'map_closed',tick:890}]:cancel?[{name:'cancel',tick:360}]:rest?[{name:'rest_pose',tick:560}]:walk?[{name:'step_a',tick:mid},{name:'step_b',tick:walkEnd}]:[]};
 }
 const clips=Object.fromEntries(['idle','walk','talk','rest_sit','map_read','map_cancel'].map(k=>[k,make(k)]));
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){const {samples,walk,read,cancel}=proofs[name],imgs=[],unique=new Set();let foot=0,support=0,grip=0,cancelAlpha=0,mapVisibleFrames=0,visibleOutside=0;
 for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));const phase=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0;if(phase===0||phase===1)support=Math.max(support,hyp(f,[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase]));}
 const alpha=(p.layers.find(l=>l.id==='mapHeld')?.color[3]??0);if(cancel)cancelAlpha=Math.max(cancelAlpha,alpha);if(read&&alpha>.5){const map=p.bones.mapHeld;mapVisibleFrames++;if(t<320||t>=890)visibleOutside++;for(const k of ['near','far'])grip=Math.max(grip,hyp(point(p.bones[k+'Glove'],...arms[k].B),[map[0]+samples[Math.floor(t/10)].grips[k][0],map[1]]));}
 }
 if(foot>.8||support>1e-6||grip>.55||cancelAlpha>1e-8||visibleOutside>0||(read&&mapVisibleFrames<100))throw Error(JSON.stringify({dir,name,foot,support,grip,cancelAlpha,mapVisibleFrames,visibleOutside}));
 for(let t=0;t<c.duration;t+=40){ctx.imageSmoothingEnabled=false;draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'))}
 frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,foot,support,grip,cancelAlpha,mapVisibleFrames,visibleOutside};
 }
 results[dir]={sdk:sdk.metrics,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,sourceSha256:sha(fs.readFileSync(atlasPath)),base:'044b3a342ed512b6daf0f3629c3009b348b70e58',identity:'traveler_forest existing POI appearance candidate, not additional NPC or state',directions:results},null,2)+'\n');console.log(actor,'8 true direction projects');
}
