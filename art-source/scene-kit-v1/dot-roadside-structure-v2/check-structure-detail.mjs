import assert from'node:assert/strict';import{createCanvas,loadImage}from'@napi-rs/canvas';import{createHash}from'node:crypto';import{readFileSync,writeFileSync}from'node:fs';
import{roadsideStructureDetails,evaluateStructureDetails,perturbStructureDetail,structureDetailStatus}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-structure-detail.mjs';
import{auditSceneProp}from'../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const root=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',root))),sha=b=>createHash('sha256').update(b).digest('hex'),rows=[],contexts=[];
async function load(path){const b=readFileSync(new URL(path,root)),im=await loadImage(b),canvas=createCanvas(im.width,im.height),g=canvas.getContext('2d');g.drawImage(im,0,0);return{width:im.width,height:im.height,data:g.getImageData(0,0,im.width,im.height).data,canvas,hash:sha(b)};}
function imageOf(im){const c=createCanvas(im.width,im.height),g=c.getContext('2d'),d=g.createImageData(im.width,im.height);d.data.set(im.data);g.putImageData(d,0,0);return c;}
const backgrounds=await Promise.all(['meadow','deepwater'].map(async name=>({name,im:await load('../dot-seamless-terrain-20270101/materials/'+name+'-4x.png')})));
const sheet=createCanvas(3*3*256,2*256),sg=sheet.getContext('2d');
for(const [i,id]of Object.keys(roadsideStructureDetails).entries()){
 const item=m.items.find(r=>r.id===id),low=await load(item.art1x),high=await load(item.art4x),input={id,anchor:item.anchor,canvas:item.logicalCanvas,sourceSize:item.sourceSize},contract=roadsideStructureDetails[id];
 const row=evaluateStructureDetails(id,low,high,{low:low.hash,high:high.hash},(low,high)=>auditSceneProp({...input,low,high}).structuralScore);
 assert.equal(structureDetailStatus(row),'OBSERVED');
 console.log(id,row.samples.map(s=>s.regions.map(r=>[r.name,r.coverage])),row.negatives.map(n=>[n.mode,n.genericScore]));
 rows.push(row);
 for(const [j,b]of backgrounds.entries()){
  const c=createCanvas(64,64),g=c.getContext('2d');g.drawImage(b.im.canvas,0,0,64,64);const back=g.getImageData(0,0,64,64).data,variants=[];
  for(const [k,mode]of ['original','fill-gap','erase-support'].entries()){
   const source=mode==='original'?low:perturbStructureDetail(low,1,contract,mode);g.clearRect(0,0,64,64);g.drawImage(b.im.canvas,0,0,64,64);g.drawImage(imageOf(source),0,0);const pixels=g.getImageData(0,0,64,64).data;
   const observed=contract.map(r=>{const[x,y,w,h]=r.roi;let sum=0,total=w*h;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const k=(yy*64+xx)*4;sum+=Math.max(...[0,1,2].map(c=>Math.abs(pixels[k+c]-back[k+c])));}return{name:r.name,kind:r.kind,meanBackgroundDelta:sum/total};});
   const origin=variants[0]?.regions;if(mode==='fill-gap')assert(observed.every((r,index)=>r.kind==='clear'?r.meanBackgroundDelta>origin[index].meanBackgroundDelta+10:r.meanBackgroundDelta===origin[index].meanBackgroundDelta));if(mode==='erase-support')assert(observed.every((r,index)=>r.kind==='solid'?r.meanBackgroundDelta===0&&origin[index].meanBackgroundDelta>10:r.meanBackgroundDelta===origin[index].meanBackgroundDelta));
   variants.push({mode,regions:observed,renderedSha:sha(pixels)});sg.imageSmoothingEnabled=false;sg.drawImage(c,(i*3+k)*256,j*256,256,256);
  }
  contexts.push({id,background:b.name,backgroundSha:b.im.hash,source1xSha:low.hash,variants});
 }
}
writeFileSync(new URL('preview/structure-contexts.png',root),sheet.toBuffer('image/png'));
writeFileSync(new URL('preview/structure-detail.json',root),JSON.stringify({schema:'scene-structure-detail-v1',scope:'Declared visual apertures and continuous supports in the actual candidate art; no navigation/collision guarantee.',rows,contexts},null,2)+'\n');
