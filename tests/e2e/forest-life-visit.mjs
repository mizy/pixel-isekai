// Mac production WebGPU acceptance. A controlled new save and clock start,
// actual touch walking through traveler, chest, watchpost and original day/night vendor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/forest-life-visit';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink,cloak:g.pages.has("cloak")}});
 async function snap(label){await p.waitForTimeout(200);const s=await read();await p.screenshot({path:out+'/'+width+'-'+label+'.png'});shots.push({label,...s});return s;}
 async function walk(tx,tz){
  const route=await p.evaluate(([tx,tz])=>{
   const g=window.__pixelIsekai.game,b=g.player,w=g.world,step=8,N=8192,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx((tx+.5)*16,(tz+.5)*16),open=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<open.length&&i<100000&&!prev.has(end);i++)for(const k of [open[i]+1,open[i]-1,open[i]+N,open[i]-N])if(!prev.has(k)&&!w.circleBlocked(...xy(k),6)&&!g.pages.blocked(...xy(k),6)){prev.set(k,open[i]);open.push(k);}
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
   }if(!ok){const current=await read();await p.screenshot({path:out+'/'+width+'-stuck.png'});throw Error(JSON.stringify({stuck:[x,y],current,route}));}}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}
  trace.push({tx,tz,samples,steps:route.steps,end:await read()});
 }

 const restock=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 async function dialogue(){
   await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
   for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');
 }
 // Three controlled start points; all local path traversal and interactions
 // are genuine touch. No new monsters or debug rewards.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(258,163));const initial=await snap('traveler-trail-start');
 await walk(258,168);const traveler=await snap('traveler');assert.match(traveler.prompt??'',/迷路旅人/);
 await dialogue();const told=await snap('traveler-told');assert.equal(told.coin,initial.coin+4);
 await dialogue();assert.equal((await read()).coin,told.coin);
 await walk(258,163);await walk(258,162);await snap('trail-road-return');
 await restock();await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(289,180));await walk(292,185);
 const chest=await snap('hunter-chest-closed');assert.match(chest.prompt??'',/藤蔓宝箱·林间/);
 await dialogue();const opened=await snap('hunter-chest-open');assert.equal(opened.coin,chest.coin+6);assert.equal(opened.ink,chest.ink+3);
 await dialogue();assert.equal((await read()).ink,opened.ink);
 await restock();await walk(284,167);const stele=await snap('forest-stele');assert.match(stele.prompt??'',/断碑·林道/);
 await dialogue();const marked=await snap('forest-stele-read');assert.equal(marked.ink,opened.ink+2);
 await restock();await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugWarp(272,190);g.debugSetDayHour(1,12)});
 await walk(283,193);const hut=await snap('watchpost-front');assert.ok(!hut.prompt?.includes('进入'));
 await walk(285,192);await walk(283,189);await snap('watchpost-rear');await walk(272,192);await snap('watchpost-return');
 await restock();await walk(272,197);await snap('ranger-original');await walk(276,200);
 await p.evaluate(()=>window.__pixelIsekai.game.debugSetDayHour(1,12));const day=await snap('vendor-day');assert.ok(!day.prompt?.includes('夜商'));
 await p.evaluate(()=>window.__pixelIsekai.game.debugSetDayHour(1,23));const night=await snap('vendor-night');assert.match(night.prompt??'',/夜商/);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.pages.has('cloak'));
 const bought=await snap('vendor-cloak');assert.equal(bought.ink,night.ink-4);assert.ok(bought.cloak);
 for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');
 await dialogue();const twice=await snap('vendor-repeat');assert.equal(twice.ink,bought.ink);assert.ok(twice.cloak);
 await restock();await walk(274,198);await snap('camp-guard-lane');await walk(272,192);await snap('camp-return');
 assert.deepEqual(errors,[]);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width traveler/return, chest and stele, watchpost, original day/night vendor buy/no repeat and camp routes; controlled start/health recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledHeroHealth:true,controlledRelocations:3},null,2)+'\n');await browser.close();await server.close();}
