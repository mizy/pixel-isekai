// Mac production WebGPU acceptance. A controlled new save and clock start,
// actual exterior route, original locked door, stone guardian one attack and real return.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/ruin-life-visit';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});
 async function snap(label){await p.waitForTimeout(200);const s=await read();await p.screenshot({path:out+'/'+width+'-'+label+'.png'});shots.push({label,...s});return s;}
 async function walk(tx,tz){
  const route=await p.evaluate(([tx,tz])=>{
   const g=window.__pixelIsekai.game,b=g.player,w=g.world,step=8,N=8192,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx((tx+.5)*16,(tz+.5)*16),open=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<open.length&&i<100000&&!prev.has(end);i++)for(const k of [open[i]+1,open[i]-1,open[i]+N,open[i]-N])if(!prev.has(k)&&!w.circleBlocked(...xy(k),6)){prev.set(k,open[i]);open.push(k);}
   if(!prev.has(end))throw Error('no original legal route '+tx+','+tz);
   const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];
   for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));
   return {corners,steps:ids.length-1};
  },[tx,tz]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);let samples=0;
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{
   for(const [x,y] of route.corners){let ok=false;for(let i=0;i<900;i++){
    const s=await read();assert.equal(s.mode,'play');assert.equal(s.area,'world');
    const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);samples++;if(d<2.8){ok=true;break;}
    const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);
   }assert.ok(ok,'stuck at '+x+','+y);}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}
  trace.push({tx,tz,samples,steps:route.steps,end:await read()});
 }

 const restock=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(93,70));
 await snap('ruins-east-approach');await walk(82,70);await snap('ruins-junction');await walk(80,67);await snap('ruins-court');await restock();await walk(67,69);await snap('ruins-inscription');await walk(74,66);await snap('ruins-return');
 // Stone guardian from the original map at an existing safe lane. Actual
 // attack is allowed to play out; touch moves into the real safe hole.
 for(const h of [11,23]){
  const start=await p.evaluate(h=>{
   const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,h);
   const m=g.monsters.find(m=>m.fieldBoss==='stone_guardian');if(!m)throw Error('original guardian absent');window.ruinGuardian=m;
   const d=[1,-1].find(d=>Array.from({length:33},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x,m.y+i*d,5)));
   if(!d)throw Error('no original safe lane');g.debugWarp((m.x-8)/16,(m.y+32*d-8)/16);return {dir:d,life:m.hp,hp:g.player.hp,center:[m.x,m.y]};
  },h);
  await p.waitForFunction(()=>window.ruinGuardian.castT>0,null,{timeout:7000});
  const f=await p.evaluate(()=>({cast:window.ruinGuardian.castT,hp:window.__pixelIsekai.game.player.hp}));assert.ok(f.cast>0);
  await snap(h+'-guardian-ring');
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  try {await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-start.dir*stick.height/2}]});
   await p.waitForFunction(()=>{const g=window.__pixelIsekai.game,m=window.ruinGuardian;return Math.hypot(g.player.x-m.x,g.player.y-m.y)<13},null,{timeout:4000});
  }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  await p.waitForFunction(()=>window.ruinGuardian.attackCd>.8&&!window.ruinGuardian.attackT,null,{timeout:7000});
  const healed=await snap(h+'-guardian-safe-hole');assert.equal(healed.hp,start.hp);trace.push({guardianHours:h,start,healed});
 }
 // New locked-door state, genuine approach and dialogue; then independently
 // controlled debug entry to prove the original real return location.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,22);g.debugWarp(318,162)});
 await walk(318,159);const door=await snap('arch-at-night');assert.match(door.prompt??'',/腐朽地牢/);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
 const lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(x=>x.text).join(''));assert.match(lines,/先帮晨星镇|委托/);
 await snap('locked-dialogue');
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');assert.equal((await read()).area,'world');
 await walk(318,162);await snap('locked-return');
 await p.evaluate(()=>window.__pixelIsekai.game.debugEnterDungeon());
 await p.waitForFunction(()=>window.__pixelIsekai.game.inDungeon);
 const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-stick.width/2,y}]});await p.waitForFunction(()=>window.__pixelIsekai.game.dungeonExitPrompt(),null,{timeout:4000});}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>!window.__pixelIsekai.game.inDungeon);
 const back=await snap('actual-arch-return');assert.equal(back.area,'world');assert.ok(Math.hypot(back.x-5096,back.y-2553.6)<4);
 await walk(323,160);await snap('anchor-approach');
 assert.deepEqual(errors,[]);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width ruin route, day/night true guardian safe hole, locked door and actual interior return; controlled starts and separate debug entrance recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledHeroHealth:true,controlledGuardianStartAndClock:true,controlledSeparateDungeonEntry:true},null,2)+'\n');await browser.close();await server.close();}
