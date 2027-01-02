import assert from'node:assert/strict';import test from'node:test';
import{readFileSync}from'node:fs';import{createHash}from'node:crypto';
import{createCanvas,loadImage}from'@napi-rs/canvas';
import{auditSourceReflow}from'./atom-scene-source-reflow.mjs';
const dir=new URL('../../../../art-source/scene-kit-v1/dot-artisan-textiles-v2/',import.meta.url);
const bytes=p=>readFileSync(new URL(p,dir)),sha=b=>createHash('sha256').update(b).digest('hex');
const receipt=JSON.parse(bytes('preview/reflow-source.json'));
async function decode(b){const i=await loadImage(b),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return{width:i.width,height:i.height,data:g.getImageData(0,0,i.width,i.height).data};}
const s=bytes('source/artisan-textiles-original.png'),a=bytes('source/artisan-textiles.png'),source=await decode(s),atlas=await decode(a);
test('actual staggered source reflow preserved every native opaque core pixel without interpolation',()=>{
 assert.equal(sha(s),receipt.sourceSha256);assert.equal(sha(a),receipt.atlasSha256);const r=auditSourceReflow(source,atlas,receipt);
 assert.equal(r.status,'OBSERVED');assert.equal(r.oldCore,590232);assert.equal(r.newCore,r.oldCore);assert.equal(r.oldUnmapped+r.newUnmapped,0);assert(r.rows.every(x=>x.changed+x.duplicate===0));
});
test('actual source one opaque pixel RGB changed or removed is caught',()=>{
 const index=atlas.data.findIndex((v,i)=>i%4===3&&v===255);
 for(const op of ['changed','erased']){const data=new Uint8ClampedArray(atlas.data);if(op==='changed')data[index-3]^=255;else data[index]=0;assert.equal(auditSourceReflow(source,{...atlas,data},receipt).status,'REVIEW');}
});
test('actual mapping offset and repeated entry are caught even under declared correct count',()=>{
 const bad=structuredClone(receipt);bad.rows[0].reflowBoundingBox[0]++;bad.rows[0].reflowBoundingBox[2]++;assert.equal(auditSourceReflow(source,atlas,bad).status,'REVIEW');
 bad.rows[0]=bad.rows[1];assert.equal(auditSourceReflow(source,atlas,bad).status,'REVIEW');
});
