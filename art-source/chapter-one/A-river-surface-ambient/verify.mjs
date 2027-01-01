import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {submissions} from '../../../tools/workbench/submissions.mjs';
const r=path.resolve('art-source/chapter-one/A-river-surface-ambient'),rows=submissions().items.filter(x=>x.run.startsWith('candidate/A-river-surface-ambient/'));assert.equal(rows.length,16);assert.equal(submissions().errors.length,0);
const port=5288,server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;const result={candidates:[],offline:[]},sha=b=>createHash('sha256').update(b).digest('hex');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:'+port))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:1120,height:840}}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',x=>{if(x.status()>=400)err.push(x.url()+':'+x.status())});
 const seek=async n=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return sha(await p.locator('#big').evaluate(e=>e.toDataURL()))};
 for(const a of rows){
  await p.goto('http://127.0.0.1:'+port+'/scene#'+a.run);await p.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,a.run);
  await p.locator('#clip').selectOption('static');await p.locator('#pause').click();const still=await seek(0);assert.equal(await seek(500),still);
  await p.locator('#clip').selectOption('dynamic');const start=await seek(0);assert.equal(start,still);const f=await seek(250),g=await seek(500);assert.notEqual(f,start);assert.notEqual(f,g);result.candidates.push({run:a.run,staticExact:true,startExact:true,dynamicDistinct:true});
  if(/river-(3|5|10|15)\//.test(a.run))await p.screenshot({path:r+'/preview/factory-'+a.run.split('/')[3]+'.png'});
 }
 assert.equal(err.length,0,err);await p.close();console.log('16 actual MZ scene factory candidates PASS');
 for(const width of [1120,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:850}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true');
  const cv=p.locator('#scene'),tile=p.locator('#tile'),hd=p.locator('#hd'),hash=elm=>elm.evaluate(e=>e.toDataURL()),seek=async n=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);return hash(cv)};
  const layoutResults=[];
  for(const name of ['riverside','village']){
   await p.locator('button[data-layout='+name+']').click();await p.waitForFunction(n=>document.querySelector('#scene').dataset.layout===n,name);
   await p.locator('#static').click();const s=await seek(0);assert.equal(await seek(31),s);await p.locator('#dynamic').click();const start=await seek(0);assert.equal(start,s);const f=await seek(20);assert.notEqual(f,start);const k=await seek(42);assert.notEqual(f,k);await p.locator('#static').click();assert.equal(await hash(cv),s);await p.locator('#dynamic').click();assert.equal(await seek(0),s);layoutResults.push({name,staticRestore:true,dynamicDistinct:true});
  }
  assert.equal(await p.locator('#masks button').count(),16);const masks=[];
  for(let i=0;i<16;i++){await p.locator('button[data-mask="'+i+'"]').click();await seek(0);assert.equal(await tile.getAttribute('data-mask'),String(i));const a=await hash(tile);await seek(24);assert.notEqual(await hash(tile),a);masks.push(i)}
  await p.locator('button[data-mask="5"]').click();await seek(0);const a=await hash(hd);await seek(24);assert.notEqual(await hash(hd),a);await p.locator('#play').click();const before=await hash(cv);await p.waitForTimeout(300);assert.notEqual(await hash(cv),before);await p.locator('#play').click();
  await p.locator('#zoomStill').click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);assert.equal(await p.locator('#zoom img').evaluate(x=>x.naturalWidth),192);await p.locator('#close').click();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(net.length+errors.length,0,errors);
  await p.locator('button[data-layout=riverside]').click();await seek(32);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.offline.push({width,layoutResults,sixteenMasks:masks,hdActual:true,playPause:true,zoom:true,net,errors});await c.close()
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(result,null,2)+'\n');console.log('offline PASS',result.offline.length)
}finally{server.kill();if(browser)await browser.close()}
