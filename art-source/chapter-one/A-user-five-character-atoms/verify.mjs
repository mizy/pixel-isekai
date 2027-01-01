import {chromium} from 'playwright-core';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname));const browser=await chromium.launch({channel:'chrome',headless:true});const report=[];
try{
for(const w of [1120,390]){const p=await browser.newPage({viewport:{width:w,height:900},offline:true}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
await p.goto(pathToFileURL(root+'/review.html').href);await p.locator('#body img').first().waitFor();assert.equal(await p.locator('#body img').count(),5);
const before=await p.locator('#tavern_singer-body').getAttribute('src');await p.locator('#step').click();assert.notEqual(await p.locator('#tavern_singer-body').getAttribute('src'),before);
let controls=0;for(const a of ['idle','walk','run','greet']){await p.locator('#act').selectOption(a);for(const dir of ['down','se','right','ne','up','nw','left','sw']){await p.locator('#dir').selectOption(dir);await p.locator('#body img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));controls++;}}
let expressionControls=0;for(const a of ['speak','think','surprise']){await p.locator('#mood').selectOption(a);for(let i=0;i<5;i++){await p.locator('#stepP').click();await p.locator('#portrait img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));expressionControls++}}
let cells=0,bindings=0;for(const id of ['tavern_singer','tower_scribe','market_perfumer','forest_scout','portal_keeper']){await p.locator('#who').selectOption(id);await p.locator('#atoms img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));cells+=await p.locator('#atoms .cell').count();bindings+=await p.locator('#atoms img').count()}
assert.equal(cells,140);assert.equal(bindings,239);await p.locator('#play').click();const current=await p.locator('#tavern_singer-body').getAttribute('src');await p.waitForFunction(s=>document.querySelector('#tavern_singer-body').getAttribute('src')!==s,current);await p.locator('#play').click();
await p.locator('#who').selectOption('tavern_singer');await p.locator('#act').selectOption('idle');await p.locator('#dir').selectOption('down');assert.equal(errors.length,0,JSON.stringify(errors));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await p.screenshot({path:root+'/preview/offline-'+w+'.png',fullPage:true});report.push({width:w,controls,expressionControls,cells,bindings,errors});await p.close();}}
finally{await browser.close()}
fs.writeFileSync(root+'/preview/offline-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
