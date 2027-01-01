import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const main=process.argv[2],aug=process.argv[3],snap=process.argv[4],root=path.resolve('art-source/chapter-one/A-male-patrol-scout-equipment'),port=5286;
const sha=x=>createHash('sha256').update(x).digest('hex');
const inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-library.js','tools/workbench/live/wardrobe-looks.js','tools/workbench/live/wardrobe-bind.js','tools/workbench/live/assembly.js','tools/workbench/live/controls.js'];
const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','run','cut0'],styles=['dawnsteel','duskleaf'],sets=styles.flatMap(a=>styles.flatMap(b=>styles.map(c=>[a,b,c]))),result={scope:'isolated candidate augmentation of actual unpublished native male Roland wardrobe index; no shared writes, no formal registration',painter,checks:[],samples:[]},frames={};
const candidates=JSON.parse(fs.readFileSync(aug+'/candidate-index.json'));const original=JSON.parse(fs.readFileSync(snap)).find(s=>s.id==='roland');
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.on('exit',code=>reject(Error('server exited '+code)));server.on('error',reject);setTimeout(()=>reject(Error('server timeout')),20000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1120,height:820}});let errs=[],intercepts=[];
 page.on('pageerror',e=>errs.push(e.message));page.on('response',r=>{if(r.status()>=400)errs.push(r.url()+':'+r.status())});
 await page.route('**/wardrobe-index',async route=>{
    const res=await route.fetch();const idx=await res.json();const actual=idx.find(s=>s.id==='roland');assert.deepEqual(actual.slots,original.slots);assert.equal(actual.body,'male');intercepts.push('index');
    await route.fulfill({response:res,json:[...idx,...candidates]})
 });
 for(const stem of styles)await page.route('**/dot-native-gear/'+stem+'/'+stem+'.webp',route=>{intercepts.push(stem);return route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(aug+'/'+stem+'.png')})});
 await page.goto('http://127.0.0.1:'+port+'/actor#closet-roland');
 await page.waitForSelector('#wardrobe-coat',{timeout:60000});await page.waitForFunction(()=>[...document.querySelector('#wardrobe-coat')?.options||[]].some(o=>o.value==='hd-dawnsteel'));
 assert(intercepts.includes('index')&&styles.every(x=>intercepts.includes(x)),intercepts);
 await page.locator('#wardrobe').selectOption('look');await page.locator('#wardrobe-head').selectOption('hd-roland');await page.locator('#pause').click();
 const cv=page.locator('#big');const seek=async n=>{await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return cv.evaluate(c=>c.toDataURL('image/png'))};
 const fit=async ([a,b,c])=>{await page.locator('#wardrobe-coat').selectOption('hd-'+a);await page.locator('#wardrobe-skirt').selectOption('hd-'+b);await page.locator('#wardrobe-legs').selectOption('hd-'+c)};
 for(const combo of sets){
  await fit(combo);const key=combo.join('--');frames[key]={};
  for(const a of actions){
   await page.locator('#clip').selectOption(a);frames[key][a]={};
   for(const d of dirs){
    await page.locator('#direction').selectOption(d);let seq=[];for(const t of [0,430,780])seq.push(await seek(t));
    assert(new Set(seq.map(sha)).size>=2,[key,a,d]);frames[key][a][d]=seq;result.checks.push({key,a,d,unique:new Set(seq.map(sha)).size})
   }
  }
  await page.locator('#clip').selectOption('idle');await page.locator('#direction').selectOption('se');await seek(430);await page.screenshot({path:root+'/preview/factory-'+key+'.png'});
 }
 for(const combo of [sets[0],sets[7]]){
  await fit(combo);const key=combo.join('--');
  for(const a of actions){await page.locator('#clip').selectOption(a);await page.locator('#direction').selectOption('se');let seq=[];for(let t=0;t<1000;t+=50)seq.push(await seek(t));result.samples.push({key,a,count:seq.length,unique:new Set(seq.map(sha)).size});frames[key]['motion-'+a]=seq}
 }
 for(const a of actions)for(const d of dirs){const hashes=sets.map(combo=>sha(frames[combo.join('--')][a][d][1]));assert.equal(new Set(hashes).size,8,[a,d])}
 assert.equal(errs.length,0,errs);result.intercepted=intercepts;result.errors=errs;result.nativeTargetSha256=sha(fs.readFileSync(main+'/art-source/hd-pair/roland/turnaround.png'));
 fs.writeFileSync(root+'/.frames.json',JSON.stringify(frames));fs.writeFileSync(root+'/preview/fit-report.json',JSON.stringify(result,null,2)+'\n');
 console.log('Native male wardrobe proof',result.checks.length,'combinations',result.samples.length,'motion clips');await page.close()
}finally{if(browser)await browser.close();server.kill()}
