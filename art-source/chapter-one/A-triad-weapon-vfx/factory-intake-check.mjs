import {spawn} from 'node:child_process';import {chromium} from 'playwright-core';import fs from 'node:fs';import path from 'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import {submissions} from '../../../tools/workbench/submissions.mjs';
const batches=['A-more-modular-swords','A-more-magic-foci','A-triad-weapon-vfx'],root=path.resolve('art-source/chapter-one'),manifest=submissions();assert.equal(manifest.errors.length,0);
const items=manifest.items.filter(x=>batches.some(b=>x.run.startsWith('candidate/'+b+'/')));assert.equal(items.length,14);
const server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5262'},stdio:['ignore','pipe','pipe']}),results=[],sha=b=>createHash('sha256').update(b).digest('hex');
let browser;
const save=()=>fs.writeFileSync(path.join(root,'A-triad-weapon-vfx','factory-intake-report.json'),JSON.stringify({mode:'real workbench candidate intake, no deployment; swords use actual heldArt, wand and effects standalone project previews',indexCount:manifest.items.length,indexErrors:manifest.errors,results},null,2)+'\n');
try{
 await new Promise((ok,no)=>{server.stdout.on('data',x=>{if(String(x).includes('127.0.0.1:5262'))ok()});server.stderr.on('data',x=>console.log(String(x)));server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox','--mute-audio']});
 for(const [width,height] of [[844,390],[568,320]]){
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});page.setDefaultTimeout(25000);
 const render=async frame=>{await page.locator('#seek').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},frame);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));return sha(await page.locator('#big').evaluate(c=>c.toDataURL()))};
 const swordHashes=new Set(),wandHashes=new Set();
 for(const item of items){
 const batch=item.run.split('/')[1],name=item.version;
 await page.goto('http://127.0.0.1:5262/weapon#'+item.run);await page.waitForFunction(run=>document.querySelector('#big')?.dataset.ready===run,item.run);
 const start=await render(0),mid=await render(480);
 if(batch==='A-more-modular-swords'){swordHashes.add(mid);assert.notEqual(start,mid);assert.equal(await page.locator('#direction option').count(),9)}
 else if(batch==='A-triad-weapon-vfx')assert.notEqual(start,mid);
 else wandHashes.add(mid);
 await page.locator('#big').evaluate(e=>e.scrollIntoView({block:'center'}));await page.screenshot({path:path.join(root,batch,'factory-intake-'+name+'-'+width+'.png')});
 results.push({width,height,run:item.run,kind:item.preview.kind,visibleFrame:mid,motionDifferent:start!==mid,errors:[...errors]});save();assert.equal(errors.length,0);console.log(width,name,'PASS');
 }
 assert.equal(swordHashes.size,4);assert.equal(wandHashes.size,4);await page.close();
 }
}finally{save();if(browser)await browser.close();server.kill()}
