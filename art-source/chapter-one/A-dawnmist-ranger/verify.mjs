import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const r=path.resolve('art-source/chapter-one/A-dawnmist-ranger'),browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});const result=[];
try{
for(const width of [1120,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:850}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true');
  const cv=p.locator('#avatar'),hash=()=>cv.evaluate(e=>e.toDataURL());
  await p.locator('#seek').evaluate(e=>{e.value=2;e.dispatchEvent(new Event('input',{bubbles:true}))});let base=await hash();const hashes=[];
  for(const dir of ['down','se','right','ne','up','nw','left','sw']){
    await p.locator('#dir').selectOption(dir);await p.waitForFunction(dir=>document.querySelector('#avatar').dataset.dir===dir,dir);await p.locator('#seek').evaluate(e=>{e.value=6;e.dispatchEvent(new Event('input',{bubbles:true}))});hashes.push(await hash())
  }
  assert.equal(new Set(hashes).size,8);await p.locator('#dir').selectOption('se');
  for(const a of ['run','cut0','cast','idle']){
    await p.locator('#action').selectOption(a);await p.waitForFunction(a=>document.querySelector('#avatar').dataset.action===a,a);
    await p.locator('#seek').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input',{bubbles:true}))});let first=await hash();
    await p.locator('#seek').evaluate(e=>{e.value=11;e.dispatchEvent(new Event('input',{bubbles:true}))});assert.notEqual(first,await hash())
  }
  const mixes=[];
  for(const m of ['silver','coatBase','basePants','coatEmber','emberPants','old']){
    await p.locator('#mix').selectOption(m);await p.waitForFunction(m=>document.querySelector('#avatar').dataset.combo===m,m);await p.locator('#seek').evaluate(e=>{e.value=1;e.dispatchEvent(new Event('input',{bubbles:true}))});mixes.push(await hash());
  }
  assert.equal(new Set(mixes).size,6);await p.locator('#mix').selectOption('silver');await p.waitForFunction(()=>document.querySelector('#avatar').dataset.combo==='silver');await p.locator('#play').click();let v=await hash();await p.waitForTimeout(200);assert.notEqual(v,await hash());await p.locator('#play').click();
  assert.equal(await p.locator('.atom').count(),17);await p.locator('.atom').first().click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);await p.locator('#close').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(errors.length+net.length,0);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.push({width,eightDirections:true,fourActions:true,sixMixes:true,realPlayback:true,seventeenSources:true,zoom:true,errors,net});await c.close();
}
}finally{await browser.close();fs.writeFileSync(r+'/preview/verify-report.json',JSON.stringify(result,null,2)+'\n')}
console.log('offline PASS',result.length)
