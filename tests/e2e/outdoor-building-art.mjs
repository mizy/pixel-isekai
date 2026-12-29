import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

// Real production game, same controlled exported save, actual touch walking.
// Before root is a git-archive build of the preceding commit, not another game.
const beforeRoot=process.argv[2];
assert.ok(beforeRoot,'pass directory of built baseline');
const out=path.resolve(process.argv[3]??'.verify/outdoor-building-art');
await mkdir(out,{recursive:true});
const opts={preview:{host:'127.0.0.1',port:0}};
const before=await preview({root:beforeRoot,...opts}),after=await preview(opts);
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],receipts=[];
const pos=page=>page.evaluate(()=>{const g=window.__pixelIsekai.game,p=g.player;return {x:p.x,y:p.y,mode:g.mode,area:g.activeSceneId(),hp:p.hp,stage:g.quest.stage,herbs:g.items.herb};});
function listen(page,label){
 page.on('pageerror',e=>errors.push(label+':'+e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(label+':'+m.text());});
 page.on('requestfailed',r=>errors.push(label+':'+r.url()));
 page.on('response',r=>{if(r.status()>=400)errors.push(label+':'+r.status()+':'+r.url());});
}
const ready=async page=>{await page.waitForSelector('body[data-ready="1"]',{timeout:30000});await page.waitForTimeout(500);};
async function importSave(page,buffer){
 await page.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugOpenSlots('manage');g.fadeIn=0;});
 const box=await page.locator('canvas').first().boundingBox();
 const [pick]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,235,205)]);
 await pick.setFiles({name:'garden-controlled-save.json',mimeType:'application/json',buffer});
 await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
 await tapPanel(page,box,346,73);
 await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');await page.waitForTimeout(400);
}
async function walk(page,targetY){
 const stick=await page.locator('#joystick').boundingBox(),cdp=await page.context().newCDPSession(page);
 assert.ok(stick&&stick.width>20);
 const send=(type,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width/2,y:stick.y+stick.height*(1+dy)/2}]});
 const start=await pos(page),trace=[];await send('touchStart');
 try{
  for(let i=0;i<150;i++){
   const s=await pos(page);trace.push([s.x,s.y]);assert.equal(s.mode,'play');
   const d=targetY-s.y;if(Math.abs(d)<3)return {start,end:s,trace};
   await send('touchMove',Math.sign(d)*(Math.abs(d)>12?.92:.48));await page.waitForTimeout(22);
  }
  throw Error('walk did not reach '+targetY+' from '+JSON.stringify(start));
 } finally {await send('touchEnd');await cdp.detach();await page.waitForTimeout(140);}
}
try{
 const source=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});listen(source,'fixture');
 await source.goto(before.resolvedUrls.local[0]);await ready(source);
 const fixture=await source.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugSetDayHour(1,12);g.debugWarp(145,195);return g.collectSave(2);});
 const buffer=Buffer.from(JSON.stringify(fixture));await writeFile(path.join(out,'controlled-save.json'),buffer);await source.close();
 for(const [width,height] of [[568,320],[844,390]])for(const [label,server] of [['before',before],['after',after]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});listen(page,label+width);
  await page.goto(server.resolvedUrls.local[0]);await ready(page);await importSave(page,buffer);
  const start=await pos(page);assert.deepEqual([start.area,start.x,start.y],['world',fixture.player.x,fixture.player.y]);
  const warp=async(x,z,hour=12)=>{await page.evaluate(([x,z,hour])=>{const g=window.__pixelIsekai.game;g.debugSetDayHour(1,hour);g.debugWarp(x,z);},[x,z,hour]);await page.waitForTimeout(220);};
  const shot=async(name)=>{await page.waitForFunction(()=>window.__pixelIsekai.game.bannerT<=.1,null,{timeout:10000});await page.screenshot({path:path.join(out,`${width}-${label}-${name}.png`)});};
  await warp(145,195);await shot('garden-south');
  const routes=[];
  for(const x of [145,146]){
   await warp(x,195);routes.push(await walk(page,193*16+8));await shot('inside-'+x);
   routes.push(await walk(page,195*16+8));
   assert.ok(routes.slice(-2).every(r=>Math.abs(r.end.x-r.start.x)<3));
  }
  await warp(151,188);await shot('garden-east');
  await warp(153,200);await shot('herb-shed');
  await warp(166,223);await shot('waystation-day');
  await warp(166,223,22);await shot('waystation-night');
  await warp(169,219);await shot('waystation-mid-day');
  await warp(169,219,22);await shot('waystation-mid-night');
  await warp(145,195);await walk(page,193*16+8);
  await page.locator('.tbtn.pause').tap();await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='pause');
  await page.waitForTimeout(500);const saved=await pos(page);
  await page.reload();await ready(page);await tapPanel(page,await page.locator('canvas').first().boundingBox(),240,111);
  await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');await page.waitForTimeout(350);
  const loaded=await pos(page);assert.deepEqual([loaded.area,loaded.x,loaded.y,loaded.stage,loaded.herbs],[saved.area,saved.x,saved.y,saved.stage,saved.herbs]);
  await shot('loaded');receipts.push({width,height,label,start,routes,saved,loaded});await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS same controlled save, two real touch viewports and two runtime builds, four gate traversals per build, save/reload, no browser errors');
}finally{
 await writeFile(path.join(out,'receipt.json'),JSON.stringify({before:before.resolvedUrls.local[0],after:after.resolvedUrls.local[0],receipts,errors},null,2));
 await browser.close();await before.close();await after.close();
}
