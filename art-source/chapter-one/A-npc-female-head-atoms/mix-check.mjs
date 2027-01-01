import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const [main,aug,snap]=process.argv.slice(2),root=path.resolve('art-source/chapter-one/A-npc-female-head-atoms'),port=5367;
const sha=x=>createHash('sha256').update(x).digest('hex'),inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts','src/animation/frames/directions.ts'];
const paint=Object.fromEntries(inputs.map(n=>[n,sha(fs.readFileSync(main+'/'+n))]));
const actors=['rosa','vera','aila','lake_watcher'],directions=['down','se','right','ne','up','nw','left','sw'],cast=JSON.parse(fs.readFileSync(aug+'/cast.json'));
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});
let browser,report={scope:'isolated actual character studio, 4 faces × 4 independently interchangeable hair styles, no formal recipe changes',paint,checks:[],errors:[]},frames={};
try{
 await new Promise((r,j)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))r()});server.stderr.on('data',x=>console.log(String(x).slice(0,200)));server.on('exit',x=>j(Error('server exited '+x)));setTimeout(()=>j(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 for(let shift=0;shift<4;shift++){
  const altered=structuredClone(cast);
  for(let i=0;i<4;i++)altered[actors[i]].slots.hair='dot-'+(actors[(i+shift)%4]==='lake_watcher'?'tiya':actors[(i+shift)%4])+'-hair';
  const page=await browser.newPage({viewport:{width:1300,height:920}}),errors=[],seen=new Set;
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  const intercept=async (req,type,b)=>page.route('**/assets/actors/'+req,async route=>{seen.add(req);await route.fulfill({status:200,contentType:type,body:b})});
  await intercept('catalog.json','application/json',fs.readFileSync(aug+'/catalog.json'));
  await intercept('cast.json','application/json',JSON.stringify(altered));
  for(const n of ['face-dot-female-npc-heads.webp','hair-dot-female-npc-heads.webp'])await intercept('parts/'+n,'image/webp',fs.readFileSync(aug+'/'+n));
  await page.goto('http://127.0.0.1:'+port+'/actor#actor-'+actors[0]);
  await page.waitForFunction(()=>document.querySelector('#big')?.dataset.ready==='actor-rosa',null,{timeout:30000});

  for(let i=0;i<4;i++){
   const who=actors[i],hair=actors[(i+shift)%4];
   if(i)await page.evaluate(a=>{location.hash='actor-'+a},who);
   await page.waitForFunction(a=>document.querySelector('#big')?.dataset.ready==='actor-'+a,who,{timeout:30000});
   const pause=page.locator('#pause');if(await pause.count())await pause.click();
   const key=who+'-face-'+hair+'-hair';frames[key]={};
   await page.locator('#clip').selectOption('walk');
   for(const d of directions){await page.locator('#direction').selectOption(d);let seq=[];
    for(const t of [100,580]){await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},t);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));seq.push(await page.locator('#big').evaluate(c=>c.toDataURL('image/png')))}
    assert.equal(new Set(seq.map(sha)).size,2,key+'/'+d);frames[key][d]=seq;report.checks.push({key,d,unique:2});
   }
   console.log(key,'PASS');
  }
  for(const n of ['catalog.json','cast.json','parts/face-dot-female-npc-heads.webp','parts/hair-dot-female-npc-heads.webp']) assert(seen.has(n),n);
  assert.equal(errors.length,0,JSON.stringify(errors));await page.close();
 }
 assert.equal(report.checks.length,128);assert.equal(Object.keys(frames).length,16);
 for(const n of inputs)assert.equal(sha(fs.readFileSync(main+'/'+n)),paint[n],n+' changed');
 fs.writeFileSync(aug+'/mix-frames.json',JSON.stringify(frames));fs.writeFileSync(root+'/preview/mix-report.json',JSON.stringify(report,null,2)+'\n');
}finally{if(browser)await browser.close();server.kill()}
