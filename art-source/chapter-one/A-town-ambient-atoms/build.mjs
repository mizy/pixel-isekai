import fs from'node:fs';import path from'node:path';import{fileURLToPath}from'node:url';import assert from'node:assert/strict';import{loadImage,createCanvas}from'@napi-rs/canvas';import{createHash}from'node:crypto';
const{command,review,sample,draw}=await import(process.env.MZ_SDK||'../../../../mz-animate/sdk/index.mjs');
const r=path.dirname(fileURLToPath(import.meta.url)),size=256,records={},frames={},rows=[];
const times=[0,.10,.22,.34,.46,.60,.72,.86,1];
const plants=[
 {id:'planter',label:'薰衣草石花圃',duration:4800,amplitude:.95,phase:{
  left:{x:[0,1.2,5.3,7.3,3.2,-2.5,-4.2,-1.2,0],r:[0,.4,2.3,3.4,1.5,-1.3,-2.0,-.4,0],y:[0,0,1,1.8,.8,-.3,-.8,0,0]},
  middle:{x:[0,-.5,2.2,5.6,6.4,1.9,-2.0,-1.7,0],r:[0,-.3,.7,2.3,2.7,.8,-1.1,-.9,0],y:[0,0,.5,1.0,1.4,.4,-.5,0,0]},
  right:{x:[0,-.7,.5,2.3,5.1,5.8,1.1,-1.6,0],r:[0,-.3,.1,1.1,2.1,2.8,.6,-.9,0],y:[0,0,0,.4,1.2,1.5,.2,-.4,0]}
 }},
 {id:'pennant',label:'日纹青布挂旗',duration:4400,amplitude:1.5,phase:{
  left:{x:[0,2.5,6.5,9.0,2.0,-2.0,-4.0,-1.0,0],r:[0,.5,1.8,2.1,.6,-.6,-1.5,-.4,0],y:[0,.2,2,3.5,2,-.3,-.9,0,0]},
  middle:{x:[0,1.0,3.0,6.0,8.0,4.0,-2.0,-1.3,0],r:[0,.2,1.0,1.8,2.2,1.4,-.9,-.3,0],y:[0,.1,1.5,3.0,4.0,2.0,-.2,0,0]},
  right:{x:[0,-.8,1.0,2.9,5.1,7.6,3.6,-1.2,0],r:[0,-.4,.2,.8,1.5,2.2,1.0,-.3,0],y:[0,0,.1,1.3,2.6,3.8,1.4,-.2,0]}
 }}
];
for(const s of plants){
 const dir=r+'/projects/'+s.id;assert(!fs.existsSync(dir));let vertices=[],faces=[];
 const xs=Array.from({length:17},(_,i)=>16*i),ys=Array.from({length:17},(_,i)=>16*i),centers=[56,128,200],names=['left','middle','right'];
 // Localized weights: upper region follows the wind, lower pot completely fixed.
 // Spatially smooth, overlapping localized left/mid/right influence.
 for(const y of ys)for(const x of xs){
  const w=Math.pow(Math.max(0,Math.min(1,s.id==='pennant'?(y-60)/176:(148-y)/112)),1.2),q=centers.map(v=>Math.exp(-(((x-v)/40)**2)));const total=q.reduce((a,b)=>a+b,0);
  let weights={root:1-w};if(w){for(let j=0;j<3;j++)weights[names[j]]=w*q[j]/total}
  vertices.push([x,y,0,0,weights])
 }
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){const a=y*17+x,b=a+1,c=a+17,d=c+1;faces.push([a,b,d],[a,d,c]);}
 const ts=times.map(x=>Math.round(x*s.duration)),ticks=Object.fromEntries(names.flatMap(k=>['x','r','y'].map(axis=>[k+'.'+axis,s.phase[k][axis].map((v,i)=>[ts[i],v*s.amplitude,'smooth'])]))),staticTicks=Object.fromEntries(Object.keys(ticks).map(k=>[k,[[0,0,'linear'],[s.duration,0,'linear']]]));
 const input={template:'custom',fps:25,parts:[{id:'plant',path:'source/'+s.id+'.png',pivot:[128,128],license:'Original Pixel Isekai scene atom, immutable raster'}],rig:{size:[size,size],layers:['plant'],bones:{root:[null,128,128],left:['root',56,s.id==='pennant'?46:148],middle:['root',128,s.id==='pennant'?46:148],right:['root',200,s.id==='pennant'?46:148]},attach:{plant:'root'},meshes:{plant:{vertices,faces}}},clips:{static:{duration:s.duration,loop:true,events:[],tracks:staticTicks},dynamic:{duration:s.duration,loop:true,events:[],tracks:ticks}}};
 const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));const b=await command('bind',{project:dir,base:1});assert(b.ok,JSON.stringify(b));const p=JSON.parse(fs.readFileSync(dir+'/project.json')),check=review(p);assert.equal(check.issues.length,0,JSON.stringify(check.issues));
 const src=await loadImage(dir+'/'+p.parts[0].texture),tex=createCanvas(size,size).getContext('2d');tex.drawImage(src,0,0);src.pixels=tex.getImageData(0,0,size,size).data;
 const img={plant:src},c=createCanvas(size,size),ctx=c.getContext('2d'),nativeFrames=[],unique=new Set;
 function render(clip,t){const pose=sample(p,clip,t);assert.equal(pose.errors.length,0);draw(ctx,p,img,pose);return {px:ctx.getImageData(0,0,size,size).data,buf:c.toBuffer('image/png'),pose}}
 const base=render('static',0);assert.deepEqual(base.px,src.pixels);assert.deepEqual(render('static',s.duration/2).px,base.px);
 fs.writeFileSync(r+'/preview/'+s.id+'-static.png',base.buf);
 let maxPot=0,maxLeaf=0,maxTip=0;const regionHist=[[],[],[]],peak=[];
 const orig=base.pose.layers[0].xy;
 for(let t=0;t<s.duration;t+=40){const f=render('dynamic',t);for(let i=0;i<f.px.length;i++){const y=Math.floor(i/(size*4));const diff=Math.abs(f.px[i]-base.px[i]);if(s.id==='pennant'?y<=44:y>=176)maxPot=Math.max(maxPot,diff);else maxLeaf=Math.max(maxLeaf,diff);}
  const xy=f.pose.layers[0].xy,delta=xy.map((z,i)=>[z[0]-orig[i][0],z[1]-orig[i][1]]);
  const regions=[4,8,12].map(x=>delta[17*(s.id==='pennant'?13:4)+x]);for(let j=0;j<3;j++)regionHist[j].push(regions[j][0]);maxTip=Math.max(maxTip,...delta.map(z=>Math.hypot(...z)));
  const buf=f.buf;unique.add(createHash('sha256').update(buf).digest('hex'));nativeFrames.push(buf.toString('base64'));peak.push(maxTip);
 }
 assert.equal(maxPot,0);assert(maxLeaf>65);assert(maxTip>4);assert(unique.size>65);
 const maxPhases=regionHist.map(x=>x.indexOf(Math.max(...x)));assert(new Set(maxPhases).size===3,'synchronous region peaks');
 frames[s.id]={frames:nativeFrames,count:nativeFrames.length,duration:s.duration};records[s.id]={duration:s.duration,vertices:vertices.length,faces:faces.length,staticOriginalPixelExact:true,potFixedMaxChannelDiff:maxPot,maxLeafChange:maxLeaf,maxVertexDisplacement:maxTip,regionPeakFrame:maxPhases,uniqueFrames:unique.size,count:nativeFrames.length,motion:'three localized branches, staggered gust and return',review:check.metrics};
 rows.push({factory:'scene',target:s.id==='planter'?'dot-town-lavender-planter':'dot-town-sun-pennant',kind:'project',name:s.label+' · 三分区自然微风',version:'town-ambient-v1',views:{down:'projects/'+s.id},feet:{down:s.id==='pennant'?[128,28]:[128,232]}});console.log(s.id,records[s.id]);
}
fs.writeFileSync(r+'/animation-report.json',JSON.stringify(records,null,2)+'\n');fs.writeFileSync(r+'/studio.json',JSON.stringify(rows,null,2)+'\n');fs.writeFileSync(r+'/.frames.json',JSON.stringify(frames));
