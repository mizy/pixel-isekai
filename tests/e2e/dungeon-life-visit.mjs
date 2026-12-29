// Controlled existing entry only, real production touch inside dungeon and
// original exit. No spawn alterations, collision changes or fake combat.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/dungeon-life-mac';
fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{
 for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugEnterDungeon()});
 const assets=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {renderer:document.body.dataset.renderer,loaded:Object.keys(g.assets.env.props).filter(k=>k.startsWith('dungeon-life-')&&g.assets.env.props[k][0].img.naturalWidth>0).length,lamps:g.dungeon.data.lamps.length,rooms:g.dungeon.data.rooms,canvas:[g.dungeon.data.staticCanvas.width,g.dungeon.data.staticCanvas.height],exit:g.dungeon.data.exit,spawn:g.dungeon.data.spawn}});
 assert.equal(assets.loaded,9);assert.equal(assets.renderer,'webgpu');assert.equal(assets.lamps,12);assert.deepEqual(assets.canvas,[512,320]);
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,inDungeon:g.inDungeon,exit:g.dungeonExitPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink}});
 const restore=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 async function snap(label){await p.waitForTimeout(150);const s=await read();await p.screenshot({path:out+'/'+width+'-'+label+'.png'});shots.push({label,...s});return s;}
 async function walk(tx,tz){
  const route=await p.evaluate(([tx,tz])=>{
   const g=window.__pixelIsekai.game,b=g.player,w=g.dungeon.data,step=8,N=80,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx((tx+.5)*16,(tz+.5)*16),queue=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<queue.length&&!prev.has(end);i++)for(const k of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N]){const [x,y]=xy(k);if(!prev.has(k)&&x>=8&&y>=8&&x<512&&y<320&&!w.circleBlocked(x,y,6)){prev.set(k,queue[i]);queue.push(k);}}
   if(!prev.has(end))throw Error('no original legal dungeon route '+tx+','+tz);
   const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];
   for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));
   return {corners,steps:ids.length-1};
  },[tx,tz]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{
   for(const [x,y] of route.corners){let ok=false;for(let i=0;i<900;i++){
    const a=await read();assert.equal(a.mode,'play');assert.ok(a.inDungeon);
    const dx=x-a.x,dy=y-a.y,d=Math.hypot(dx,dy);if(d<2.8){ok=true;break;}
    const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);
   }if(!ok){await p.screenshot({path:out+'/'+width+'-stuck.png'});throw Error(JSON.stringify({stuck:[x,y],current:await read(),route}));}}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(100);}
  trace.push({tx,tz,end:await read(),steps:route.steps});
 }
 await snap('entry-stairs');await walk(4,10);const exit=await snap('actual-exit-indicator');assert.ok(exit.exit);
 await walk(6,10);await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(20,g.player.maxMp)});
 const low=await snap('hall-low-health');assert.ok(low.hp<=20&&low.hp>0);await restore();
 await walk(11,10);await snap('first-corridor');await restore();await walk(14,10);await snap('prison-front');
 await restore();await walk(15,5);await snap('prison-bars-north');await restore();await walk(19,15);await snap('prison-turn-south');
 await restore();await walk(21,10);await snap('prison-corridor');
 await restore();await walk(23,10);await snap('throne-threshold');
 await restore();await walk(21,10);await snap('threshold-retreat');
 await restore();await walk(14,10);await restore();await walk(6,10);await walk(4,10);assert.ok((await read()).exit);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>!window.__pixelIsekai.game.inDungeon);
 const back=await snap('actual-return');assert.equal(back.area,'world');
 assert.deepEqual(errors,[]);results.push({width,height,assets,trace,shots});await p.close();
 }
 console.log('PASS actual two-width dungeon entrance/low-health/old bars and corners/throne threshold and actual exit; controlled entry and health recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledEntranceAndHealth:true},null,2)+'\n');await browser.close();await server.close();}
