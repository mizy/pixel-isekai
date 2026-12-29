// Actual original phase-3 far start on the already walkable stone corridor.
// Keep the original boss AI and randomness; no boss actions are forced.
import assert from 'node:assert/strict';import fs from 'node:fs';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/throne-charge-proof';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 if(process.env.DOT_KING_TEXTURE==='broken')await p.route('**/rigs/goblin_king-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const kingSkin=await p.evaluate(()=>{const g=window.__pixelIsekai.game;const s=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.goblin);return {skin:s?.goblin_king?.kind??null,ordinary:s?.goblin?.kind??null,source:s?.goblin_king?.image.src??null,clips:s?.goblin_king?.rig.clips.map(c=>c.id)??[]};});
 if(process.env.DOT_KING_TEXTURE){assert.equal(kingSkin.skin,process.env.DOT_KING_TEXTURE==='native'?'goblin_king':null);assert.equal(kingSkin.ordinary,'goblin');if(kingSkin.skin){assert.match(kingSkin.source,/goblin_king-/);for(const id of ['slam_windup','slam_attack','volley_windup','volley_attack','charge_windup','charge_attack','charge_stop','summon'])assert.ok(kingSkin.clips.includes(id),id);}}
 
 const attempts=[];let found=false;
 const snapshot=()=>p.evaluate(()=>{
  const g=window.__pixelIsekai.game,b=g.dungeon?.boss;
  return {scene:g.activeSceneId(),cam:g.sceneSnapshot().camera,time:g.time,player:[g.player.x,g.player.y],
   boss:b?{x:b.x,y:b.y,phase:b.bossPhase,move:b.bossMove,cast:b.bossTelegraph,charge:b.bossChargeT,cue:b.wildReaction}:null};
 });
 // A new game always gets the same first encounter. Use real room entries to
 // sample other encounters without setting the boss move or writing to RNG.
 for(const i of [2,0,1,3,4]){
  await p.evaluate(visits=>{
   const g=window.__pixelIsekai.game;
   g.debugNewGame(0,true);g.debugPlay();
   for(let visit=0;visit<visits;visit++){
    g.debugEnterDungeon();
    if(!g.dungeon?.boss)throw Error('dungeon entry failed');
    g.debugExitDungeon();
    if(g.dungeon)throw Error('failed to leave dungeon');
   }
   g.debugEnterDungeon();g.fadeIn=0;g.debugSetDayHour(1,23);
   const b=g.dungeon.boss;
   g.debugWarp((b.x-46-8)/16,(b.y-8)/16);
  },i);
  await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossActive);
  await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(150));await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===2);
  await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(70));await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===3);
  const start=await p.evaluate(i=>{const g=window.__pixelIsekai.game,d=g.dungeon.data,b=g.dungeon.boss,points=[{x:310,y:168},{x:278,y:168},{x:204,y:168},{x:340,y:168},{x:244,y:168}];
   const q=points.slice(i).concat(points.slice(0,i)).find(q=>!d.circleBlocked(q.x,q.y,6)&&Math.hypot(q.x-b.x,q.y-b.y)>100);if(!q)throw Error('no legal far corridor start');
   g.debugWarp((q.x-8)/16,(q.y-8)/16);return {point:q,boss:[b.x,b.y],distance:Math.hypot(q.x-b.x,q.y-b.y)};
  },i);
  const trace=[];
  for(let step=0;step<56;step++){
   const s=await snapshot();trace.push(s);
   if(s.boss?.phase===3&&s.boss.move==='charge'&&s.boss.cast>.09){await p.screenshot({path:out+'/'+width+'-charge-telegraph.png'});
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossChargeT>0,null,{timeout:2000});
    const motion=await snapshot();
    assert.ok(motion.boss.charge>0 && motion.boss.cast<=0);
    await p.screenshot({path:out+'/'+width+'-charge-motion.png'});
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.wildReaction==='charge_stop',null,{timeout:2000});
    const stop=await snapshot();
    assert.equal(stop.boss.move,null);
    assert.ok(stop.boss.charge<=0 && Math.hypot(stop.boss.x-s.boss.x,stop.boss.y-s.boss.y)>0);
    await p.screenshot({path:out+'/'+width+'-charge-stop.png'});
    attempts.push({i,start,trace,telegraph:s,motion,stop});
    found=true;
    break;
   }
   if(s.scene!=='dungeon'||!s.boss)break;
   await p.waitForTimeout(120);
  }
  if(found)break;
  attempts.push({i,start,trace});
 }
 results.push({width,height,found,attempts,kingSkin});await p.close();
}
assert.deepEqual(errors,[]);
for(const {width,found} of results)assert.ok(found,`No actual phase 3 charge observed at ${width}px`);
console.log('Actual phase3 charge proof results '+JSON.stringify(results.map(({width,found})=>({width,found}))));
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledEntryAndPhaseHealth:true,actualOriginalAi:true},null,2)+'\n');await browser.close();await server.close();}
