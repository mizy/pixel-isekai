import {chromium} from 'playwright-core';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {writeFileSync} from 'node:fs';
const dir=new URL('./',import.meta.url),origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5295',hash=s=>createHash('sha256').update(s).digest('hex'),browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height] of [[1440,900],[390,844]]){
 const p=await browser.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await p.goto(origin+'/quality');await p.waitForSelector('#rows .asset');assert.equal(await p.locator('#rows .asset').count(),186);
 await p.locator('#diagnostics summary').click();await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-card').length===5);await p.locator('#diagnostic-category').selectOption('equipment');await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length===32);
 for(const id of ['frost-lotus-crown','emerald-astrolabe','violet-lacquer-rod','woven-ash-root']){await p.locator('#diagnostic-search').fill(id);assert.equal(await p.locator('.diagnostic-row').count(),1);assert.equal(await p.locator('.diagnostic-row .PASS').count(),1);if(id==='emerald-astrolabe')assert.match(await p.locator('.diagnostic-row').innerText(),/高清孔隙审阅（不计分）：87.5%\/96.9%\/98.0%/);}
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.goto(origin+'/weapon');await p.getByText('星辉法杖',{exact:true}).click();await p.getByText('版本与资料',{exact:true}).click();
 const actual=[];
 for(const id of ['c0-s0','c0-s1','c1-s0','c1-s1']){
  const value='candidate/A-tenth-modular-focus-atoms/weapon/star_staff/dot-focus-v10-'+id;
  await p.locator('#history option[value="'+value+'"]').waitFor({state:'attached'});await p.locator('#history').selectOption(value);
  await p.waitForFunction(id=>document.body.innerText.includes('A-tenth-modular-focus-atoms · dot-focus-v10-'+id)&&!document.body.innerText.includes('正在读取资产…'),id);
  await p.waitForTimeout(450);const img=await p.locator('#big').evaluate(c=>c.toDataURL());actual.push({id,hash:hash(img)});
 }
 assert.equal(new Set(actual.map(x=>x.hash)).size,4);
 await p.screenshot({path:new URL('preview/factory-'+width+'.png',dir).pathname});
 await p.goto(origin+'/quality#A-tenth-modular-focus-atoms');await p.waitForFunction(()=>document.querySelector('#mix').complete&&document.querySelector('#mix').naturalWidth===512);
 for(const d of [1,4,8,16]){await p.locator('[data-d="'+d+'"]').click();await p.waitForFunction(d=>{const m=document.querySelector('#mix');return m.complete&&m.naturalWidth===128*d;},d);}
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await p.screenshot({path:new URL('preview/review-'+width+'.png',dir).pathname});
 results.push({width,oldActorRows:186,equipmentRows:32,newRows:4,nativeFactoryDistinctProjects:actual,reviewDensitySwitch:[1,4,8,16],qualityOrReviewNoOverflow:true,errors});await p.close();
}}finally{await browser.close();}
writeFileSync(new URL('preview/browser-review.json',dir),JSON.stringify(results,null,2)+'\n');console.log(results.map(x=>({...x,nativeFactoryDistinctProjects:x.nativeFactoryDistinctProjects.length})));
