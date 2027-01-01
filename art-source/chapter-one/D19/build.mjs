import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t;
const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));const a=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(a),s[1]+L1*Math.sin(a)],b=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(a)-a0,deg(b)-b0]}
for(const [actor,n,scale] of [['hunter',12,1]]){
const atlasPath='public/assets/actors/residents/'+n+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,n),out=path.join(root,actor),frames={},results={};fs.mkdirSync(out,{recursive:true});
for(const [di,dir] of dirs.entries()){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 let view=side?skin.side:back?skin.back:skin.front;
 if(diagonal){const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-'+actor+'-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const map=(u,v)=>[192+(mirror?48-u:u-48)*scale,192+(v-94)*scale],cx=192,cy=192-26*scale;
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',cx,cy],chest:['hip',cx,cy]},parts=[];
 function add(id,parent,q,at=null){const W=Math.max(2,Math.round(q.width*scale)),H=Math.max(2,Math.round(q.height*scale)),cv=createCanvas(W+2,H+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(W+2,0);ctx.scale(-1,1);}ctx.drawImage(atlas,q.x,q.y,q.width,q.height,1,1,W,H);
  if(id.endsWith('Upper')||id.endsWith('Glove')){const d=ctx.getImageData(0,0,cv.width,cv.height);for(let k=0;k<d.data.length;k+=4){const R=d.data[k],G=d.data[k+1],B=d.data[k+2];if(d.data[k+3]>0&&(id.endsWith('Upper')||Math.floor(k/4/cv.width)<5)&&Math.max(R,G,B)>50){const l=(R+G+B)/3;d.data[k]=Math.min(255,l*.54+30);d.data[k+1]=Math.min(255,l*.50+27);d.data[k+2]=Math.min(255,l*.40+21)}}ctx.putImageData(d,0,0)}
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


 const pointArm=side?'far':'near',pa=arms[pointArm],fullDip=14,fullLean=sign*10,fullShift=[direction[0]*2,direction[1]],ch=[cx+fullShift[0],cy+fullShift[1]+fullDip,fullLean],
 fullShoulder=point(ch,pa.sh[0]-cx,pa.sh[1]-cy),reach=Math.hypot(...pa.A)+Math.hypot(...pa.B)-.14,min=Math.abs(Math.hypot(...pa.A)-Math.hypot(...pa.B))+.14;
 const desired=[cx+direction[0]*13+(Math.abs(direction[0])<.2?sign*8:0),190+direction[1]*2],candidates=[];
 for(let y=182;y<=195;y++)for(let x=178;x<=207;x++){const d=hyp(fullShoulder,[x,y]);if(d>=min&&d<=reach)candidates.push({p:[x,y],cost:hyp([x,y],desired)+.1*Math.abs(x-cx)})}
 candidates.sort((a,b)=>a.cost-b.cost);if(!candidates.length)throw Error('footprint physically unreachable '+dir);
 const ground=candidates[0].p;await asset('footprints','root','hunter-footprints',ground,false);
 const body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','torso','nearUpper'],layers=back?['footprints','farGlove',...body,'nearGlove','head']:['footprints',...body,'farGlove','nearGlove','head'];
 const walkStart=120,mid=400,walkEnd=680,proofs={};
 function make(kind){
 const idle=kind==='idle',walk=kind==='walk',stealth=kind==='track_step',crouch=kind==='crouch_watch',inspect=kind==='inspect_track',cancel=kind==='track_cancel',talk=kind==='talk',duration=walk||stealth?960:inspect?1520:cancel?920:crouch?1440:talk?1080:1200,ticks=Array.from({length:Math.floor(duration/10)+1},(_,i)=>i*10),tracks={},values={},put=(k,x)=>(values[k]??=[]).push(x),samples=[];
 for(const t of ticks){const p=walk||stealth?clamp((t-walkStart)/(walkEnd-walkStart)):0,u=inspect?curve([[0,0],[240,.25],[560,1],[840,1],[1140,0],[1520,0]],t)[0]:cancel?curve([[0,0],[220,.2],[360,.36],[600,0],[920,0]],t)[0]:crouch?curve([[0,0],[320,1],[1040,1],[1440,0]],t)[0]:stealth?.65:0,rootPos=[delta[0]*p+fullShift[0]*u,delta[1]*p+fullShift[1]*u],
 dip=(walk||stealth?curve([[0,3],[120,4],[260,6],[400,4],[540,6],[680,4],[960,3]],t)[0]:2)+(idle?.7*(1-Math.cos(t/1200*Math.PI*2)):0)+(inspect||cancel||crouch?12*u:stealth?4.2:0),lean=sign*((idle?1.3*Math.sin(t/1200*2*Math.PI):0)+inspect||cancel||crouch?10*u:stealth?5:talk?curve([[0,0],[320,3],[600,-2],[1080,0]],t)[0]:0);
 put('actorRoot.x',rootPos[0]);put('actorRoot.y',rootPos[1]);put('hip.y',dip);put('chest.r',lean);put('head.r',sign*((idle?2.7*Math.sin(t/1200*2*Math.PI):0)+inspect||cancel?u*6:crouch?Math.sin(t/1440*2*Math.PI)*4:talk?curve([[0,0],[250,-4],[620,3],[1080,0]],t)[0]:0));
 for(const k of ['near','far']){const l=legs[k],phase=walk||stealth?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0,lift=phase>0&&phase<1?Math.sin(Math.PI*phase)*(stealth?1.5:3):0,target=[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase-lift],hip=[l.hip[0]+rootPos[0],l.hip[1]+rootPos[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],bend=side?sign:k==='near'?-sign:sign;const [a,b]=solve(hip,target,A,B,bend,actor+' '+dir+' '+kind+' foot '+k+' '+t);put(k+'Thigh.r',a);put(k+'Shin.r',b-a);put(k+'Foot.x',target[0]-l.ankle[0]);put(k+'Foot.y',target[1]-l.ankle[1]);}
 const chest=[cx+rootPos[0],cy+rootPos[1]+dip,lean];let chosen=null;
 for(const k of ['near','far']){const a=arms[k],sh=point(chest,a.sh[0]-cx,a.sh[1]-cy),rest=point([...sh,lean],a.A[0]+a.B[0],a.A[1]+a.B[1]),max=Math.hypot(...a.A)+Math.hypot(...a.B)-.02,min=Math.abs(Math.hypot(...a.A)-Math.hypot(...a.B))+.02;let goal=rest;
 if(walk||stealth){const angle=sign*(k==='near'?1:-1)*Math.sin((t-walkStart)/(walkEnd-walkStart)*Math.PI*2)*(stealth?12:24);put(k+'Upper.r',angle);put(k+'Glove.r',-angle*.45);continue}
 if((inspect||cancel)&&k===pointArm)goal=[lerp(rest[0],ground[0],u),lerp(rest[1],ground[1],u)];
 else if(crouch||((inspect||cancel)&&k!==pointArm))goal=[lerp(rest[0],sh[0]+(k==='near'?sign:-sign)*max*.4,u),lerp(rest[1],sh[1]+max*.65,u)];
 else if(talk&&k==='near'){const v=curve([[0,0],[240,.2],[420,1],[720,.7],[1080,0]],t)[0];goal=[lerp(rest[0],sh[0]+sign*max*.73,v),lerp(rest[1],sh[1]+max*.35,v)]}
 const d=hyp(sh,goal);if(d>max||d<min){const v=clamp((d-min)/(max-min))*(max-min)+min,ang=d>1e-9?Math.atan2(goal[1]-sh[1],goal[0]-sh[0]):0;goal=[sh[0]+Math.cos(ang)*v,sh[1]+Math.sin(ang)*v]}
 const [a1,a2]=solve(sh,goal,a.A,a.B,k==='near'?sign:-sign,actor+' '+dir+' '+kind+' '+k+' '+t);put(k+'Upper.r',a1-lean);put(k+'Glove.r',a2-a1);if(k===pointArm)chosen=goal;
 }
 put('footprints.alpha',inspect||cancel?1:0);samples.push({t,target:chosen,u});
 }
 for(const [k,a] of Object.entries(values)){const nums=k.endsWith('.r')?unwrap(a.slice()):a;tracks[k]=ticks.map((t,i)=>[t,nums[i]])}
 proofs[kind]={samples,walk:walk||stealth,inspect,cancel};return {duration,loop:idle,tracks,events:inspect?[{name:'track_touch',tick:560},{name:'withdraw',tick:840}]:cancel?[{name:'cancel',tick:360}]:walk||stealth?[{name:'step_a',tick:mid},{name:'step_b',tick:walkEnd}]:[]};
 }
 const clips=Object.fromEntries(['idle','walk','talk','crouch_watch','track_step','inspect_track','track_cancel'].map(k=>[k,make(k)]));
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){const {samples,walk,inspect,cancel}=proofs[name],imgs=[],unique=new Set();let foot=0,support=0,contact=0,groundDrift=0,cancelGap=Infinity;
 for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));const phase=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0;if(phase===0||phase===1)support=Math.max(support,hyp(f,[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase]));}
 groundDrift=Math.max(groundDrift,hyp(p.bones.footprints,ground));if(inspect&&t>=560&&t<=840)contact=Math.max(contact,hyp(point(p.bones[pointArm+'Glove'],...arms[pointArm].B),p.bones.footprints));if(cancel)cancelGap=Math.min(cancelGap,hyp(point(p.bones[pointArm+'Glove'],...arms[pointArm].B),p.bones.footprints));}
 if(foot>.8||support>1e-6||groundDrift>1e-6||contact>.6||(cancel&&cancelGap<2.5))throw Error(JSON.stringify({dir,name,ground,foot,support,contact,groundDrift,cancelGap}));
 for(let t=0;t<c.duration;t+=40){ctx.imageSmoothingEnabled=false;draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'))}
 frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,foot,support,contact,groundDrift,cancelGap:cancel?cancelGap:null};
 }
 results[dir]={sdk:sdk.metrics,ground,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,sourceSha256:sha(fs.readFileSync(atlasPath)),base:'044b3a342ed512b6daf0f3629c3009b348b70e58',directions:results},null,2)+'\n');console.log(actor,'8 direction projects');
}
