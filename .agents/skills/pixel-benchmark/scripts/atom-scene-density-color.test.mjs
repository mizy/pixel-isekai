import assert from'node:assert/strict';import test from'node:test';
import{readFileSync}from'node:fs';import{createHash}from'node:crypto';
import{createCanvas,loadImage}from'@napi-rs/canvas';
import{densityColorAudit,densityColorCorruption}from'./atom-scene-density-color.mjs';
import{auditSceneProp}from'./atom-scene-prop.mjs';
const dir=new URL('../../../../art-source/scene-kit-v1/dot-mining-workshop-v2/',import.meta.url),read=p=>readFileSync(new URL(p,dir)),sha=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(read('asset-manifest.json')),proof=JSON.parse(read('preview/density-color.json'));
async function decode(b){const i=await loadImage(b),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return{width:i.width,height:i.height,data:g.getImageData(0,0,i.width,i.height).data};}
for(const r of manifest.items){
 test(r.id+' actual area-derived RGB, local and global alpha-invisible corruption',async()=>{
  const lb=read(r.art1x),hb=read(r.art4x),l=await decode(lb),h=await decode(hb),p=proof.rows.find(x=>x.id===r.id);
  assert.deepEqual(p.sourceHashes,{low:sha(lb),high:sha(hb)});
  assert.deepEqual(densityColorAudit(l,h),p.actual);
  assert.equal(p.actual.status,'OBSERVED');
  for(const n of p.negativeCases){
   const c=densityColorCorruption(l,n.mode,p.patch);
   assert.equal(auditSceneProp({id:r.id,low:c,high:h,anchor:r.anchor,canvas:r.logicalCanvas,sourceSize:r.sourceSize}).structuralScore,100);
   assert.deepEqual(densityColorAudit(c,h),n.quality);assert.equal(n.quality.status,'REVIEW');
  }
  const data=new Uint8ClampedArray(l.data);
  for(let k=0;k<data.length;k+=4)if(data[k+3]>=224)for(let c=0;c<3;c++)data[k+c]=Math.min(255,data[k+c]+1);
  assert.equal(densityColorAudit({...l,data},h).status,'OBSERVED');
 });
}
test('absent or insufficient supported interiors never pass',()=>{
 const low={width:64,height:64,data:new Uint8ClampedArray(64*64*4)},high={width:256,height:256,data:new Uint8ClampedArray(256*256*4)};
 assert.equal(densityColorAudit(low,high).status,'REVIEW');assert.equal(densityColorAudit(null,high).status,'REVIEW');
});
