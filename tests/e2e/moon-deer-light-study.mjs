// Production-game controlled doorway and clock, not an art preview or natural-route test.
// The separate moon-deer-visit test covers actual touch walking, soup, save and return.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const base=process.argv[2]??'http://127.0.0.1:5198/', out=process.argv[3]??'.verify/inn-light';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const records=[],errors=[];
try{
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(base);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  const home=await p.evaluate(()=>{
   const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);
   const gate=g.world.objectInteractables.find(o=>o.id==='tavern_door');
   g.debugWarp((gate.x-8)/16,(gate.y+9-8)/16);
   return {x:g.player.x,y:g.player.y,blocked:g.world.circleBlocked(g.player.x,g.player.y,6)};
  });
  assert.equal(home.blocked,false);
  await p.waitForTimeout(1000);
  await p.waitForFunction(()=>window.__pixelIsekai.game.currentPrompt()?.includes('进入醉月鹿酒馆'));
  await p.locator('[data-act="interact"]').tap();
  await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='moon-deer-tavern');
  for(const hour of [12,22]){
   const s=await p.evaluate(hour=>{
    const g=window.__pixelIsekai.game;g.debugSetDayHour(1,hour);
    return {area:g.activeSceneId(),x:g.player.x,y:g.player.y,mode:g.mode,art:Object.keys(g.assets.innArt??{}).length};
   },hour);
   assert.deepEqual(s,{area:'moon-deer-tavern',x:120,y:205,mode:'play',art:28});
   await p.waitForTimeout(1000);await p.screenshot({path:out+'/'+width+'-'+hour+'.png'});
   records.push({width,height,hour,...s});
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS actual room entrance and same camera day/night, two viewports, 28 assets');
}finally{await writeFile(out+'/receipt.json',JSON.stringify({records,errors,controlledDoorWarp:true,controlledClock:true},null,2)+'\n');await browser.close();}
