import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';import {command,review,sample,draw} from '../../../../mz-animate/sdk/index.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),src=path.join(root,'source'),batch=process.argv[2]??'783361e0790bb1c8',store=path.resolve('.verify/scene-v2/assets',batch),rec=JSON.parse(fs.readFileSync(path.join(store,'index.json'))),hall=rec.assets.find(a=>a.id==='kit-hall'),flag=rec.pieces.find(a=>a.id==='kit-flag');
const sha=b=>createHash('sha256').update(b).digest('hex'),size=hall.pixels,duration=4000,base=hall.anchor; if(!hall||!flag||hall.layers.filter(l=>l.ref==='flag').length!==2)throw Error('expected standard hall and flag assets');
const reconstruct=createCanvas(...size),ctx=reconstruct.getContext('2d'),under=createCanvas(...size),uc=under.getContext('2d');
const layerSrc={};for(const l of hall.layers){const file=path.join(store,'kit-'+l.ref+'.png'),im=await loadImage(file);layerSrc[l.ref]=sha(fs.readFileSync(file));ctx.drawImage(im,...l.box);if(l.ref!=='flag')uc.drawImage(im,...l.box);}
const original=await loadImage(path.join(store,'kit-hall.png')),compare=createCanvas(...size),cc=compare.getContext('2d');cc.drawImage(original,0,0);
const srcCanvas=createCanvas(...size),sa=srcCanvas.getContext('2d');sa.fillStyle='#243240';sa.fillRect(0,0,...size);sa.drawImage(reconstruct,0,0);const refCanvas=createCanvas(...size),ra=refCanvas.getContext('2d');ra.fillStyle='#243240';ra.fillRect(0,0,...size);ra.drawImage(original,0,0);const visibleA=sa.getImageData(0,0,...size).data,visibleB=ra.getImageData(0,0,...size).data;let visibleChanged=0,visibleSum=0,visibleMax=0;for(let i=0;i<visibleA.length;i++){const q=Math.abs(visibleA[i]-visibleB[i]);visibleSum+=q;visibleMax=Math.max(visibleMax,q);if(q)visibleChanged++;}
const aa=ctx.getImageData(0,0,...size).data,bb=cc.getImageData(0,0,...size).data;let sum=0,max=0,n=0;for(let i=0;i<aa.length;i++){const a=Math.abs(aa[i]-bb[i]);sum+=a;max=Math.max(max,a);if(a)n++}
fs.copyFileSync(path.join(store,'kit-flag.png'),path.join(src,'flag-original.png'));fs.copyFileSync(path.join(store,'kit-hall.png'),path.join(src,'hall-original.png'));fs.writeFileSync(path.join(src,'hall-without-flags.png'),under.toBuffer('image/png'));
const tmp=path.join(root,'.parts'),project=path.join(root,'hall');fs.mkdirSync(tmp,{recursive:true});if(fs.existsSync(project))throw Error('project exists');
const bones={root:[null,...base]},parts=[],tracks={},flagLayers=[],make=(id,canvas,world,pivot)=>{fs.writeFileSync(path.join(tmp,id+'.png'),canvas.toBuffer('image/png'));bones[id]=['root',...world];parts.push({id,path:id+'.png',pivot,license:'Existing Pixel Isekai scene factory source; no new static art'});};
make('hallBase',under,[0,0],[0,0]);
const f=await loadImage(path.join(src,'flag-original.png'));
for(const [i,l] of hall.layers.filter(l=>l.ref==='flag').entries()){
 const [x,y,w,h]=l.box,c=createCanvas(w,h);c.getContext('2d').drawImage(f,0,0,w,h);const top=13;
 for(const [row,step] of Array.from({length:1+Math.ceil((h-top)/4)},(_,j)=>[j===0?0:top+(j-1)*4,j===0?top:Math.min(4,h-top-(j-1)*4)])){
  const id='flag'+i+'-r'+row,strip=createCanvas(w+2,step+2);strip.getContext('2d').drawImage(c,0,row,w,step,1,1,w,step);const world=[x,y+row];
  make(id,strip,world,[1,1]);flagLayers.push({id,index:i,row,top:row===0,world});
  const fraction=row===0?0:(row-top)/(h-top);
  tracks[id+'.x']=Array.from({length:41},(_,t)=>{const a=2*Math.PI*t/40;return [100*t,row===0?0:Math.sin(a+i*.8+fraction*1.2)*fraction*8]});
 }
}
const clips={wind_breeze:{duration,loop:true,tracks,events:[]},wind_still:{duration,loop:true,tracks:Object.fromEntries(flagLayers.map(l=>[l.id+'.x',[[0,0],[duration,0]]])),events:[]}};
const made=await command('new',{project,root:tmp,input:{template:'custom',fps:25,parts,rig:{size,bones,layers:parts.map(x=>x.id)},clips}});if(!made.ok)throw Error(JSON.stringify(made));const bound=await command('bind',{project,base:1});if(!bound.ok)throw Error(JSON.stringify(bound));
const j=JSON.parse(fs.readFileSync(path.join(project,'project.json'))),images=Object.fromEntries(await Promise.all(j.parts.map(async a=>[a.id,await loadImage(path.join(project,a.texture))]))),sdk=review(j,images,createCanvas);if(sdk.issues.length)throw Error(JSON.stringify(sdk));
const cv=createCanvas(...size),out=createCanvas(312,288),c2=out.getContext('2d');let topDrift=0,maxDrift=0,loopGap=0,endpointGap=0,stillDrift=0;const frameData={};
for(const [name,clip] of Object.entries(j.clips)){
 const list=[],uniques=new Set();
 const start=sample(j,name,0),end=sample(j,name,3999);
 for(const l of flagLayers){const a=start.bones[l.id],b=end.bones[l.id];loopGap=Math.max(loopGap,Math.hypot(a[0]-b[0],a[1]-b[1]));const k=j.clips[name].tracks[l.id+'.x'];endpointGap=Math.max(endpointGap,Math.abs(k[0][1]-k.at(-1)[1]));}
 for(let t=0;t<duration;t+=40){const q=sample(j,name,t);for(const l of flagLayers){const b=q.bones[l.id],gap=Math.hypot(b[0]-l.world[0],b[1]-l.world[1]);if(l.top)topDrift=Math.max(topDrift,gap);else maxDrift=Math.max(maxDrift,gap);if(name==='wind_still')stillDrift=Math.max(stillDrift,gap);}
 draw(cv.getContext('2d'),j,images,q);c2.clearRect(0,0,312,288);c2.drawImage(cv,0,0,312,288);const png=out.toBuffer('image/png');uniques.add(sha(png));list.push(png.toString('base64'));}
 frameData[name]={frames:list,duration,fps:25,unique:uniques.size};
}
if(topDrift>1e-6||stillDrift>1e-6||loopGap>.03||endpointGap>1e-6||maxDrift<1||maxDrift>8.5)throw Error(JSON.stringify({topDrift,stillDrift,loopGap,maxDrift}));
fs.writeFileSync(path.join(root,'report.json'),JSON.stringify({base:'044b3a342ed512b6daf0f3629c3009b348b70e58',batch,originalPrefab:hall,originalAtom:flag,layerSrc,reconstruction:{changedChannels:n,maxChannelDifference:max,meanChannelDifference:sum/aa.length,visibleMean:visibleSum/visibleA.length,visibleMax,visibleChanged},sdk:sdk.metrics,topDrift,stillDrift,loopGap,endpointGap,maxDrift,clips:Object.fromEntries(Object.entries(frameData).map(([k,v])=>[k,{frames:v.frames.length,unique:v.unique}]))},null,2)+'\n');
fs.writeFileSync(path.join(root,'.frames.json'),JSON.stringify(frameData));fs.rmSync(tmp,{recursive:true});console.log('actual standard kit hall and flag limbs',sdk.metrics,topDrift,loopGap,maxDrift);
