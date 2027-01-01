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
 if(e.id==='ice-crystal'){
  await sequence('ice',Array.from({length:35},(_,i)=>i===0||i===34?null:i),[128,239]);
  for(let i=0;i<24;i++){
   const start=240+Math.round(rand()*620),life=280+Math.round(rand()*220),a=rand()*Math.PI*2,speed=24+rand()*85,sz=.07+rand()*.11,rot=rand()*360,upper=rand()*75;
   particle('chip'+i,i%5===0?'snow-motes':'ice-shard',keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];return[Math.cos(a)*speed*q,-upper+Math.sin(a)*speed*.42*q-27*4*q*(1-q)+21*q*q,rot+q*210,sz*(1-.22*q),sz*(1-.22*q),envelope(q,.10)]}));
  }
  // Late fracture chips originate on the tall crystal silhouette; fall separately from the early ice dust.
  for(let i=0;i<10;i++){
   const start=720+i*20,life=340+rand()*110,sz=.105+rand()*.10,rot=rand()*360,x0=-12+i*5-7*rand(),y0=-40-i*12,dx=(i%2?1:-1)*(35+rand()*58);
   particle('fracture'+i,'ice-shard',keys(duration,t=>{const q=ttl(t,start,life);if(q<=0||q>=1)return[0,0,rot,sz,sz,0];return[x0+dx*q,y0-28*q+105*q*q,rot+q*180,sz,sz,envelope(q,.09)]}));
  }
 }else if(e.id==='wind-shear'){
  await sequence('wind',Array.from({length:35},(_,i)=>i===0||i===34?null:i),[128,128]);
  // Independently integrate particles through the same prescribed field rather than orbiting the whole sprite sheet.
  for(let i=0;i<21;i++){
   const start=80+Math.round(rand()*560),life=420+Math.round(rand()*330),sz=.05+rand()*.09,r0=25+rand()*72,phase=rand()*Math.PI*2;
   let x=-30+Math.cos(phase)*r0,y=16+Math.sin(phase)*r0;const trajectory=new Map;
   for(let t=0;t<=duration;t+=40){const q=ttl(t,start,life);if(q<=0||q>=1){trajectory.set(t,[0,0,0,sz,sz,0]);continue}
    const tt=t/1000,cx=-5+18*Math.sin(tt*2.1),cy=17+9*Math.sin(tt*1.3),dx=x-cx,dy=y-cy,w=Math.exp(-(dx*dx+dy*dy)/(2*79**2)),u=38*(-dy)/69*w+27+7*Math.sin((y+128)/27+tt*3),v=38*dx/69*w-18+6*Math.cos((x+128)/23-tt*2);
    x+=u*.04;y+=v*.04;trajectory.set(t,[x,y,Math.atan2(v,u)/rad+q*210,sz*(.84+.16*Math.sin(q*7)),sz,envelope(q,.14)]);
   }
   particle('leaf'+i,'wind-leaf',keys(duration,t=>trajectory.get(t)));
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
 rows.push({factory:'skill',target:e.id,kind:'project',name:e.name+' · 元素高级特效原子',version:'ice-wind-v1',views:{down:'projects/'+e.id},feet:{down:anchor}});
 console.log(e.id,seqIds.length,particles.length,groups.atom.unique,groups.combination.unique,q.issues.length)
}
fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/animation-report.json',JSON.stringify(report,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(allFrames));
