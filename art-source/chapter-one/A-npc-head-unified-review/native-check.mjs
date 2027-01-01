import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const [main,aug,snap]=process.argv.slice(2),out=path.resolve('art-source/chapter-one/A-npc-head-unified-review/preview'),port=5369,base='http://127.0.0.1:'+port;
const sha=x=>createHash('sha256').update(x).digest('hex');
const inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts','src/animation/frames/directions.ts'];const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
const assets=main+'/public/assets/actors/';const names=['catalog.json','cast.json','bodies/male-base.json','bodies/female-base.json','parts/common.json','parts/common.webp','motions/male.json','motions/female.json'];
for(const n of names)assert.equal(sha(fs.readFileSync(assets+n)),sha(fs.readFileSync(snap+'/'+n)),n);
const actors=['geln','balo','pip','rosa','vera','aila','lake_watcher'];
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','walk'];const checks=[],images={},errors=[],intercepts=new Set();
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.stderr.on('data',x=>console.log(String(x).slice(0,300)));server.on('exit',x=>reject(Error('server exited '+x)));setTimeout(()=>reject(Error('server timeout')),45000).unref()});
 browser=await chromium.launch({channel:'chrome',headless:true});const p=await browser.newPage({viewport:{width:1300,height:920}});
 p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 for(const [req,file,type] of [['catalog.json','catalog.json','application/json'],['cast.json','cast.json','application/json'],...fs.readdirSync(aug).filter(n=>n.endsWith('.webp')).map(n=>['parts/'+n,n,'image/webp'])]){
  await p.route('**/assets/actors/'+req,async route=>{intercepts.add(req);await route.fulfill({status:200,contentType:type,body:fs.readFileSync(aug+'/'+file)})});
 }
 await p.goto(base+'/actor#actor-'+actors[0]);await p.waitForFunction(id=>document.querySelector('#big')?.dataset.ready==='actor-'+id,actors[0],{timeout:60000});
 for(let i=0;i<actors.length;i++){
  const id=actors[i];if(i){await p.evaluate(id=>{location.hash='actor-'+id},id);await p.waitForFunction(id=>document.querySelector('#big')?.dataset.ready==='actor-'+id,id,{timeout:30000});}
  assert.equal(await p.locator('#wardrobeSet').inputValue(),id);
  const pause=p.locator('#pause');if(await pause.count())await pause.click();
  images[id]={};for(const a of actions){
   await p.locator('#clip').selectOption(a);images[id][a]={};
   for(const d of dirs){
    await p.locator('#direction').selectOption(d);const hashes=[],seq=[];
    for(const t of [100,580]){
     await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},t);
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const png=await p.locator('#big').evaluate(c=>c.toDataURL('image/png'));hashes.push(sha(png));seq.push(png)
    }
    assert.equal(new Set(hashes).size,2,[id,a,d].join('/'));images[id][a][d]=seq;checks.push({id,action:a,direction:d,unique:2,frames:2,hashes})
   }
  }
  console.log(id,'ok',checks.length)
 }
 assert.equal(checks.length,7*2*8);assert.equal(errors.length,0,errors);
 for(const req of ['catalog.json','cast.json',...fs.readdirSync(aug).filter(x=>x.endsWith('.webp')).map(n=>'parts/'+n)])assert(intercepts.has(req),req);
 const latestPainter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));assert.deepEqual(latestPainter,painter);
 for(const n of names)assert.equal(sha(fs.readFileSync(assets+n)),sha(fs.readFileSync(snap+'/'+n)),n);
 fs.writeFileSync(out+'/native-report.json',JSON.stringify({scope:'seven real candidates and four source pages simultaneously, only isolated recipes',actors,actions,dirs,checks,errors,intercepts:[...intercepts],painter,latestPainter},null,2)+'\n');fs.writeFileSync(aug+'/unified-frames.json',JSON.stringify(images));console.log('unified PASS',checks.length,checks.length*2)
}finally{if(browser)await browser.close();server.kill()}
