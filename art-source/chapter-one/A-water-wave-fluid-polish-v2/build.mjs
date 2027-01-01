import fs from'node:fs';import path from'node:path';import{fileURLToPath,pathToFileURL}from'node:url';import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';
const{command,review,sample,draw}=await import(pathToFileURL(process.env.MZ_SDK??path.resolve('../mz-animate/sdk/index.mjs')).href);
const r=path.dirname(fileURLToPath(import.meta.url)),m=JSON.parse(fs.readFileSync(r+'/asset-manifest.json')),sim=JSON.parse(fs.readFileSync(r+'/simulation-report.json')),duration=m.duration,anchor=m.anchor,W=384,H=384,parts=[],layers=[],bones={root:[null,...anchor]},attach={},tracks={},meshes={},seqIds=[],seqKeys=[],particleIds=[],sha=b=>createHash('sha256').update(b).digest('hex');let seed=4771;
const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296},clamp=q=>Math.max(0,Math.min(1,q)),env=(q,r=.10)=>q<=0||q>=1?0:q<r?q/r:Math.pow((1-q)/(1-r),.9),frames=duration/40;
const item=id=>m.items.find(x=>x.id===id);
function add(id,p,pivot,bone){parts.push({id,path:p,pivot,license:'Original Pixel Isekai watercolor simulation or generated visual texture'});layers.push(id);attach[id]=bone}
for(let i=0;i<frames;i++){
 const f='sim/surface/'+String(i).padStart(3,'0')+'.png',im=await loadImage(r+'/'+f),ctx=createCanvas(im.width,im.height).getContext('2d');ctx.drawImage(im,0,0);let px=ctx.getImageData(0,0,256,256).data;
 if(!px.some((x,k)=>k%4===3&&x>=5)){seqKeys.push([i*40,null]);continue}
 let id='surface-'+String(i).padStart(3,'0');add(id,f,[128,128],'root');seqIds.push(id);seqKeys.push([i*40,id]);
}
function timeline(fn){return Array.from({length:frames+1},(_,i)=>[i*40,...fn(i*40)])}
function prop(id,records){for(const [i,k]of ['x','y','r','scaleX','scaleY','alpha'].entries())tracks[id+'.'+k]=records.map(v=>[v[0],v[i+1],'linear'])}
function particle(id,source,fn){const src=item(source);bones[id]=['root',...anchor];add(id,src.texture,src.pivot,id);prop(id,timeline(fn));particleIds.push(id)}
// Three-region crown mesh.  The lower contact strip keeps 100% crown weights.
// Its water sheets rise and break at different times with real vertex motion.
bones.crown=['root',...anchor];for(const [id,x] of [['wing-left',-62],['wing-middle',0],['wing-right',62]])bones[id]=['crown',anchor[0]+x,anchor[1]-77];
add('crown',item('crown').texture,item('crown').pivot,'crown');
const names=['wing-left','wing-middle','wing-right'],centers=[64,128,192],vtx=[],faces=[];
for(let y=0;y<=256;y+=16)for(let x=0;x<=256;x+=16){const w=Math.pow(clamp((196-y)/165),1.2),q=centers.map(t=>Math.exp(-Math.pow((x-t)/40,2))),sum=q.reduce((a,b)=>a+b,0),weights={crown:1-w};if(w>0)for(let j=0;j<3;j++)weights[names[j]]=w*q[j]/sum;vtx.push([x,y,0,0,weights])}
for(let y=0;y<16;y++)for(let x=0;x<16;x++){let a=y*17+x,b=a+1,c=a+17,d=c+1;faces.push([a,b,d],[a,d,c])}meshes.crown={vertices:vtx,faces};
const crownKeys=[
 [0,0,0,0,.30,.14,0],[40,0,0,0,.50,.30,.70],[120,0,0,0,.83,.95,.92],[200,0,0,0,1.01,1.03,.95],[280,0,0,0,1.15,.84,.80],[400,0,0,0,1.24,.48,.55],[520,0,0,0,1.31,.18,0],[duration,0,0,0,1.31,.18,0]
];prop('crown',crownKeys);
for(let j=0;j<3;j++){
 const p=names[j],side=j-1,delay=j*30,tm=[0,80+delay,160+delay,240+delay,360+delay,480+delay,duration];
 const params={x:[0,side*-2,side*4,side*8,side*11,side*12,0],y:[0,-2,-7,-11,4,12,0],r:[0,side*-.5,side*2,side*5,side*8,side*10,0]};
 for(const [key,val]of Object.entries(params))tracks[p+'.'+key]=tm.map((v,i)=>[v,val[i],'smooth']);
}
// Texture crest strips move with measured solved front rather than arbitrary scale.
const radii=sim.frames.map(x=>x.weightedWaveRadius);
for(let i=0;i<5;i++){
 const start=220+i*55,life=670+i*45,theta=i*Math.PI*2/5+.32,peak=.23+.06*random(),angle=theta*180/Math.PI;
 particle('crest-'+i,'crest',t=>{const q=(t-start)/life;if(q<=0||q>=1)return[0,0,0,peak,peak,0];const rr=radii[Math.min(radii.length-1,Math.floor(t/40))],a=theta+.15*Math.sin(q*2+theta),s=.13+peak*Math.sin(Math.PI*q)**.85;return[Math.cos(a)*rr,Math.sin(a)*rr*.60-12*Math.sin(Math.PI*q),Math.cos(theta)*18+Math.sin(q*5)*7,s,s*(1-.32*q),env(q,.22)*.88]})
}
for(let i=0;i<7;i++){
 const start=180+90*i,life=580+random()*350,theta=i*Math.PI*2/7+.41,s=.17+random()*.16;
 particle('foam-'+i,'foam',t=>{const q=(t-start)/life;if(q<=0||q>=1)return[0,0,0,s,s,0];let rr=radii[Math.min(radii.length-1,Math.floor(t/40))]*(.55+.35*q);return[Math.cos(theta)*rr,Math.sin(theta)*rr*.60,Math.sin(theta)*14, s*(.85+.45*q),s*(.78+.25*q),env(q,.15)*.38]})
}
for(let i=0;i<28;i++){
 let start=45+Math.round(random()*210),life=420+Math.round(random()*480),theta=random()*Math.PI*2,speed=40+random()*98,up=25+random()*72,sz=.045+random()*.085;
 const landing=sim.secondaryLandingImpulses[i];if(landing){start=40+i*20;const hit=landing.frame*40;life=(hit-start)/.83;theta=Math.atan2(landing.gridY,landing.gridX);speed=Math.hypot(landing.gridX,landing.gridY);up=45+i*5;}
 particle('drop-'+i,'droplet',t=>{let q=(t-start)/life;if(q<=0||q>=1)return[0,0,0,sz,sz,0];let flight=Math.min(1,q/.83),distance=speed*(1-Math.pow(1-flight,1.2)),z=up*4*flight*(1-flight),y=Math.sin(theta)*distance*.60-z;
 const stretch=1.0+.28*Math.abs(1-2*flight);return[Math.cos(theta)*distance,y,-Math.cos(theta)*18*(1-2*flight),sz*(1-.5*q),sz*(1-.45*q)*stretch,env(q,.12)*(.97-.25*q)]})
}
// Same editable geometry. Core only = transparent computed water body.
// Splash only = independent crown/crest/foam/droplets; combination = both.
const off={};for(const id of ['crown',...particleIds])off[id+'.alpha']=[[0,0,'linear'],[duration,0,'linear']];
const coreTracks={...tracks,...off};const seq=[{parts:seqIds,keys:seqKeys}];
const clip1={duration,tracks:coreTracks,sequences:seq,events:[],blankTicks:[0,1680]};
const clip2={duration,tracks,sequences:[{parts:seqIds,keys:[[0,null]]}],events:[],blankTicks:[0,1600,1640,1680]};
const clip3={duration,tracks,sequences:seq,events:[],blankTicks:[0,1680]};
const dir=r+'/projects/water-fluid-v2';fs.mkdirSync(path.dirname(dir),{recursive:true});assert(!fs.existsSync(dir));
const input={template:'custom',fps:25,parts,rig:{size:[W,H],layers,bones,attach,meshes},clips:{atom:clip1,splash:clip2,combination:clip3}};
const a=await command('new',{project:dir,root:r,input});assert(a.ok,JSON.stringify(a));assert((await command('bind',{project:dir,base:1})).ok);const p=JSON.parse(fs.readFileSync(dir+'/project.json')),q=review(p);assert(q.issues.every(i=>i.code==='blank'),JSON.stringify(q.issues));
const images=Object.fromEntries(await Promise.all(p.parts.map(async x=>{const im=await loadImage(dir+'/'+x.texture);if(x.id==='crown'){const ctx=createCanvas(im.width,im.height).getContext('2d');ctx.drawImage(im,0,0);im.pixels=ctx.getImageData(0,0,im.width,im.height).data}return[x.id,im]})));
const result={},qa={};let meshMax=0,baseMax=0,reference=null;const pointIndices=[17*3+4,17*3+8,17*3+12],peaks=[[],[],[]];
for(const clip of ['atom','splash','combination']){
 const c=createCanvas(W,H),ctx=c.getContext('2d'),imgs=[],hashes=new Set(),coverage=[],bounds=[];
 for(let i=0;i<=frames;i++){
  const t=Math.min(i*40,duration-1),pose=sample(p,clip,t);assert.equal(pose.errors.length,0);ctx.clearRect(0,0,W,H);draw(ctx,p,images,pose);
  const pix=ctx.getImageData(0,0,W,H).data;let n=0,x0=W,y0=H,x1=-1,y1=-1;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(pix[(y*W+x)*4+3]>25){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  if(n)assert(x0>1&&y0>1&&x1<W-2&&y1<H-2,[clip,t,x0,y0,x1,y1]);
  const b=c.toBuffer('image/png');imgs.push(b.toString('base64'));hashes.add(sha(b));coverage.push(n);bounds.push(n?[x0,y0,x1,y1]:null);
  const l=pose.layers.find(x=>x.id==='crown');if(clip==='combination'&&l?.xy){if(!reference)reference=l.xy;meshMax=Math.max(meshMax,...l.xy.map((v,j)=>Math.hypot(v[0]-reference[j][0],v[1]-reference[j][1])));for(let j=0;j<3;j++)peaks[j].push(l.xy[pointIndices[j]]);}
 }
 assert(hashes.size>12);assert(coverage[0]===0&&coverage.at(-1)===0,[clip,coverage[0],coverage.at(-1)]);result[clip]={count:frames+1,duration,images:imgs};qa[clip]={count:frames+1,unique:hashes.size,coverage,bounds};
}
assert.notDeepEqual(result.atom.images,result.combination.images);assert.notDeepEqual(result.splash.images,result.combination.images);assert(p.parts.find(x=>x.id==='crown').mesh.vertices.length===289);assert(meshMax>15);
const landingProof=sim.secondaryLandingImpulses.map((v,i)=>{let pose=sample(p,'combination',v.frame*40),b=pose.bones['drop-'+i],ex=anchor[0]+v.gridX,ey=anchor[1]+v.gridY*.60,err=Math.hypot(b[0]-ex,b[1]-ey);assert(err<1e-6,[i,b,ex,ey,err]);return{...v,contact:[b[0],b[1]],expected:[ex,ey],error:err}});
const flat=structuredClone(p);for(const k of Object.keys(flat.clips.combination.tracks))if(k.startsWith('wing-'))flat.clips.combination.tracks[k]=[[0,0,'linear'],[duration,0,'linear']];
let wingDelta=0,baseDelta=0;for(let t=80;t<480;t+=40){const a=sample(p,'combination',t).layers.find(z=>z.id==='crown'),b=sample(flat,'combination',t).layers.find(z=>z.id==='crown');if(a?.xy&&b?.xy)for(let i=0;i<a.xy.length;i++){const d=Math.hypot(a.xy[i][0]-b.xy[i][0],a.xy[i][1]-b.xy[i][1]);if(vtx[i][1]>=196)baseDelta=Math.max(baseDelta,d);else wingDelta=Math.max(wingDelta,d)}}assert(wingDelta>5&&baseDelta<1e-7,[wingDelta,baseDelta]);
const unique=new Set(particleIds.map(id=>JSON.stringify([tracks[id+'.x'],tracks[id+'.y'],tracks[id+'.alpha']]))).size;assert(unique===particleIds.length);
fs.writeFileSync(r+'/.frames.json',JSON.stringify(result));fs.writeFileSync(r+'/animation-report.json',JSON.stringify({coreSequenceFrames:seqIds.length,particleTracks:particleIds.length,independentLifetimes:unique,fieldLinkedLandingImpulses:landingProof,meshLocalWingDelta:wingDelta,meshBaseFixedDelta:baseDelta,crownMeshVertices:289,crownMeshFaces:512,actualCrownVertexMovement:meshMax,localizedCrownBones:names,issues:q.issues,clips:qa},null,2)+'\n');fs.writeFileSync(r+'/studio.json',JSON.stringify([{factory:'skill',target:'water-wave',kind:'project',name:'潮汐震波 V2 · 浅水膜与水冠流动',version:'water-fluid-v2',views:{down:'projects/water-fluid-v2'},feet:{down:anchor}}],null,2)+'\n');
console.log('MZ',seqIds.length,'surface frames',particleIds.length,'individual particles',Object.fromEntries(Object.entries(qa).map(([a,b])=>[a,b.unique])),meshMax);
