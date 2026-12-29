// Actual world route checks for two tiny shoreline art fixtures. Two controlled regional starting points, all subsequent navigation uses true touch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {createHash} from 'node:crypto';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/shore-fixture-visit';fs.mkdirSync(out,{recursive:true});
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

 // Original north lane starting point, no new route or collision.
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp(235,69));
 const initial=await snap('original-north-lane');
 await walk(235,68);await snap('verge-approach');
 const state=await p.evaluate(()=>{const {world:w}=window.__pixelIsekai.game;
  return [[236,67],[236,68],[121,70],[121,69],[125,71],[125,72]].map(([x,z])=>({x,z,kind:w.tileKindAt(x,z),blocked:w.circleBlocked(x*16+8,z*16+8,6)}));});
 assert.deepEqual(state.map(q=>[q.kind,q.blocked]),[['grass',false],['dirt',false],['bridge',false],['water',true],['bridge',false],['water',true]]);
 const phases=[];
 if(process.env.SHORE_MOTION==='1'){
  await p.waitForTimeout(650);
  const at=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot(),sx=innerWidth/s.viewport.width,sy=innerHeight/s.viewport.height;
   const x=236*16+8,y=67*16+8;return {clip:{x:Math.round((x-6-s.camera.x)*sx),y:Math.round((y-6-s.camera.y)*sy),width:Math.round(14*sx),height:Math.round(10*sy)},camera:s.camera};});
  assert.ok(at.clip.x>=0&&at.clip.y>=0&&at.clip.x+at.clip.width<=width&&at.clip.y+at.clip.height<=height);
  for(let i=0;i<8;i++){
   const cam=await p.evaluate(()=>window.__pixelIsekai.game.sceneSnapshot().camera);
   assert.ok(Math.hypot(cam.x-at.camera.x,cam.y-at.camera.y)<.01,'camera moved');
   const file=width+'-rope-tip-'+i+'.png',bytes=await p.screenshot({path:out+'/'+file,clip:at.clip});
   phases.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});
   await p.waitForTimeout(240);
  }
  assert.ok(new Set(phases.map(q=>q.sha256)).size>=2,'rope tip did not move');
 }
 await walk(236,67);await snap('actual-over-verge-peg');await walk(236,69);await snap('north-turn-lane');
 await walk(235,74);const lake=await snap('east-bypass');
 assert.deepEqual([lake.coin,lake.ink,lake.stage,lake.herb],[initial.coin,initial.ink,initial.stage,initial.herb]);
 assert.ok(!lake.prompt?.includes('进入'));
 // Second, clearly recorded controlled regional start in the original creek.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp);g.debugWarp(112,71);});
 const creek=await snap('original-creek-west');
 await walk(120,70);await snap('west-bridge-edge');await walk(122,71);await snap('west-deck');
 await walk(125,71);await snap('east-deck');await walk(128,71);await snap('east-shore');
 await walk(125,70);await snap('east-rail-reverse');await walk(121,71);await snap('west-rail-reverse');
 await walk(112,71);const back=await snap('creek-return');
 assert.deepEqual([back.coin,back.ink,back.stage,back.herb],[creek.coin,creek.ink,creek.stage,creek.herb]);
 assert.equal(back.area,'world');assert.deepEqual(errors,[]);
 results.push({width,height,state,phases,trace,shots});await p.close();
}
 console.log('PASS real shore routes: existing grass verge + north lane and existing five-tile creek bridge in both directions');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledRegionalRelocations:2,actualTouch:true},null,2)+'\n');await browser.close();await server.close();}
