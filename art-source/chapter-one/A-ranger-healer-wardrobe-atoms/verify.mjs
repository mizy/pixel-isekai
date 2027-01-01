import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const r=path.resolve('art-source/chapter-one/A-ranger-healer-wardrobe-atoms'),browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});const result=[];
try{
for(const width of [1120,390]){
  const c=await browser.newContext({offline:true,viewport:{width,height:850}}),p=await c.newPage(),errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',x=>{if(/^https?:/.test(x.url()))net.push(x.url())});await p.goto(pathToFileURL(process.argv[2]).href);await p.waitForFunction(()=>document.body.dataset.ready==='true');
  const cv=p.locator('#avatar'),hash=()=>cv.evaluate(e=>e.toDataURL()),seek=async n=>{await p.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},n);return hash()};
  let hashes=[];for(const dir of ['down','se','right','ne','up','nw','left','sw']){await p.locator('#dir').selectOption(dir);await p.waitForFunction(d=>document.querySelector('#avatar').dataset.dir===d,dir);hashes.push(await seek(1))}
  assert.equal(new Set(hashes).size,8);
  await p.locator('#dir').selectOption('se');for(const a of ['idle','run','cut0','cast']){await p.locator('#action').selectOption(a);await p.waitForFunction(a=>document.querySelector('#avatar').dataset.action===a,a);assert.notEqual(await seek(0),await seek(2))}
  await p.locator('#action').selectOption('idle');hashes=[];
  for(const hat of ['trail-vest','moon-blouse'])for(const shoe of ['trail-skirt','moon-skirt']){
    await p.locator('#hat').selectOption(hat);await p.locator('#shoe').selectOption(shoe);await p.waitForFunction(id=>document.querySelector('#avatar').dataset.combo===id,hat+'--'+shoe);hashes.push(await seek(1));
  }
  assert.equal(new Set(hashes).size,4);
  await p.locator('#motion').click();await p.waitForFunction(()=>document.querySelector('#avatar').dataset.continuous==='true');assert.notEqual(await seek(0),await seek(11));await p.locator('#play').click();const old=await hash();await p.waitForTimeout(280);assert.notEqual(old,await hash());await p.locator('#play').click();
  assert.equal(await p.locator('.atom').count(),30);await p.locator('.atom img').first().click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);await p.locator('#close').click();
  await p.locator('#moon').click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').complete);await p.locator('#close').click();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(errors.length+net.length,0,errors);await p.screenshot({path:r+'/preview/offline-'+width+'.png',fullPage:true});result.push({width,eightDirections:true,fourActions:true,independentCoatSkirtCombos:true,nativePlayback:true,thirtySources:true,zoom:true,errors,net});await c.close()
}
}finally{await browser.close();fs.writeFileSync(r+'/preview/offline-report.json',JSON.stringify(result,null,2)+'\n')}
console.log('offline PASS',result.length)
