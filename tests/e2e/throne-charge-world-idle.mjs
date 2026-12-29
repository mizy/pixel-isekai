// Independent actual original AI check: naturally idle in the world before
// controlled dungeon entry/phase setup, allowing normal behavior decisions
// without overriding RNG draws, timers or actions.
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/throne-charge-world-idle';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const attempts=[];let found=false;
 const snapshot=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.dungeon?.boss;return {scene:g.activeSceneId(),cam:g.sceneSnapshot().camera,time:g.time,player:[g.player.x,g.player.y],boss:b?{x:b.x,y:b.y,phase:b.bossPhase,move:b.bossMove,cast:b.bossTelegraph,charge:b.bossChargeT}:null}});
 for(let i=0;i<6&&!found;i++){
  await p.evaluate(i=>{const g=window.__pixelIsekai.game;g.debugNewGame(i%3,true);g.debugPlay();},i);
  const idle=[900,2300,3900,5200,7600,10000][i];
  const startWorld=await p.evaluate(()=>({time:window.__pixelIsekai.game.time,area:window.__pixelIsekai.game.activeSceneId()}));
  await p.waitForTimeout(idle);
  const endWorld=await p.evaluate(()=>({time:window.__pixelIsekai.game.time,area:window.__pixelIsekai.game.activeSceneId()}));
  assert.equal(startWorld.area,'world');assert.equal(endWorld.area,'world');assert.ok(endWorld.time>startWorld.time);
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugEnterDungeon();g.fadeIn=0;g.debugSetDayHour(1,23);const b=g.dungeon.boss;g.debugWarp((b.x-46-8)/16,(b.y-8)/16);});
  await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossActive);
  await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(150));await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===2);
  await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(70));await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===3);
  const start=await p.evaluate(i=>{const g=window.__pixelIsekai.game,d=g.dungeon.data,b=g.dungeon.boss,points=[{x:310,y:168},{x:278,y:168},{x:244,y:168},{x:340,y:168},{x:204,y:168}];
   const q=points.slice(i).concat(points.slice(0,i)).find(q=>!d.circleBlocked(q.x,q.y,6)&&Math.hypot(q.x-b.x,q.y-b.y)>100);if(!q)throw Error('no legal far corridor start');
   g.debugWarp((q.x-8)/16,(q.y-8)/16);return {point:q,boss:[b.x,b.y],distance:Math.hypot(q.x-b.x,q.y-b.y)};
  },i);
  const trace=[];
  for(let step=0;step<32;step++){
   const s=await snapshot();trace.push(s);
   if(s.boss?.phase===3&&s.boss.move==='charge'&&s.boss.cast>.09){await p.screenshot({path:out+'/'+width+'-charge-telegraph.png'});found=true;
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossChargeT>0,null,{timeout:2000});
    const motion=await snapshot();await p.screenshot({path:out+'/'+width+'-charge-motion.png'});
    await p.waitForFunction(({x,y})=>{const b=window.__pixelIsekai.game.dungeon?.boss;return b&&b.bossChargeT>0&&Math.hypot(b.x-x,b.y-y)>=16;},{x:s.boss.x,y:s.boss.y},{timeout:1500});
    const moving=await snapshot();assert.ok(Math.hypot(moving.boss.x-s.boss.x,moving.boss.y-s.boss.y)>=16&&moving.boss.charge>0);
    await p.screenshot({path:out+'/'+width+'-charge-moving.png'});attempts.push({i,idle,startWorld,endWorld,start,trace,telegraph:s,motion,moving});break;
   }
   if(s.scene!=='dungeon'||!s.boss)break;
   await p.waitForTimeout(120);
  }
  if(!found)attempts.push({i,idle,startWorld,endWorld,start,trace});
 }
 results.push({width,height,found,attempts});await p.close();
}
assert.deepEqual(errors,[]);assert.ok(results.every(r=>r.found),'original charge not reproduced at both sizes');console.log('Actual phase3 charge proof results '+JSON.stringify(results.map(({width,found})=>({width,found}))));
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledEntryAndPhaseHealth:true,actualOriginalAi:true,naturalWorldIdle:true},null,2)+'\n');await browser.close();await server.close();}
