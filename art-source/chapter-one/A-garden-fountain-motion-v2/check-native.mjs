import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {sample,draw} from 'mz-animate';
const root=new URL('./',import.meta.url),dir=new URL('projects/fountain/',root),out=new URL('preview/',root);
const p=JSON.parse(readFileSync(new URL('project.json',dir))),manifest=JSON.parse(readFileSync(new URL('manifest.json',root)));
const hash=b=>createHash('sha256').update(b).digest('hex'),images={},hashes={};
for(const part of p.parts){const b=readFileSync(new URL(part.texture,dir));assert.equal(hash(b),part.hash);hashes[part.id]=part.hash;images[part.id]=await loadImage(b);}
assert.equal(hash(readFileSync(new URL(manifest.source,root))),manifest.sourceSha256);
assert.equal(hash(readFileSync(new URL('../../scene-kit-v1/dot-town-garden-v2/carved-fountain-4x.png',root))),manifest.sourceSha256);
const canvas=createCanvas(256,256),g=canvas.getContext('2d'),mask=async n=>{const x=createCanvas(256,256),c=x.getContext('2d');c.drawImage(await loadImage(readFileSync(new URL('source/'+n+'-mask.png',root))),0,0);return c.getImageData(0,0,256,256).data;};
const pm=await mask('pool'),sm=await mask('stream');
const capture=(clip,t,imgs=images,project=p)=>{const pose=sample(project,clip,t%2000);g.clearRect(0,0,256,256);draw(g,project,imgs,pose);return {data:g.getImageData(0,0,256,256).data,anchor:pose.bones.root.slice(0,2),errors:pose.errors??[],png:canvas.toBuffer('image/png'),parts:pose.layers.map(x=>x.id)}};
const still=capture('static',0);g.clearRect(0,0,256,256);g.drawImage(images.base,0,0);assert.deepEqual(still.data,g.getImageData(0,0,256,256).data);
assert.deepEqual(capture('static',999).data,still.data);
const ticks=Array.from({length:48},(_,i)=>Math.round(i*2000/48));
const frames=ticks.map(t=>capture('dynamic',t));assert.deepEqual(capture('dynamic',2000).data,frames[0].data);
function analyze(frames){
 let alphaChanged=0,outsideChanged=0,maxAnchorDrift=0,wrongLayers=0;const rows=[];
 for(const [i,f]of frames.entries()){
  maxAnchorDrift=Math.max(maxAnchorDrift,Math.hypot(f.anchor[0]-128,f.anchor[1]-232));assert.deepEqual(f.errors,[]);
  if(f.parts.length!==3)wrongLayers++;
  let pool=0,stream=0,maxDelta=0,deltaSum=0;
  for(let k=0;k<f.data.length;k+=4){
   if(f.data[k+3]!==still.data[k+3])alphaChanged++;
   const diff=Math.max(...[0,1,2].map(c=>Math.abs(f.data[k+c]-still.data[k+c])));
   if(diff){if(pm[k]>0)pool++;else if(sm[k]>0)stream++;else outsideChanged++;maxDelta=Math.max(maxDelta,diff);deltaSum+=diff;}
  }
  const reduced=createCanvas(64,64),rc=reduced.getContext('2d'),full=createCanvas(256,256),fc=full.getContext('2d'),id=fc.createImageData(256,256);id.data.set(f.data);fc.putImageData(id,0,0);rc.drawImage(full,0,0,64,64);
  rows.push({tick:ticks[i],hash:hash(f.data),gameSizeHash:hash(rc.getImageData(0,0,64,64).data),poolChanged:pool,streamChanged:stream,maxDelta,deltaSum});
 }
 const unique=new Set(rows.map(r=>r.hash)).size,gameUnique=new Set(rows.map(r=>r.gameSizeHash)).size;
 const distinctEach=kind=>new Set(p.parts.filter(x=>x.id.startsWith(kind+'-')).map(x=>hashes[x.id])).size;
 const adjacent=frames.map((f,i)=>{const prev=frames[(i+frames.length-1)%frames.length];let d=0;for(let j=0;j<f.data.length;j+=4)d+=Math.max(...[0,1,2].map(c=>Math.abs(f.data[j+c]-prev.data[j+c])));return d;});
 const sorted=adjacent.slice().sort((a,b)=>a-b);
 return {count:rows.length,unique,gameUnique,alphaChanged,outsideChanged,maxAnchorDrift,wrongLayers,minPoolChanged:Math.min(...rows.map(r=>r.poolChanged)),minStreamChanged:Math.min(...rows.map(r=>r.streamChanged)),distinctPoolTextures:distinctEach('pool'),distinctStreamTextures:distinctEach('stream'),loopBoundaryDelta:adjacent[0],medianAdjacentDelta:sorted[Math.floor(sorted.length/2)],maxAdjacentDelta:sorted.at(-1),rows};
}
const actual=analyze(frames);console.log({...actual,rows:undefined});
assert.equal(actual.unique,48);assert.equal(actual.gameUnique,48);assert.equal(actual.alphaChanged,0);assert.equal(actual.outsideChanged,0);assert.equal(actual.maxAnchorDrift,0);assert.equal(actual.wrongLayers,0);assert(actual.minPoolChanged>=200&&actual.minStreamChanged>=100);assert.equal(actual.distinctPoolTextures,48);assert.equal(actual.distinctStreamTextures,48);assert(actual.loopBoundaryDelta<=actual.medianAdjacentDelta*2.3);
const frozen=analyze(frames.map(()=>frames[0]));assert.equal(frozen.unique,1);assert.equal(frozen.gameUnique,1);
const poolOnly=ticks.map(t=>capture('pool_only',t));const missing=analyze(poolOnly);assert(missing.minStreamChanged===0&&missing.wrongLayers===48);
const streamOnly=ticks.map(t=>capture('stream_only',t));const bad=analyze(streamOnly);assert(bad.alphaChanged===0&&bad.minPoolChanged===0);
// Directional observation using the actual rendered stream interior; same common
// pixel support for up/down to prevent mask-area bias. Reverse actual sequence keys.
function direction(frames){
 return [[79,98],[160,177]].map(([x0,x1])=>{
  const compare=[-1,0,1],supports=[];
  for(let y=106;y<138;y++)for(let x=x0;x<x1;x++){if(compare.every(d=>sm[((y+d)*256+x)*4]>0))supports.push([x,y]);}
  const mse=compare.map(d=>{let total=0;for(const [i,f]of frames.entries()){
   const next=frames[(i+1)%frames.length];
   for(const [x,y] of supports)for(let c=0;c<3;c++){const delta=f.data[(y*256+x)*4+c]-next.data[((y+d)*256+x)*4+c];total+=delta*delta;}
  }return total/(supports.length*frames.length*3);});
  return {roi:[x0,106,x1-x0,32],supportPixels:supports.length,upMse:mse[0],sameMse:mse[1],downMse:mse[2],downPreferred:mse[2]<mse[1]&&mse[2]<mse[0]};
 });
}
const reversed=structuredClone(p);for(const seq of reversed.clips.dynamic.sequences){const values=seq.keys.map(k=>k[1]);seq.keys.forEach((k,i)=>k[1]=values[(values.length-i)%values.length]);}
const dirActual=direction(frames),dirReverse=direction(ticks.map(t=>capture('dynamic',t,images,reversed)));
assert(dirActual.every(x=>x.supportPixels>50&&x.downPreferred));assert(dirReverse.every(x=>!x.downPreferred&&x.upMse<x.downMse&&x.upMse<x.sameMse));console.log({dirActual,dirReverse});
const sheet=createCanvas(5*256,256),sg=sheet.getContext('2d');sg.fillStyle='#344252';sg.fillRect(0,0,sheet.width,sheet.height);for(const [i,f] of [still,frames[0],frames[12],frames[24],frames[36]].entries())sg.drawImage(await loadImage(f.png),i*256,0);writeFileSync(new URL('native-phases.png',out),sheet.toBuffer('image/png'));
const atlas=createCanvas(8*256,6*256),ag=atlas.getContext('2d');
for(const [i,f]of frames.entries())ag.drawImage(await loadImage(f.png),(i%8)*256,Math.floor(i/8)*256);
writeFileSync(new URL('native-loop-atlas.png',out),atlas.toBuffer('image/png'));
writeFileSync(new URL('static.png',out),still.png);
const layerSheet=createCanvas(4*256,256),lg=layerSheet.getContext('2d');
for(const [i,f]of [still,poolOnly[9],streamOnly[9],frames[9]].entries())lg.drawImage(await loadImage(f.png),i*256,0);
writeFileSync(new URL('native-layer-evidence.png',out),layerSheet.toBuffer('image/png'));
const receipt={schema:'scene-water-native-candidate-v1',scope:'Native MZ static and dynamic art: sampled flow, not a fluid simulation',sourceSha256:manifest.sourceSha256,staticExact:true,loopExact:true,actual,direction:{actual:dirActual,reversed:dirReverse,scope:"one-frame local displacement preference, not fluid solver accuracy"},negative:{freeze:{unique:frozen.unique,gameUnique:frozen.gameUnique},removeStream:{minStreamChanged:missing.minStreamChanged,wrongLayers:missing.wrongLayers},removePool:{minPoolChanged:bad.minPoolChanged}}};writeFileSync(new URL('native-quality.json',out),JSON.stringify(receipt,null,2)+'\n');
