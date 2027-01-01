import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const dir=new URL('./',import.meta.url),receipt=JSON.parse(readFileSync(new URL('build-receipt.json',dir))),origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5291',results=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const [width,height] of [[1440,900],[390,844]]){
 const p=await browser.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await p.goto(origin+'/quality');await p.waitForSelector('#rows .asset');assert.equal(await p.locator('#rows .asset').count(),182);
 await p.locator('#diagnostics summary').click();await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-card').length===5);
 await p.locator('#diagnostic-category').selectOption('props');await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length===28);
 for(const id of ['dot-arch-bookcase','dot-town-market-stall']){
  await p.locator('#diagnostic-search').fill(id);assert.equal(await p.locator('.diagnostic-row').count(),2);
  assert.equal(await p.locator('.diagnostic-row .FAIL').count(),1);assert.equal(await p.locator('.diagnostic-row .PASS').count(),1);
  assert.match(await p.locator('.diagnostic-row').nth(1).innerText(),/替代候选/);
 }
 await p.locator('#diagnostic-search').fill('dot-teal-lancet');assert.match(await p.locator('.diagnostic-row').innerText(),/无地面阴影/);
 await p.locator('#diagnostic-search').fill('dot-arch-bookcase');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.screenshot({path:new URL('preview/quality-'+width+'.png',dir).pathname});assert.equal((await p.request.get(origin+'/quality-diagnostics/props/preview')).status(),200);
 await p.goto(origin+'/scene#scene-batch/'+receipt.batch+'/atom');await p.getByText('原子 · 道具边缘修复候选',{exact:true}).click();
 for(const [title,slug] of [['拱形书柜 · 边缘修复','arch-bookcase'],['青篷市集 · 边缘修复','market-stall']]){
  await p.getByText(title,{exact:true}).click();await p.waitForFunction(slug=>document.body.innerText.includes('art-source/scene-kit-v1/dot-prop-edge-repair-v2/'+slug+'-4x.png'),slug);
 }
 assert.deepEqual(errors,[]);results.push({width,rows:28,distinctOriginals:26,failOriginalsRetained:2,passingReplacementVersions:2,wallShadowNA:true,factoryFixedVersionsOpened:2,qualityNoOverflow:true,errors});
 await p.close();
}}finally{await browser.close();}
writeFileSync(new URL('preview/browser-review.json',dir),JSON.stringify(results,null,2)+'\n');console.log(results);
