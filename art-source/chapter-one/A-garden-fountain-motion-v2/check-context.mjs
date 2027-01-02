import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {sample,draw} from 'mz-animate';
const root=new URL('./',import.meta.url),projectDir=new URL('projects/fountain/',root),scene=new URL('../../scene-kit-v1/dot-town-garden-v2/',root);
const p=JSON.parse(readFileSync(new URL('project.json',projectDir))),m=JSON.parse(readFileSync(new URL('asset-manifest.json',scene))),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',scene)));
const sourceRoot=new URL('../../../.verify/scene-v2/assets/'+receipt.batch+'/',root),idx=JSON.parse(readFileSync(new URL('index.json',sourceRoot)));
const hash=b=>createHash('sha256').update(b).digest('hex'),image=async (path,base=root)=>loadImage(readFileSync(new URL(path,base)));
const images={};for(const q of p.parts){const b=readFileSync(new URL(q.texture,projectDir));assert.equal(hash(b),q.hash);images[q.id]=await loadImage(b);}
const a=await image('source/pool-mask.png'),b=await image('source/stream-mask.png'),mask=createCanvas(256,256),mg=mask.getContext('2d');
mg.drawImage(a,0,0);const pa=mg.getImageData(0,0,256,256);mg.drawImage(b,0,0);const pb=mg.getImageData(0,0,256,256);
for(let k=0;k<pa.data.length;k+=4){pa.data[k+3]=Math.max(pa.data[k],pb.data[k]);pa.data[k]=pa.data[k+1]=pa.data[k+2]=255;}mg.putImageData(pa,0,0);
const layer=createCanvas(256,256),lg=layer.getContext('2d');
const overlay=t=>{const pose=sample(p,'dynamic',t);pose.layers=pose.layers.filter(x=>x.id!=='base');lg.clearRect(0,0,256,256);draw(lg,p,images,pose);return layer};
const cases=[];
async function compare(name,W,H,box,background,{blend=name==="isolated-1x"?"source-atop":"source-over",expectedAlphaLeak=false}={}){
 const c=createCanvas(W,H),g=c.getContext('2d'),mc=createCanvas(W,H),mm=mc.getContext('2d');mm.drawImage(mask,...box);const support=mm.getImageData(0,0,W,H).data;
 const base=await background(c,g);const original=g.getImageData(0,0,W,H).data,baseHash=hash(original);
 let outside=0,alphaDelta=0,minChanged=W*H,maxChanged=0;const distinct=new Set(),rows=[];
 for(let i=0;i<48;i++){g.clearRect(0,0,W,H);g.drawImage(base,0,0);g.globalCompositeOperation=blend;g.drawImage(overlay(Math.round(i*2000/48)),...box);g.globalCompositeOperation="source-over";const actual=g.getImageData(0,0,W,H).data;let changed=0;
  for(let k=0;k<actual.length;k+=4){if(actual[k+3]!==original[k+3])alphaDelta++;if([0,1,2,3].some(ch=>actual[k+ch]!==original[k+ch])){changed++;if(support[k+3]===0)outside++;}}
  minChanged=Math.min(minChanged,changed);maxChanged=Math.max(maxChanged,changed);distinct.add(hash(actual));rows.push(changed);
 }
 assert.equal(outside,0);if(expectedAlphaLeak)assert(alphaDelta>0);else assert.equal(alphaDelta,0);assert.equal(distinct.size,48);assert(minChanged>0);g.clearRect(0,0,W,H);g.drawImage(base,0,0);assert.equal(hash(g.getImageData(0,0,W,H).data),baseHash);
 cases.push({name,blend,size:[W,H],box,baseHash,frames:48,distinct:distinct.size,minChanged,maxChanged,outside,alphaDelta,offRestores:true});
}
for(const density of [1,4]){
 const size=64*density;
 await compare('isolated-'+density+'x',size,size,[0,0,size,size],async(c,g)=>{const base=await image('carved-fountain-'+density+'x.png',scene);g.drawImage(base,0,0);return base});
}
for(const bg of ['atelier','market'])for(const shadow of ['on','off']){
 const piece=idx.pieces.find(x=>x.key==='dot-tg-'+bg+'-'+shadow),obj=piece.layers.find(x=>x.ref==='dot-tg-carved-fountain');assert(obj);
 const b=readFileSync(new URL('preview/'+bg+'-'+shadow+'.png',scene)),n=readFileSync(new URL(piece.id+'.png',sourceRoot));assert.equal(hash(b),hash(n));
 const im=await loadImage(b);await compare(bg+'-'+shadow,im.width,im.height,obj.box,async(c,g)=>{g.drawImage(im,0,0);return im});
}
await compare("isolated-1x-source-over-control",64,64,[0,0,64,64],async(c,g)=>{const base=await image("carved-fountain-1x.png",scene);g.drawImage(base,0,0);return base},{blend:"source-over",expectedAlphaLeak:true});
const negative=cases.pop();
writeFileSync(new URL('preview/context-quality.json',root),JSON.stringify({schema:'scene-water-context-v1',scope:'Actual native water-only layers composited at authored original scene boxes and density; immutable static art and shadows; no runtime registration.',cases,negative},null,2)+'\n');console.log(cases);
