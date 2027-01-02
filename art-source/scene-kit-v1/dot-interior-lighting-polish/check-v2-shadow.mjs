import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {auditShadowAsset} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-shadow.mjs';
const root=new URL('./',import.meta.url),source=new URL('../dot-interior-atoms-20270101/',root);
const manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',root))),orig=JSON.parse(readFileSync(new URL('asset-manifest.json',source)));
const actual=new Map(),results=[],start=performance.now();
async function decode(dir,file){const bytes=readFileSync(new URL(file,dir)),source=await loadImage(bytes),canvas=createCanvas(source.width,source.height),c=canvas.getContext('2d');c.drawImage(source,0,0);return {width:source.width,height:source.height,data:c.getImageData(0,0,source.width,source.height).data,hash:createHash('sha256').update(bytes).digest('hex'),canvas};}
for(const r of manifest.items){
 const old=orig.items.find(x=>x.id===r.id);assert(old);
 for(const density of [1,4]){
  const suffix='art'+density+'x';const caster=await decode(source,old[suffix]),cast=await decode(root,r.cast[suffix]),contact=await decode(root,r.contact[suffix]);
  if(density===4)assert.equal(caster.hash,r.casterSha256,'caster art source changed');
  const input={id:r.id,density,anchor:r.anchor,light:r.lightDirection,flat:r.groundDepth===1,castRect:r.cast.rect,contactRect:r.contact.rect,caster,cast,contact};actual.set(r.id+'/'+density,input);results.push(auditShadowAsset(input));
 }
}
const measuredMs=performance.now()-start,base=actual.get('dot-writing-desk/4'),baseline=auditShadowAsset(base);
const cases=[{kind:'contact layer displaced laterally',input:{...base,contactRect:[base.contactRect[0]+50,...base.contactRect.slice(1)]}},{kind:'projected layer on wrong light side',input:{...base,castRect:[base.castRect[0]-30,base.castRect[1]-20,...base.castRect.slice(2)]}},{kind:'contact layer alpha removed',input:{...base,contact:{...base.contact,data:new Uint8ClampedArray(base.contact.data.length)}}}];
const negatives=cases.map(x=>({kind:x.kind,result:auditShadowAsset(x.input)}));assert(negatives.every(x=>x.result.status==='FAIL'));
const assets=manifest.items.map(r=>{const samples=results.filter(x=>x.id===r.id);return {id:r.id,structuralScore:Math.min(...samples.map(x=>x.structuralScore)),status:samples.every(x=>x.status==='OBSERVED')?'OBSERVED':'REVIEW',samples};});
const receipt={schema:'scene-shadow-structural-v1',scope:'Existing source furniture and actual shadow layer PNG pixel readback at 1x/4x; no new assets, no light engine or runtime changes.',assets,observed:assets.filter(a=>a.status==='OBSERVED').length,count:assets.length,measuredMs,baseline,negatives};
writeFileSync(new URL('benchmark-v2-shadow.json',root),JSON.stringify(receipt,null,2)+'\n');
const sheet=createCanvas(4*400,342),g=sheet.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,sheet.width,sheet.height);g.imageSmoothingEnabled=false;
for(const [i,data] of [{kind:'actual original shadow',input:base},...cases].entries()){
 const x=i*400+20,y=30,d=4,s=2.9;g.fillStyle='#c6ae8b';g.fillRect(x,y,360,280);g.fillStyle='#846b4d';for(let j=0;j<9;j++)g.fillRect(x,y+j*32,360,1);
 const inp=data.input,lx=x+82,ly=y+12;
 function draw(im,r){if(im.canvas)g.drawImage(im.canvas,lx+r[0]*s,ly+r[1]*s,im.width/d*s,im.height/d*s);}
 draw(inp.cast,inp.castRect);if(data.kind!=='contact layer alpha removed')draw(inp.contact,inp.contactRect);draw(inp.caster,[0,0]);g.fillStyle='white';g.font='14px sans-serif';g.fillText(data.kind,x,y-9);
}
writeFileSync(new URL('benchmark-v2-shadow-negatives.png',root),sheet.toBuffer('image/png'));
console.log({assets:receipt.count,passed:receipt.observed,measuredMs,rows:results.map(r=>({id:r.id,density:r.density,status:r.status,coverage:r.support.coverage,delta:r.delta})),negatives:negatives.map(r=>({kind:r.kind,status:r.result.status,coverage:r.result.support.coverage,direction:r.result.directionAway,opacity:r.result.opacity}))});
