// Independent visual asset review; this never launches or modifies a play save.
// Run: node tests/e2e/town-specialty-art.mjs [output directory]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {specialtyPreviewHTML} from '../../scripts/town-specialty-preview.mjs';
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(tmpdir(),'town-specialty-art-review-'));
fs.mkdirSync(out,{recursive:true});
const file=path.join(out,'specialty-preview.html');
fs.writeFileSync(file,specialtyPreviewHTML('public/assets/environments/town-specialties'));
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
   const c=document.getElementById('tavern'),ctx=c.getContext('2d'),rect=c.getBoundingClientRect(),common=document.getElementById('smithy');
   return {count:window.__townSpecialty.assets.length,canvas:[c.width,c.height],display:[rect.width,rect.height],
    smoothing:ctx.imageSmoothingEnabled,imgCount:document.images.length,documentWidth:document.documentElement.scrollWidth,
    viewport:innerWidth,viewportH:innerHeight,clip:[rect.left,rect.right,rect.top,rect.bottom],data:c.toDataURL(),commonData:common.toDataURL()};
  });
  assert.equal(proof.count,34);assert.deepEqual(proof.canvas,[480,270]);assert.equal(proof.imgCount,34);
  assert.equal(proof.smoothing,false);assert.ok(proof.documentWidth<=proof.viewport+1);assert.ok(proof.clip[2]>=0&&proof.clip[3]<=proof.viewportH+1,'first tavern room visible without scroll');assert.deepEqual(errors,[]);
  const bytes=Buffer.from(proof.data.split(',')[1],'base64');
  fs.writeFileSync(path.join(out,'scene-'+w+'.png'),bytes);
  const commonBytes=Buffer.from(proof.commonData.split(',')[1],'base64');fs.writeFileSync(path.join(out,'common-'+w+'.png'),commonBytes);delete proof.data;delete proof.commonData;
  const commonHash=createHash('sha256').update(commonBytes).digest('hex');
  const sceneHash=createHash('sha256').update(bytes).digest('hex');
  if(receipts.length){assert.equal(sceneHash,receipts[0].sceneHash);assert.equal(commonHash,receipts[0].commonHash);}assert.notEqual(sceneHash,commonHash);
  await page.screenshot({path:path.join(out,'preview-'+w+'.png'),fullPage:true});await page.screenshot({path:path.join(out,'tavern-visible-'+w+'.png')});
  await page.locator('#show-smithy').click();
  assert.equal(await page.locator('#show-smithy').getAttribute('aria-selected'),'true');
  assert.ok(await page.locator('#tavern').isHidden());
  const smithyDisplay=await page.locator('#smithy').evaluate(c=>{const r=c.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,innerHeight]});
  assert.ok(smithyDisplay[2]>=0&&smithyDisplay[3]<=smithyDisplay[4]+1,'smithy entirely visible');
  await page.screenshot({path:path.join(out,'smithy-visible-'+w+'.png')});
  await page.locator('#show-tavern').click();
  assert.ok(await page.locator('#smithy').isHidden());
  const usage=await page.evaluate(()=>window.__townSpecialty.uses);
  for(const room of ['tavern','smithy']){
   const group=await page.evaluate(room=>window.__townSpecialty.assets.filter(a=>a.group===room).map(a=>a.id),room);
   assert.equal(group.length,8);assert.ok(group.every(id=>usage[room][id]>0));
   assert.ok(usage[room].wood_floor||usage[room].stone_floor);
   assert.ok(usage[room].arch_trim&&usage[room].warm_window&&usage[room].timber_wall);
  }
  if(w===568){await page.locator('#tavern').evaluate(c=>c.style.filter='grayscale(1)');await page.screenshot({path:path.join(out,'tavern-grayscale-568.png')});await page.locator('#tavern').evaluate(c=>c.style.filter='none');}
  if(w===960){
   // Read browser rasterized pixels, not generator data: every original
   // logical RGBA pixel must replicate at exact 2× & 3×, including alpha.
   const native=await page.evaluate(async()=>{
    const kit=window.__townSpecialty.assets,decoded=[];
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
    let sceneDiff=0,sceneChecks=0;
    for(const id of ['tavern','smithy']){
    const scene=document.getElementById(id),ctx=scene.getContext('2d'),base=ctx.getImageData(0,0,480,270).data;
    for(const scale of [2,3]){
     const cv=document.createElement('canvas');cv.width=480*scale;cv.height=270*scale;
     const x=cv.getContext('2d');x.imageSmoothingEnabled=false;x.drawImage(scene,0,0,cv.width,cv.height);
     const d=x.getImageData(0,0,cv.width,cv.height).data;
     for(let yy=0;yy<cv.height;yy++)for(let xx=0;xx<cv.width;xx++)for(let k=0;k<4;k++){
      sceneChecks++;
      if(d[(yy*cv.width+xx)*4+k]!==base[(Math.floor(yy/scale)*480+Math.floor(xx/scale))*4+k])sceneDiff++;
     }
    }
    }
    return {decoded,sceneDiff,sceneChecks};
   });
   fs.writeFileSync(path.join(out,'native-proof-precheck.json'),JSON.stringify(native,null,2));assert.equal(native.decoded.length,34);assert.ok(native.decoded.every(a=>a.diff===0),JSON.stringify(native.decoded.filter(a=>a.diff)));assert.equal(native.sceneDiff,0);
   fs.writeFileSync(path.join(out,'native-proof.json'),JSON.stringify(native,null,2));
  }
  assert.deepEqual(errors,[]);
  receipts.push({w,h,proof,smithyDisplay,sceneHash,commonHash,errors});
  await page.close();
 }
 fs.writeFileSync(path.join(out,'visual-receipts.json'),JSON.stringify(receipts,null,2));
 console.log('PASS 16 new + 18 shared independent assets; three real Chrome landscape viewports; exact native 1×/2×/3×; zero errors.',out);
}finally{await browser.close()}
