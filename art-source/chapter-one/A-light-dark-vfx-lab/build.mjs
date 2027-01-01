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
 if(e.id==='holy-descent'){
  await sequence('light',Array.from({length:37},(_,i)=>i===0||i===36?null:i),[128,239]);
  // Rays arrive then distinct prisms and spark flakes rebound from the contact.
  for(let i=0;i<8;i++){
   const start=370+i*45,life=650-i*27,a=rand()*Math.PI*2,sz=.11+rand()*.10,v=45+rand()*40;
   particle('prism'+i,'prism-star',keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,0,.15,.15,0];return[Math.cos(a)*v*q,Math.sin(a)*v*.40*q-65*4*q*(1-q),a/rad+q*95,sz*(.8+.2*Math.sin(q*8)),sz,envelope(q,.13)]}));
  }
  for(let i=0;i<22;i++){
   const start=150+Math.round(rand()*710),life=250+rand()*350,a=rand()*Math.PI*2,sz=.048+rand()*.06,rot=rand()*360,x0=(rand()-.5)*34,y0=-140*rand(),speed=25+rand()*75;
   particle('glint'+i,'holy-spark',keys(duration,t=>{let q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];return[x0+Math.cos(a)*speed*q,y0*(1-q)+Math.sin(a)*speed*.35*q-25*Math.sin(Math.PI*q),rot+q*100,sz*(1-.27*q),sz,envelope(q,.08)*(.75+.25*Math.sin(q*14+i)**2)]}));
  }
 }else if(e.id==='shadow-rift'){
  await sequence('dark',Array.from({length:37},(_,i)=>i===0||i===36?null:i),[128,128]);
  for(let i=0;i<26;i++){
   const start=80+Math.round(rand()*630),life=390+rand()*430,radius=45+rand()*83,theta=rand()*Math.PI*2,sz=.07+rand()*.095,rot=rand()*360;
   particle('sink'+i,'obsidian-chip',keys(duration,t=>{let q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];let rr=radius*(1-q)**1.4,a=theta+q*(1.5+radius/80);return[Math.cos(a)*rr,Math.sin(a)*rr*.75,rot+q*265,sz*(1-.66*q),sz*(1-.66*q),envelope(q,.12)]}));
  }
  for(let i=0;i<7;i++){
   const start=100+i*95,life=420+rand()*200,theta=rand()*Math.PI*2,sz=.14+rand()*.07;
   particle('tendril'+i,'shadow-strand',keys(duration,t=>{let q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,0,sz,sz,0];let a=theta+q*1.8,rr=70*(1-q);return[Math.cos(a)*rr,Math.sin(a)*rr*.8,a/rad+80,sz*(1-.4*q),sz,envelope(q,.16)*.65]}));
  }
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
 rows.push({factory:'skill',target:e.id,kind:'project',name:e.name+' · 元素高级特效原子',version:'light-dark-v1',views:{down:'projects/'+e.id},feet:{down:anchor}});
 console.log(e.id,seqIds.length,particles.length,groups.atom.unique,groups.combination.unique,q.issues.length)
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(allFrames));
