// Actual production indoor art check: controlled time/door/visual viewpoints,
// actual normal doorway touch interaction; full service and walking routes are
// separately exercised by morningstar-smithy-visit / star-tower-visit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const repo=fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[2]??repo+'/.verify/workshop-tower-light';fs.mkdirSync(out,{recursive:true});
const server=await preview({root:repo,configFile:repo+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]])for(const [gate,room,word,station] of [
 ['smithy_door','morningstar-smithy','晨星铁匠铺',[248,110]],
 ['tower_door','star-tower','星辉魔法塔',[196,178]],
]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const home=await p.evaluate(gate=>{
  const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);
  const o=g.world.objectInteractables.find(o=>o.id===gate);
  for(const [dx,dy] of (gate==='smithy_door'?[[8,8],[0,9],[9,0],[0,14]]:[[0,9],[0,12],[8,8],[0,14]])){
   const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;
   g.debugWarp((x-8)/16,(y-8)/16);
   if(g.currentPrompt()?.includes('进入'))return {x,y,prompt:g.currentPrompt()};
  }throw Error('no valid original doorway');
 },gate);
 assert.ok(home.prompt.includes(word));await p.waitForFunction(s=>window.__pixelIsekai.game.currentPrompt()?.includes(s),word);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(id=>window.__pixelIsekai.game.activeSceneId()===id,room);
 for(const hour of [12,22]){
  const data=await p.evaluate(({hour,station,room})=>{
   const g=window.__pixelIsekai.game,q=g.areas.inn()?.data;
   if(!q||q.circleBlocked(...station,6))throw Error('selected original viewpoint blocked');
   g.debugSetDayHour(1,hour);g.debugWarp((station[0]-8)/16,(station[1]-8)/16);
   return {area:g.activeSceneId(),x:g.player.x,y:g.player.y,mode:g.mode,art:Object.keys(g.assets.roomArt[room]).length,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,prompt:g.currentPrompt()};
  },{hour,station,room});
  assert.deepEqual([data.area,data.x,data.y,data.mode,data.art],[room,...station,'play',23]);
  assert.deepEqual([data.coin,data.ink,data.stage],[0,0,0]);
  if(room==='star-tower')assert.match(data.prompt??'',/露娜/);
  await p.waitForTimeout(750);
  await p.screenshot({path:out+'/'+width+'-'+room+'-'+hour+'.png'});results.push({width,height,hour,...data});
 }
 await p.close();
}
assert.deepEqual(errors,[]);console.log('PASS actual two-room day/night and original workbench back / Luna service viewpoints, 4 true doorway entries and 8 full screenshots');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledClock:true,controlledDoorAndViewpoint:true},null,2)+'\n');await browser.close();await server.close();}
