import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import fs from 'node:fs';import path from 'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';const sha=b=>createHash('sha256').update(b).digest('hex');
const dir=path.resolve('art-source/chapter-one/A-more-shields'),manifest=JSON.parse(fs.readFileSync(dir+'/review-manifest.json'));
const browser=await chromium.launch({headless:true,executablePath:process.env.DOT_CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const report=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(dir+'/review.html').href); await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('FPS'));
 await page.locator('#play').click(); let tests=[];
 for(const [id,gears] of Object.entries(manifest))for(const [name,info] of Object.entries(gears)){
  await page.locator('#motif').selectOption(id);await page.locator('#gear').selectOption(name);await page.waitForFunction(x=>document.querySelector('#seek').max===String(x-1),info.count);await page.waitForTimeout(80);
  const first=sha(await page.locator('#stage').screenshot());await page.locator('#seek').evaluate((e,n)=>{e.value=String(n);e.dispatchEvent(new Event('input',{bubbles:true}))},Math.floor(info.count/2));
  const mid=sha(await page.locator('#stage').screenshot());assert.notEqual(first,mid,id+' '+name);
  await page.locator('#step').click();const stepped=sha(await page.locator('#stage').screenshot());assert.notEqual(mid,stepped,id+' '+name+' step');
  tests.push({id,gear:name,frameCount:info.count,midDistinct:true,stepDistinct:true});
 }
 await page.locator('#motif').selectOption('ember-crown');await page.locator('#gear').selectOption('sun-pavise');await page.waitForTimeout(120);
 await page.locator('#slow').click();assert.equal(await page.locator('#slow').innerText(),'原速 1×');
 await page.locator('#play').click();await page.waitForTimeout(180);const a=sha(await page.locator('#stage').screenshot());await page.waitForTimeout(180);const b=sha(await page.locator('#stage').screenshot());assert.notEqual(a,b);
 await page.locator('#play').click();const body=await page.evaluate(()=>({content:document.documentElement.scrollWidth,view:innerWidth}));assert.equal(body.content,body.view);assert.equal(errors.length,0);
 await page.screenshot({path:dir+'/review-'+width+'x'+height+'.png'});report.push({width,height,tests,slowPlayback:true,errors,body});
 fs.writeFileSync(dir+'/browser-check.json',JSON.stringify(report,null,2)+'\n');console.log(width,height,tests.length,'PASS');await page.close();
}}finally{await browser.close()}
