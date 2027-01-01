import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const main=process.argv[2],aug=process.argv[3],root=path.resolve('art-source/chapter-one/A-ranger-healer-wardrobe-atoms'),port=5284;
const sha=x=>createHash('sha256').update(x).digest('hex');
const inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-mesh.js','tools/workbench/live/wardrobe-library.js','tools/workbench/live/wardrobe-looks.js','tools/workbench/live/controls.js'];
const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','run','cut0','cast'],sets=[['trail-vest','trail-skirt'],['trail-vest','moon-skirt'],['moon-blouse','trail-skirt'],['moon-blouse','moon-skirt']],result={scope:'isolated request interception of candidate textures and boxes into actual unpublished main-session wardrobe; no main file writes or registration',painter,checks:[],samples:[]},frames={};
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.on('exit',(code)=>reject(Error('server exited '+code)));server.on('error',reject);server.stderr.on('data',b=>console.log(String(b).slice(0,150)));setTimeout(()=>reject(Error('server timeout')),20000).unref()})
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1120,height:820}});let errs=[],intercepts=[];
 page.on('pageerror',e=>errs.push(e.message));page.on('response',r=>{if(r.status()>=400)errs.push(r.url()+':'+r.status())});
 const atlas=fs.readFileSync(aug+'/layers.png'),json=fs.readFileSync(aug+'/layers.json');
 await page.route('**/art-source/hd-pair/female-base/layers.json',route=>{intercepts.push('json');return route.fulfill({status:200,contentType:'application/json',body:json})});
 await page.route('**/art-source/hd-pair/female-base/layers.webp',route=>{intercepts.push('atlas');return route.fulfill({status:200,contentType:'image/png',body:atlas})});
 await page.goto('http://127.0.0.1:'+port+'/actor#actor-female-base');
 await page.waitForSelector('#wardrobe-hat',{timeout:60000});
 await page.waitForFunction(()=>[...document.querySelector('#wardrobe-coat')?.options||[]].some(o=>o.value==='trail-vest'));
 assert(intercepts.includes('json')&&intercepts.includes('atlas'),intercepts);
 await page.locator('#wardrobe').selectOption('look');await page.locator('#wardrobe-hair').selectOption('navy');await page.locator('#wardrobe-hat').selectOption('none');await page.locator('#wardrobe-shoes').selectOption('guild');await page.locator('#wardrobe-socks').selectOption('navy');
 await page.locator('#pause').click();
 const cv=page.locator('#big');const seek=async n=>{await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return cv.evaluate(c=>c.toDataURL('image/png'))};
 // Actual native workbench samples. Same coat/skirt/hair, independently change head/foot.
 for(const [hat,shoes] of sets){
   await page.locator('#wardrobe-coat').selectOption(hat);await page.locator('#wardrobe-skirt').selectOption(shoes);const key=hat+'--'+shoes;frames[key]={};
   for(const a of actions){
      await page.locator('#clip').selectOption(a);frames[key][a]={};
      for(const d of dirs){
        await page.locator('#direction').selectOption(d);
        let seq=[];for(const t of [0,430,780])seq.push(await seek(t));
        assert(new Set(seq.map(sha)).size>=2,[key,a,d]);
        frames[key][a][d]=seq;result.checks.push({coat:hat,skirt:shoes,a,d,unique:new Set(seq.map(sha)).size});
      }
   }
   await page.locator('#clip').selectOption('idle');await page.locator('#direction').selectOption('se');await seek(430);
   await page.screenshot({path:root+'/preview/factory-'+key+'.png'});
 }
 // Real animation loops with native frame samples for matching coat/skirt sets.
 for(const [hat,shoes] of [sets[0],sets[3]]){
   const key=hat+'--'+shoes;await page.locator('#wardrobe-coat').selectOption(hat);await page.locator('#wardrobe-skirt').selectOption(shoes);
   for(const a of ['run','idle','cut0']){await page.locator('#clip').selectOption(a);await page.locator('#direction').selectOption('se');let seq=[];for(let t=0;t<1000;t+=50)seq.push(await seek(t));result.samples.push({key,a,count:seq.length,unique:new Set(seq.map(sha)).size});frames[key]['motion-'+a]=seq}
 }
 // Isolated combinations must produce different rendered images, proving that the choices apply.
 for(const a of actions)for(const d of dirs){const h=sets.map(([hat,shoes])=>sha(frames[hat+'--'+shoes][a][d][1]));assert.equal(new Set(h).size,4,[a,d,h])}
 assert.equal(errs.length,0,errs);result.intercepted=intercepts;result.errors=errs;
 fs.writeFileSync(root+'/.frames.json',JSON.stringify(frames));fs.writeFileSync(root+'/preview/fit-report.json',JSON.stringify(result,null,2)+'\n');
 console.log('Actual main draft wardrobe proof',result.checks.length,'combinations',result.samples.length,'motion clips');
 await page.close();
}finally{if(browser)await browser.close();server.kill()}
