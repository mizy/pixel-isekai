import fs from'node:fs';import path from'node:path';import{fileURLToPath,pathToFileURL}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';
const{command,review,sample,draw}=await import(pathToFileURL(process.env.MZ_SDK??path.resolve('../mz-animate/sdk/index.mjs')).href),r=path.dirname(fileURLToPath(import.meta.url)),manifest=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')),sim=JSON.parse(fs.readFileSync(r+'/simulation-report.json')),rows=[],report={},allFrames={};
const W=384,H=384,sha=b=>createHash('sha256').update(b).digest('hex'),rad=Math.PI/180;let rng=73001;function rand(){rng=(1664525*rng+1013904223)>>>0;return rng/4294967296}
const lerp=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x));
const pick=id=>manifest.items.find(x=>x.id===id);
function keys(N,fn){return Array.from({length:N/40+1},(_,i)=>{let t=i*40;return[t,...fn(t)]})}
function tracks(id,rows){return Object.fromEntries(['x','y','r','scaleX','scaleY','alpha'].map((k,i)=>[id+'.'+k,rows.map(f=>[f[0],f[i+1],'linear'])]))}
function off(id,duration){return tracks(id,[[0,0,0,0,.1,.1,0],[duration,0,0,0,.1,.1,0]])}
function ttl(t,start,life){return (t-start)/life} function envelope(q,rise=.15){return q<=0||q>=1?0:q<rise?q/rise:Math.pow((1-q)/(1-rise),.9)}
for(const e of manifest.effects){
 const duration=e.duration,anchor=e.anchor,dir=r+'/projects/'+e.id;fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));const parts=[],bones={root:[null,...anchor]},attach={},layers=[],seqIds=[],seqKeys=[],pTracks={},primaryIds=[],particles=[];
 function part(id,filename,pivot,animate=false){parts.push({id,path:filename,pivot,license:'Original Pixel Isekai visual source, recorded in asset-manifest or simulation-report'});layers.push(id);if(animate)bones[id]=['root',...anchor];else attach[id]='root'}
 async function sequence(family,seq,pivot){
  for(const[index,n] of seq.entries()){
   const t=index*40;if(n===null){seqKeys.push([t,null]);continue}
   const id=family+'-'+String(n).padStart(3,'0');if(!seqIds.includes(id)){const pth='sim/'+family+'/'+String(n).padStart(3,'0')+'.png',im=await loadImage(r+'/'+pth),c=createCanvas(im.width,im.height).getContext('2d');c.drawImage(im,0,0);const data=c.getImageData(0,0,im.width,im.height).data;if(!data.some((x,i)=>i%4===3&&x>=5)){seqKeys.push([t,null]);continue;}part(id,pth,pivot);seqIds.push(id)}
   seqKeys.push([t,id]);
  }
 }
 function particle(id,src,frames,main=false){const item=pick(src);assert(item,src);part(id,item.texture,item.pivot,true);Object.assign(pTracks,tracks(id,frames));particles.push(id);if(main)primaryIds.push(id)}
 function ember(id,seedStart,life,angle,v,sz,gravity,src='ember-shards'){
  const dx=Math.cos(angle)*v,dy=Math.sin(angle)*v,phase=rand()*Math.PI*2,rot=rand()*360;
  particle(id,src,keys(duration,t=>{const q=ttl(t,seedStart,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];const s=(1-Math.exp(-q*2.4))/(1-Math.exp(-2.4));let x=dx*s+5*Math.sin(phase+q*5)*q,y=dy*s+gravity*q*q;let a=envelope(q,.12),sc=sz*(1-.48*q);return[x,y,rot+q*95,sc,sc,a]}))
 }
 if(e.id==='fire-flow'){
  const frames=sim.fire.frames.length;await sequence('fire',Array.from({length:frames},(_,i)=>i===0||i===frames-1?null:i),[128,192])
  // High-detail tongues follow the rising flow, with different start times and curves.
  for(let i=0;i<3;i++){
   const start=40+i*120,life=640+i*90,rot=[-12,23,-35][i],face=i%2?1:-1;
   particle('tongue'+i,'flame-tongue',keys(duration,t=>{let q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,.25,.25,0];let sc=.18+.44*Math.sin(Math.PI*q)**.72;return[face*(6+18*q),-13-80*q,rot+face*18*Math.sin(q*Math.PI*1.3),sc,sc*(.96+.14*q),envelope(q,.18)*.88]}))
  }
  for(let i=0;i<18;i++){const start=55+Math.round(rand()*420),life=410+Math.round(rand()*500),angle=(-150+120*rand())*rad;ember('ember'+i,start,life,angle,65+rand()*108,.045+rand()*.063,-25)}
 }else if(e.id==='water-wave'){
  const frames=sim.wave.frames.length;await sequence('wave',Array.from({length:frames},(_,i)=>i===0||i===frames-1?null:i),[128,128]);
  const radius=sim.wave.frames.map(x=>x.weightedRadius);
  for(let i=0;i<6;i++){
   let start=100+i*45,life=980-start,theta=i*Math.PI/3+.17*rand(),angle=theta/rad;
   particle('crest'+i,'water-crest',keys(duration,t=>{let q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,0,.15,.15,0];let rr=radius[Math.min(radius.length-1,Math.floor(t/40))],a=theta+.09*Math.sin(q*4+theta),scale=.13+.15*Math.sin(Math.PI*q);return[Math.cos(a)*rr,Math.sin(a)*rr*.57-8*Math.sin(q*Math.PI),Math.cos(theta)*18,scale,scale,envelope(q,.18)*.9]}))
  }
  for(let i=0;i<18;i++){
   const start=140+Math.round(rand()*550),life=410+Math.round(rand()*400),angle=rand()*Math.PI*2;const r0=radius[Math.floor(start/40)],speed=25+rand()*75,sz=.10+rand()*.16,up=14+rand()*42;
   particle('drop'+i,'water-droplet',keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,0,sz,sz,0];let rr=r0+speed*q;return[Math.cos(angle)*rr,Math.sin(angle)*rr*.57-up*4*q*(1-q),angle/rad+80*q,sz*(1-.55*q),sz*(1.2-.65*q),envelope(q,.16)]}))
  }
 }else if(e.id==='thunder-chain'){
  // Internal texture deformation and actual 3 separate flashes, with readable gaps.
  await sequence('thunder',[null,0,1,2,3,null,4,5,6,7,null,8,9,10,11,null,null,null],[128,128]);
  for(let i=0;i<5;i++){
   const start=[40,85,230,280,430][i],life=[110,145,110,145,140][i],dirAngle=[-42,78,27,-65,110][i],a=dirAngle*rad,sz=.26+.13*rand();
   particle('fork'+i,'thunder-arc',keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,dirAngle,sz,sz,0];return[Math.cos(a)*(20+53*q),Math.sin(a)*(18+44*q),dirAngle+4*Math.sin(q*12),sz*(1+.3*q),sz*(1+.3*q),envelope(q,.08)]}))
  }
  for(let i=0;i<15;i++){const start=40+Math.floor(i/5)*185+Math.round(rand()*45);ember('ion'+i,start,120+rand()*170,rand()*Math.PI*2,45+rand()*100,.04+rand()*.055,7,'thunder-arc')}
 }else if(e.id==='earth-shatter'){
  await sequence('dust',Array.from({length:26},(_,i)=>i===0||i===25?null:i),[128,128]);
  for(let i=0;i<18;i++){
   const main=i<5,src='stone-'+(i%4+1),start=30+Math.round(rand()*90),life=650+Math.round(rand()*190),a=rand()*Math.PI*2,speed=(main?70:45)+rand()*85,up=(main?48:22)+rand()*32,rot=rand()*360,sz=main?.24+.17*rand():.07+.10*rand();
   particle('rock'+i,src,keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];const q0=Math.min(1,q/.73),range=1-Math.pow(1-q0,2),lift=q<.73?up*4*q0*(1-q0):up*.14*Math.sin(Math.PI*clamp((q-.73)/.24));return[Math.cos(a)*speed*range,Math.sin(a)*speed*.52*range-lift,rot+q*(main?170:280),sz*(1-.30*q),sz*(1-.30*q),envelope(q,.10)]}),main)
  }
  // Small painted glint at the contact, not a full-screen flash.
  particle('contact','gold-glint',keys(duration,t=>{let q=ttl(t,40,230);return[0,0,18,.12+.30*clamp(q),.10+.25*clamp(q),envelope(q,.1)*.72]}))
 }
 const sequences=seqIds.length?[{parts:seqIds,keys:seqKeys}]:undefined;const atomTracks=Object.assign(...particles.map(id=>primaryIds.includes(id)?Object.fromEntries(Object.entries(pTracks).filter(([k])=>k.startsWith(id+'.'))):off(id,duration)));
 const times=Array.from({length:duration/40},(_,i)=>i*40);
 // Expected intentionally blank moments (onset, dissipation, and lightning gaps).
 const activeAt=(t,combo)=>{let selected=seqKeys.findLast(([k])=>k<=t)?.[1];if(selected)return true;return (combo?particles:primaryIds).some(id=>(pTracks[id+'.alpha'].find(k=>k[0]===t)?.[1]??0)>0)};
 const clips={atom:{duration,events:[],tracks:atomTracks,...(sequences?{sequences}:{}),blankTicks:times.filter(t=>!activeAt(t,false))},combination:{duration,events:[],tracks:pTracks,...(sequences?{sequences}:{}),blankTicks:times.filter(t=>!activeAt(t,true))}};
 const input={template:'custom',fps:25,parts,rig:{size:[W,H],layers,bones,attach},clips};
 const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));const b=await command('bind',{project:dir,base:1});assert(b.ok,JSON.stringify(b));const proj=JSON.parse(fs.readFileSync(dir+'/project.json')),q=review(proj);
 // Geometric bounds verified from actual raster, not just bone boxes. Blank endpoints intentional.
 assert(q.issues.every(x=>x.code==='blank'),JSON.stringify([e.id,q.issues]));
 const imgs=Object.fromEntries(await Promise.all(proj.parts.map(async p=>[p.id,await loadImage(dir+'/'+p.texture)])));
 const groups={};allFrames[e.id]={};const count=duration/40+1;
 for(const clip of ['atom','combination']){
  const c=createCanvas(W,H),ctx=c.getContext('2d'),seen=new Set,images=[],bounds=[],selected=[],coverage=[];
  for(let i=0;i<count;i++){
   const t=Math.min(i*40,duration-1),pose=sample(proj,clip,t);assert.equal(pose.errors.length,0);
   ctx.clearRect(0,0,W,H);draw(ctx,proj,imgs,pose);const pix=ctx.getImageData(0,0,W,H).data;let n=0,x0=W,y0=H,x1=-1,y1=-1;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(pix[(y*W+x)*4+3]>25){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
   if(n){assert(x0>1&&y0>1&&x1<W-2&&y1<H-2,[e.id,clip,t,x0,y0,x1,y1])}
   const buf=c.toBuffer('image/png');seen.add(sha(buf));images.push(buf.toString('base64'));coverage.push(n);bounds.push(n?[x0,y0,x1,y1]:null);selected.push(pose.layers.filter(l=>seqIds.includes(l.id)).map(l=>l.id));
   assert(selected.at(-1).length<=1);
  }
  assert(seen.size>=Math.min(9,count*.4),[e.id,clip,seen.size]);assert(coverage[0]===0&&coverage.at(-1)===0,[e.id,clip,coverage[0],coverage.at(-1)]);assert(Math.max(...coverage)>80);
  allFrames[e.id][clip]={count,duration,images};groups[clip]={count,unique:seen.size,bounds,coverage,selectedFrameGroups:selected};
 }
 assert.notDeepEqual(allFrames[e.id].atom.images,allFrames[e.id].combination.images);
 const uniqueTracks=new Set(particles.map(id=>JSON.stringify([pTracks[id+'.x'],pTracks[id+'.y'],pTracks[id+'.alpha']]))).size;assert(uniqueTracks===particles.length,[e.id,uniqueTracks,particles.length]);
 report[e.id]={anchor,sourceMode:e.mode,actualSequenceFrames:seqIds.length,particleTracks:particles.length,uniqueParticleLifetimesAndTrajectories:uniqueTracks,qaIssues:q.issues,groups,project:'projects/'+e.id+'/project.json'};
 rows.push({factory:'skill',target:e.id,kind:'project',name:e.name+' · 元素高级特效原子',version:'elemental-v1',views:{down:'projects/'+e.id},feet:{down:anchor}});
 console.log(e.id,seqIds.length,particles.length,groups.atom.unique,groups.combination.unique,q.issues.length)
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(allFrames));
