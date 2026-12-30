import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const repo=process.cwd();
const require=createRequire(repo+'/package.json');
const {chromium}=require('playwright-core');
const {preview}=await import(pathToFileURL(require.resolve('vite')).href);
const {tapPanel}=await import(pathToFileURL(repo+'/scripts/verify/panelPoint.mjs').href);
const [oldRoot,newRoot,output]=process.argv.slice(2);
if(!oldRoot||!newRoot||!output)throw Error('usage: node tests/e2e/dot-startup-paired.mjs baseline-build candidate-build output.json');
const old=await preview({root:oldRoot,base:'/pixel-isekai/',preview:{host:'127.0.0.1',port:0,open:false}});
const neu=await preview({root:newRoot,base:'/pixel-isekai/',preview:{host:'127.0.0.1',port:0,open:false}});
const rows=[];
const profile=process.env.DOT_STARTUP_NETWORK??'local',repeats=Number(process.env.DOT_STARTUP_REPEATS??3);assert.ok(['local','10mbps-80ms'].includes(profile)&&Number.isInteger(repeats)&&repeats>=1&&repeats<=6);
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(let repeat=0;repeat<repeats;repeat++)for(const [label,server] of (repeat%2?[['candidate',neu],['baseline',old]]:[['baseline',old],['candidate',neu]])){
  const url=new URL('/pixel-isekai/',server.resolvedUrls.local[0]).href;
  const context=await browser.newContext({viewport:{width:568,height:320},hasTouch:true,isMobile:true});
  const page=await context.newPage();
  let net;if(profile==='10mbps-80ms'){net=await context.newCDPSession(page);await net.send('Network.enable');await net.send('Network.emulateNetworkConditions',{offline:false,latency:80,downloadThroughput:1250000,uploadThroughput:625000,connectionType:'cellular4g'});}
  await page.addInitScript(()=>{performance.setResourceTimingBufferSize(5000);window.__dotWorkerControlledMs=null;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(navigator.serviceWorker.controller&&window.__dotWorkerControlledMs===null)window.__dotWorkerControlledMs=performance.now();});if(navigator.serviceWorker.controller)window.__dotWorkerControlledMs=performance.now();});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  const now=()=>performance.now();
  const stats=()=>page.evaluate(()=>{
    const resources=performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,transfer:e.transferSize,encoded:e.encodedBodySize,decoded:e.decodedBodySize,initiator:e.initiatorType,duration:e.duration,workerStart:e.workerStart}));
    const sum=(a,k)=>a.reduce((s,r)=>s+r[k],0);
    const scripts=resources.filter(r=>r.path.endsWith('.js'));
    const monsters=scripts.find(r=>/\/monsters-[^/]+\.js$/.test(r.path));
    return{count:resources.length,transfer:sum(resources,'transfer'),encoded:sum(resources,'encoded'),decoded:sum(resources,'decoded'),scriptsDecoded:sum(scripts,'decoded'),scriptsTransfer:sum(scripts,'transfer'),monsters,nav:performance.getEntriesByType('navigation')[0]?.toJSON(),renderer:document.body.dataset.renderer,serviceWorker:!!navigator.serviceWorker.controller};
  });
  const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:45000});assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.mode),'title')};
  const mode=async m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:15000});
  const tap=async(x,y)=>tapPanel(page,await page.locator('#game-canvas-webgpu').boundingBox(),x,y);
  const move=async()=>{
   const read=()=>page.evaluate(()=>{const p=window.__pixelIsekai.game.player;return[p.x,p.y]});
   const before=await read(),stick=await page.locator('#joystick').boundingBox();assert.ok(stick);
   const cdp=await context.newCDPSession(page),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   const t=now();
   try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+stick.width*.36,y}]});
    await page.waitForFunction(p=>{const h=window.__pixelIsekai.game.player;return Math.hypot(h.x-p[0],h.y-p[1])>1},before,{timeout:3000});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
   return {latencyMs:Math.round(now()-t),before,after:await read()};
  };
  const t=now();await page.goto(url,{waitUntil:'domcontentloaded'});await ready();
  const coldMs=Math.round(now()-t),cold=await stats();assert.equal(cold.nav?.workerStart??0,0,'fresh navigation was already service-worker mediated');
  const inputStart=now();await tap(240,126);await mode('slots');await tap(348,74);await mode('prologue');await page.waitForTimeout(3300);await tap(427,18);await page.waitForTimeout(400);await tap(240,160);await mode('play');
  const coldMove=await move();const coldControllableMs=Math.round(now()-inputStart);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:120000});
  const cacheNames=await page.evaluate(()=>caches.keys());
  const workerControlMs=await page.evaluate(()=>window.__dotWorkerControlledMs);assert.ok(workerControlMs!==null);
  if(net){await net.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});await net.detach();}
  const ts=now();await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await ready();const warmMs=Math.round(now()-ts),warm=await stats();assert.ok(warm.serviceWorker);
  const tt=now();await page.keyboard.press('Enter');await mode('play');const warmMove=await move();const warmControllableMs=Math.round(now()-tt);
  assert.deepEqual(errors,[]);
  const result={label,repeat,width:568,profile,coldMs,coldControllableMs,workerControlMs,cold,coldMove,warmOfflineMs:warmMs,warmControllableMs,warm,warmMove,cacheNames,errors};
  rows.push(result);console.log(label,repeat,'cold',coldMs,'warm',warmMs,'moves',coldMove.latencyMs,warmMove.latencyMs,'monsters',cold.monsters);
  writeFileSync(output,JSON.stringify(rows,null,2)+'\n');
  await context.close();
 }
}finally{await browser.close();await old.close();await neu.close();}
