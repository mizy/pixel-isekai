// Original phase 3 charge proof with different real phase-2 durations.
// No actions, RNG values or clocks are forced. Initial health/location control is recorded.
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/throne-charge-after-phase2';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const attempts=[];let found=false;
 const snapshot=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.dungeon?.boss;return {scene:g.activeSceneId(),cam:g.sceneSnapshot().camera,time:g.time,player:[g.player.x,g.player.y],boss:b?{x:b.x,y:b.y,phase:b.bossPhase,move:b.bossMove,cast:b.bossTelegraph,charge:b.bossChargeT}:null}});
 for(let i=0;i<8&&!found;i++){
  await p.evaluate(i=>{const g=window.__pixelIsekai.game;g.debugNewGame(i%3,true);g.debugPlay();g.debugEnterDungeon();g.fadeIn=0;g.debugSetDayHour(1,23);const b=g.dungeon.boss;g.debugWarp((b.x-46-8)/16,(b.y-8)/16);},i);
  await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossActive);
  await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(150));await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===2);
  const prior=await p.evaluate(()=>{const g=window.__pixelIsekai.game,d=g.dungeon.data,b=g.dungeon.boss;
   const q=[{x:204,y:168},{x:244,y:168},{x:278,y:168}].find(q=>!d.circleBlocked(q.x,q.y,6)&&Math.hypot(q.x-b.x,q.y-b.y)>110);
   if(!q)throw Error('no legal phase2 stand');g.debugWarp((q.x-8)/16,(q.y-8)/16);return q;});
  const wait=[1200,2000,2800,3500,4200,5000,6000,7000][i];
  await p.waitForTimeout(wait);
  const preceding=await snapshot();
  if(preceding.scene!=='dungeon'||!preceding.boss||preceding.boss.phase!==2){attempts.push({i,prior,wait,preceding,reason:'phase2 invalid'});continue;}
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp);g.debugBossHp(70);});await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===3);
  const start=await p.evaluate(i=>{const g=window.__pixelIsekai.game,d=g.dungeon.data,b=g.dungeon.boss,points=[];
   for(let y=40;y<d.height-32;y+=16)for(let x=40;x<d.width-32;x+=16){const distance=Math.hypot(x-b.x,y-b.y);if(distance>115&&distance<240&&!d.circleBlocked(x,y,6))points.push({x,y,distance});}
   const q=points.sort((a,b)=>Math.abs(a.distance-175)-Math.abs(b.distance-175))[i%Math.min(7,points.length)];if(!q)throw Error('no legal far corridor start');
   g.debugWarp((q.x-8)/16,(q.y-8)/16);return {point:q,boss:[b.x,b.y],distance:Math.hypot(q.x-b.x,q.y-b.y)};
  },i);
  const trace=[];
  for(let step=0;step<32;step++){
   const s=await snapshot();trace.push(s);
   if(s.boss?.phase===3&&s.boss.move==='charge'&&s.boss.cast>.09){await p.screenshot({path:out+'/'+width+'-charge-telegraph.png'});found=true;
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossChargeT>0,null,{timeout:2000});
    const motion=await snapshot();await p.screenshot({path:out+'/'+width+'-charge-motion.png'});attempts.push({i,prior,wait,preceding,start,trace,telegraph:s,motion});break;
   }
   if(s.scene!=='dungeon'||!s.boss)break;
   await p.waitForTimeout(120);
  }
  if(!found)attempts.push({i,prior,wait,preceding,start,trace});
 }
 results.push({width,height,found,attempts});await p.close();
}
assert.deepEqual(errors,[]);console.log('Actual phase3 charge proof results '+JSON.stringify(results.map(({width,found})=>({width,found}))));
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledEntryAndPhaseHealth:true,controlledPhase2StandAndHealth:true,actualOriginalAi:true,rngNotManipulated:true},null,2)+'\n');await browser.close();await server.close();}
