// Mac production WebGPU acceptance. A controlled new save and clock start,
// actual touch walking and original camp/fishing/bridge routes; not combat victory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/river-life-visit';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink,herb:g.items.herb}});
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

 // Original Moon River lodge approach; two controlled relocations total.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(166,287));
 const initial=await snap('river-start'),box=await p.locator('#game-canvas-webgpu').boundingBox();
 const restock=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 async function dialogue(){
   await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
   for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
 }
 await walk(171,294);const home=await snap('closed-lodge');assert.ok(!home.prompt?.includes('进入'));
 await walk(174,294);await snap('lodge-east-apron');await walk(176,299);
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(15,10)});
 const camp=await snap('river-camp');assert.match(camp.prompt??'',/河畔野营地/);
 await dialogue();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const rested=await snap('camp-rested');
 assert.ok(rested.hp>camp.hp);assert.equal(rested.coin,camp.coin+2);assert.equal(rested.stage,initial.stage);
 await dialogue();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');assert.equal((await read()).coin,rested.coin);
 await restock();await walk(159,311);await snap('bridge-north');await walk(159,322);await snap('bridge-south');
 await walk(159,310);await snap('bridge-return');await restock();await walk(146,311);
 const fish=await snap('river-fishing');assert.match(fish.prompt??'',/月影河钓鱼点/);
 await dialogue();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='fishing');
 await snap('fish-waiting');await p.waitForFunction(()=>window.__pixelIsekai.game.fishingView()?.phase==='bite',null,{timeout:10000});
 await snap('fish-bite');await tapPanel(p,box,175,214);await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const caught=await snap('fish-caught');
 assert.equal(caught.coin,fish.coin+2);assert.equal(caught.herb,fish.herb+1);assert.equal(caught.stage,initial.stage);
 await dialogue();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const repeated=await snap('fish-cooldown');
 assert.equal(repeated.coin,caught.coin);assert.equal(repeated.herb,caught.herb);
 // Independent controlled creek arrival then actual west camp, old dry
 // spur to the fishing spot, and the pre-existing bridge west/east.
 await restock();await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(104,72));
 await walk(96,81);const westCamp=await snap('creek-camp');assert.match(westCamp.prompt??'',/溪畔旧营地/);
 await dialogue();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');assert.equal((await read()).coin,westCamp.coin+2);
 await restock();await walk(104,79);await snap('creek-trail');await walk(114,81);
 const wf=await snap('creek-fishing');assert.match(wf.prompt??'',/溪边钓鱼点/);
 await walk(112,71);await snap('creek-bridge-west');await walk(128,71);await snap('creek-bridge-east');await walk(112,71);await snap('creek-return');
 assert.deepEqual(errors,[]);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width closed river lodge, actual camp recovery, river fishing bite/cooldown, two original bridge crossings, west camp/creek route; controlled starts and hero health recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledHeroHealth:true,controlledRiverAndCreekRelocations:2},null,2)+'\n');await browser.close();await server.close();}
