import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {auditShadowAsset} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-shadow.mjs';
import {auditSceneProp} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const root=new URL('./',import.meta.url),manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',root)));
const start=performance.now(),actual=[],rows=[];
async function decode(file){const bytes=readFileSync(new URL(file,root)),source=await loadImage(bytes),canvas=createCanvas(source.width,source.height),c=canvas.getContext('2d');c.drawImage(source,0,0);return {width:source.width,height:source.height,data:c.getImageData(0,0,source.width,source.height).data,hash:createHash('sha256').update(bytes).digest('hex'),canvas};}
for(const r of manifest.items){
 const low=await decode(r.art1x),high=await decode(r.art4x),s=manifest.shadow[r.id],raw=await decode(r.raw);
 assert.equal(high.hash,s.casterSha256);assert.equal((await decode(r.source)).hash,r.sourceSha256);assert.deepEqual([raw.width,raw.height],r.sourceSize);
 const inp={id:r.id,low,high,anchor:r.anchor,canvas:r.logicalCanvas,sourceSize:r.sourceSize};
 const result=auditSceneProp(inp),samples=[];
 for(const density of [1,4]){
  const q='art'+density+'x',caster=density===1?low:high,cast=await decode(s.cast[q]),contact=await decode(s.contact[q]);
  samples.push(auditShadowAsset({id:r.id,density,anchor:r.anchor,light:s.lightDirection,castRect:s.cast.rect,contactRect:s.contact.rect,caster,cast,contact}));
 }
 const shadowScore=Math.min(...samples.map(s=>s.structuralScore)),shadowStatus=samples.every(s=>s.status==='OBSERVED')?'OBSERVED':'FAIL';
 rows.push({...result,shadow:{structuralScore:shadowScore,status:shadowStatus,samples},status:result.status==='OBSERVED'&&shadowStatus==='OBSERVED'?'OBSERVED':'FAIL'});actual.push(inp);
}
const base=actual[0];
function alter(im,kind){const c=createCanvas(im.width,im.height),g=c.getContext('2d');if(kind==='background'){g.fillStyle='#eee';g.fillRect(0,0,im.width,im.height);}g.drawImage(im.canvas,kind==='displaced'?16:0,0);return {...im,data:g.getImageData(0,0,im.width,im.height).data,canvas:c};}
// Direct actual unprocessed alpha for the first atlas quadrant prior to correction.
const originalAtlas=await decode(manifest.items[0].source),quad=manifest.items[0].sourceRect;
const unprocessed=d=>{const c=createCanvas(64*d,64*d),g=c.getContext('2d');g.drawImage(originalAtlas.canvas,quad[0],quad[1],quad[2]-quad[0],quad[3]-quad[1],0,0,c.width,c.height);return {width:c.width,height:c.height,data:g.getImageData(0,0,c.width,c.height).data,canvas:c};};
const insufficient=createCanvas(32,32);insufficient.getContext('2d').drawImage(base.high.canvas,0,0,32,32);
const upsample=d=>{const c=createCanvas(64*d,64*d),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(insufficient,0,0,c.width,c.height);return {width:c.width,height:c.height,data:g.getImageData(0,0,c.width,c.height).data,canvas:c};};
const cases=[{name:'actual raw atlas control',input:{...base,low:unprocessed(1),high:unprocessed(4)}},{name:'actual white background retained',input:{...base,high:alter(base.high,'background')}},{name:'actual high-density asset shifted 4 logical pixels',input:{...base,high:alter(base.high,'displaced')}},{name:'insufficient native source resolution',input:{...base,low:upsample(1),high:upsample(4),sourceSize:[insufficient.width,insufficient.height]}}];
const negatives=cases.map(x=>({name:x.name,result:auditSceneProp(x.input)}));assert(negatives.slice(1).every(r=>r.result.status==='FAIL'));
const receipt={schema:'scene-prop-structural-v1',scope:'Four original roadside structure assets; actual scene prop alpha, anchors, density consistency and separately measured physical contact-shadow structure; candidate only.',count:rows.length,observed:rows.filter(x=>x.status==='OBSERVED').length,rows,negatives,measuredMs:performance.now()-start};
writeFileSync(new URL('preview/prop-quality.json',root),JSON.stringify(receipt,null,2)+'\n');
const sheet=createCanvas(1200,330),g=sheet.getContext('2d');
for(const [i,entry] of [{name:'good',input:base},...cases].entries()){
 const x=i*240;g.fillStyle='#293440';g.fillRect(x,0,240,330);g.drawImage(entry.input.high.canvas,x+8,8,224,224);g.fillStyle='white';g.font='14px sans-serif';g.fillText(entry.name.substring(0,34),x+8,248);const z=auditSceneProp(entry.input);g.fillStyle=z.status==='OBSERVED'?'#7cdea2':'#ffad8d';g.fillText(z.status+' · '+z.structuralScore+' · IoU '+z.alphaIoU+'%',x+8,275);
}
writeFileSync(new URL('preview/prop-negatives.png',root),sheet.toBuffer('image/png'));
console.log(JSON.stringify({observed:receipt.observed,rows:rows.map(x=>({id:x.id,score:x.structuralScore,shadow:x.shadow.structuralScore,status:x.status,IoU:x.alphaIoU,anchor:x.anchorDelta,contact:x.shadow.samples.map(s=>s.support.coverage)})),negatives:negatives.map(n=>[n.name,n.result.status,n.result.structuralScore,n.result.fields])},null,2));
if(receipt.observed!==receipt.count)process.exitCode=1;
