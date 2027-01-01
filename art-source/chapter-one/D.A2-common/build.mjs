import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import assert from 'node:assert/strict';import {command,review,sample,draw,retargetMotion} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),shared=JSON.parse(fs.readFileSync(path.join(root,'shared-motion.json'))),dirs=['down','se','right','ne','up','nw','left','sw'],actors={tom:'D11-D12/tom',pip:'D11-D12/pip',town_child:'D14-D15/child'},sha=x=>createHash('sha256').update(x).digest('hex'),croot=path.dirname(root);
const src=(who,dir)=>path.join(croot,who,dir),json=p=>JSON.parse(fs.readFileSync(path.join(p,'project.json'))),common=['root','actorRoot','hip','chest','farThigh','farShin','farFoot','nearThigh','nearShin','nearFoot','farUpper','farGlove','nearUpper','nearGlove','coat','torso','scarf','head'],source=json(src(shared.source.split('/').slice(0,-1).join('/'),'down')),reference=Object.fromEntries(Object.entries(source.bones).filter(([k])=>common.includes(k)));
for(const id of ['headTurn1','headTurn2'])reference[id]=['head',...reference.head.slice(1)];
const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI,point=(b,x,y)=>[b[0]+x*Math.cos(rad(b[2]))-y*Math.sin(rad(b[2])),b[1]+x*Math.sin(rad(b[2]))+y*Math.cos(rad(b[2]))],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),clamp=x=>Math.max(0,Math.min(1,x));
function curve(keys,t){if(!keys)return 0;const n=keys.findIndex(k=>k[0]>=t);if(n<0)return keys.at(-1)[1];if(!n)return keys[0][1];const [a,x,e]=keys[n-1],[b,y]=keys[n];if(e==='step')return t===b?y:x;const u=(t-a)/(b-a);return x+(y-x)*(e==='linear'?u:u*u*(3-2*u));}
function solve(hip,ank,A,B,sign){const l1=Math.hypot(...A),l2=Math.hypot(...B),dx=ank[0]-hip[0],dy=ank[1]-hip[1],R=Math.hypot(dx,dy);assert(R<=l1+l2+1e-6&&R>=Math.abs(l1-l2)-1e-6,{R,l1,l2});const a=Math.atan2(dy,dx)+sign*Math.acos(Math.max(-1,Math.min(1,(R*R+l1*l1-l2*l2)/(2*R*l1))));const k=[hip[0]+l1*Math.cos(a),hip[1]+l1*Math.sin(a)],b=Math.atan2(ank[1]-k[1],ank[0]-k[0]);return [deg(a-Math.atan2(A[1],A[0])),deg(b-Math.atan2(B[1],B[0]))];}
const norm=a=>((a+180)%360+360)%360-180;
const all={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',sharedHash:sha(fs.readFileSync(path.join(root,'shared-motion.json'))),source:shared.source,sourceBind:reference,actors:{},turnSequence:shared.turnSequence},index={};
const sampleCrops=[126,100,132,112],sampleDir=path.join(root,'.frames');fs.mkdirSync(sampleDir,{recursive:true});
for(const [who,rel]of Object.entries(actors)){
 if(process.argv[2]&&process.argv[2]!==who)continue;
 index[who]={};all.actors[who]={source:rel,directions:{}};
 const proofs=all.actors[who].directions;
 for(const [di,dir]of dirs.entries()){
 const origDir=src(rel,dir),orig=json(origDir),temp=path.join(root,'.src-'+who+'-'+dir),project=path.join(root,who,dir);fs.mkdirSync(temp,{recursive:true});fs.mkdirSync(path.dirname(project),{recursive:true});const existing=fs.existsSync(path.join(project,'project.json'));
 const bones=Object.fromEntries(Object.entries(orig.bones).filter(([k])=>common.includes(k))),parts=[],proofsParts={};
 for(const part of orig.parts.filter(p=>common.includes(p.id))){const f=path.join(origDir,part.texture),out=path.join(temp,part.id+'.png');fs.copyFileSync(f,out);const hash=sha(fs.readFileSync(f));assert.equal(hash,part.hash);parts.push({id:part.id,path:part.id+'.png',pivot:part.pivot,license:'Exact previously reviewed eight-way character part'});proofsParts[part.id]={source:path.relative(croot,f),sha:hash};}
 const layers=orig.rig.layers.filter(x=>common.includes(x));
 for(const [n,id]of [[1,'headTurn1'],[2,'headTurn2']]){
 const next=dirs[(di+n)%8],base=src(rel,next),project=json(base),part=project.parts.find(p=>p.id==='head'),f=path.join(base,part.texture);fs.copyFileSync(f,path.join(temp,id+'.png'));bones[id]=['head',...bones.head.slice(1)];parts.push({id,path:id+'.png',pivot:part.pivot,license:'Exact previously reviewed true heading head part; attached to neck'});proofsParts[id]={source:path.relative(croot,f),sha:sha(fs.readFileSync(f)),heading:next};layers.splice(layers.indexOf('head')+n,0,id);
 }
 assert.notEqual(proofsParts.head.sha,proofsParts.headTurn1.sha);assert.notEqual(proofsParts.headTurn1.sha,proofsParts.headTurn2.sha);
 const mirror=['left','sw','nw'].includes(dir),sign=mirror?-1:1,side=dir==='left'||dir==='right',frontal=dir==='down'||dir==='up',profile=side?1:frontal?.42:.78;
 const legs=Object.fromEntries(['near','far'].map(k=>{const hip=bones[k+'Thigh'].slice(1),knee=bones[k+'Shin'].slice(1),ank=bones[k+'Foot'].slice(1),A=[knee[0]-hip[0],knee[1]-hip[1]],B=[ank[0]-knee[0],ank[1]-knee[1]];
 const desired=side?sign:k==='near'?sign:-sign,choices=[-1,1].map(s=>({s,rs:solve(hip,ank,A,B,s).map(norm)})),cost=q=>Math.abs(q.rs[0])+Math.abs(q.rs[1]);choices.sort((a,b)=>cost(a)-cost(b)||Number(b.s===desired)-Number(a.s===desired));const s=cost(choices[1])-cost(choices[0])<1e-5?desired:choices[0].s;
 return [k,{hip,knee,ank,A,B,sign:s}];}));
 const clips={};
 for(const [name,m]of Object.entries(shared.clips)){
 const authored={duration:m.duration,loop:m.loop,tracks:structuredClone(m.tracks),events:[]};
 const unitless={};for(const [name,keys]of Object.entries(authored.tracks)){const [bone,axis]=name.split('.');if(!Object.hasOwn(bones,bone)){assert(['coat','scarf'].includes(bone),'Missing mandatory '+bone);delete authored.tracks[name];continue;}if(['scaleX','scaleY','alpha','visible','z'].includes(axis)){unitless[name]=keys;delete authored.tracks[name];}}
 const transformed=retargetMotion(reference,bones,authored);Object.assign(transformed.tracks,unitless);
 // Mirror rotations/left-right offsets. Pitch/forward gesture amplitude follows actual projection.
 for(const [track,ks]of Object.entries(transformed.tracks)){
 const [id,axis]=track.split('.');let factor=1;if(axis==='r'||axis==='x')factor=sign;
 if(axis==='r'&&['head','chest'].includes(id)&&['nod','bend','sad','point'].includes(name))factor*=profile;
 if(axis==='r'&&['nearUpper','nearGlove','farUpper','farGlove'].includes(id)&&name==='point')factor*=profile;
 if(axis==='r'&&['nearUpper','nearGlove','farUpper','farGlove'].includes(id)&&name==='afraid'&&side)factor*=.65;
 if(axis==='r'&&['nearUpper','nearGlove','farUpper','farGlove'].includes(id)&&name==='joyful'&&side)factor*=.8;
 if(factor!==1)transformed.tracks[track]=ks.map(([t,y,...rest])=>[t,y*factor,...rest]);
 }
 if(name!=='look_back'){transformed.tracks['headTurn1.alpha']=[[0,0]];transformed.tracks['headTurn2.alpha']=[[0,0]];}
 // Retarget local hip offset by bind length, then solve original exact ankle contact in rest space.
 if(transformed.tracks['hip.y'])for(const [k,l]of Object.entries(legs)){const ticks=Array.from({length:m.duration/10+1},(_,i)=>i*10),th=[],sh=[];for(const t of ticks){const dip=curve(transformed.tracks['hip.y'],t),hip=[l.hip[0],l.hip[1]+dip];const [a,b]=dip>1e-8?solve(hip,l.ank,l.A,l.B,l.sign).map(norm):[0,0];th.push([t,a,'linear']);sh.push([t,norm(b-a),'linear']);}transformed.tracks[k+'Thigh.r']=th;transformed.tracks[k+'Shin.r']=sh;}
 clips[name]=transformed;
 }
 if(existing){const p=json(project);assert.deepEqual(p.clips,JSON.parse(JSON.stringify(clips)),'existing derivative mismatch '+who+' '+dir);}else{const made=await command('new',{project,root:temp,input:{template:'custom',fps:25,parts,rig:{size:[384,384],bones,layers},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));}
 const p=json(project),images=Object.fromEntries(await Promise.all(p.parts.map(async q=>[q.id,await loadImage(path.join(project,q.texture))]))),sdk=review(p,images,createCanvas);assert.equal(sdk.issues.length,0,JSON.stringify(sdk.issues));
 const cv=createCanvas(384,384),ctx=cv.getContext('2d'),crop=createCanvas(sampleCrops[2],sampleCrops[3]),cc=crop.getContext('2d'),results={};index[who][dir]={};const sourceBound=orig.bones.root.slice(1);
 for(const [name,c]of Object.entries(p.clips)){
  let foot=0,ankles=0,headCount=0,maxRootDrift=0,frames=[],unique=new Set(),bbox=[384,384,0,0],refs=[];const folder=path.join(sampleDir,who,dir,name);fs.mkdirSync(folder,{recursive:true});
  for(let t=0;t<c.duration;t+=5){const pose=sample(p,name,t);assert.equal(pose.errors.length,0);maxRootDrift=Math.max(maxRootDrift,dist(sourceBound,pose.bones.root));for(const [k,l]of Object.entries(legs)){const footBone=pose.bones[k+'Foot'],shin=pose.bones[k+'Shin'];foot=Math.max(foot,dist(footBone,l.ank));ankles=Math.max(ankles,dist(point(shin,...l.B),footBone));}
   const visible=pose.layers.filter(x=>['head','headTurn1','headTurn2'].includes(x.id)&&x.color[3]>0.001);headCount=Math.max(headCount,visible.length);assert.equal(visible.length,1,[who,dir,name,t,visible.map(x=>x.id)]);}
  for(let t=0;t<c.duration;t+=40){const pose=sample(p,name,t);draw(ctx,p,images,pose);const raw=ctx.getImageData(0,0,384,384).data;for(let y=0;y<384;y++)for(let x=0;x<384;x++)if(raw[(y*384+x)*4+3]>3){bbox[0]=Math.min(bbox[0],x);bbox[1]=Math.min(bbox[1],y);bbox[2]=Math.max(bbox[2],x+1);bbox[3]=Math.max(bbox[3],y+1);}
   cc.clearRect(0,0,crop.width,crop.height);cc.drawImage(cv,...sampleCrops,0,0,crop.width,crop.height);const b=crop.toBuffer('image/png'),f=String(t).padStart(4,'0')+'.png';fs.writeFileSync(path.join(folder,f),b);frames.push(f);unique.add(sha(b));
   if([0,Math.floor(c.duration/80)*40,c.duration-40].includes(t)){const r=who+'-'+dir+'-'+name+'-'+t+'ms.png';if(dir==='down'||dir==='se'||dir==='ne')fs.writeFileSync(path.join(root,r),b);refs.push(t);}
  }
  assert(maxRootDrift<1e-8&&foot<1e-8&&ankles<.8,[who,dir,name,maxRootDrift,foot,ankles]);assert(unique.size>8,[who,dir,name,unique.size]);assert(bbox[0]>=sampleCrops[0]&&bbox[1]>=sampleCrops[1]&&bbox[2]<=sampleCrops[0]+sampleCrops[2]&&bbox[3]<=sampleCrops[1]+sampleCrops[3],[who,dir,name,bbox]);results[name]={frames:frames.length,unique:unique.size,foot,ankles,maxRootDrift,headCount,bbox,refs};index[who][dir][name]={dir:path.relative(root,folder),files:frames,duration:c.duration,fps:25};
 }
 proofs[dir]={textureSources:proofsParts,bindScale:Math.hypot(bones.hip[1]-bones.actorRoot[1],bones.hip[2]-bones.actorRoot[2])/26,headSequence:[dir,proofsParts.headTurn1.heading,proofsParts.headTurn2.heading],sdk:sdk.metrics,clips:results};fs.rmSync(temp,{recursive:true,force:true});console.log(who,dir,'pass',Object.values(results).reduce((n,c)=>n+c.frames,0));
 }
}
if(!process.argv[2]){
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(all,null,2)+'\n');fs.writeFileSync(path.join(root,'.frame-index.json'),JSON.stringify(index,null,2)+'\n');const studio=Object.keys(actors).map(who=>({factory:'actor',target:who,name:'D.A2 通用生活骨架 · '+({tom:'托姆',pip:'老皮',town_child:'小洛'}[who]),kind:'project',version:'shared-retarget-v1',views:Object.fromEntries(dirs.map(d=>[d,who+'/'+d])),feet:Object.fromEntries(dirs.map(d=>[d,[192,192]]))}));fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
}
