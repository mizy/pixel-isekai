// Mac production WebGPU acceptance: controlled lake starting point, actual joystick discovery, dialogue, reload cancellation and fishing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/dot-lake-return';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height,night] of [[568,320,false],[844,390,false],[568,320,true]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(night=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,night?22:12);},night);
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink,herb:g.items.herb,found:g.poiFound.stele_lake_return??null}});
 async function snap(label){await p.waitForTimeout(200);const s=await read();await p.screenshot({path:out+'/'+width+'-'+(night?'night':'day')+'-'+label+'.png'});shots.push({label,...s});return s;}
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
 // Only one initial controlled relocation to the original landward shore.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(205,77));const initial=await snap('shore-start');assert.ok(!initial.found?.found);
 await walk(211,77);await walk(222,76);const near=await snap('village-porch');assert.ok(!near.found?.opened);
 await walk(228,77);const found=await snap('return-stone-found');assert.ok(found.found?.found&&!found.found.opened);assert.match(found.prompt??'',/归舟记号石/);
 const act=()=>p.locator('[data-act="interact"]').tap();
 async function readDialogue(){await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');return p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));}
 async function finish(){const box=await p.locator('#game-canvas-webgpu').boundingBox();for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}}
 await act();const preview=await readDialogue();assert.match(preview.join(''),/西北.*钓鱼点/);await snap('first-reading-abandon');
 // Interrupt before the settlement callback. Normal reload and Continue,
 // rather than invoking a private close or mutating state. No grant should leak.
 async function resume(){await p.reload();await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(850);await p.keyboard.press('Enter');await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');}
 await resume();const cancelled=await read();assert.equal(cancelled.ink,initial.ink);assert.ok(!cancelled.found?.opened);
 await walk(228,77);await act();const first=await readDialogue();assert.deepEqual(first,preview);await finish();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const paid=await snap('first-settlement');
 assert.equal(paid.ink,initial.ink+1);assert.equal(paid.coin,initial.coin);assert.equal(paid.stage,initial.stage);assert.ok(paid.found.opened);
 await walk(232,77);await walk(228,77);await act();const repeated=await readDialogue();assert.match(repeated.join(''),/不会再生出墨/);await finish();const after=await snap('revisit');assert.equal(after.ink,paid.ink);
 await resume();const restored=await snap('reload');assert.ok(restored.found.opened);assert.equal(restored.ink,paid.ink);await walk(228,77);await act();assert.deepEqual(await readDialogue(),repeated);await finish();assert.equal((await read()).ink,paid.ink);
 // Existing original landing and fishing still work and retain cooldown.
 await walk(216,72);await walk(203,68);await walk(202,67);const at=await read();assert.match(at.prompt??'',/月影湖钓鱼点/);
 await act();await readDialogue();await finish();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='fishing');await snap('fish-waiting');
 await p.waitForFunction(()=>window.__pixelIsekai.game.fishingView()?.phase==='bite',null,{timeout:10000});const box=await p.locator('#game-canvas-webgpu').boundingBox();await snap('fish-bite');await tapPanel(p,box,175,214);
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const caught=await snap('fish-caught');
 assert.equal(caught.coin,initial.coin+2);assert.equal(caught.herb,initial.herb+1);assert.equal(caught.ink,paid.ink);assert.equal(caught.stage,initial.stage);
 await act();await readDialogue();await finish();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const cooldown=await snap('fish-cooldown');assert.deepEqual([cooldown.coin,cooldown.ink,cooldown.stage,cooldown.herb],[caught.coin,caught.ink,caught.stage,caught.herb]);
 await walk(203,69);await walk(215,76);await snap('village-return');
 assert.deepEqual(errors,[]);results.push({width,height,night,trace,shots,preview,first,repeated});await p.close();
}
 console.log('LAKE_RETURN_ACTUAL_PASS actual two-width and 568 night original joystick discovery, reload abandon, first and revisit receipt, fishing cooldown');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledLakeRelocation:1},null,2)+'\n');await browser.close();await server.close();}
