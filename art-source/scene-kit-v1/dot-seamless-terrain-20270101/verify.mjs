import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';
const r=path.resolve('art-source/scene-kit-v1/dot-seamless-terrain-20270101'),batch=JSON.parse(fs.readFileSync(r+'/build-receipt.json')).batch,k=JSON.parse(fs.readFileSync(r+'/kit.json')).kit,port=5287;
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;const result={batch,atoms:[],modules:[],prefabs:[],offline:[]},sha=b=>createHash('sha256').update(b).digest('hex');
const pixels=async b=>{const i=await loadImage(b),c=createCanvas(i.width,i.height),q=c.getContext('2d');q.drawImage(i,0,0);return {data:q.getImageData(0,0,i.width,i.height).data,w:i.width,h:i.height}};
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:'+port))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:1120,height:840}}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',x=>{if(x.status()>=400)err.push(x.url()+':'+x.status())});
 const go=async type=>{await p.goto('http://127.0.0.1:'+port+'/scene#scene-batch/'+batch+'/'+type);await p.waitForSelector('#scenePng')};
 const pick=async(id,label)=>{await p.fill('#filter',label);await p.locator('#library [data-key="batch-kit-'+id+'"]').click();await p.waitForFunction(id=>document.querySelector('#big').dataset.ready?.endsWith('/kit-'+id),id);await p.fill('#filter','')};
 await go('atom');for(const a of k.sources){
  await pick(a.id,a.label);assert((await p.locator('#scenePng').getAttribute('href')).includes('kit-'+a.id));result.atoms.push(a.id);
 }
 await go('module');for(const a of k.modules){
  await pick(a.id,a.label);const href=await p.locator('#scenePng').getAttribute('href');assert(href.startsWith('data:image/png;base64,'));
  const real=await pixels(Buffer.from(href.split(',')[1],'base64')),expected=await pixels(fs.readFileSync('.verify/scene-v2/assets/'+batch+'/kit-'+a.id+'.png'));assert.equal(real.w,480);assert.equal(real.h,384);assert.deepEqual(real.data,expected.data);
  result.modules.push({id:a.id,pixelExact:true,pixelSha:sha(real.data)});
 }
 await go('assets');for(const a of k.prefabs){
  await pick(a.id,a.label);const href=await p.locator('#scenePng').getAttribute('href');assert(href.startsWith('data:image/png;base64,'));
  const real=await pixels(Buffer.from(href.split(',')[1],'base64')),expected=await pixels(fs.readFileSync('.verify/scene-v2/assets/'+batch+'/kit-'+a.id+'.png'));assert.equal(real.w,480);assert.equal(real.h,384);
  let sum=0,max=0,gt=0;for(let i=0;i<real.data.length;i++){const d=Math.abs(real.data[i]-expected.data[i]);sum+=d;max=Math.max(max,d);if(d>10)gt++}
  assert(sum/real.data.length<1&&gt/real.data.length<.01,[a.id,sum/real.data.length,gt]);
  result.prefabs.push({id:a.id,meanChannelDifference:sum/real.data.length,maxChannelDifference:max,shareGreater10:gt/real.data.length});await p.screenshot({path:r+'/preview/factory-'+a.id+'.png'});
 }
 assert.equal(err.length,0,err);await p.close();console.log('factory verified',result.atoms.length,result.modules.length,result.prefabs.length);
 for(const width of [1120,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:850}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true'&&document.body.dataset.materials==='true');
  const cv=p.locator('#scene'),hash=()=>cv.evaluate(e=>e.toDataURL());const hashes=[];
  for(const id of ['riverside','village']){
   await p.locator('button[data-layout='+id+']').click();await p.waitForFunction(id=>document.querySelector('#scene').dataset.layout===id,id);await p.locator('button[data-mode=context]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='context');const on=await hash();
   await p.locator('button[data-mode=unlit]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='unlit');assert.notEqual(await hash(),on);
   await p.locator('button[data-mode=terrain]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='terrain');const ground=await hash();assert.notEqual(ground,on);hashes.push(ground);
   await p.locator('#grid').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.grid==='true');assert.notEqual(await hash(),ground);await p.locator('#grid').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.grid==='false');assert.equal(await hash(),ground);
   await p.locator('button[data-mode=context]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='context');assert.equal(await hash(),on);
  }assert.equal(new Set(hashes).size,2);
  for(const fam of ['earth','cobble','river']){
   await p.locator('button[data-family='+fam+']').click();await p.waitForFunction(f=>document.querySelector('#masks').dataset.family===f,fam);assert.equal(await p.locator('.mask').count(),16);
   await p.locator('.mask[data-mask="15"]').click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);assert.equal(await p.locator('#zoom img').evaluate(e=>e.naturalWidth),192);await p.locator('#close').click();
  }
  assert.equal(await p.locator('.card').count(),6);await p.locator('.card .raw').first().click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);assert((await p.locator('#zoom img').evaluate(e=>e.naturalWidth))>=192);await p.locator('#close').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(errors.length+net.length,0,errors);await p.locator('button[data-layout=riverside]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.layout==='riverside');await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.offline.push({width,twoNativeLayouts:true,shadowVisibility:true,grid:true,all48Masks:true,sixOriginalSources:true,errors,net});await c.close()
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(result,null,2)+'\n');console.log('offline PASS',result.offline.length)
}finally{server.kill();if(browser)await browser.close()}
