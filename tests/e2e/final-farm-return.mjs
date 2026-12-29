// Final 124 closure: actual original rolled drying mat to town via the
// farm lanes and existing grass. No controlled relocation after the start.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const repo=fileURLToPath(new URL('../../',import.meta.url)),root=process.argv[2]??repo,out=process.argv[3]??repo+'/.verify/final-farm-return';fs.mkdirSync(out,{recursive:true});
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
  await p.locator('#joystick').waitFor({state:'visible',timeout:10000});const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);let samples=0;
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

 // Original rolled-grain-mat at (230,143), adjacent legal forecourt start.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;if(g.world.circleBlocked(230*16+8,144*16+8,6))throw Error('original farm mat viewpoint blocked');g.debugWarp(230,144);});
 await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:15000});
 const start=await snap('rolled-mat-start');
 const legalNear=([tx,tz])=>p.evaluate(([tx,tz])=>{const g=window.__pixelIsekai.game;for(const [dx,dz] of [[0,0],[0,1],[1,0],[-1,0],[0,-1],[0,2],[2,0],[-2,0],[0,-2]])if(!g.world.circleBlocked((tx+dx)*16+8,(tz+dz)*16+8,6))return [tx+dx,tz+dz];throw Error('no legal old route waypoint');},[tx,tz]);
 for(const [tx,tz,label] of [[221,148,'farm-entry'],[205,144,'west-lane'],[195,150,'grass-west'],[185,155,'town-edge'],[174,166,'east-market'],[160,163,'town-return']]){
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
  const [a,b]=await legalNear([tx,tz]);await walk(a,b);await snap(label);
 }
 const end=await read();assert.ok(Math.hypot(end.x-2568,end.y-2616)<65,'actual town return '+JSON.stringify(end));
 assert.equal(end.coin,start.coin);assert.equal(end.ink,start.ink);assert.equal(end.stage,start.stage);assert.deepEqual(errors,[]);results.push({width,height,trace,shots,start,end});await p.close();
}
console.log('PASS 124 both mobile sizes from original rolled mat through existing farm and grass to town, actual touch throughout');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledOnlyInitialLegalLocation:true,controlledHeroHealthBetweenLegs:true,actualTouchWalk:true},null,2)+'\n');await browser.close();await server.close();}
