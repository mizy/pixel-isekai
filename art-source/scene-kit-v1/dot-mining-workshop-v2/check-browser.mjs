import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const dir=new URL('./',import.meta.url),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',dir))),origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5314';
const evidence=pathToFileURL(resolve(process.env.DOT_EVIDENCE_DIR??new URL('preview/',dir).pathname)+'/');mkdirSync(evidence,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height] of [[1440,900],[390,844]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await page.goto(origin+'/quality');await page.waitForSelector('#rows .asset');await page.locator('#run').selectOption('r2-formal-188-20270102-full');await page.waitForFunction(()=>document.querySelectorAll('#rows .asset').length===188);assert.equal(await page.locator('#rows .asset').count(),188);
 await page.locator('#diagnostics summary').click();await page.waitForFunction(()=>document.querySelectorAll('.diagnostic-card').length===5);
 await page.locator('#diagnostic-category').selectOption('props');await page.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length>=4);
 await page.locator('#diagnostic-search').fill('dot-mw-');assert.equal(await page.locator('.diagnostic-row').count(),4);assert.equal(await page.locator('.diagnostic-row').filter({hasText:'双密度颜色保真（不计分）：P95'}).count(),4);
 await page.locator('#diagnostic-search').fill('ore-minecart');assert.equal(await page.locator('.diagnostic-row').count(),1);
 await page.locator('#diagnostic-search').fill('wooden-crank-winch');assert.equal(await page.locator('.diagnostic-row').count(),1);
 await page.locator('#diagnostic-search').fill('dot-mw-');assert.equal(await page.locator('.diagnostic-row').count(),4);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:new URL('quality-'+width+'.png',evidence).pathname});
 for(const route of ['report','preview'])assert.equal((await page.request.get(origin+'/quality-diagnostics/props/'+route)).status(),200);
 await page.goto(origin+'/scene#scene-batch/'+receipt.batch+'/atom');await page.getByText('原子 · 矿镇工坊',{exact:true}).click();
 for(const [title,slug] of [['载矿小车','ore-minecart'],['木架绞盘','wooden-crank-winch'],['洗矿水槽','ore-washing-trough'],['矿石筛台','ore-sorting-sieve']]){
  await page.getByText(title,{exact:true}).click();await page.waitForFunction(slug=>document.body.innerText.includes('art-source/scene-kit-v1/dot-mining-workshop-v2/'+slug+'-4x.png')&&document.body.innerText.includes('256 × 256 px'),slug);
 }
 await page.screenshot({path:new URL('scene-factory-'+width+'.png',evidence).pathname});
 await page.goto(new URL('review.html',dir).href);await page.waitForFunction(()=>document.querySelector('#scene').complete&&document.querySelector('#scene').naturalWidth===480);
 assert.equal(await page.locator('.panels').first().locator('.card img').count(),4);await page.locator('[data-layout=trail]').click();await page.waitForFunction(()=>document.querySelector('#scene').src.endsWith('trail-on.png'));
 await page.locator('#shadow').uncheck();await page.waitForFunction(()=>document.querySelector('#scene').src.endsWith('trail-off.png')&&document.querySelector('#scene').complete);
 await page.locator('#shadow').check();await page.waitForFunction(()=>document.querySelector('#scene').src.endsWith('trail-on.png')&&document.querySelector('#scene').complete);
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:new URL('review-'+width+'.png',evidence).pathname});assert.deepEqual(errors,[]);
 results.push({width,qualityRows:188,diagnosticCategories:5,propRows:4,filter:'passed',factoryAtomsOpened:4,factorySourcePathVerified:true,layoutSwitch:'passed',shadowToggle:'passed',qualityAndReviewNoOverflow:true,errors});
 await page.close();
}}finally{await browser.close();}
writeFileSync(new URL('browser-review.json',evidence),JSON.stringify(results,null,2)+'\n');console.log(results);