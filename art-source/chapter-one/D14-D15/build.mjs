import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t;
const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));const a=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(a),s[1]+L1*Math.sin(a)],b=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(a)-a0,deg(b)-b0]}
const targetOnly=process.argv[2];
for(const [actor,n,scale] of [['farmer',8,1],['child',12,.72]]){
if(targetOnly&&targetOnly!==actor)continue;
const farm=actor==='farmer',atlasPath='public/assets/actors/residents/'+n+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,n),out=path.join(root,actor),frames={},results={};fs.mkdirSync(out,{recursive:true});
for(const [di,dir] of dirs.entries()){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right';
 let view=side?skin.side:back?skin.back:skin.front;
 if(diagonal){const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-'+actor+'-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const map=(u,v)=>[192+(mirror?48-u:u-48)*scale,192+(v-94)*scale],cx=192,cy=192-26*scale;
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',cx,cy],chest:['hip',cx,cy]},parts=[];
 function add(id,parent,q,at=null){const W=Math.max(2,Math.round(q.width*scale)),H=Math.max(2,Math.round(q.height*scale)),cv=createCanvas(W+2,H+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(W+2,0);ctx.scale(-1,1);}ctx.drawImage(atlas,q.x,q.y,q.width,q.height,1,1,W,H);
  if(farm&&(id.endsWith('Upper')||id.endsWith('Glove'))){const d=ctx.getImageData(0,0,cv.width,cv.height);for(let k=0;k<d.data.length;k+=4){const R=d.data[k],G=d.data[k+1],B=d.data[k+2];if(d.data[k+3]>0&&(id.endsWith('Upper')||Math.floor(k/4/cv.width)<5)&&Math.max(R,G,B)>50){const l=(R+G+B)/3;d.data[k]=Math.min(255,l*.90+78);d.data[k+1]=Math.min(255,l*.85+65);d.data[k+2]=Math.min(255,l*.75+45)}}ctx.putImageData(d,0,0)}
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
 const toolAngle=sign*({down:112,se:97,right:85,ne:100,up:125})[canon],toolRest=[cx+sign*1,cy-8],grip2=[0,sign===1?8:8],blade=[sign*(19-meta['farmer-hoe']?.pivot[0]||0),10-(meta['farmer-hoe']?.pivot[1]||0)];
 const groundGrip=[cx+sign*2,cy+4],soil=point([...groundGrip,toolAngle],...blade);
 const harvest=[cx+sign*(side?7:10),cy+(side?12:16)],nearpalm=bones.nearGlove.slice(1).map((a,i)=>a+arms.near.B[i]);
 if(farm){
  await asset('soilPatch','root','soil-patch',soil);
  await asset('hoe','root','farmer-hoe',toolRest,mirror);
  await asset('cropGround','root','mature-crop',harvest);
  await asset('cropHeld','nearGlove','mature-crop',nearpalm);
 } else {
  await asset('ballHeld','nearGlove','child-ball',nearpalm);
  await asset('ballFree','root','child-ball',nearpalm);
 }
 const body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','torso','nearUpper'],layers=back?[...(farm?['soilPatch','cropGround','hoe','cropHeld']:['ballFree','ballHeld']),'farGlove','nearGlove',...body,'head']: [ ...(farm?['soilPatch','cropGround']:['ballFree']),...body,'head',...(farm?['hoe','cropHeld']:['ballHeld']),'farGlove','nearGlove'];
 const proofs={},walkStart=120,mid=360,walkEnd=600,cropAt=560,hoeAt=560;
 function make(kind){
 const walk=kind==='walk'||kind==='run_play',fast=kind==='run_play',hoe=kind==='hoe_soil',harvestClip=kind==='harvest_crop',cancel=kind==='work_cancel'||kind==='play_cancel',ball=kind==='ball_bounce',talk=kind==='talk';
 const duration=walk?840:hoe?1120:harvestClip?1240:ball?1240:cancel?760:talk?1000:960,ticks=Array.from({length:Math.floor(duration/10)+1},(_,i)=>i*10),tracks={},values={};const put=(k,x)=>(values[k]??=[]).push(x);
 const dipKeys=hoe?[[0,2],[240,5],[hoeAt,8],[720,6],[1120,2]]:harvestClip?[[0,0],[320,9],[cropAt,12],[800,8],[1040,0],[1240,0]]:walk?[[0,3],[120,4],[240,6],[360,4],[480,6],[600,4],[840,3]]:cancel&&farm?[[0,0],[320,6],[560,0],[760,0]]:[[0,0]];
 const toolKeys=hoe?[[0,...toolRest,sign*7],[200,cx+sign*1,cy-12,sign*-20],[360,cx+sign*1,cy-8,sign*15],[hoeAt,...groundGrip,toolAngle],[640,...groundGrip,toolAngle],[840,cx+sign*2,cy-6,sign*30],[1120,...toolRest,sign*7]]:[[0,...toolRest,0]];
 const handTargets={};
 function solveArm(k,sh,goal,lean,t,exact=false){
  const a=arms[k],min=Math.abs(Math.hypot(...a.A)-Math.hypot(...a.B))+.02,max=Math.hypot(...a.A)+Math.hypot(...a.B)-.02,d=hyp(sh,goal);
  if((d>max||d<min)&&!exact){const v=clamp((d-min)/(max-min))*(max-min)+min,ang=d>1e-9?Math.atan2(goal[1]-sh[1],goal[0]-sh[0]):Math.PI/2;goal=[sh[0]+Math.cos(ang)*v,sh[1]+Math.sin(ang)*v]}
  const [q1,q2]=solve(sh,goal,a.A,a.B,k==='near'?sign:-sign,actor+' '+dir+' '+kind+' '+k+' '+t);put(k+'Upper.r',q1-lean);put(k+'Glove.r',q2-q1);return goal;
 }
 for(const t of ticks){
  const phase=walk?clamp((t-walkStart)/(walkEnd-walkStart)):0,rootPos=delta.map(d=>d*phase),dip=curve(dipKeys,t)[0]*(!farm?.72:1),lean=sign*(hoe?curve([[0,0],[240,-4],[hoeAt,7],[1120,0]],t)[0]:harvestClip?curve([[0,0],[320,5],[cropAt,8],[1040,0]],t)[0]:fast?5:kind==='idle'?Math.sin(t/duration*Math.PI*2)*1.7:0);
  put('actorRoot.x',rootPos[0]);put('actorRoot.y',rootPos[1]);put('hip.y',dip);put('chest.r',lean);put('head.r',sign*(talk?curve([[0,0],[240,-3],[480,3],[1000,0]],t)[0]:-lean/Math.max(1,Math.abs(sign))*.35));
  for(const k of ['near','far']){const l=legs[k],p=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0,lift=p>0&&p<1?Math.sin(Math.PI*p)*(fast?3.5:2.5)*scale:0,target=[l.ankle[0]+delta[0]*p,l.ankle[1]+delta[1]*p-lift],hip=[l.hip[0]+rootPos[0],l.hip[1]+rootPos[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],bend=side?sign:k==='near'?sign:-sign;const [a,b]=solve(hip,target,A,B,bend,actor+' '+dir+' '+kind+' foot '+k+' '+t);put(k+'Thigh.r',a);put(k+'Shin.r',b-a);put(k+'Foot.x',target[0]-l.ankle[0]);put(k+'Foot.y',target[1]-l.ankle[1]);}
  const chest=[cx+rootPos[0],cy+rootPos[1]+dip,lean],tool=curve(toolKeys,t);
  if(farm){put('hoe.x',tool[0]-toolRest[0]);put('hoe.y',tool[1]-toolRest[1]);put('hoe.r',tool[2]);}
  for(const k of ['near','far']){
   const a=arms[k],sh=point(chest,a.sh[0]-cx,a.sh[1]-cy),rest=point([...sh,lean],a.A[0]+a.B[0],a.A[1]+a.B[1]);
   let goal=rest,exact=false;
   if(walk){const angle=sign*(k==='near'?1:-1)*Math.sin((t-walkStart)/480*Math.PI*2)*(fast?32:22);put(k+'Upper.r',angle);put(k+'Glove.r',-angle*.45);continue}
   if(hoe){goal=k==='near'?tool.slice(0,2):point(tool,...grip2);exact=true;}
   if(harvestClip&&k==='near'){const z=curve([[0,0],[260,0],[cropAt,1],[700,.55],[920,0],[1240,0]],t)[0];goal=[lerp(rest[0],harvest[0],z),lerp(rest[1],harvest[1],z)];exact=t===cropAt;}
   if((talk||ball||cancel&&!farm)&&k==='near'){
    const z=ball?curve([[0,0],[160,.4],[320,1],[580,.2],[800,.3],[960,1],[1120,0]],t)[0]:cancel?curve([[0,0],[200,.3],[320,.35],[560,0]],t)[0]:curve([[0,0],[300,.8],[600,1],[900,0]],t)[0];
    goal=[lerp(rest[0],sh[0]+sign*7*scale,z),lerp(rest[1],sh[1]+5*scale,z)];
   }
   const g=solveArm(k,sh,goal,lean,t,exact);
   if(k==='near')handTargets[t]=g;
  }
 }
 if(!farm&&ball){
  const release=320,firstFloor=600,catchAt=960,releasePos=handTargets[release],catchPos=handTargets[catchAt],floor=[cx+direction[0]*19+sign*8,192+direction[1]*5-6];
  for(const t of ticks){let q=releasePos;if(t>=release&&t<=firstFloor){const z=(t-release)/(firstFloor-release);q=[lerp(releasePos[0],floor[0],z),lerp(releasePos[1],floor[1],z)-12*Math.sin(Math.PI*z)]}else if(t>firstFloor&&t<=catchAt){const z=(t-firstFloor)/(catchAt-firstFloor);q=[lerp(floor[0],catchPos[0],z),lerp(floor[1],catchPos[1],z)-15*Math.sin(Math.PI*z)]}else if(t>catchAt)q=catchPos;
   put('ballFree.x',q[0]-nearpalm[0]);put('ballFree.y',q[1]-nearpalm[1]);}
  proofs.ball={releasePos,catchPos,floor};
 }
 for(const [k,a] of Object.entries(values)){const nums=k.endsWith('.r')?unwrap(a.slice()):a;tracks[k]=ticks.map((t,i)=>[t,nums[i]])}
 if(farm){tracks['soilPatch.alpha']=[[0,(hoe||harvestClip||cancel)?1:0]];tracks['soilPatch.x']=[[0,hoe?0:harvest[0]-soil[0]]];tracks['soilPatch.y']=[[0,hoe?0:harvest[1]-soil[1]]];tracks['hoe.alpha']=[[0,hoe?1:0]];tracks['cropGround.alpha']=harvestClip?[[0,1,'step'],[cropAt,0,'step']]:[[0,cancel?1:0]];tracks['cropHeld.alpha']=harvestClip?[[0,0,'step'],[cropAt,1,'step']]:[[0,0]];}
 else {tracks['ballHeld.alpha']=ball?[[0,1,'step'],[320,0,'step'],[960,1,'step']]:[[0,cancel?1:0]];tracks['ballFree.alpha']=ball?[[0,0,'step'],[320,1,'step'],[960,0,'step']]:[[0,0]];tracks['ballFree.r']=ball?[[0,0],[600,180],[960,360]]:[[0,0]]}
 proofs[kind]={walk,hoe,harvestClip,cancel,ball};return {duration,loop:false,tracks,events:walk?[{name:'step_a',tick:mid},{name:'step_b',tick:walkEnd}]:hoe?[{name:'soil_contact',tick:hoeAt}]:harvestClip?[{name:'crop_grip',tick:cropAt}]:ball?[{name:'release',tick:320},{name:'bounce',tick:600},{name:'catch',tick:960}]:cancel?[{name:'cancel',tick:320}]:[]};
 }
 const clips=farm?{idle:make('idle'),walk:make('walk'),talk:make('talk'),hoe_soil:make('hoe_soil'),harvest_crop:make('harvest_crop'),work_cancel:make('work_cancel')}:{idle:make('idle'),walk:make('walk'),talk:make('talk'),run_play:make('run_play'),ball_bounce:make('ball_bounce'),play_cancel:make('play_cancel')};
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};const vis=(p,k)=>p.layers.some(l=>l.id===k&&l.color[3]>.01);
 for(const [name,c] of Object.entries(j.clips)){const {walk,hoe,harvestClip,cancel,ball}=proofs[name],imgs=[],unique=new Set();let grip=0,foot=0,support=0,contact=0,plant=0;
  for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));const phase=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0;if(phase===0||phase===1)support=Math.max(support,hyp(f,[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase]));}
   const hand=point(p.bones.nearGlove,...arms.near.B);
   if(hoe){grip=Math.max(grip,hyp(hand,p.bones.hoe),hyp(point(p.bones.farGlove,...arms.far.B),point(p.bones.hoe,...grip2)));if(t>=hoeAt&&t<=640)contact=Math.max(contact,hyp(point(p.bones.hoe,...blade),soil));}
   if(harvestClip){plant=Math.max(plant,hyp(p.bones.cropGround,harvest));if(vis(p,'cropGround')!==(t<cropAt)||vis(p,'cropHeld')!==(t>=cropAt))throw Error('crop false transfer');if(t===cropAt)contact=Math.max(contact,hyp(hand,harvest));if(t>=cropAt)grip=Math.max(grip,hyp(hand,p.bones.cropHeld));}
   if(cancel&&farm&&(vis(p,'cropHeld')||!vis(p,'cropGround')||vis(p,'hoe')))throw Error('cancel changed crop');
   if(ball){if(vis(p,'ballHeld')!==(t<320||t>=960)||vis(p,'ballFree')!==(t>=320&&t<960))throw Error('incorrect ball visibility');if(t===320||t===960)contact=Math.max(contact,hyp(hand,p.bones.ballFree));if(t===600)plant=Math.max(plant,hyp(p.bones.ballFree,proofs.ball.floor));}
   if(cancel&&!farm&&(vis(p,'ballFree')||!vis(p,'ballHeld')))throw Error('cancel released ball');
  }
  if(grip>.35||contact>.5||foot>.8||support>1e-5||plant>1e-5)throw Error(JSON.stringify({actor,dir,name,grip,foot,support,contact,plant}));
  for(let t=0;t<c.duration;t+=40){draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'))}
  frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,grip,foot,support,contact,plant};
 }
 results[dir]={sdk:sdk.metrics,delta,soil,harvest,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,sourceSha256:sha(fs.readFileSync(atlasPath)),scale,base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',directions:results},null,2)+'\n');console.log(actor,'8 direction projects');
}
