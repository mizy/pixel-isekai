import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const [aug]=process.argv.slice(2),repo=process.cwd(),root=path.resolve('art-source/chapter-one/A-user-five-character-atoms'),port=5384;
const sha=x=>createHash('sha256').update(x).digest('hex'),parts=JSON.parse(fs.readFileSync(root+'/face-expression-parts.json')).parts;
const source=JSON.parse(fs.readFileSync(repo+'/src/assets/atlases/face-expressions.json'));
for(const k of Object.keys(parts))assert.deepEqual(source.parts[k],parts[k]);
const inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts','src/animation/frames/actor-portrait.ts','src/assets/atlases/face-expressions.json'];
const hashes=Object.fromEntries(inputs.map(n=>[n,sha(fs.readFileSync(repo+'/'+n))]));
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:repo,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});
const actors=['rosa','luna','vera','nico','portal_bookbinder'],moods=['speak','think','surprise'],frames={},checks=[],errors=[],intercepts=new Set();let browser;
try{
 await new Promise((r,j)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))r()});server.stderr.on('data',x=>console.log(String(x).slice(0,200)));server.on('exit',x=>j(Error('server exited '+x)));setTimeout(()=>j(Error('server timeout')),40000).unref()});
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1300,height:920}});
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 for(const [req,file,type] of [['catalog.json','catalog.json','application/json'],['cast.json','cast.json','application/json'],...fs.readdirSync(aug).filter(n=>n.endsWith('.webp')).map(n=>['parts/'+n,n,'image/webp'])]){
  await page.route('**/assets/actors/'+req,async r=>{intercepts.add(req);await r.fulfill({status:200,body:fs.readFileSync(aug+'/'+file),contentType:type})})
 }
 await page.goto('http://127.0.0.1:'+port+'/actor#actor-'+actors[0]);await page.waitForFunction(a=>document.querySelector('#big')?.dataset.ready==='actor-'+a,actors[0],{timeout:60000});
 for(let i=0;i<actors.length;i++){const actor=actors[i];if(i){await page.evaluate(a=>{location.hash='actor-'+a},actor);await page.waitForFunction(a=>document.querySelector('#big')?.dataset.ready==='actor-'+a,actor,{timeout:30000})}
  await page.locator('#pause').click();frames[actor]={};
  for(const mood of moods){
   await page.locator('#clip').selectOption(mood);const seq=[];
   for(const t of [80,215,470,758,850]){await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},t);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));seq.push(await page.locator('#big').evaluate(c=>c.toDataURL('image/png')))}
   const unique=new Set(seq.map(sha)).size;assert(unique>=3,[actor,mood,unique].join('/'));frames[actor][mood]=seq;checks.push({actor,mood,frames:seq.length,unique})
  }
  console.log('portrait',actor,'PASS');
 }
 assert.equal(errors.length,0,JSON.stringify(errors));
 for(const n of inputs)assert.equal(sha(fs.readFileSync(repo+'/'+n)),hashes[n],n+' changed');
 fs.writeFileSync(aug+'/expression-frames.json',JSON.stringify(frames));fs.writeFileSync(root+'/preview/expression-report.json',JSON.stringify({scope:'actual native portrait renderer, branch data-only calibrated anchors; isolated candidate recipes',checks,hashes,errors,intercepts:[...intercepts]},null,2)+'\n');
}finally{if(browser)await browser.close();server.kill()}
