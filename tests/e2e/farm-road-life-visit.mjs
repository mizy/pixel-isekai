// Mac production WebGPU acceptance. A controlled new save and clock start,
// actual touch walking through the farm path and north loop; not combat victory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/farm-road-life-visit';fs.mkdirSync(out,{recursive:true});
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
 // Original first three east-farm slime spawns. Walk along the existing farm
 // lanes, never spawn/teleport monsters. Refill hero only before each segment
 // in this controlled visibility test to avoid incidental combat/death.
 const initial=await snap('new-save');
 for(const [tx,tz,homeX,homeZ] of [[200,160,200,156],[212,174,212,170],[206,189,206,184]]){
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
  await walk(tx,tz);
  const target=await p.evaluate(([x,z])=>{const g=window.__pixelIsekai.game;const m=g.activeMonsters().find(m=>m.kind==='slime'&&!m.dead&&Math.hypot(m.homeX-(x+.5)*16,m.homeY-(z+.5)*16)<2);
   if(!m)return null;return {x:m.x,y:m.y,homeX:m.homeX,homeY:m.homeY,dist:Math.hypot(m.x-g.player.x,m.y-g.player.y)};
  },[homeX,homeZ]);assert.ok(target&&target.dist<200,'original slime must be near real view '+homeX+','+homeZ);
  await snap('original-slime-'+homeX+'-'+homeZ);trace.push({target});
 }
 // Controlled relocation to the original northern farm forecourt, then real
 // touch traversal across both closed cottages and back to the farm entry.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp);g.debugWarp(220,145)});
 await walk(209,144);await snap('thatch-cottage');await walk(231,144);await snap('sage-cottage');await walk(221,148);await snap('farm-entry');
 // Separate controlled start at the original north fork; actual loop travel
 // and actual stele inspection. Neither creates a new POI or third outlet.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(159,124));
 await walk(163,124);await snap('north-fork');await walk(166,123);const gate=await snap('north-stele');
 assert.match(gate.prompt??'',/断碑·北山道/);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(260);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const inspected=await snap('stele-inspected');assert.equal(inspected.ink,gate.ink+2);assert.equal(inspected.stage,initial.stage);
 await walk(168,122);await walk(168,118);await walk(165,118);await walk(165,115);await walk(159,115);await snap('north-return');
 assert.equal(errors.length,0);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width farm approach, three original slime targets, closed porch route and original north stele/loop; controlled new start, health and relocations recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledHeroHealth:true,controlledFarmAndNorthRelocations:2},null,2)+'\n');await browser.close();await server.close();}
