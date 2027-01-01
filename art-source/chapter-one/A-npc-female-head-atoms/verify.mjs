import {chromium} from 'playwright-core';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname));const browser=await chromium.launch({channel:'chrome',headless:true});const report=[];
try{for(const w of [1120,390]){const page=await browser.newPage({viewport:{width:w,height:900},offline:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
await page.goto(pathToFileURL(root+'/review.html').href);await page.locator('#cards img').first().waitFor();
const before=await page.locator('#rosa-after').getAttribute('src');await page.locator('#next').click();assert.notEqual(await page.locator('#rosa-after').getAttribute('src'),before);
let controls=0;
for(const a of ['idle','walk','run','greet']){await page.locator('#action').selectOption(a);for(const d of ['down','se','right','ne','up','nw','left','sw']){await page.locator('#direction').selectOption(d);await page.locator('#cards img').evaluateAll(async imgs=>Promise.all(imgs.map(i=>i.decode())));controls++;}}
for(const a of ['rosa','vera','aila','lake_watcher']){await page.locator('#actor').selectOption(a);await page.locator('.raw img').evaluateAll(async imgs=>Promise.all(imgs.map(i=>i.decode())));assert.equal(await page.locator('.raw img').count(),10);}
await page.locator('#mix img').evaluateAll(async imgs=>Promise.all(imgs.map(i=>i.decode())));assert.equal(await page.locator('#mix img').count(),16);
await page.locator('#play').click();const f=await page.locator('#frame').textContent();await page.waitForFunction(f=>document.querySelector('#frame').textContent!==f,f);await page.locator('#play').click();await page.locator('#actor').selectOption('rosa');await page.locator('#action').selectOption('idle');await page.locator('#direction').selectOption('down');
assert.equal(errors.length,0,JSON.stringify(errors));assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:root+'/preview/offline-'+w+'.png',fullPage:true});report.push({width:w,controls,parts:40,mixes:16,errors});await page.close();}}finally{await browser.close()}
fs.writeFileSync(root+'/preview/offline-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
