import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {writeFileSync} from 'node:fs';
const here=new URL('./',import.meta.url),origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5298',run='candidate/A-garden-fountain-motion-v2/scene/dot-tg-carved-fountain/ambient-water-v2';
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height]of [[1440,900],[390,844]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await page.goto(origin+'/quality');await page.waitForSelector('#rows .asset');assert.equal(await page.locator('#rows .asset').count(),186);
 await page.locator('#diagnostics summary').click();await page.locator('#diagnostic-category').selectOption('props');await page.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length===40);await page.locator('#diagnostic-search').fill('dot-tg-carved-fountain');assert.match(await page.locator('.diagnostic-row').innerText(),/48帧 \/ 双流向审阅通过/);await page.screenshot({path:new URL('preview/quality-'+width+'.png',here).pathname});
 await page.goto(origin+'/scene#'+run);await page.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,run);
 const seek=async t=>{await page.locator('#seek').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}))},t);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return page.locator('#big').evaluate(c=>c.toDataURL())};
 await page.locator('#clip').selectOption('static');const a=await seek(0),b=await seek(500);assert.equal(a,b);
 await page.locator('#clip').selectOption('dynamic');const c=await seek(0),d=await seek(500);assert.notEqual(c,d);assert.notEqual(a,c);
 await page.locator('#clip').selectOption('pool_only');const pool=await seek(500);assert.notEqual(pool,a);assert.notEqual(pool,d);
 await page.locator('#clip').selectOption('stream_only');const stream=await seek(500);assert.notEqual(stream,a);assert.notEqual(stream,pool);assert.notEqual(stream,d);
 await page.locator('#clip').selectOption('static');assert.equal(a,await seek(0));await page.screenshot({path:new URL('preview/factory-'+width+'.png',here).pathname});
 await page.goto(origin+'/quality#A-garden-fountain-motion-v2');await page.waitForFunction(()=>document.querySelector('#view')?.dataset.ready==='true');
 await page.locator('#seek').evaluate(el=>{el.value=0;el.dispatchEvent(new Event('input'))});const first=await page.locator('#view').screenshot();await page.locator('#seek').evaluate(el=>{el.value=13;el.dispatchEvent(new Event('input'))});assert(!first.equals(await page.locator('#view').screenshot()));await page.locator('#toggle').click();assert((await page.locator('#view').screenshot()).equals(await page.locator('#static').screenshot()));await page.locator('#toggle').click();await page.locator('#density').selectOption('1');assert.equal(await page.locator('#view').evaluate(c=>c.getBoundingClientRect().width),64);await page.locator('#density').selectOption('4');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await page.screenshot({path:new URL('preview/review-'+width+'.png',here).pathname});results.push({width,qualityRows:186,propRows:40,staticStable:true,dynamicChanges:true,poolAndStreamIndependent:true,offRestores:true,actualAtlasSeek:true,scale64:true,errors});await page.close();
}}finally{await browser.close()}
writeFileSync(new URL('preview/browser-review.json',here),JSON.stringify(results,null,2)+'\n');console.log(results)
