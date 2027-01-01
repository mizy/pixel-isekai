import{spawn}from'node:child_process';import{chromium}from'playwright-core';import{pathToFileURL}from'node:url';import fs from'node:fs';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{submissions}from'../../../tools/workbench/submissions.mjs';
const r=path.resolve('art-source/chapter-one/A-cc0-cethiel-weapon-atoms'),idx=submissions(),items=idx.items.filter(x=>x.run.startsWith('candidate/A-cc0-cethiel-weapon-atoms/'));assert.equal(idx.errors.length,0);assert.equal(items.length,8);
const port=5273,server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;const report={factory:[],offline:[]},sha=b=>createHash('sha256').update(b).digest('hex');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:'+port))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 for(const a of items){
  const p=await browser.newPage({viewport:{width:844,height:480}}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',x=>{if(x.status()>=400)err.push(x.url())});
  await p.goto('http://127.0.0.1:'+port+'/weapon#'+a.run);await p.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,a.run,{timeout:20000});
  if(a.run.includes('/star_staff/')){const shot=sha(await p.locator('#big').evaluate(c=>c.toDataURL()));assert(!report.factory.some(x=>x.sha===shot));assert.equal(err.length,0);report.factory.push({run:a.run,editableStaticAtom:true,sha:shot});await p.close();console.log('studio',a.run);continue;}
  const dirs=await p.locator('#direction option').count();assert.equal(dirs,9);
  const start=await p.locator('#big').evaluate(c=>c.toDataURL());await p.locator('#seek').evaluate(e=>{e.value=400;e.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(200);const end=await p.locator('#big').evaluate(c=>c.toDataURL());assert.notEqual(start,end);assert.equal(err.length,0);report.factory.push({run:a.run,motion:true,eightDirections:true});await p.close();console.log('studio',a.run);
 }
 for(const width of [1000,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:860}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url()))net.push(q.url())});await p.goto(pathToFileURL(process.argv[2]).href);const cv=p.locator('#stage'),hash=async()=>sha(await cv.evaluate(c=>c.toDataURL())),seen=new Set();
  for(const fam of ['sword','staff']){
   await p.locator('#'+fam).click();await p.waitForFunction(f=>document.querySelector('#stage').dataset.combo===f+'/0/0',fam);
   for(const b of await p.locator('.mesh button').all()){let id=fam+'/'+await b.getAttribute('data-combo');await b.click();await p.waitForFunction(id=>document.querySelector('#stage').dataset.combo===id,id);seen.add(await hash())}
   await p.locator('.mesh button').first().click();await p.waitForFunction(f=>document.querySelector('#stage').dataset.combo===f+'/0/0',fam);await p.locator('#density').selectOption('1');await p.waitForFunction(()=>document.querySelector('#stage').dataset.density==='1');const one=await hash();await p.locator('#density').selectOption('4');await p.waitForFunction(()=>document.querySelector('#stage').dataset.density==='4');assert.notEqual(one,await hash());const before=await hash();await p.locator('#guide').check();await p.waitForTimeout(100);assert.notEqual(before,await hash());await p.locator('#guide').uncheck();await p.locator('.atom img').first().click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);await p.locator('#close').click();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);await p.screenshot({path:r+'/preview/offline-'+fam+'-'+width+'.png',fullPage:false});
  }
  assert.equal(seen.size,32);assert.equal(errors.length+net.length,0);report.offline.push({width,uniqueCombinations:seen.size,densities:[1,4],guide:true,zoom:true,errors,net});await c.close();
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(report,null,2)+'\n');console.log('PASS',report.factory.length,report.offline.length)
}finally{server.kill();if(browser)await browser.close()}
