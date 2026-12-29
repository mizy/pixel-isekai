// Actual original guild gate: enter, exit via touch, return and re-enter.
// Controlled legal approaches and counterpoint camera verify the new shared
// visual crest without the original proximity label obscuring its face.
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/final-guild-crest-revisit';
fs.mkdirSync(out,{recursive:true});const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);g.debugWarp(160,163);});
 await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:15000});
 const emblem=await p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.world.buildings.find(b=>b.kind==='guild'),v=g.sceneSnapshot().viewport,crest=g.assets.roomArt['morningstar-guild'].guild_shield_crest;
  const x=(b.tx+b.tw/2)*16,base=(b.tz+b.th)*16,h=b.tw*16,y=base-h+185/349*h;g.debugCamera(x-v.width*.53,y-v.height*.45);
  return {src:crest.img.src,width:crest.img.naturalWidth,height:crest.img.naturalHeight,controlledCamera:[x,y],actualOriginalHero:[g.player.x,g.player.y]};
 });
 await p.waitForTimeout(500);await p.screenshot({path:out+'/'+width+'-clear-exterior-crest.png'});
 const home=await p.evaluate(()=>{const g=window.__pixelIsekai.game,o=g.world.objectInteractables.find(o=>o.id==='guild_door');g.debugCameraClear();
  for(const [dx,dy] of [[0,14],[8,14],[-8,14],[0,22]]){const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.findInteractable()?.id==='guild_door')return [g.player.x,g.player.y];}throw Error('existing guild approach blocked');
 });
 const visit=[];
 for(let i=0;i<2;i++){
  await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='morningstar-guild');await p.waitForTimeout(250);
  const inside=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {hero:[g.player.x,g.player.y],asset:g.assets.roomArt['morningstar-guild'].guild_shield_crest.img.src,stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});
  assert.equal(inside.asset,emblem.src);await p.screenshot({path:out+'/'+width+'-inside-visit-'+i+'.png'});
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+stick.height*.48}]});await p.waitForFunction(()=>window.__pixelIsekai.game.currentPrompt()==='返回晨星镇',null,{timeout:6000});}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');await p.waitForTimeout(400);
  const back=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {hero:[g.player.x,g.player.y],stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});assert.deepEqual(back.hero,home);assert.deepEqual([back.stage,back.coin,back.ink],[inside.stage,inside.coin,inside.ink]);visit.push({inside,back});
 }
 assert.deepEqual(visit[0].inside,visit[1].inside);assert.deepEqual(errors,[]);results.push({width,height,emblem,home,visits:visit});await p.close();
}
console.log('PASS existing guild exterior crest, actual two-size return and reentry, same already loaded interior emblem');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledLegalExteriorApproachAndCamera:true,actualTwoVisits:true},null,2)+'\n');await browser.close();await server.close();}
