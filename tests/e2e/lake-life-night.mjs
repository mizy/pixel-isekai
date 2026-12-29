// Real production game, controlled legal camera/start and clock. Doesn't
// change discovery, fish, or reward state; the touch route has its own E2E.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/lake-life-night';
fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const records=[],errors=[];
try {
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  await p.evaluate(()=>window.__pixelIsekai.game.debugNewGame(0,true));
  for(const hour of [12,22])for(const [tx,tz,label] of [[232,77,'south-house'],[227,73,'middle-lane'],[203,67,'shore']]){
   await p.evaluate(([tx,tz,h])=>{const g=window.__pixelIsekai.game;g.debugWarp(tx,tz);g.debugSetDayHour(1,h)},[tx,tz,hour]);
   await p.waitForTimeout(300);
   const state=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {x:g.player.x,y:g.player.y,mode:g.mode,prompt:g.currentPrompt(),coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,herb:g.items.herb}});
   assert.equal(state.mode,'play');assert.deepEqual([state.coin,state.ink,state.herb,state.stage],[0,0,0,0]);
   if(label==='south-house')assert.ok(!state.prompt?.includes('进入'));
   const file=width+'-'+hour+'-'+label+'.png';await p.screenshot({path:out+'/'+file});records.push({width,height,hour,label,file,...state});
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);assert.equal(records.length,12);
 console.log('PASS actual two-width same-angle day/night closed house, lane and original shore');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,errors,controlledCameraAndClock:true},null,2)+'\n');await browser.close();await server.close();}
