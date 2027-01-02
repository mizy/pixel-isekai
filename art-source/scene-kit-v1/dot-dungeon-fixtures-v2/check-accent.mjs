import assert from 'node:assert/strict';import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import{createCanvas,loadImage}from'@napi-rs/canvas';import{auditMaterialAccent,materialAccentStatus,dungeonAccents,alterMaterialAccent}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-material-accent.mjs';import{auditSceneProp}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const root=new URL('./',import.meta.url),manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',root))),specs=dungeonAccents;
const sha=b=>createHash('sha256').update(b).digest('hex');
async function decode(path){const bytes=readFileSync(new URL(path,root)),im=await loadImage(bytes),c=createCanvas(im.width,im.height),g=c.getContext('2d');g.drawImage(im,0,0);return{width:im.width,height:im.height,data:g.getImageData(0,0,im.width,im.height).data,hash:sha(bytes)};}
const rows=[],sheet=createCanvas(6*256,2*300),g=sheet.getContext('2d');g.font='18px sans-serif';
for(const [row,[id,def]] of Object.entries(specs).entries()){
 const a=manifest.items.find(x=>x.id===id),c=def,low=await decode(a.art1x),high=await decode(a.art4x);
 const samples=[auditMaterialAccent(low,1,c),auditMaterialAccent(high,4,c)],negatives=[];
 assert.equal(materialAccentStatus({status:'OBSERVED',contract:c,samples}),'OBSERVED');
 const input={id,low,high,canvas:a.logicalCanvas,anchor:a.anchor,sourceSize:a.sourceSize};
 const struct=auditSceneProp(input);assert.equal(struct.structuralScore,100);
 for(const mode of ['flat','spill']){
  const L=alterMaterialAccent(low,1,c,mode),H=alterMaterialAccent(high,4,c,mode),r=[auditMaterialAccent(L,1,c),auditMaterialAccent(H,4,c)],structural=auditSceneProp({...input,low:L,high:H});assert(r.every(x=>x.status==='FAIL'));assert.equal(structural.structuralScore,100,'alpha structural score must not be repurposed');
  negatives.push({mode,samples:r,structuralScore:structural.structuralScore});
 }
 for(const [i,im] of [high,alterMaterialAccent(high,4,c,'flat'),alterMaterialAccent(high,4,c,'spill'),low,alterMaterialAccent(low,1,c,'flat'),alterMaterialAccent(low,1,c,'spill')].entries()){
  const cx=i*256,cy=row*300,canvas=createCanvas(im.width,im.height),ct=canvas.getContext('2d'),data=ct.createImageData(im.width,im.height);data.data.set(im.data);ct.putImageData(data,0,0);g.fillStyle='#293140';g.fillRect(cx,cy,256,300);g.imageSmoothingEnabled=false;g.drawImage(canvas,cx,cy,256,256);g.fillStyle='white';g.fillText((i<3?'4x ':'1x ')+['actual','desat','spill'][i%3],cx+8,cy+277);
 }
 rows.push({id,contract:c,sourceHashes:{low:low.hash,high:high.hash},status:'OBSERVED',samples,negatives,structuralScore:100});
}
const report={schema:'scene-material-accent-v1',scope:'Two explicitly authored jade/teal accents, independent semantic feature of static artwork; not a universal palette requirement or score multiplier.',rows};
writeFileSync(new URL('preview/accent-quality.json',root),JSON.stringify(report,null,2)+'\n');writeFileSync(new URL('preview/accent-negative-review.png',root),sheet.toBuffer('image/png'));console.log(rows.map(x=>[x.id,x.samples.map(s=>[s.coverage,s.contextCoverage]),x.negatives.map(n=>[n.mode,n.samples.map(s=>s.status),n.structuralScore])]));
