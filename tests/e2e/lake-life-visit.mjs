// Mac production WebGPU acceptance: controlled lake starting point, but actual touch traversal, dialogue and fishing minigame.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/lake-life-visit';fs.mkdirSync(out,{recursive:true});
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
 // The new save is relocated once to the original shore approach. All
 // subsequent navigation and fishing use real touch inputs.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(205,77));const initial=await snap('shore-start');
 for(const [tx,tz,label] of [[211,77,'old-closed-home'],[222,76,'north-closed-home'],[232,77,'south-closed-home']]){
   await walk(tx,tz);const q=await snap(label);assert.ok(!q.prompt?.includes('进入'),label+' must not have a fabricated door');
 }
 for(const [tx,tz,label] of [[227,73,'middle-lane'],[235,74,'east-bypass'],[235,69,'north-road'],[220,69,'north-street'],[216,72,'west-side'],[203,68,'landing'],[202,67,'fishing-point']]){
   await walk(tx,tz);await snap(label);
 }
 const at=await read();assert.match(at.prompt??'',/月影湖钓鱼点/);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='fishing');
 await snap('fish-waiting');
 await p.waitForFunction(()=>window.__pixelIsekai.game.fishingView()?.phase==='bite',null,{timeout:10000});
 await snap('fish-bite');await tapPanel(p,box,175,214);
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');
 const caught=await snap('fish-caught');
 assert.equal(caught.coin,initial.coin+2);assert.equal(caught.herb,initial.herb+1);assert.equal(caught.ink,initial.ink);assert.equal(caught.stage,initial.stage);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
 for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(250);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const repeated=await snap('fish-cooldown');assert.deepEqual([repeated.coin,repeated.ink,repeated.stage,repeated.herb],[caught.coin,caught.ink,caught.stage,caught.herb]);
 await walk(203,69);await walk(215,76);await snap('village-return');
 assert.deepEqual(errors,[]);results.push({width,height,trace,shots});await p.close();
}
 console.log('PASS actual two-width three closed homes, middle lane, east/north/west routes and genuine fishing bite/catch/cooldown; controlled lake arrival recorded');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledLakeRelocation:1},null,2)+'\n');await browser.close();await server.close();}
