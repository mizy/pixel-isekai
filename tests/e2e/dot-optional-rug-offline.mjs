// Controlled real browser service-worker release update test. No production
// worker or app changes; HTTP fault is served at the local preview server.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const repo=process.cwd(),req=createRequire(repo+'/package.json'),{chromium}=req('playwright-core');
const {preview}=await import(req.resolve('vite'));
const {tapPanel}=await import(repo+'/scripts/verify/panelPoint.mjs');
if(!process.argv[2]||!process.argv[3])throw Error('usage: node tests/e2e/dot-optional-rug-offline.mjs <path-prefixed-build-root> <evidence-directory>');
const root=resolve(process.argv[2]),out=resolve(process.argv[3]);mkdirSync(out,{recursive:true});
const base='/pixel-isekai/',shell=readFileSync(join(root,'dist/index.html'),'utf8'),worker=readFileSync(join(root,'dist/sw.js'),'utf8');
const rug='assets/ai/interiors/morningstar-guild/guild_rug_map_v1.webp';
assert.ok(shell.includes(base+'assets/'));assert.ok(worker.includes(rug),'actual optional rug listed by worker');
let release='one',fault=false,firstDelay=true;
const serverProof=[],errors=[],stages=[];
const versions={name:'dot-optional-rug-fault',configurePreviewServer(host){host.middlewares.use((request,res,next)=>{
 const path=request.url.split('?')[0];
 if(path===base+rug){
  const item={release,fault,delay:firstDelay?2000:0,time:Date.now(),path};serverProof.push(item);
  if(release==='two'&&fault){res.setHeader('Cache-Control','no-store');res.statusCode=404;res.end('intentional missing decorative rug only');return;}
  if(firstDelay){setTimeout(()=>next(),2000);return;}
 }
 if(![base,base+'index.html',base+'sw.js'].includes(path))return next();
 res.setHeader('Cache-Control','no-store');
 if(path.endsWith('sw.js')){res.setHeader('Content-Type','application/javascript');res.end(worker.replace(/const BUILD_VERSION = "[^"]+";/,'const BUILD_VERSION = "'+release+'";'));}
 else{res.setHeader('Content-Type','text/html');res.end(shell.replace('<head>','<head><meta name="release" content="'+release+'">'));}
});}};
const server=await preview({root,base,plugins:[versions],preview:{host:'127.0.0.1',port:0,open:false}});
let browser;
try{
 browser=await chromium.launch({channel:'chrome'});
 const context=await browser.newContext({viewport:{width:568,height:320},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push({type:'page',message:e.message}));page.on('console',e=>{if(e.type()==='error')errors.push({type:'console',message:e.text(),url:e.location().url})});
 await page.addInitScript(()=>{window.__dotWorkerControlledMs=null;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(navigator.serviceWorker.controller&&window.__dotWorkerControlledMs===null)window.__dotWorkerControlledMs=performance.now();});if(navigator.serviceWorker.controller)window.__dotWorkerControlledMs=performance.now();});
 const url=new URL(base,server.resolvedUrls.local[0]).href;
 const rugURL=new URL(rug,url).href;
 context.on('response',r=>{
  if(r.status()>=400&&!(fault&&r.url()===rugURL&&r.status()===404))
   errors.push({type:'http',url:r.url(),status:r.status()});
 });
 context.on('requestfailed',r=>errors.push({type:'network',url:r.url(),message:r.failure()?.errorText}));
 const start=performance.now();await page.goto(url,{waitUntil:'domcontentloaded'});
 const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:60000});assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.mode),'title');};
 const mode=async m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:15000});
 const tap=async(x,y)=>tapPanel(page,await page.locator('#game-canvas-webgpu').boundingBox(),x,y);
 const move=async()=>{const read=()=>page.evaluate(()=>{const q=window.__pixelIsekai.game.player;return[q.x,q.y]});const before=await read(),stick=await page.locator('#joystick').boundingBox();assert.ok(stick);
  const cdp=await context.newCDPSession(page),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+stick.width*.36,y}]});await page.waitForFunction(p=>{const h=window.__pixelIsekai.game.player;return Math.hypot(h.x-p[0],h.y-p[1])>1},before,{timeout:3000});}
  finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  return{before,after:await read()};};
 const marker=()=>page.locator('meta[name=release]').getAttribute('content');
 // Use the actual pause menu's save-and-return action before comparisons.
 // Reloading an active game legitimately triggers a final autosave, so comparing
 // an earlier live snapshot to the newly saved slot is not a valid parity test.
 const saveReturn=async()=>{
  await page.keyboard.press('Escape');await mode('pause');await tap(240,186);
  await page.waitForFunction(()=>window.__pixelIsekai.game.pauseConfirm!==null);
  await tap(240,166);await mode('title');
 };
 const state=()=>page.evaluate(async()=>({cacheKeys:await caches.keys(),controller:!!navigator.serviceWorker.controller,export:window.__pixelIsekai.game.debugExportText(0),mode:window.__pixelIsekai.game.mode,renderer:document.body.dataset.renderer}));
 await ready();assert.equal(await marker(),'one');const titleMs=Math.round(performance.now()-start);
 await tap(240,126);await mode('slots');await tap(348,74);await mode('prologue');await page.waitForTimeout(3300);await tap(427,18);await page.waitForTimeout(400);await tap(240,160);await mode('play');
 const firstMove=await move(),touchReadyMs=Math.round(performance.now()-start);
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:120000});
 const first=await state();const workerControlMs=await page.evaluate(()=>window.__dotWorkerControlledMs);assert.ok(workerControlMs!==null&&first.export?.length>50);
 assert.ok(first.cacheKeys.some(k=>k.endsWith(':shell-one')));stages.push({label:'initial delayed optional resource',titleMs,touchReadyMs,workerControlMs,firstMove,cacheKeys:first.cacheKeys,renderer:first.renderer});
 await saveReturn();
 firstDelay=false;release='two';fault=true;
 // Catch actual failed worker state, not a synthetic page-only intercept.
 const failed=await page.evaluate(async()=>{
  const r=await navigator.serviceWorker.ready;const controller=navigator.serviceWorker.controller;
  return new Promise((resolve,reject)=>{const states=[];const deadline=setTimeout(()=>reject(Error('failed update did not reach redundant')),120000);
   const observe=w=>{if(!w)return;const read=()=>{states.push(w.state);if(w.state==='redundant'){clearTimeout(deadline);resolve({states,oldControllerSame:navigator.serviceWorker.controller===controller})}};w.addEventListener('statechange',read);read();};
   r.addEventListener('updatefound',()=>observe(r.installing),{once:true});r.update().catch(e=>states.push(String(e)));});
 });
 assert.ok(failed.oldControllerSame&&serverProof.some(x=>x.release==='two'&&x.fault));
 const oldShell=await state();assert.ok(oldShell.cacheKeys.some(k=>k.endsWith(':shell-one'))&&!oldShell.cacheKeys.some(k=>k.endsWith(':shell-two')));
 const saved=oldShell.export;
 stages.push({label:'single rug HTTP404 during update',worker:failed,cacheKeys:oldShell.cacheKeys,serverFaultCount:serverProof.filter(x=>x.release==='two'&&x.fault).length});
 await context.setOffline(true);await page.reload();await ready();assert.equal(await marker(),'one');
 assert.equal((await state()).export,saved);await page.keyboard.press('Enter');await mode('play');const oldMove=await move();
 stages.push({label:'offline old release after failed update',marker:await marker(),saveParity:true,move:oldMove,cacheKeys:(await state()).cacheKeys});await page.screenshot({path:join(out,'old-after-failed-install-offline.png')});
 await saveReturn();
 const afterOld=await state();
 fault=false;await context.setOffline(false);
 await page.evaluate(async()=>{
  const sw=navigator.serviceWorker;
  const r=await sw.ready;
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>finish(Error('restored worker did not take control')),120000);
   function activated(){finish();}
   function finish(error){
    clearTimeout(timer);
    sw.removeEventListener('controllerchange',activated);
    if(error)reject(error);else resolve();
   }
   sw.addEventListener('controllerchange',activated,{once:true});
   r.update().catch(finish);
  });
 });
 await page.waitForFunction(async()=>{const k=await caches.keys();return k.some(x=>x.endsWith(':shell-two'))&&!k.some(x=>x.endsWith(':shell-one'));},null,{timeout:120000});
 stages.push({label:'resource restored and release two activates',cacheKeys:(await state()).cacheKeys,serverRestoredRequests:serverProof.filter(x=>x.release==='two'&&!x.fault).length});
 await context.setOffline(true);await page.reload();await ready();assert.equal(await marker(),'two');
 assert.equal((await state()).export,afterOld.export);await page.keyboard.press('Enter');await mode('play');const newMove=await move();
 const endKeys=(await state()).cacheKeys;assert.ok(endKeys.some(k=>k.endsWith(':shell-two'))&&!endKeys.some(k=>k.endsWith(':shell-one')||k.endsWith(':runtime-one')));
 stages.push({label:'offline new release after restore',marker:await marker(),saveParity:true,move:newMove,cacheKeys:endKeys});await page.screenshot({path:join(out,'new-after-restore-offline.png')});
 // An injected 404 may be logged as a failed resource; no unrelated errors.
 assert.deepEqual(errors.filter(e=>!(e.type==='console'&&e.url===rugURL&&e.message.includes('404'))),[]);
 console.log('OPTIONAL_RUG_INTERRUPTED_UPDATE_PASS',JSON.stringify(stages));
}finally{writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'local exact production build, controlled release labels and one optional HTTP fault, actual touch and save parity',stages,serverProof,errors},null,2)+'\n');await browser?.close();await server.close();}
