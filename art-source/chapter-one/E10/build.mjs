import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),meta=JSON.parse(fs.readFileSync(path.join(root,'materials.json'))),native=JSON.parse(fs.readFileSync(path.join(root,'native-report.json')));
const rgba=(c)=>c.getImageData(0,0,c.canvas.width,c.canvas.height).data,hash=x=>createHash('sha256').update(x).digest('hex'),clamp=x=>Math.max(0,Math.min(1,x)),TAU=Math.PI*2;
const concepts={
 market:{size:[492,396],views:[['market_day_original',1200,false,'base_day_original'],['market_day_petals',3200,true,'base_day_clean'],['market_night_original',1200,false,'base_night_original'],['market_night_petals',3200,true,'base_night_clean'],['market_rain_original',1200,false,'base_rain_original'],['market_rain_sheltered',1200,false,'base_rain_clean']],bases:{base_day_original:'native-day-original.png',base_day_clean:'native-day-clean.png',base_night_original:'native-night-original.png',base_night_clean:'native-night-clean.png',base_rain_original:'native-rain-original.png',base_rain_clean:'native-rain-clean.png'}},
 room:{size:[960,540],views:[['room_curtain_original',1200,false,'base_old'],['room_curtain_breeze',3200,true,'base_old']],bases:{base_old:'native-modern-room.png'}}
};
const evidence={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',projects:{},source:'Actual original scenery and native modern keyart; one common petal family and original textile local motion candidate. No shared lighting or game mutation.'},manifest={};
for(const [scene,config]of Object.entries(concepts)){
 const temp=path.join(root,'.src-'+scene),project=path.join(root,scene);fs.mkdirSync(temp,{recursive:true});if(fs.existsSync(project))throw Error('existing project '+project);
 const parts=[],bones={root:[null,0,0]},fns=new Map(),masks={},srcImages=new Map(),[W,H]=config.size;
 const register=async(id,file,pivot,license,fn={})=>{const im=await loadImage(path.resolve(root,file));srcImages.set(id,im);const target=path.join(temp,id+'.png');let partPivot=pivot;
 if(id.startsWith('base_')){const padded=createCanvas(im.width+4,im.height+4),pc=padded.getContext('2d');pc.imageSmoothingEnabled=false;pc.drawImage(im,2,2);fs.writeFileSync(target,padded.toBuffer('image/png'));partPivot=[2,2];}
 else fs.copyFileSync(path.resolve(root,file),target);parts.push({id,path:id+'.png',pivot:partPivot,license});bones[id]=['root',0,0];fns.set(id,fn);return im;};
 const make=(x,y,sx=1,sy=sx,a=1,r=0,z=1)=>({x,y,scaleX:sx,scaleY:sy,alpha:clamp(a),r,z});
 const hide=()=>make(0,0,1,1,0,0,1);
 for(const [id,file]of Object.entries(config.bases))await register(id,file,[0,0],'Original rendered environment; refined gate is independent original asset candidate',Object.fromEntries(config.views.map(([clip,d,l,base])=>[clip,()=>make(0,0,1,1,base===id?1:0,0,id==='base_old'?-2:-1)])));
 function bounds(id,x0,y0,x1,y1){masks[id]={x0:Math.floor(x0),y0:Math.floor(y0),x1:Math.ceil(x1),y1:Math.ceil(y1)};}
 const cycle=(t,d,phase=0)=>TAU*((t%d)/d)+phase;
 if(scene==='market'){
  // Original 2x1 fillRect occupies [210,220,214,222]; use same stall's local envelope, no new anchor.
  for(let i=0;i<6;i++){
   const id='petal_'+i,p=meta.petals[i],scale=.24+(i%3)*.015;
   const im=await register(id,'source/'+id+'.png',p.pivot,'Original individually textured flower petal atlas',Object.fromEntries(config.views.map(([clip,d])=>[clip,t=>{
    if(clip.includes('original')||clip.includes('sheltered'))return hide();const u=((t+i*530)%3200)/3200;
    if(u>=.37)return hide();const q=u/.37;const x=201+20*q+5*Math.sin(q*Math.PI*2+i*.8)+(i%2)*5,y=208+25*q+(i%2)*5;
    return make(x,y,scale*(.72+.28*Math.abs(Math.cos(q*Math.PI))),scale,.85*Math.sin(Math.PI*q)*(clip.includes('night')?.76:1),(i%2?1:-1)*(8+48*q),8+i);
   }])));
   bounds(id,185,193,242,250);
  }
 }
 if(scene==='room'){
  for(let i=0;i<5;i++){
   const id='curtain_'+i,box=meta.curtain[i].box;
   await register(id,'source/'+id+'.png',[0,0],'Exact original keyart curtain fabric patch with feathered alpha',Object.fromEntries(config.views.map(([clip,d])=>[clip,t=>{
    if(clip.includes('original'))return hide();const phase=cycle(t,d,i*.67),amp=[.45,1.5,2.6,3.5,1.4][i];
    const sh=amp*Math.sin(phase);return make(box[0]+sh,box[1],1,1,Math.min(1,Math.abs(sh)*.65),0,8+i);
   }])));
   bounds(id,box[0]-5,box[1]-1,box[2]+5,box[3]+1);
  }
 }
 const clips={},names=config.views.map(v=>v[0]);
 for(const [clip,duration,loop,base]of config.views){
  const times=Array.from({length:duration/40+1},(_,i)=>i*40),tracks={};
  for(const p of parts){const fn=fns.get(p.id)[clip],rows=times.map(t=>fn?fn(loop&&t===duration?0:t):hide());for(const field of ['x','y','scaleX','scaleY','alpha','r','z'])tracks[p.id+'.'+field]=times.map((t,i)=>[t,rows[i][field],field==='z'?'step':'linear']);}
  const events=[];
  clips[clip]={duration,loop,tracks,events};
 }
 const input={template:'custom',fps:25,parts,rig:{size:[W,H],bones,layers:parts.map(x=>x.id)},clips};const made=await command('new',{project,root:temp,input});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
 const p=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(p.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))])));
 const sdk=review(p,images,createCanvas);if(sdk.issues.length||!sdk.metrics.frames)throw Error(JSON.stringify(sdk.issues));
 const canvas=createCanvas(W,H),ctx=canvas.getContext('2d'),overlay=createCanvas(W,H),oc=overlay.getContext('2d'),recon=createCanvas(W,H),rc=recon.getContext('2d'),baseCv=createCanvas(W,H),bc=baseCv.getContext('2d');
 const rep={parts:parts.length,sdk:sdk.metrics,masks,clips:{}};
 for(const [clip,duration,loop,baseId]of config.views){
  let maxOutside=0,maxRecomp=0,outsideDiff=0,activeFrames=0,maxFireDrift=0,invalidGlint=0,unique=new Set(),refs=[];
  // Fixed base as rendered by the actual SDK, same anchor and scale as project.
  const zero=sample(p,clip,0);const baseOnly={...zero,layers:zero.layers.filter(l=>l.id===baseId)};draw(bc,p,images,baseOnly);const baseData=rgba(bc),baseFile=path.join(root,scene+'-'+baseId+'-base.png');if(!fs.existsSync(baseFile))fs.writeFileSync(baseFile,baseCv.toBuffer('image/png'));
  // Manifest stores only true rendered layered RGBA overlay frames, preserving exact native base.
  const overlayFiles=[];const dir=path.join(root,'.frames',scene,clip);fs.mkdirSync(dir,{recursive:true});
  const effectsAllowed=parts.filter(x=>!x.id.startsWith('base')).map(x=>x.id);
  const included=effectsAllowed.map(id=>masks[id]).filter(Boolean);
  const permitted=new Uint8Array(W*H);for(const b of included)for(let y=Math.max(0,b.y0);y<Math.min(H,b.y1);y++)permitted.fill(1,y*W+Math.max(0,b.x0),y*W+Math.min(W,b.x1));
  for(let t=0;t<duration;t+=40){
   const pose=sample(p,clip,t);assert.equal(pose.errors.length,0);const lmap=new Map(pose.layers.map(l=>[l.id,l]));
   const fxLayers=pose.layers.filter(l=>!l.id.startsWith('base'));const visible=fxLayers.filter(l=>l.color[3]>1e-8);if(visible.length)activeFrames++;
   if(clip.includes('original')||clip.includes('sheltered'))assert(visible.length===0);
   if(scene==='market')assert(visible.length<=3);
   draw(ctx,p,images,pose);draw(oc,p,images,{...pose,layers:fxLayers});rc.clearRect(0,0,W,H);rc.drawImage(baseCv,0,0);rc.drawImage(overlay,0,0);
   const full=rgba(ctx),re=rgba(rc);
   for(let i=0;i<full.length;i+=4){for(let j=0;j<4;j++){const delta=Math.abs(full[i+j]-re[i+j]);maxRecomp=Math.max(maxRecomp,delta);if(!permitted[i/4]){const d=Math.abs(full[i+j]-baseData[i+j]);maxOutside=Math.max(maxOutside,d);if(d)outsideDiff++;}}}
   const overlayPng=overlay.toBuffer('image/png');unique.add(hash(full));const filename=String(t).padStart(4,'0')+'.png';fs.writeFileSync(path.join(dir,filename),overlayPng);overlayFiles.push(filename);
   if([0,Math.round(duration/80)*40,duration-40].includes(t)){const f=scene+'-'+clip+'-'+t+'ms.png';fs.writeFileSync(path.join(root,f),canvas.toBuffer('image/png'));refs.push(f);}
  }
  assert.equal(maxOutside,0,[scene,clip,maxOutside,outsideDiff]);assert(maxRecomp<=5,[scene,clip,maxRecomp]);assert(maxFireDrift<1e-6);
  if(clip.includes('original')||clip.includes('sheltered'))assert.equal(unique.size,1);else assert(unique.size>8,[scene,clip,unique.size]);
  rep.clips[clip]={duration,frames:overlayFiles.length,unique:unique.size,activeFrames,maxOutside,maxRecomp,maxFireDrift,refs,loop};manifest[scene]??={width:W,height:H,clips:{}};manifest[scene].clips[clip]={base:path.basename(baseFile),frames:overlayFiles,dir:'.frames/'+scene+'/'+clip,duration,fps:25,loop};
 }
 evidence.projects[scene]=rep;fs.rmSync(temp,{recursive:true,force:true});console.log(scene,'clips',names,'parts',parts.length);
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(evidence,null,2)+'\n');fs.writeFileSync(path.join(root,'.frame-index.json'),JSON.stringify(manifest,null,2)+'\n');
const studio=[['market','town_floral_petals','E10 共用零散花瓣 · 原集市实际锚'],['room','modern_room_curtain','E10 原序章 · 布帘原材质微摆']].map(([v,id,name])=>({factory:'scene',target:id,name,kind:'project',version:'shared-textures-v1',views:{down:v},feet:{down:[concepts[v].size[0]/2,concepts[v].size[1]]}}));
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
