// Art-only real Chrome verification. No save, network or game runtime exercised.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {tavernV2HTML} from '../../scripts/tavern-v2-preview.mjs';
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(tmpdir(),'tavern-v2-review-'));
fs.mkdirSync(out,{recursive:true});
const file=path.join(out,'tavern-v2-preview.html');fs.writeFileSync(file,tavernV2HTML());
const browser=await chromium.launch({channel:'chrome',headless:true});
const receipts=[];
try{
 for(const [w,h] of [[568,320],[844,390],[960,540]]){
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1,hasTouch:w!==960,isMobile:w!==960});
  const err=[];page.on('pageerror',e=>err.push(e.message));page.on('console',m=>{if(m.type()==='error')err.push(m.text())});page.on('requestfailed',r=>err.push(r.failure()?.errorText));page.on('response',r=>{if(r.status()>=400)err.push(String(r.status()))});
  await page.goto(pathToFileURL(file).href+'?view=entry&full=1');await page.waitForSelector('body[data-ready="1"]');
  const proof=await page.evaluate(()=>{
   const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),p=window.__tavernV2;
   return {assets:p.assets.length,scale:p.actorScale,heroWidth:p.heroWidth,npcWidth:p.npcWidth,heroFoot:p.heroFoot,layout:p.layout,logical:[c.width/3,c.height/3],
    bbox:[r.left,r.top,r.right,r.bottom],viewport:[innerWidth,innerHeight],documentWidth:document.documentElement.scrollWidth};
  });
  assert.equal(proof.assets,11);assert.equal(proof.scale,.85);assert.equal(proof.heroWidth,45);assert.equal(proof.npcWidth,42);assert.deepEqual(proof.logical,[480,270]);
  assert.ok(proof.bbox[0]>=-1&&proof.bbox[1]>=-1&&proof.bbox[2]<=w+1&&proof.bbox[3]<=h+1);assert.ok(proof.documentWidth<=w+1);
  const hashes={};
  for(const mode of ['empty','furnished','entry','service','hearth','night','hud','concept']){
   await page.evaluate(mode=>window.__tavernV2.renderMode(mode),mode);
   const data=await page.locator('canvas').evaluate(c=>c.toDataURL());
   const bytes=Buffer.from(data.split(',')[1],'base64');hashes[mode]=createHash('sha256').update(bytes).digest('hex');
   await page.screenshot({path:path.join(out,mode+'-'+w+'.png')});
   if(w===960&&mode!=='hud')fs.writeFileSync(path.join(out,mode+'-native.png'),bytes);
  }
  // HUD is only an overlay; it neither changes art bytes nor adds interactions.
  assert.equal(hashes.hud,hashes.service);
  assert.equal(new Set(Object.values(hashes)).size,7);
  if(receipts.length)assert.deepEqual(hashes,receipts[0].hashes);
  await page.evaluate(()=>window.__tavernV2.renderMode('hud'));
  const hud=await page.evaluate(()=>{
   const r=document.querySelector('canvas').getBoundingClientRect(),s=r.width/480;
   const rects=[...document.querySelectorAll('.hudmark')].map(e=>{const b=e.getBoundingClientRect();return {label:e.textContent,x:b.x,y:b.y,w:b.width,h:b.height}});
   const safe=(x,y)=>!rects.some(q=>r.x+x*s>=q.x&&r.x+x*s<=q.x+q.w&&r.y+y*s>=q.y&&r.y+y*s<=q.y+q.h);
   return {rects,standpoints:{rosa:safe(312,88),player:safe(312,160),entry:safe(237,211),hearth:safe(174,115)}};
  });
  assert.ok(Object.values(hud.standpoints).every(Boolean),JSON.stringify(hud));
  assert.deepEqual(err,[]);receipts.push({w,h,proof,hashes,hud,errors:err});await page.close();
 }
 // Actual browser decoding / alpha checks on all baked art files. No nearest-
 // neighbor identity claims for smooth, original high-definition textures.
 const p=await browser.newPage();
 const d='art-source/tavern-v2/baked',manifest=JSON.parse(fs.readFileSync(path.join(d,'tavern-art.json'),'utf8'));
 const images=manifest.assets.map(a=>({...a,data:'data:image/png;base64,'+fs.readFileSync(path.join(d,a.file)).toString('base64')}));
 const alpha=await p.evaluate(async(images)=>{
  const rows=[];
  for(const a of images){
   const img=new Image();img.src=a.data;await img.decode();
   const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const p=ctx.getImageData(0,0,c.width,c.height).data;
   let translucent=0,opaque=0,border=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const v=p[(y*c.width+x)*4+3];if(v===0)translucent++;else {opaque++;if(x===0||y===0||x===c.width-1||y===c.height-1)border++}
   }
   rows.push({id:a.id,width:img.width,height:img.height,transparent:translucent,nonTransparent:opaque,border,
    passageAlpha:a.id==='front_cutaway'?p[(245*3*c.width+235*3)*4+3]:null});
  }
  return rows;
 },images);
 for(const row of alpha){const a=manifest.assets.find(a=>a.id===row.id);assert.deepEqual([row.width,row.height],[a.logicalWidth*3,a.logicalHeight*3]);assert.ok(row.nonTransparent>100);if(a.kind==='prop'||a.kind==='floor-decal'){assert.ok(row.transparent>100);assert.equal(row.border,0);}if(a.id==='front_cutaway'){assert.ok(row.transparent>500000);assert.equal(row.passageAlpha,0);}}
 await p.close();
 // In standard HTML, exercise public preview buttons (not game controls).
 const normal=await browser.newPage({viewport:{width:960,height:540}});await normal.goto(pathToFileURL(file).href);await normal.waitForSelector('body[data-ready="1"]');
 await normal.locator('button[data-mode=empty]').click();assert.equal(await normal.locator('body').getAttribute('data-mode'),'empty');
 await normal.locator('button[data-mode=service]').click();assert.equal(await normal.locator('body').getAttribute('data-mode'),'service');
 await normal.close();
 fs.writeFileSync(path.join(out,'visual-receipts.json'),JSON.stringify({receipts,alpha,scope:'standalone-art-only'},null,2)+'\n');
 console.log('PASS 11 original art layers, 8 modes × 3 real browser sizes, actual character atlas scale, HUD standpoints, and alpha/gutters. No runtime room assertions.',out);
}finally{await browser.close()}
