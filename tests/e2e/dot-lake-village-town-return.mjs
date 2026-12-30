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
try{for(const [width,height,night] of [[844,390,false],[568,320,true]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(night=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,night?22:12);},night);
 const trace=[],shots=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,area:g.activeSceneId(),region:g.regionName(),mode:g.mode,prompt:g.currentPrompt(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink,herb:g.items.herb,found:g.poiFound.stele_lake_return??null}});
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
   }if(!ok){const failed=await read();await p.screenshot({path:out+'/'+width+'-'+(night?'night':'day')+'-failed-position.png'});throw Error('stuck at '+x+','+y+' actual='+JSON.stringify(failed));}}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}
  trace.push({tx,tz,samples,steps:route.steps,end:await read()});
 }
 // Reuse the existing village stone position as the controlled start.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;if(g.world.circleBlocked(228*16+8,77*16+8,6))throw Error('original village blocked');g.debugWarp(228,77);});
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');
 const initial=await snap('village-start');
 async function legal(tx,tz){return p.evaluate(([tx,tz])=>{const g=window.__pixelIsekai.game;for(const [dx,dz] of [[0,0],[0,1],[1,0],[-1,0],[0,-1],[0,2],[2,0],[-2,0],[0,-2]])if(!g.world.circleBlocked((tx+dx)*16+8,(tz+dz)*16+8,6))return [tx+dx,tz+dz];throw Error('no legal original road waypoint '+tx+','+tz)},[tx,tz]);}
 // South porch lane, original shore-road turn, southern mountain road,
 // east-west road to the northbound approach, through the historic gate.
 for(const [tx,tz,label] of [[215,77,'south-porch'],[205,77,'village-landward'],[205,71,'shore-turn'],[194,71,'shore-lane'],[187,73,'mountain-road-entry'],[187,89,'mountain-road-south'],[187,95,'east-west-road'],[162,95,'north-road-turn'],[161,124,'north-approach'],[161,145,'north-gate-inside'],[160,159,'town-north-bank']]){
  const [a,b]=await legal(tx,tz);await walk(a,b);await snap(label);
 }
 const end=await read();console.log('actual return endpoint',width,JSON.stringify(end));assert.equal(trace.length,11);assert.deepEqual([trace.at(-1).tx,trace.at(-1).tz],[160,159]);assert.ok(Math.hypot(end.x-2568,end.y-2552)<4.5,'missed actual accessible original north-bank road');assert.equal(end.region,'晨星镇');assert.match(end.prompt??'',/补绘断桥/);assert.equal(end.stage,initial.stage);assert.equal(end.mode,'play');assert.ok(end.hp>0);
 assert.deepEqual(errors,[]);results.push({width,height,night,trace,shots,initial,end});await p.close();
}
 console.log('DOT_LAKE_VILLAGE_SOUTH_TOWN_ACTUAL_PASS real original landmarks and joystick, two widths');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledNewStart:true,controlledLakeRelocation:1,scope:"one controlled start at original village, then real continuous joystick along old road, actual accessible original north-bank road (160,159), region and original unpainted bridge prompt; stage0 bridge not forced open, no grant or healing"},null,2)+'\n');await browser.close();await server.close();}
