import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {runnerImport} from 'vite';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'parts-receipt.json')));
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindResidentSkin}=(await runnerImport(path.resolve('src/assets/atlases/hero-parts.ts'),{configFile:false})).module;
const dirs=['down','se','right','ne','up','nw','left','sw'],size=[384,384],offset=[144,98],sha=b=>createHash('sha256').update(b).digest('hex'),rad=a=>a*Math.PI/180,deg=a=>a*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],hyp=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,t)=>a+(b-a)*t;
const curve=(keys,t)=>{if(t<=keys[0][0])return keys[0].slice(1);for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const a=keys[i-1],b=keys[i],q=(t-a[0])/(b[0]-a[0]);return a.slice(1).map((x,k)=>lerp(x,b[k+1],q))}return keys.at(-1).slice(1)};
const unwrap=a=>{for(let i=1;i<a.length;i++){while(a[i]-a[i-1]>180)a[i]-=360;while(a[i]-a[i-1]<-180)a[i]+=360}return a};
function solve(s,g,A,B,sign,label){const a0=deg(Math.atan2(A[1],A[0])),b0=deg(Math.atan2(B[1],B[0])),L1=Math.hypot(...A),L2=Math.hypot(...B),dx=g[0]-s[0],dy=g[1]-s[1],R=Math.hypot(dx,dy);if(R>L1+L2+.00001||R<Math.abs(L1-L2)-.00001)throw Error('unreachable '+label+' '+JSON.stringify({R,L1,L2,s,g}));const a=Math.atan2(dy,dx)+sign*Math.acos(Math.min(1,Math.max(-1,(R*R+L1*L1-L2*L2)/(2*R*L1)))),e=[s[0]+L1*Math.cos(a),s[1]+L1*Math.sin(a)],b=Math.atan2(g[1]-e[1],g[0]-e[0]);return [deg(a)-a0,deg(b)-b0]}
for(const [actor,n] of [['tom',12],['pip',13]]){
const atlasPath='public/assets/actors/residents/'+n+'-parts.png',atlas=await loadImage(atlasPath),skin=bindResidentSkin(atlas,n),out=path.join(root,actor),frames={},results={};fs.mkdirSync(out,{recursive:true});
for(const [di,dir] of dirs.entries()){
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,canon=({left:'right',sw:'se',nw:'ne'})[dir]??dir,back=['up','ne'].includes(canon),diagonal=['se','ne'].includes(canon),side=canon==='right',pip=actor==='pip';
 let view=side?skin.side:back?skin.back:skin.front,head=atlas;
 if(diagonal){const id=actor+'-'+canon;head=await loadImage(path.join(source,id+'.png'));const move=(p,dx,dy)=>({...p,u:p.u+dx,v:p.v+dy});view={...view,head:{x:0,y:0,width:head.width,height:head.height,pivotX:meta[id].pivot[0],pivotY:meta[id].pivot[1],u:49,v:53},scarf:move(view.scarf,1,0),coat:move(view.coat,1,0),torso:move(view.torso,1,0),near:{upper:move(view.near.upper,-3,1),glove:move(view.near.glove,-3,1),thigh:move(view.near.thigh,-2,0),boot:move(view.near.boot,-1,0)},far:{upper:move(view.far.upper,3,-1),glove:move(view.far.glove,3,-1),thigh:move(view.far.thigh,2,0),boot:move(view.far.boot,1,0)}};}
 const tmp=path.join(root,'.source-'+actor+'-'+dir),project=path.join(out,dir);fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
 const bones={root:[null,192,192],actorRoot:['root',192,192],hip:['actorRoot',192,166],chest:['hip',192,166]},parts=[];
 function add(id,parent,q,at=null,sheet=atlas){const cv=createCanvas(q.width+2,q.height+2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;if(mirror){ctx.translate(q.width+2,0);ctx.scale(-1,1);}ctx.drawImage(sheet,q.x,q.y,q.width,q.height,1,1,q.width,q.height);const [u,v]=at??[q.u,q.v];bones[id]=[parent,offset[0]+(mirror?96-u:u),offset[1]+v];fs.writeFileSync(path.join(tmp,id+'.png'),cv.toBuffer('image/png'));parts.push({id,path:id+'.png',pivot:[1+(mirror?q.width-q.pivotX:q.pivotX),1+q.pivotY],license:'Pixel Isekai original resident parts and authentic diagonal head'});}
 function palm(q){const cv=createCanvas(q.width,q.height),ctx=cv.getContext('2d');ctx.drawImage(atlas,q.x,q.y,q.width,q.height,0,0,q.width,q.height);const d=ctx.getImageData(0,0,q.width,q.height).data;let x=0,y=0,n=0;for(let i=5;i<q.height;i++)for(let j=0;j<q.width;j++){const k=(i*q.width+j)*4,R=d[k],G=d[k+1],B=d[k+2];if(d[k+3]>80&&R>=120&&G>=65&&R>G*1.06&&R>B*1.12){x+=j;y+=i;n++}}if(!n)throw Error('palm missing '+dir);return [sign*(x/n-q.pivotX),y/n-q.pivotY]}
 const legs={},arms={};
 for(const k of ['far','near']){const q=view[k],spread=side?(k==='far'?-3:3):0,b=q.boot,split=10,t=q.thigh;add(k+'Thigh','hip',t,[t.u+spread,t.v]);add(k+'Shin',k+'Thigh',{...b,height:split},[b.u+spread,b.v]);add(k+'Foot','root',{...b,y:b.y+split,height:b.height-split,pivotY:0},[b.u+spread,b.v+split-b.pivotY]);legs[k]={hip:bones[k+'Thigh'].slice(1),knee:bones[k+'Shin'].slice(1),ankle:bones[k+'Foot'].slice(1)};
  add(k+'Upper','chest',q.upper);add(k+'Glove',k+'Upper',q.glove);const sh=bones[k+'Upper'].slice(1),el=bones[k+'Glove'].slice(1);arms[k]={sh,el,A:[el[0]-sh[0],el[1]-sh[1]],B:palm(q.glove)};
 }
 add('coat','hip',view.coat);add('torso','chest',view.torso);add('scarf','chest',view.scarf);add('head','chest',view.head,null,head);
 const heading=[90,45,0,-45,-90,-135,180,135][di],direction=[Math.cos(rad(heading)),Math.sin(rad(heading))],delta=direction.map((a,i)=>a*(i===0?14:8));
 const seat=[192-direction[0]*4,178-direction[1]*2],mouthLocal=({down:[0,-6],se:[10,-6],right:[15,-8],ne:[13,-7],up:[0,-7]})[canon].map((v,i)=>i? v:v*sign);
 const cupScale=.43,cupPivot=[mirror?meta.mug.size[0]-meta.mug.pivot[0]:meta.mug.pivot[0],meta.mug.pivot[1]],lip=[sign*(meta.mug.size[0]*.65-meta.mug.pivot[0])*cupScale,-cupPivot[1]*cupScale];
 if(pip){bones.stool=['root',...seat];bones.mug=['nearGlove',bones.nearGlove[1]+arms.near.B[0],bones.nearGlove[2]+arms.near.B[1]];for(const k of ['stool','mug']){if(k==='mug'&&mirror){const a=await loadImage(path.join(source,k+'.png')),c=createCanvas(a.width,a.height),ctx=c.getContext('2d');ctx.translate(a.width,0);ctx.scale(-1,1);ctx.drawImage(a,0,0);fs.writeFileSync(path.join(tmp,k+'.png'),c.toBuffer('image/png'));}else fs.copyFileSync(path.join(source,k+'.png'),path.join(tmp,k+'.png'));parts.push({id:k,path:k+'.png',pivot:k==='mug'?cupPivot:meta[k].pivot,license:'Pixel Isekai original tavern prop'})}}
 const body=['farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','coat','torso','scarf','nearUpper'],layers=back?[...(pip?['stool','mug']:[]),'farGlove','nearGlove',...body,'head']:[...(pip?['stool']:[]),...body,'farGlove',...(pip?['mug']:[]),'nearGlove','head'];
 if(!back&&pip){layers.splice(layers.indexOf('head'),1);layers.splice(layers.indexOf('mug'),0,'head')}
 const walkStart=160,walkEnd=960,mid=560;
 const proofs={};
 function make(kind){const walk=kind==='walk_stroll',talk=kind==='talk',sit=kind==='sit_down',drink=kind==='seated_drink',cancel=kind==='drink_cancel',seated=drink||cancel||kind==='seated_chat';
 const duration=walk?1160:drink?1440:sit?1120:cancel?760:1200,ticks=Array.from({length:Math.floor(duration/10)+1},(_,i)=>i*10),tracks={},values={};const put=(k,x)=>(values[k]??=[]).push(x);
 const sitBlend=t=>seated?1:sit?curve([[0,0],[240,0],[560,1],[1120,1]],t)[0]:0;
 const rootAt=t=>walk?delta.map(d=>d*clamp((t-walkStart)/(walkEnd-walkStart))):direction.map((d,i)=>-d*(i?2:4)*sitBlend(t));
 const dipAt=t=>walk?curve([[0,3],[160,4],[360,7],[560,5],[760,7],[960,4],[1160,3]],t)[0]:sitBlend(t)*12;
 const leanAt=t=>sign*(walk?curve([[0,0],[160,1],[360,3],[560,0],[760,3],[960,1],[1160,0]],t)[0]:sit?curve([[0,0],[240,9],[480,10],[600,2],[1120,0]],t)[0]:talk?curve([[0,0],[320,4],[620,-2],[900,2],[1200,0]],t)[0]:drink?curve([[0,0],[320,-2],[580,-4],[820,-4],[1200,0],[1440,0]],t)[0]:0);
 for(const t of ticks){
  const rootPos=rootAt(t),dip=dipAt(t),lean=leanAt(t),sitting=sitBlend(t);
  put('actorRoot.x',rootPos[0]);put('actorRoot.y',rootPos[1]);put('hip.y',dip);put('chest.r',lean);
  const headTilt=drink?sign*curve([[0,0],[320,0],[580,-6],[820,-6],[1100,0]],t)[0]:talk||kind==='seated_chat'?sign*curve([[0,0],[200,-3],[400,2],[620,-3],[900,1],[1200,0]],t)[0]:0;
  put('head.r',headTilt);if(pip){put('coat.scaleY',1-.30*sitting);put('coat.r',sign*4*sitting);}
  for(const k of ['near','far']){const l=legs[k],phase=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0,lift=phase>0&&phase<1?Math.sin(Math.PI*phase)*3:0,target=[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase-lift],hip=[l.hip[0]+rootPos[0],l.hip[1]+rootPos[1]+dip],A=[l.knee[0]-l.hip[0],l.knee[1]-l.hip[1]],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],bend=side?sign:k==='near'?sign:-sign;const [a,b]=solve(hip,target,A,B,bend,actor+' '+dir+' '+kind+' foot '+k+' '+t);put(k+'Thigh.r',a);put(k+'Shin.r',b-a);put(k+'Foot.x',target[0]-l.ankle[0]);put(k+'Foot.y',target[1]-l.ankle[1]);}
  const chest=[192+rootPos[0],166+rootPos[1]+dip,lean],headAt=point(chest,bones.head[1]-192,bones.head[2]-166),mouth=point([...headAt,lean+headTilt],...mouthLocal);
  for(const k of ['near','far']){
   const a=arms[k],sh=point(chest,a.sh[0]-192,a.sh[1]-166),rest=point([...sh,lean],a.A[0]+a.B[0],a.A[1]+a.B[1]);
   let goal=rest,cupAngle=0;
   // Keep the animation in the same native bones; conversational gestures shift arm joints only.
   if(walk){const angle=sign*(k==='near'?1:-1)*Math.sin((t-walkStart)/800*Math.PI*2)*24;put(k+'Upper.r',angle);put(k+'Glove.r',-angle*.45);continue}
   if((talk||kind==='seated_chat')&&k==='near'){const z=curve([[0,0],[200,.1],[400,1],[620,.72],[860,.9],[1100,0],[1200,0]],t)[0];goal=[lerp(rest[0],sh[0]+sign*9,z),lerp(rest[1],sh[1]+7,z)];}
   if((drink||cancel)&&k==='near'){
    const lift=drink?curve([[0,0],[240,0],[580,1],[820,1],[1180,0],[1440,0]],t)[0]:curve([[0,0],[160,.2],[320,.3],[520,0],[760,0]],t)[0];
    cupAngle=sign*lift*-30;const rm=point([0,0,cupAngle],...lip),target=[mouth[0]-rm[0],mouth[1]-rm[1]];
    // If rear view occludes the rim, use the true anatomical side/face projection rather than drawing a face on its back.
    goal=[lerp(rest[0],target[0],lift),lerp(rest[1],target[1],lift)];
    const reach=Math.hypot(...a.A)+Math.hypot(...a.B)-.15,d=hyp(sh,goal);
    if(d>reach){goal=[sh[0]+(goal[0]-sh[0])*reach/d,sh[1]+(goal[1]-sh[1])*reach/d]}
   }
   const min=Math.abs(Math.hypot(...a.A)-Math.hypot(...a.B))+.02,max=Math.hypot(...a.A)+Math.hypot(...a.B)-.02,d=hyp(sh,goal);
   if(d>max||d<min){const v=clamp((d-min)/(max-min))*(max-min)+min,ang=d>1e-9?Math.atan2(goal[1]-sh[1],goal[0]-sh[0]):Math.PI/2;goal=[sh[0]+Math.cos(ang)*v,sh[1]+Math.sin(ang)*v]}
   const [a1,a2]=solve(sh,goal,a.A,a.B,k==='near'?sign:-sign,actor+' '+dir+' '+kind+' '+k+' '+t);put(k+'Upper.r',a1-lean);put(k+'Glove.r',a2-a1);
   if(pip&&k==='near')put('mug.r',cupAngle-a2);
  }
  if(pip&&walk)put('mug.r',0);
 }
 for(const [k,a] of Object.entries(values)){const nums=k.endsWith('.r')?unwrap(a.slice()):a;tracks[k]=ticks.map((t,i)=>[t,nums[i]])}
 if(pip){tracks['stool.scaleX']=[[0,.78]];tracks['stool.scaleY']=[[0,.50]];tracks['stool.alpha']=[[0,(sit||seated)?1:0]];tracks['mug.scaleX']=[[0,cupScale]];tracks['mug.scaleY']=[[0,cupScale]];tracks['mug.alpha']=[[0,(drink||cancel)?1:0]]}
 proofs[kind]={walk,sit,seated,drink,cancel};return {duration,loop:false,tracks,events:walk?[{name:'step_a',tick:mid},{name:'step_b',tick:walkEnd}]:sit?[{name:'seat',tick:560}]:drink?[{name:'sip',tick:580},{name:'lower',tick:1180}]:cancel?[{name:'cancel',tick:320}]:[]};
 }
 const clips=actor==='tom'?{walk_stroll:make('walk_stroll'),talk:make('talk')}:{walk_stroll:make('walk_stroll'),sit_down:make('sit_down'),seated_drink:make('seated_drink'),seated_chat:make('seated_chat'),drink_cancel:make('drink_cancel')};
 const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
 const cv=createCanvas(...size),ctx=cv.getContext('2d'),rs={};frames[dir]={};
 for(const [name,c] of Object.entries(j.clips)){const {walk,sit,seated,drink,cancel}=proofs[name],start=sample(j,name,0),imgs=[],unique=new Set();let grip=0,foot=0,support=0,stool=0,rim=0,seatGap=0,cancelRim=Infinity;
  for(let t=0;t<c.duration;t+=5){const p=sample(j,name,t);for(const k of ['near','far']){const l=legs[k],B=[l.ankle[0]-l.knee[0],l.ankle[1]-l.knee[1]],f=p.bones[k+'Foot'];foot=Math.max(foot,hyp(point(p.bones[k+'Shin'],...B),f));const phase=walk?clamp((t-(k==='near'?walkStart:mid))/(mid-walkStart)):0;if(phase===0||phase===1) support=Math.max(support,hyp(f,[l.ankle[0]+delta[0]*phase,l.ankle[1]+delta[1]*phase]));}
   if(pip){stool=Math.max(stool,hyp(p.bones.stool,seat));if(drink||cancel)grip=Math.max(grip,hyp(point(p.bones.nearGlove,...arms.near.B),p.bones.mug));if(seated||(sit&&t>=560))seatGap=Math.max(seatGap,hyp(p.bones.hip,seat));if(drink&&t>=580&&t<=820){const mouth=point(p.bones.head,...mouthLocal),lipPos=point(p.bones.mug,...lip);rim=Math.max(rim,hyp(mouth,lipPos));}if(cancel){const mouth=point(p.bones.head,...mouthLocal),lipPos=point(p.bones.mug,...lip);cancelRim=Math.min(cancelRim,hyp(mouth,lipPos));}}
  }
  if(grip>1e-5||foot>.8||support>1e-5||stool>1e-5||seatGap>1e-5||rim>.5||(cancel&&cancelRim<2))throw Error(JSON.stringify({actor,dir,name,grip,foot,support,stool,rim,seatGap,cancelRim}));
  for(let t=0;t<c.duration;t+=40){draw(ctx,j,images,sample(j,name,t));const b=cv.toBuffer('image/png');unique.add(sha(b));imgs.push(b.toString('base64'))}
  frames[dir][name]={frames:imgs,duration:c.duration,fps:25};rs[name]={frames:imgs.length,unique:unique.size,grip,foot,support,stool,rim,seatGap,cancelRim:cancel?cancelRim:null};
 }
 results[dir]={sdk:sdk.metrics,seat,mouthLocal,delta,clips:rs};fs.rmSync(tmp,{recursive:true});
}
fs.writeFileSync(path.join(out,'.frames.json'),JSON.stringify(frames));fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({source:atlasPath,sourceSha256:sha(fs.readFileSync(atlasPath)),base:'47da8f0c1a74f5155777cb5a20b508cdb3e2a98d',directions:results},null,2)+'\n');console.log(actor,'8 direction projects');
}
