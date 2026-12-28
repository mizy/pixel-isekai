// Independent visual asset review; this never launches or modifies a play save.
// Run: node tests/e2e/forgotten-studio-art.mjs [output directory]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {previewHTML} from '../../scripts/forgotten-studio-preview.mjs';
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(tmpdir(),'studio-art-review-'));
fs.mkdirSync(out,{recursive:true});
const file=path.join(out,'studio-preview.html');
fs.writeFileSync(file,previewHTML('public/assets/environments/forgotten-studio'));
const browser=await chromium.launch({channel:'chrome',headless:true});
const receipts=[];
try{
 for(const [w,h] of [[568,320],[844,390],[960,540]]){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,hasTouch:w!==960,isMobile:w!==960});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('requestfailed',r=>errors.push(r.failure()?.errorText));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(pathToFileURL(file).href);
  await page.waitForSelector('body[data-ready="1"]');
  await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
  const proof=await page.evaluate(async()=>{
   const c=document.getElementById('scene'),ctx=c.getContext('2d'),rect=c.getBoundingClientRect();
   return {count:window.__studioArt.assets.length,canvas:[c.width,c.height],display:[rect.width,rect.height],
    smoothing:ctx.imageSmoothingEnabled,imgCount:document.images.length,documentWidth:document.documentElement.scrollWidth,
    viewport:innerWidth,clip:[rect.left,rect.right],data:c.toDataURL()};
  });
  assert.equal(proof.count,19);assert.deepEqual(proof.canvas,[480,270]);assert.equal(proof.imgCount,19);
  assert.equal(proof.smoothing,false);assert.ok(proof.documentWidth<=proof.viewport+1);assert.deepEqual(errors,[]);
  const bytes=Buffer.from(proof.data.split(',')[1],'base64');
  fs.writeFileSync(path.join(out,'scene-'+w+'.png'),bytes);
  delete proof.data;
  const sceneHash=createHash('sha256').update(bytes).digest('hex');
  if(receipts.length)assert.equal(sceneHash,receipts[0].sceneHash);
  await page.screenshot({path:path.join(out,'preview-'+w+'.png'),fullPage:true});
  if(w===960){
   // Read browser rasterized pixels, not generator data: every original
   // logical RGBA pixel must replicate at exact 2× & 3×, including alpha.
   const native=await page.evaluate(async()=>{
    const kit=window.__studioArt.assets,decoded=[];
    for(let i=0;i<kit.length;i++){
     const a=kit[i],img=document.images[i];await img.decode();
     const raster=scale=>{
      const cv=document.createElement('canvas');cv.width=a.logicalWidth*scale;cv.height=a.logicalHeight*scale;
      const x=cv.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(img,0,0,cv.width,cv.height);
      return {w:cv.width,h:cv.height,data:x.getImageData(0,0,cv.width,cv.height).data};
     };
     const n=raster(1);let diff=0,count=0;
     for(const scale of [2,3]){
      const p=raster(scale);
      for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)for(let k=0;k<4;k++){
       const e=n.data[(Math.floor(y/scale)*n.w+Math.floor(x/scale))*4+k],v=p.data[(y*p.w+x)*4+k];
       count++;if(e!==v)diff++;
      }
     }
     decoded.push({id:a.id,w:n.w,h:n.h,diff,count});
    }
    const scene=document.getElementById('scene'),ctx=scene.getContext('2d'),base=ctx.getImageData(0,0,480,270).data;
    let sceneDiff=0,sceneChecks=0;
    for(const scale of [2,3]){
     const cv=document.createElement('canvas');cv.width=480*scale;cv.height=270*scale;
     const x=cv.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(scene,0,0,cv.width,cv.height);
     const d=x.getImageData(0,0,cv.width,cv.height).data;
     for(let yy=0;yy<cv.height;yy++)for(let xx=0;xx<cv.width;xx++)for(let k=0;k<4;k++){
      sceneChecks++;
      if(d[(yy*cv.width+xx)*4+k]!==base[(Math.floor(yy/scale)*480+Math.floor(xx/scale))*4+k])sceneDiff++;
     }
    }
    return {decoded,sceneDiff,sceneChecks};
   });
   assert.equal(native.decoded.length,19);assert.ok(native.decoded.every(a=>a.diff===0));assert.equal(native.sceneDiff,0);
   fs.writeFileSync(path.join(out,'native-proof.json'),JSON.stringify(native,null,2));
  }
  assert.deepEqual(errors,[]);
  receipts.push({w,h,proof,sceneHash,errors});
  await page.close();
 }
 fs.writeFileSync(path.join(out,'visual-receipts.json'),JSON.stringify(receipts,null,2));
 console.log('PASS 19 independent assets; three real Chrome landscape viewports; exact native 1×/2×/3×; zero errors.',out);
}finally{await browser.close()}
