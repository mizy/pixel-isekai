import fs from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const [main,aug,snap,out]=process.argv.slice(2).map(p=>path.resolve(p));fs.mkdirSync(out,{recursive:true});const port=5349,base='http://127.0.0.1:'+port;
const sha=x=>createHash('sha256').update(x).digest('hex');
const inputs=['tools/workbench/live/wardrobe.js','tools/workbench/live/wardrobe-sources.js','src/assets/loading/assembly.ts','src/animation/skeletal/assembly.ts','src/animation/frames/directions.ts'];const painter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
const assets=main+'/public/assets/actors/';const names=['town-kit.json','town-kit.webp','cast.json','male-base.json','female-base.json','parts/common.json','parts/common.webp','motions/male.json','motions/female.json'];
for(const n of names)assert.equal(sha(fs.readFileSync(assets+n)),sha(fs.readFileSync(snap+'/'+n)),n);
const orig=JSON.parse(fs.readFileSync(snap+'/cast.json')),cast=JSON.parse(fs.readFileSync(aug+'/cast.json'));const actors=Object.keys(orig).filter(k=>k!=='hero-four');assert.equal(actors.length,23);
for(const id of ['hero-four','mira','roland','bain'])assert.deepEqual(cast[id],orig[id],id+' changed unexpectedly');
for(const id of actors){assert.equal(orig[id].id,cast[id].id);assert.equal(orig[id].body,cast[id].body);for(const k of ['hair','face'])assert.equal(orig[id].slots[k],cast[id].slots[k]);}
const dirs=['down','se','right','ne','up','nw','left','sw'],actions=['idle','walk','run','greet'];const checks=[],images={},errors=[],intercepts=new Set(),screens=[];
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{cwd:main,env:{...process.env,STUDIO_PORT:String(port)},stdio:['ignore','pipe','pipe']});let browser;
try{
 await new Promise((resolve,reject)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:'+port))resolve()});server.stderr.on('data',x=>console.log(String(x).slice(0,300)));server.on('exit',x=>reject(Error('server exited '+x)));setTimeout(()=>reject(Error('server timeout')),45000).unref()});
 browser=await chromium.launch({channel:'chrome',headless:true});const p=await browser.newPage({viewport:{width:1300,height:920}});
 p.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 for(const [req,file,type] of [['town-kit.json','town-kit.json','application/json'],['cast.json','cast.json','application/json'],...fs.readdirSync(aug).filter(n=>n.endsWith('.webp')).map(n=>['parts/'+n,n,'image/webp'])]){
  await p.route('**/assets/actors/'+req,async route=>{intercepts.add(req);await route.fulfill({status:200,contentType:type,body:fs.readFileSync(aug+'/'+file)})});
 }
 await p.goto(base+'/actor#actor-'+actors[0]);await p.waitForFunction(id=>document.querySelector('#big')?.dataset.ready==='actor-'+id,actors[0],{timeout:60000});
 for(let i=0;i<actors.length;i++){
  const id=actors[i];if(i){await p.evaluate(id=>{location.hash='actor-'+id},id);await p.waitForFunction(id=>document.querySelector('#big')?.dataset.ready==='actor-'+id,id,{timeout:30000});}
  assert.equal(await p.locator('#wardrobeSet').inputValue(),id,id+' selection');
  const pause=p.locator('#pause');if(await pause.count())await pause.click();
  images[id]={};for(const a of actions){
   assert((await p.locator('#clip option').evaluateAll(o=>o.map(e=>e.value))).includes(a),id+' missing '+a);
   await p.locator('#clip').selectOption(a);images[id][a]={};
   for(const d of dirs){
    await p.locator('#direction').selectOption(d);const hashes=[];
    for(const t of [0,430,780]){
     await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},t);
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const png=await p.locator('#big').evaluate(c=>c.toDataURL('image/png'));hashes.push(sha(png));if(t===430)images[id][a][d]=png;
    }
    const n=new Set(hashes).size;assert(n>=2,[id,a,d].join('/'));checks.push({id,action:a,direction:d,unique:n,frames:3,hashes})
   }
  }
  console.log(id,'ok',checks.length);if(['mira','roland','bain','town_child','geln','luna'].includes(id)){await p.locator('#clip').selectOption('idle');await p.locator('#direction').selectOption('se');await p.screenshot({path:out+'/factory-'+id+'.png'});screens.push(id)}
 }
 assert.equal(checks.length,23*4*8);assert.equal(errors.length,0,errors);
 for(const req of ['town-kit.json','cast.json',...fs.readdirSync(aug).filter(x=>x.endsWith('.webp')).map(n=>'parts/'+n)])assert(intercepts.has(req),req);
 const latestPainter=Object.fromEntries(inputs.map(x=>[x,sha(fs.readFileSync(path.join(main,x)))]));
 const actual={scope:'23 current actual Studio residents, 20 temporary candidate recipes /3 unchanged, native pages load; no main, runtime registration, game progression or user save edited',actors:actors.length,candidates:20,unchanged:['mira','roland','bain'],actions,dirs,checks,errors,intercepts:[...intercepts],painter,latestPainter,consistentAtFinish:JSON.stringify(painter)===JSON.stringify(latestPainter),screens,recipes:Object.fromEntries(actors.map(k=>[k,cast[k]])),priorRecipes:Object.fromEntries(actors.map(k=>[k,orig[k]]))};
 fs.writeFileSync(out+'/unified-report.json',JSON.stringify(actual,null,2)+'\n');fs.writeFileSync(out+'/unified-frames.json',JSON.stringify(images));console.log('full unified native',checks.length,checks.length*3)
}finally{if(browser)await browser.close();server.kill()}
