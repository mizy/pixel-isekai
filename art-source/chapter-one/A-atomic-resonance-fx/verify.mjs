import{spawn}from'node:child_process';import{chromium}from'playwright-core';import{pathToFileURL}from'node:url';import fs from'node:fs';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{submissions}from'../../../tools/workbench/submissions.mjs';
const r=path.resolve('art-source/chapter-one/A-atomic-resonance-fx'),idx=submissions(),items=idx.items.filter(x=>x.run.startsWith('candidate/A-atomic-resonance-fx/'));assert.equal(idx.errors.length,0);assert.equal(items.length,8);
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5267'},stdio:['ignore','pipe','pipe']}),result={factory:[],offline:[]};let browser;
const sha=x=>createHash('sha256').update(x).digest('hex');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:5267'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:1100,height:800}}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',r=>{if(r.status()>=400)err.push(r.url())});
 for(const a of items){await p.goto('http://127.0.0.1:5267/skill#'+a.run);await p.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,a.run);
  await p.locator('#clip').selectOption('atom');await p.locator('#pause').click();
  const seek=async n=>{await p.locator('#seek').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return sha(await p.locator('#big').evaluate(c=>c.toDataURL()))};
  const x=await seek(0),y=await seek(400);assert.notEqual(x,y,a.run);await p.locator('#clip').selectOption('combination');const z=await seek(400);assert.notEqual(y,z,a.run);
  result.factory.push({run:a.run,animation:true,combination:true});console.log(a.run,'PASS');
 }
 assert.equal(err.length,0);await p.close();
 for(const width of [844,568]){const c=await browser.newContext({offline:true,viewport:{width,height:800}}),p=await c.newPage(),e=[],net=[];p.on('pageerror',x=>e.push(x.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});
 await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.querySelectorAll('canvas[data-loaded=true]').length===8);
 for(const card of await p.locator('.card').all()){
  const cv=card.locator('canvas'),seek=card.locator('.seek'),mid=Math.floor((await seek.getAttribute('max'))*.40);
  const sample=async(n)=>{await seek.evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},n);return sha(await cv.evaluate(c=>c.toDataURL()))};
  const x=await sample(0),y=await sample(mid);assert.notEqual(x,y);await card.locator('[data-mode=combination]').click();await p.waitForFunction(el=>el.dataset.mode==='combination',await cv.elementHandle());const z=await sample(mid);assert.notEqual(y,z);await card.locator('.thumb').click();await p.waitForFunction(()=>document.querySelector('#zoom img').complete&&document.querySelector('#zoom img').naturalWidth>20);await p.locator('#close').click();
 }
 const first=p.locator('.card').first();await first.locator('.play').click();await p.waitForTimeout(80);const f=await first.locator('canvas').getAttribute('data-frame');await p.waitForTimeout(140);assert.notEqual(f,await first.locator('canvas').getAttribute('data-frame'));await first.locator('.pause').click();await p.locator('#theme').click();assert.equal(await p.locator('.preview.light').count(),8);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(e.length+net.length,0);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.offline.push({width,items:8,combination:true,zoom:true,network:net,errors:e});await c.close();}
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(result,null,2)+'\n');console.log('PASS',result.factory.length,result.offline.length);
}finally{server.kill();if(browser)await browser.close()}
