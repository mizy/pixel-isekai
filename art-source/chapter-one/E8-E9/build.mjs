import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';
import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),source=path.join(root,'source'),regions=JSON.parse(fs.readFileSync(path.join(root,'world-regions.json'))),dungeon=JSON.parse(fs.readFileSync(path.join(root,'dungeon-native-report.json'))),meta=JSON.parse(fs.readFileSync(path.join(source,'receipt.json'))),reuse=JSON.parse(fs.readFileSync(path.join(source,'reused-materials.json')));
const rgba=(c)=>c.getImageData(0,0,c.canvas.width,c.canvas.height).data,hash=x=>createHash('sha256').update(x).digest('hex'),clamp=x=>Math.max(0,Math.min(1,x)),lerp=(a,b,t)=>a+(b-a)*clamp(t),ease=t=>{t=clamp(t);return t*t*(3-2*t)},TAU=Math.PI*2;
const up2=async(src,out)=>{const im=await loadImage(path.join(root,src)),cv=createCanvas(im.width*2,im.height*2),ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(im,0,0,cv.width,cv.height);fs.writeFileSync(path.join(source,out),cv.toBuffer('image/png'));};
await up2('native-dungeon-original.png','dungeon-static-2x.png');await up2('native-dungeon-fireless.png','dungeon-fireless-2x.png');
const concepts={
 ruins:{size:[1024,704],views:[['ruin_original',1200,false,'base_old'],['ruin_idle',1920,true,'base_old'],['ruin_inspect',1280,false,'base_old'],['ruin_cancel',1280,false,'base_old']],bases:{base_old:'native-world-ruins.png'}},
 gate:{size:[512,480],views:[['gate_original',1200,false,'base_old'],['gate_refined',1200,false,'base_new'],['seal_confirmed',1200,false,'base_new'],['seal_refused',1200,false,'base_new']],bases:{base_old:'native-world-gate.png',base_new:'native-world-gate-refined.png'}},
 dungeon:{size:[1024,640],views:[['dungeon_original',1200,false,'base_old'],['dungeon_torches',1920,true,'base_new'],['boss_dormant',1920,true,'base_new'],['boss_engaged',1920,false,'base_new'],['boss_repeat',1920,true,'base_new']],bases:{base_old:'source/dungeon-static-2x.png',base_new:'source/dungeon-fireless-2x.png'}}
};
const evidence={base:'044b3a342ed512b6daf0f3629c3009b348b70e58',projects:{},source:'Native original world/scenery and original dungeon; localized candidate artwork only; no game or state mutation'},manifest={};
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
 if(scene==='ruins'){
  for(const [i,spot]of regions.dustCandidates.entries()){
   const v=regions.world.ruins,x=(spot.x-v.x)*2,y=(spot.y-v.y-8)*2,k='dust_'+(i+1),material='dust_'+(i%3+1),scale=.34+(i%3)*.025;
   const fx=await register(k,'source/'+material+'.png',meta[material].pivot,'Original transparent environmental dust material',Object.fromEntries(config.views.map(([clip,d,loop])=>[clip,t=>{
     if(clip==='ruin_original')return hide();const phase=cycle(t,d,i*1.7),m=clip==='ruin_inspect'&&i===1?1.18:1;return make(x+7*Math.sin(phase),y+5*Math.cos(phase),scale,scale,m*(.50+.23*Math.sin(phase+1.3)),Math.sin(phase)*4,8+i);
   }])));
   bounds(k,x-fx.width*scale/2-15,y-fx.height*scale/2-15,x+fx.width*scale/2+15,y+fx.height*scale/2+15);
  }
  const box=reuse.cyanBox;await register('stele_glint','source/stele-original-glint.png',[0,0],'Original glyph pixel mask retained from actual native render',Object.fromEntries(config.views.map(([clip,d])=>[clip,t=>clip==='ruin_inspect'&&t>=160&&t<920?make(box[0],box[1],1,1,.57*Math.sin(Math.PI*(t-160)/760),0,20):hide()])));bounds('stele_glint',box[0]-2,box[1]-2,box[2]+2,box[3]+2);
 }
 if(scene==='gate'){
  // In same coordinate frame as original arch replacement: the true glyph sits near (239,170).
  const gx=240,gy=178;
  for(let i=1;i<=3;i++){
   const id='violet_'+i,sz=.41+.04*i,lo=[0,80,320,560][i],hi=[0,420,760,1000][i];
   const im=await register(id,'source/'+id+'.png',meta[id].pivot,'Original localized violet ink texture',Object.fromEntries(config.views.map(([clip])=>[clip,t=>{
     if(clip!=='seal_confirmed'||t<lo||t>=hi)return hide();const u=(t-lo)/(hi-lo);return make(gx+(i===2?0:6*Math.sin(u*3)),gy-5*u,sz*(.85+.16*u),sz*(.85+.16*u),.85*Math.sin(Math.PI*u),i===2?-14:0,15+i);
   }])));
   bounds(id,gx-im.width*sz/2-15,gy-im.height*sz/2-15,gx+im.width*sz/2+15,gy+im.height*sz/2+15);
  }
 }
 if(scene==='dungeon'){
  for(const [i,a]of dungeon.anchors.entries()){
   const x=a.x*2,y=(a.y-1)*2;
   for(let j=0;j<6;j++){
    const id='torch_'+i+'_'+j,info=reuse.flames[j],scale=(25+((i+j)%3)*2)/info.size[1];
    await register(id,'source/'+info.id+'.png',info.pivot,'Original E7 textured flame; actual original torch anchor',Object.fromEntries(config.views.map(([clip,d])=>[clip,t=>{
      if(clip==='dungeon_original')return hide();const phase=(t/160+i*.73)%6,delta=Math.abs(phase-j),distance=Math.min(delta,6-delta),opacity=Math.max(0,1-distance);
      return make(x,y,scale,scale,opacity,0,5);
    }])));
    // Texture extents, anchor plus subpixel allowance. Previous baked flame already removed locally.
    bounds(id,x-38,y-36,x+38,y+4);
   }
  }
  const dustSpots=[{x:88,y:149},{x:278,y:98},{x:326,y:199}];
  for(const [i,s]of dustSpots.entries()){
   const k='interior_dust_'+i,id='dust_'+(i+1),x=s.x*2,y=s.y*2,scale=.28;
   const im=await register(k,'source/'+id+'.png',meta[id].pivot,'Original localized dust material',Object.fromEntries(config.views.map(([clip,d])=>[clip,t=>clip==='dungeon_original'?hide():make(x+6*Math.sin(cycle(t,d,i)),y+5*Math.cos(cycle(t,d,i)),scale,scale,.43+.18*Math.sin(cycle(t,d,i)+1),0,7)])));
   bounds(k,x-im.width*scale/2-12,y-im.height*scale/2-12,x+im.width*scale/2+12,y+im.height*scale/2+12);
  }
  const bx=dungeon.bossSpawn.x*2,by=dungeon.bossSpawn.y*2;
  await register('boss_idle','native-king-idle.png',[80,124],'Original goblin king idle pose sampled from official rig',Object.fromEntries(config.views.map(([clip])=>[clip,()=>clip.startsWith('boss_')?make(bx,by,1,1,1,0,20):hide()])));bounds('boss_idle',bx-80,by-124,bx+80,by+36);
  for(const [i,delta]of [[0,-19],[1,18]]){
   const id='boss_dust_'+i,k='dust_'+(i+2),x=bx+delta*2,y=by+11,scale=.40;
   const im=await register(id,'source/'+k+'.png',meta[k].pivot,'Original localized entrance dust texture; only on confirmed first engagement',Object.fromEntries(config.views.map(([clip])=>[clip,t=>{
    if(clip!=='boss_engaged'||t<120||t>=840)return hide();const u=(t-120)/720;return make(x+delta*u,y-u*12,scale*(.8+.35*u),scale*(.8+.35*u),.8*Math.sin(Math.PI*u),0,14+i);
   }])));
   bounds(id,x-im.width*scale/2-28,y-im.height*scale/2-28,x+im.width*scale/2+28,y+im.height*scale/2+28);
  }
 }
 const clips={},names=config.views.map(v=>v[0]);
 for(const [clip,duration,loop,base]of config.views){
  const times=Array.from({length:duration/40+1},(_,i)=>i*40),tracks={};
  for(const p of parts){const fn=fns.get(p.id)[clip],rows=times.map(t=>fn?fn(loop&&t===duration?0:t):hide());for(const field of ['x','y','scaleX','scaleY','alpha','r','z'])tracks[p.id+'.'+field]=times.map((t,i)=>[t,rows[i][field],field==='z'?'step':'linear']);}
  const events=clip==='seal_confirmed'?[{name:'confirmed_original_paintSeal',tick:0}]:clip==='boss_engaged'?[{name:'first_original_engagement',tick:0}]:clip==='ruin_inspect'?[{name:'original_inspection_completed',tick:160}]:[];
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
   if(scene==='dungeon'&&clip!=='dungeon_original')for(const [i,a]of dungeon.anchors.entries()){const ll=Array.from({length:6},(_,j)=>lmap.get('torch_'+i+'_'+j));assert.equal(ll.reduce((n,l)=>n+(l?.color[3]??0),0).toFixed(8),'1.00000000');for(const l of ll.filter(x=>x&&x.color[3]>0))maxFireDrift=Math.max(maxFireDrift,Math.hypot(l.m[0]-a.x*2,l.m[1]-(a.y-1)*2));}
   if(clip==='seal_refused'||clip==='gate_refined'||clip==='gate_original')assert(visible.length===0);
   if(clip==='ruin_cancel'||clip==='ruin_idle'||clip==='ruin_original')assert((lmap.get('stele_glint')?.color[3]??0)===0);
   if(clip==='boss_repeat'||clip==='boss_dormant')assert(fxLayers.filter(l=>l.id.startsWith('boss_dust')).every(l=>l.color[3]===0));
   draw(ctx,p,images,pose);draw(oc,p,images,{...pose,layers:fxLayers});rc.clearRect(0,0,W,H);rc.drawImage(baseCv,0,0);rc.drawImage(overlay,0,0);
   const full=rgba(ctx),re=rgba(rc);
   for(let i=0;i<full.length;i+=4){for(let j=0;j<4;j++){const delta=Math.abs(full[i+j]-re[i+j]);maxRecomp=Math.max(maxRecomp,delta);if(!permitted[i/4]){const d=Math.abs(full[i+j]-baseData[i+j]);maxOutside=Math.max(maxOutside,d);if(d)outsideDiff++;}}}
   const overlayPng=overlay.toBuffer('image/png');unique.add(hash(full));const filename=String(t).padStart(4,'0')+'.png';fs.writeFileSync(path.join(dir,filename),overlayPng);overlayFiles.push(filename);
   if([0,Math.round(duration/80)*40,duration-40].includes(t)){const f=scene+'-'+clip+'-'+t+'ms.png';fs.writeFileSync(path.join(root,f),canvas.toBuffer('image/png'));refs.push(f);}
  }
  assert.equal(maxOutside,0,[scene,clip,maxOutside,outsideDiff]);assert(maxRecomp<=5,[scene,clip,maxRecomp]);assert(maxFireDrift<1e-6);
  if(clip.includes('original')||clip==='gate_refined'||clip==='seal_refused')assert.equal(unique.size,1);else assert(unique.size>8,[scene,clip,unique.size]);
  rep.clips[clip]={duration,frames:overlayFiles.length,unique:unique.size,activeFrames,maxOutside,maxRecomp,maxFireDrift,refs,loop};manifest[scene]??={width:W,height:H,clips:{}};manifest[scene].clips[clip]={base:path.basename(baseFile),frames:overlayFiles,dir:'.frames/'+scene+'/'+clip,duration,fps:25,loop};
 }
 evidence.projects[scene]=rep;fs.rmSync(temp,{recursive:true,force:true});console.log(scene,'clips',names,'parts',parts.length);
}
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify(evidence,null,2)+'\n');fs.writeFileSync(path.join(root,'.frame-index.json'),JSON.stringify(manifest,null,2)+'\n');
const studio=[['ruins','northwest_ruins','E8 西北遗迹 · 原场景局部浮尘与石碑微光'],['gate','dungeon_gate','E9 腐朽地牢 · 原入口材质与封条演出'],['dungeon','dungeon_interior','E9 腐朽地牢 · 十一火把与首领激活环境']].map(([v,id,name])=>({factory:'scene',target:id,name,kind:'project',version:'native-local-texture-v1',views:{down:v},feet:{down:[concepts[v].size[0]/2,concepts[v].size[1]]}}));
fs.writeFileSync(path.join(root,'studio.json'),JSON.stringify(studio,null,2)+'\n');
