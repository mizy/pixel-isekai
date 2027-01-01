import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {createCanvas,loadImage} from '@napi-rs/canvas';
const r=path.resolve('art-source/scene-kit-v1/dot-cliff-strata-20270101'),batch=JSON.parse(fs.readFileSync(r+'/build-receipt.json')).batch,k=JSON.parse(fs.readFileSync(r+'/kit.json')).kit,port=5289;
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;const result={batch,atoms:[],modules:[],prefabs:[],sameSlotSwaps:[],offline:[]},sha=b=>createHash('sha256').update(b).digest('hex');
const pixels=async b=>{const i=await loadImage(b),c=createCanvas(i.width,i.height),q=c.getContext('2d');q.drawImage(i,0,0);return {data:q.getImageData(0,0,i.width,i.height).data,w:i.width,h:i.height}};
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:'+port))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const p=await browser.newPage({viewport:{width:1120,height:840}}),err=[];p.on('pageerror',e=>err.push(e.message));p.on('response',x=>{if(x.status()>=400)err.push(x.url()+':'+x.status())});
 const go=async type=>{await p.goto('http://127.0.0.1:'+port+'/scene#scene-batch/'+batch+'/'+type);await p.waitForSelector('#scenePng')};
 const pick=async(id,label)=>{await p.fill('#filter',label);await p.locator('#library [data-key="batch-kit-'+id+'"]').click();await p.waitForFunction(id=>document.querySelector('#big').dataset.ready?.endsWith('/kit-'+id),id);await p.fill('#filter','')};
 const href=()=>p.locator('#scenePng').getAttribute('href');
 await go('atom');for(const a of k.sources){
  await pick(a.id,a.label);assert((await href()).includes('kit-'+a.id));result.atoms.push(a.id);
 }
 async function comparison(a){
  const h=await href();assert(h.startsWith('data:image/png;base64,'));
  const real=await pixels(Buffer.from(h.split(',')[1],'base64')),expected=await pixels(fs.readFileSync('.verify/scene-v2/assets/'+batch+'/kit-'+a.id+'.png'));assert.equal(real.w,a.w*48);assert.equal(real.h,a.h*48);
  let sum=0,gt=0,max=0;for(let i=0;i<real.data.length;i++){const d=Math.abs(real.data[i]-expected.data[i]);sum+=d;max=Math.max(max,d);if(d>10)gt++}
  assert(sum/real.data.length<1.4&&gt/real.data.length<.035,[a.id,sum/real.data.length,gt/real.data.length]);return {id:a.id,mae:sum/real.data.length,shareGreater10:gt/real.data.length,maxChannelDiff:max,pixelSha:sha(real.data)}
 }
 await go('module');for(const a of k.modules){
  await pick(a.id,a.label);result.modules.push(await comparison(a))
  if(['dot-cliff-slate-strip','dot-cliff-sand-strip'].includes(a.id)){
   const material=a.id.includes('slate')?'slate':'sand',label=material==='slate'?'冷灰板岩立面':'暖灰砂砾岩立面',base=await href();
   await p.locator('#sceneLayers details').first().locator('summary').click();const sel=p.getByLabel('替换'+label,{exact:true});
   assert.equal(await sel.locator('option').count(),2);await sel.selectOption('dot-cliff-'+material+'-face-v1');await p.waitForFunction(old=>document.querySelector('#scenePng').href!==old,base);
   const changed=await href();assert.notEqual(changed,base);await p.getByRole('button',{name:'复原',exact:true}).click();await p.waitForFunction(old=>document.querySelector('#scenePng').href===old,base);result.sameSlotSwaps.push({material,options:2,changed:true,restoreExact:true});
  }
 }
 await go('assets');for(const a of k.prefabs){await pick(a.id,a.label);result.prefabs.push(await comparison(a));if(a.id.endsWith('-lit'))await p.screenshot({path:r+'/preview/factory-'+a.id+'.png'})}
 assert.equal(err.length,0,err);await p.close();console.log('factory',result.atoms.length,result.modules.length,result.prefabs.length,result.sameSlotSwaps.length);
 for(const width of [1120,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:850}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true'&&document.querySelector('#seam')?.dataset.mat==='slate');
  const cv=p.locator('#scene'),s=p.locator('#seam'),hash=x=>x.evaluate(e=>e.toDataURL());let lays=[];
  for(const name of ['bluff','terrace']){
   await p.locator('button[data-layout='+name+']').click();await p.waitForFunction(n=>document.querySelector('#scene').dataset.layout===n,name);
   const original=await hash(cv);await p.locator('#shadow').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='base');const plain=await hash(cv);assert.notEqual(plain,original);
   await p.locator('#variant').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='altBase');assert.notEqual(await hash(cv),plain);await p.locator('#shadow').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='altLit');assert.notEqual(await hash(cv),original);
   await p.locator('#variant').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.mode==='lit');assert.equal(await hash(cv),original);lays.push({name,shadowToggle:true,variantToggle:true,exactRestore:true})
  }
  for(const mat of ['slate','sand']){await p.locator('button[data-mat='+mat+']').click();await p.waitForFunction(m=>document.querySelector('#seam').dataset.mat===m,mat);const a=await hash(s);await p.locator('#seamline').click();await p.waitForFunction(()=>document.querySelector('#seam').dataset.line==='true');assert.notEqual(await hash(s),a);await p.locator('#seamline').click();await p.waitForFunction(()=>document.querySelector('#seam').dataset.line==='false');assert.equal(await hash(s),a);await p.locator('#swapStrip').click();await p.waitForFunction(()=>document.querySelector('#seam').dataset.variant==='true');assert.notEqual(await hash(s),a);await p.locator('#swapStrip').click();await p.waitForFunction(()=>document.querySelector('#seam').dataset.variant==='false');assert.equal(await hash(s),a)}
  assert.equal(await p.locator('#atoms .card').count(),12);assert.equal(await p.locator('#derived .card').count(),3);await p.locator('#atoms .card').first().getByRole('button',{name:'完整原稿'}).click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);assert.equal(await p.locator('#zoom img').evaluate(i=>i.naturalWidth),1506);await p.locator('#close').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(errors.length+net.length,0,errors);await p.locator('button[data-layout=bluff]').click();await p.waitForFunction(()=>document.querySelector('#scene').dataset.layout==='bluff');await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.offline.push({width,lays,stripEdges:true,original12:true,derived3:true,zoom:true,errors,net});await c.close()
 }
 fs.writeFileSync(r+'/verify-report.json',JSON.stringify(result,null,2)+'\n');console.log('offline PASS',result.offline.length)
}finally{server.kill();if(browser)await browser.close()}
