import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {auditSceneProp} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
import {auditWallProjection as wallShadow} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-wall-projection.mjs';
const root=new URL('./',import.meta.url),read=f=>readFileSync(new URL(f,root)),manifest=JSON.parse(read('asset-manifest.json')),receipt=JSON.parse(read('build-receipt.json')),native=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),index=JSON.parse(readFileSync(new URL('index.json',native)));
const hash=b=>createHash('sha256').update(b).digest('hex'),exact=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),piece=id=>{const p=index.pieces.find(x=>x.key===id);assert(p,id);return p;};
async function decode(file,base=root){const b=readFileSync(new URL(file,base)),i=await loadImage(b),c=createCanvas(i.width,i.height),g=c.getContext('2d');g.drawImage(i,0,0);return {width:i.width,height:i.height,data:g.getImageData(0,0,i.width,i.height).data,canvas:c,hash:hash(b)};}
function altered(im,kind){const c=createCanvas(im.width,im.height),g=c.getContext('2d');if(kind==='white'){g.fillStyle='white';g.fillRect(0,0,c.width,c.height);}if(kind!=='missing')g.drawImage(im.canvas,kind==='shift'?16:kind==='reverse'?-16:0,kind==='reverse'?-20:0);return {...im,canvas:c,data:g.getImageData(0,0,c.width,c.height).data};}
const start=performance.now(),rows=[],negatives=[],nativeAtoms=[],layouts=[];
for(const a of manifest.items){
 const low=await decode(a.art1x),high=await decode(a.art4x),raw=await decode(a.raw);assert.equal(hash(read(a.source)),a.sourceSha256);assert.equal(high.hash,a.shadow.casterSha256);assert.deepEqual([raw.width,raw.height],a.sourceSize);
 const input={id:a.id,low,high,anchor:a.anchor,sourceSize:a.sourceSize,canvas:a.logicalCanvas,mount:a.mount},q=auditSceneProp(input);
 const s1=await decode(a.shadow.art1x),s4=await decode(a.shadow.art4x),samples=[wallShadow(low,s1,1),wallShadow(high,s4,4)];
 const shadow={status:'NOT_APPLICABLE',reason:'wall mounted, no ground shadow'},wallProjection={status:samples.every(x=>x.status==='OBSERVED')?'OBSERVED':'FAIL',structuralScore:Math.min(...samples.map(x=>x.score)),samples};
 rows.push({...q,shadow,wallProjection,status:q.status==='OBSERVED'&&wallProjection.status==='OBSERVED'?'OBSERVED':'FAIL'});
 for(const [name,z] of [['white',auditSceneProp({...input,high:altered(high,'white')})],['shift',auditSceneProp({...input,high:altered(high,'shift')})],['insufficient',auditSceneProp({...input,sourceSize:[32,32]})],['reverse-wall-shadow',wallShadow(high,altered(s4,'reverse'),4)],['missing-wall-shadow',wallShadow(high,altered(s4,'missing'),4)]]){assert.equal(z.status,'FAIL',a.id+' '+name);negatives.push({id:a.id,name,status:z.status,score:z.structuralScore??z.score,fields:z.fields});}
 const op=piece(a.id),sp=piece(a.id.replace('dot-wh-','wh-sh-'));assert(exact((await decode(op.id+'.png',native)).data,high.data));assert(exact((await decode(sp.id+'.png',native)).data,s4.data));nativeAtoms.push({id:a.id,nativePixelsExact:true,shadowPixelsExact:true});
 for(const w of ['frame','stone']){
  const off=piece(a.id+'-'+w+'-off'),on=piece(a.id+'-'+w+'-on');assert.equal(on.layers.length,3);assert.deepEqual(off.layers.map(x=>[x.ref,x.box]),[on.layers[0],on.layers[2]].map(x=>[x.ref,x.box]));assert.equal(on.layers[1].ref,sp.key);
  const A=await decode(off.id+'.png',native),B=await decode(on.id+'.png',native),mask=createCanvas(...off.pixels),g=mask.getContext('2d');g.drawImage(high.canvas,...off.layers[1].box);const m=g.getImageData(0,0,...off.pixels).data;
  let changed=0,darkened=0,opaque=0,opaqueChanged=0;for(let i=0;i<m.length;i+=4){const x=A.data.slice(i,i+4),y=B.data.slice(i,i+4),same=exact(x,y);if(m[i+3]===255){opaque++;if(!same)opaqueChanged++;}if(!same){changed++;if(y[0]+y[1]+y[2]<x[0]+x[1]+x[2])darkened++;}}
  assert(changed>50&&darkened/changed>.95&&opaque>300&&opaqueChanged===0,JSON.stringify({id:a.id,w,changed,darkened,opaqueChanged}));
  for(const z of [on,off])copyFileSync(new URL(z.id+'.png',native),new URL('preview/'+z.key+'.png',root));
  layouts.push({id:a.id,wall:w,unchangedOpaqueObjectPixels:opaque,changed,darkened,opaqueChanged});
 }
}
const report={schema:'scene-prop-structural-v1',scope:'4 actual original wall hangings, explicit top anchor and separate vertical wall projection, no ground shadow; 8 native on/off pairs',count:rows.length,observed:rows.filter(x=>x.status==='OBSERVED').length,rows,negatives,nativeAtoms,layouts,batch:receipt.batch,measuredMs:performance.now()-start};
writeFileSync(new URL('preview/prop-quality.json',root),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({rows:rows.map(x=>({id:x.id,status:x.status,score:x.structuralScore,IoU:x.alphaIoU,anchor:x.anchorDelta,wall:x.wallProjection})),layouts,negatives:negatives.length,ms:report.measuredMs},null,2));assert.equal(report.observed,4);
