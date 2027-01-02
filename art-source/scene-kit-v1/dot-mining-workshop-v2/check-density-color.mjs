import assert from'node:assert/strict';
import{readFileSync,writeFileSync}from'node:fs';
import{createHash}from'node:crypto';
import{createCanvas,loadImage}from'@napi-rs/canvas';
import{densityColorAudit,densityColorCorruption}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-density-color.mjs';
import{auditSceneProp}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const dir=new URL('./',import.meta.url),read=p=>readFileSync(new URL(p,dir)),manifest=JSON.parse(read('asset-manifest.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
async function decode(b){const i=await loadImage(b),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return {width:i.width,height:i.height,data:g.getImageData(0,0,i.width,i.height).data,canvas:c};}
const rows=[];
const modes=['wash','local-shift'];
const sheet=createCanvas(4*3*128,2*128),g=sheet.getContext('2d');
const contexts=['meadow','deepwater'];
for(const [i,r] of manifest.items.entries()){
 assert.equal(r.lowSampling,'genuine-4x-area-box');
 const h=read(r.art4x),l=read(r.art1x),high=await decode(h),low=await decode(l),a=densityColorAudit(low,high);
 assert.equal(a.status,'OBSERVED',JSON.stringify({id:r.id,...a}));
 const patch=[...a.patches].sort((a,b)=>b.count-a.count)[0];
 const variants=modes.map(mode=>{
  const changed=densityColorCorruption(low,mode,patch),b=densityColorAudit(changed,high);
  assert(changed.data.every((v,i)=>i%4!==3||v===low.data[i]));
  const structural=auditSceneProp({id:r.id,low:changed,high,anchor:r.anchor,canvas:r.logicalCanvas,sourceSize:r.sourceSize});
  assert.equal(structural.structuralScore,100);assert.equal(b.status,'REVIEW');
  return{mode,changed:changed.changed,structuralScore:structural.structuralScore,quality:b,data:changed.data};
 });
 for(const [j,context] of contexts.entries()){
  const bg=await loadImage(readFileSync(new URL('../dot-seamless-terrain-20270101/materials/'+context+'-4x.png',dir)));
  for(const [v,data] of [low.data,...variants.map(x=>x.data)].entries()){
   const temp=createCanvas(64,64),c=temp.getContext('2d');c.drawImage(bg,0,0,64,64);
   const piece=createCanvas(64,64),p=piece.getContext('2d'),image=p.createImageData(64,64);image.data.set(data);p.putImageData(image,0,0);c.drawImage(piece,0,0);
   g.imageSmoothingEnabled=false;g.drawImage(temp,(i*3+v)*128,j*128,128,128);
  }
 }
 rows.push({id:r.id,sourceHashes:{low:sha(l),high:sha(h)},actual:a,patch,negativeCases:variants.map(({data,...x})=>x)});
}
const result={schema:'scene-density-color-v1',scope:'Only declared genuine 4x area-box sampling; display-channel RGB consistency on supported interiors. Not perceptual aesthetic or general downsample requirement.',rows};
writeFileSync(new URL('preview/density-color.json',dir),JSON.stringify(result,null,2)+'\n');
writeFileSync(new URL('preview/density-color-context.png',dir),sheet.toBuffer('image/png'));
console.log(rows.map(r=>({id:r.id,actual:[r.actual.tested,r.actual.q95,r.actual.maxPatch],negative:r.negativeCases.map(n=>[n.mode,n.quality.q95,n.quality.maxPatch,n.structuralScore])})));
