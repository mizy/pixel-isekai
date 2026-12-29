// Actual existing native monster cluster on the game map, no spawning/fake
// encounter. Comparable fixed camera, recorded visible live roster, real RAF
// interval and main callback CPU, not independent GPU measurements.
import fs from 'node:fs';import assert from 'node:assert/strict';import {chromium} from 'playwright-core';import {preview} from 'vite';
const out=process.argv[2]??'.verify/dot-creatures-dense',expected=process.argv.includes('--rig');
const kinds=(process.argv.find(a=>a.startsWith('--kinds='))?.split('=')[1]??'shell_beetle,marsh_crab').split(',');
fs.mkdirSync(out,{recursive:true});const server=await preview({preview:{host:'127.0.0.1',port:0}});const browser=await chromium.launch({channel:'chrome'}),errors=[],results=[];
try{
 for(const night of [false,true])for(const kind of kinds){
  const p=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.addInitScript(()=>{const raf=window.requestAnimationFrame.bind(window),ids=new WeakMap();let serial=0;window.dotDenseCpu=[];window.requestAnimationFrame=fn=>{if(!ids.has(fn))ids.set(fn,++serial);const id=ids.get(fn);return raf(t=>{const a=performance.now();try{fn(t)}finally{if(window.dotDenseActive&&fn!==window.dotDenseTrace)window.dotDenseCpu.push({id,ms:performance.now()-a})}})}});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  const setup=await p.evaluate(({kind,night})=>{
   const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugSetDayHour(1,night?22:11);g.fadeIn=0;
   const live=g.monsters.filter(m=>!m.dead),target=live.find(m=>m.kind===kind);
   if(!target)throw Error('missing original enemy '+kind);
   const w=g.viewW||584,h=g.viewH||270,candidates=[];
   for(let dy=-128;dy<=128;dy+=32)for(let dx=-160;dx<=160;dx+=32){
    const x=target.x+dx,y=target.y+dy;if(g.world.circleBlocked(x,y,6)||Math.hypot(dx,dy)<12)continue;
    const nearby=live.filter(m=>Math.abs(m.x-x)<w/2-10&&Math.abs(m.y-y)<h/2-10);
    candidates.push({x,y,count:nearby.length,roster:nearby.map(m=>({kind:m.kind,x:m.x,y:m.y})),distance:Math.hypot(dx,dy)});
   }
   candidates.sort((a,b)=>b.count-a.count||a.distance-b.distance||a.x-b.x||a.y-b.y);const c=candidates[0];if(!c)throw Error('no native legal cluster');
   g.debugWarp((c.x-8)/16,(c.y-8)/16);g.camToPlayer(true);g.fadeIn=0;
   const skins=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.bristle_boar||x?.cave_bat);
   return{kind,night,anchor:[c.x,c.y],originalTarget:[target.x,target.y],initialRoster:c.roster,initialCount:c.count,w,h,rig:!!skins?.[kind],renderer:document.body.dataset.renderer};
  },{kind,night});
  assert.equal(setup.rig,expected);assert.equal(setup.renderer,'webgpu');assert.ok(setup.initialCount>=2,'not a native multi-enemy encounter');
  const trace=await p.evaluate(async()=>{
   const g=window.__pixelIsekai.game;window.dotDenseCpu=[];window.dotDenseActive=true;const samples=[];
   function live(){return g.monsters.filter(m=>!m.dead&&m.x>=g.viewX-6&&m.x<=g.viewX+g.viewW+6&&m.y>=g.viewY-6&&m.y<=g.viewY+g.viewH+6).map(m=>({kind:m.kind,x:m.x,y:m.y,cast:m.castT,attack:m.attackT}))}
   await new Promise(resolve=>{let j=0;function next(t){samples.push({t,visible:j%30===0?live():undefined,player:j%30===0?[g.player.x,g.player.y]:undefined,cam:j%30===0?[g.viewX,g.viewY]:undefined});if(++j<181)requestAnimationFrame(next);else resolve()}window.dotDenseTrace=next;requestAnimationFrame(next)});
   window.dotDenseActive=false;return{samples,cpu:window.dotDenseCpu,lastVisible:live()};
  });
  const dt=trace.samples.slice(1).map((s,i)=>s.t-trace.samples[i].t).sort((a,b)=>a-b);const groups={};for(const s of trace.cpu)(groups[s.id]??=[]).push(s.ms);const cpu=Object.values(groups).filter(x=>x.length>=120).sort((a,b)=>b.reduce((x,y)=>x+y,0)-a.reduce((x,y)=>x+y,0))[0];assert.ok(cpu?.length);cpu.sort((a,b)=>a-b);const q=(x,p)=>x[Math.ceil(x.length*p)-1];const file=kind+'-'+(night?'night':'day')+'.png';await p.screenshot({path:out+'/'+file});results.push({setup,file,trace,frameTiming:{samples:dt.length,rafP50:q(dt,.5),rafP95:q(dt,.95),missedOver25ms:dt.filter(v=>v>25).length,cpuP50:q(cpu,.5),cpuP95:q(cpu,.95)}});await p.close()
 }
 assert.deepEqual(errors,[]);console.log('PASS actual original-map dense native encounter and day/night');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({expected,results,errors,scope:'existing native spawn roster, controlled camera position; no duplicate spawn or artificial mob insertion; CPU/RAF not GPU'},null,2)+'\n');await browser.close();server.httpServer?.closeAllConnections();await server.close()}
