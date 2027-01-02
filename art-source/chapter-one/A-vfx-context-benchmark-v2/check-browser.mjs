import {chromium} from 'playwright-core';import assert from 'node:assert/strict';import {writeFileSync} from 'node:fs';
const dir=new URL('./',import.meta.url),origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5293',results=[],browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const [width,height] of [[1440,900],[390,844]]){
 const p=await browser.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await p.goto(origin+'/quality');await p.waitForSelector('#rows .asset');assert.equal(await p.locator('#rows .asset').count(),182);
 await p.locator('#diagnostics summary').click();await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-card').length===5);
 await p.locator('#diagnostic-category').selectOption('vfx');await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length===14);
 for(const [id,phrase] of [['shadow-rift','暗底5/31，亮底0/31'],['holy-descent','暗底0/30，亮底4/30'],['legend-loot','暗底0/41，亮底0/41']]){
  await p.locator('#diagnostic-search').fill(id);assert.equal(await p.locator('.diagnostic-row').count(),1);assert.match(await p.locator('.diagnostic-row').innerText(),new RegExp(phrase));assert.equal(await p.locator('.diagnostic-row .PASS').count(),1);
 }
 await p.locator('#diagnostic-search').fill('shadow-rift');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const [route,mime] of [['context-report','application/json'],['context-preview','image/png']]){
  const r=await p.request.get(origin+'/quality-diagnostics/vfx/'+route);assert.equal(r.status(),200);assert(r.headers()['content-type'].includes(mime));
 }
 assert.equal(await p.getByText('场景可读性审阅（不计分）',{exact:true}).count(),1);
 assert.deepEqual(errors,[]);await p.screenshot({path:new URL('preview/quality-'+width+'.png',dir).pathname});
 results.push({width,characterRows:182,structuralVfxRows:14,reviewContextRows:3,structuralStatusRetained:true,readOnlyEvidence:true,qualityNoOverflow:true,errors});await p.close();
}}finally{await browser.close();}
writeFileSync(new URL('preview/browser-review.json',dir),JSON.stringify(results,null,2)+'\n');console.log(results);
