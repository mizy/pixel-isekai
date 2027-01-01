import {spawn}from'node:child_process';import{chromium}from'playwright-core';import{pathToFileURL}from'node:url';import fs from'node:fs';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{submissions}from'../../../tools/workbench/submissions.mjs';
const root=path.resolve('art-source/chapter-one/A-scene-ambient-atoms'),index=submissions(),items=index.items.filter(x=>x.run.startsWith('candidate/A-scene-ambient-atoms'));assert.equal(index.errors.length,0);assert.equal(items.length,6);
const m=JSON.parse(fs.readFileSync(root+'/review-manifest.json')),server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5265'},stdio:['ignore','pipe','pipe']}),result={factory:[],offline:[]},sha=b=>createHash('sha256').update(b).digest('hex');let browser;
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:5265'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:1120,height:800}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});p.setDefaultTimeout(20000);
 const seek=async n=>{await p.locator('#seek').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return sha(await p.locator('#big').evaluate(c=>c.toDataURL()))};
 for(const a of items){await p.goto('http://127.0.0.1:5265/scene#'+a.run);await p.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,a.run);await p.locator('#clip').selectOption('static');const x=await seek(0),y=await seek(500);assert.equal(x,y,a.run+' static should not move');await p.locator('#clip').selectOption('dynamic');const q=await seek(0),z=await seek(500);assert.notEqual(q,z,a.run+' dynamic changes');result.factory.push({run:a.run,staticSame:true,dynamicChanged:true});console.log(a.run,'pass');}
 await p.screenshot({path:root+'/preview/factory-static-dynamic.png'});assert.equal(errors.length,0);await p.close();
 const offline=process.argv[2];assert(fs.existsSync(offline));
 for(const width of [844,568]){const c=await browser.newContext({offline:true,viewport:{width,height:700}}),page=await c.newPage(),err=[],net=[];page.on('pageerror',e=>err.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});await page.goto(pathToFileURL(offline).href);await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('静态'));await page.locator('#play').click();
 const results=[];
 for(const [id,info]of Object.entries(m)){
  await page.locator('#item').selectOption(id);await page.waitForFunction(n=>document.querySelector('#seek').max===String(n-1),info.count);await page.waitForTimeout(80);
  await page.locator('#static').click();const first=sha(await page.locator('#view').screenshot());await page.waitForTimeout(100);assert.equal(first,sha(await page.locator('#view').screenshot()));
  await page.locator('#dynamic').click();await page.locator('#seek').evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))},Math.floor(info.count/2));const mid=sha(await page.locator('#view').screenshot());assert.notEqual(mid,first,id);
  await page.locator('#step').click();assert.notEqual(mid,sha(await page.locator('#view').screenshot()),id+' step');
  await page.locator('#static').click();assert.equal(first,sha(await page.locator('#view').screenshot()),id+' restored');
  await page.locator('#wall').selectOption('stone');await page.waitForTimeout(120);assert.notEqual(first,sha(await page.locator('#view').screenshot()));await page.locator('#wall').selectOption('none');await page.waitForTimeout(120);
  results.push({id,staticStable:true,midFrameChanged:true,stepChanged:true,offRestores:true,wallReuse:true});
 }
 await page.locator('#item').selectOption('lamp');await page.waitForTimeout(120);await page.locator('#dynamic').click();await page.locator('#slow').click();assert.equal(await page.locator('#slow').innerText(),'原速 1×');await page.locator('#play').click();await page.waitForTimeout(180);const a=sha(await page.locator('#view').screenshot());await page.waitForTimeout(240);assert.notEqual(a,sha(await page.locator('#view').screenshot()));await page.locator('#play').click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(err.length+net.length,0);await page.screenshot({path:root+'/preview/offline-'+width+'.png'});result.offline.push({width,results,slowPlayback:true,errors:err,network:net});await c.close();
 }
 fs.writeFileSync(root+'/verify-report.json',JSON.stringify(result,null,2)+'\n');console.log('factory',result.factory.length,'offline width',result.offline.length);
}finally{if(browser)await browser.close();server.kill()}
