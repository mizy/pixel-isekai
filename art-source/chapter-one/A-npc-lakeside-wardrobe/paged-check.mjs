import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const main=process.argv[2],aug=process.argv[3],snap=process.argv[4],root=path.resolve('art-source/chapter-one/A-npc-lakeside-wardrobe'),port=5333,quick=process.argv.includes('--quick');
const sha=x=>createHash('sha256').update(x).digest('hex'),inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts','src/animation/frames/directions.ts'];
const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
for(const n of ['town-kit.json','town-kit.webp','cast.json','male-base.json','female-base.json','parts/common.json','parts/common.webp','motions/male.json','motions/female.json'])assert.equal(sha(fs.readFileSync(main+'/public/assets/actors/'+n)),sha(fs.readFileSync(snap+'/'+n)),n+' source changed; refresh snapshot');
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']}); let browser;
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','walk'],actors=['geln','balo','pip','ranger','forest_hunter','farmer','tom','south_keeper','portal_bookbinder','creek_bridgekeeper','river_netmender','lake_watcher','luna'],result={scope:'actual read-only main character factory, isolated kit and cast augmentation only, no main edits/formal registration',painter,checks:[],screens:[],errors:[]},frames={};
try {
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.stderr.on('data',x=>console.log(String(x).slice(0,200)));server.on('exit',x=>reject(Error('server exited '+x)));setTimeout(()=>reject(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const baseOrigin='http://127.0.0.1:'+port;
 for(const actor of actors){
  for(const variant of ['after']){
   const page=await browser.newPage({viewport:{width:1300,height:920}}); const errs=[],intercepts=[];
   page.on('pageerror',e=>{errs.push(e.message);console.log('pageerror',e.message)});page.on('response',r=>{if(r.status()>=400)errs.push(r.status()+' '+r.url())});
   if(variant==='after')for(const [req,file,type] of [['town-kit.json','town-kit.json','application/json'],['parts/dot-lakeside.webp','dot-lakeside.webp','image/webp'],['parts/dot-npc-occupational.webp','dot-npc-occupational.webp','image/webp'],['parts/dot-npc-outdoor.webp','dot-npc-outdoor.webp','image/webp'],['parts/dot-npc-service.webp','dot-npc-service.webp','image/webp'],['cast.json','cast.json','application/json']]){
    await page.route('**/assets/actors/'+req,async route=>{intercepts.push(req);await route.fulfill({status:200,contentType:type,body:fs.readFileSync(aug+'/'+file)})});
   }
   await page.goto(baseOrigin+'/actor#actor-'+actor);
   await page.waitForFunction((actor)=>document.querySelector('#big')?.dataset.ready==='actor-'+actor,actor,{timeout:30000});
   if(variant==='after')for(const n of ['town-kit.json','cast.json'])assert(intercepts.includes(n),n+' missing');if(variant==='after')assert(intercepts.some(n=>n.startsWith('parts/dot-')),actor+' missing real page');
   // Use the actual read-only UI controls and real canvas, independent from custom preview.
   const pause=page.locator('#pause');if(await pause.count())await pause.click();
   const seek=async t=>{await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},t);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));};
   const opts=await page.locator('#clip option').evaluateAll(o=>o.map(e=>e.value));console.log(actor,variant,'clips',opts);
   const selected=await page.locator('#wardrobeSet').inputValue();console.log('selected',selected);assert.equal(selected,actor);
   const key=actor+'-'+variant;frames[key]={};
   for(const act of actions.filter(a=>opts.includes(a))){
    await page.locator('#clip').selectOption(act);frames[key][act]={};
    for(const d of dirs){
     await page.locator('#direction').selectOption(d);let seq=[];
     for(const t of [430]){
      await seek(t);
      const data=await page.locator('#big').evaluate(c=>c.toDataURL('image/png'));seq.push(data);
     }
     assert(seq.length===1);
     frames[key][act][d]=seq;result.checks.push({key,act,d,frames:seq.length,unique:new Set(seq.map(sha)).size});
    }
   }
   await page.locator('#clip').selectOption('idle');await page.locator('#direction').selectOption('se');await seek(430);await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:root+'/preview/paged-'+key+'.png'});
   result.screens.push({key,intercepts,errors:errs});
   if(errs.length)console.log('errors',errs);
   assert.equal(errs.length,0);
   await page.close();
  }
 }

 fs.writeFileSync(root+'/.paged-frames.json',JSON.stringify(frames));
 fs.writeFileSync(root+'/preview/paged-fit-report.json',JSON.stringify(result,null,2)+'\n');console.log('native fit',result.checks.length)
}finally{if(browser)await browser.close();server.kill()}
