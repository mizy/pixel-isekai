import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const here=new URL('./',import.meta.url),run=process.env.DOT_HEAD_RUN??'heads4-186-final-full',origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5297',browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height] of [[1440,900],[390,844]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await page.goto(origin+'/quality');await page.waitForSelector('#rows .asset');await page.locator('#run').selectOption(run);await page.waitForFunction(()=>document.querySelectorAll('#rows .asset').length===186);
 for(const [slot,id] of [['face','dot-lily-face'],['hair','dot-lily-hair'],['face','dot-nico-face'],['hair','dot-nico-hair']]){
  await page.locator('#search').fill(id);await page.waitForFunction(()=>document.querySelectorAll('#rows .asset').length===1);await page.locator('#rows .asset').click();await page.waitForFunction(id=>document.querySelector('#detail').innerText.includes(id),id);
  for(const end of ['', '/preview']){const r=await page.request.get(origin+'/quality-data/'+run+'/asset/'+slot+'/'+id+end);assert.equal(r.status(),200);}
 }
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:new URL('preview/quality-'+width+'.png',here).pathname});
 await page.goto(origin+'/quality#A-fourth-heads-throughput-v2');await page.waitForFunction(()=>document.querySelector('#native').complete&&document.querySelector('#native').naturalWidth>500);
 assert.equal(await page.locator('#sample-view .sample-cards > .card').count(),4);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:new URL('preview/review-'+width+'.png',here).pathname});
 assert.deepEqual(errors,[]);results.push({width,run,qualityRows:186,openedNewAssets:4,actualPreviewEndpoints:4,noOverflow:true,errors});await page.close();
}}finally{await browser.close();}
writeFileSync(new URL('preview/browser-review.json',here),JSON.stringify(results,null,2)+'\n');console.log(results);
