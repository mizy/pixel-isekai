import {spawn} from 'node:child_process';import{chromium}from'playwright-core';import{pathToFileURL}from'node:url';import fs from'node:fs';import path from'node:path';import assert from'node:assert/strict';
const root=path.resolve('art-source/scene-kit-v1/dot-wall-atoms-20270101'),batch=JSON.parse(fs.readFileSync(root+'/build-receipt.json')).batch,assets=JSON.parse(fs.readFileSync(root+'/asset-manifest.json')).items,server=spawn(process.execPath,['tools/workbench/index.mjs','serve'],{env:{...process.env,STUDIO_PORT:'5264'},stdio:['ignore','pipe','pipe']});const report={batch,atoms:[],modules:[],html:[]};let browser;
try{
 await new Promise((ok,no)=>{server.stdout.on('data',b=>{if(String(b).includes('127.0.0.1:5264'))ok()});server.on('error',no);setTimeout(()=>no(Error('server timeout')),30000).unref()});
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:1120,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 const go=async type=>{await page.goto('http://127.0.0.1:5264/scene#scene-batch/'+batch+'/'+type);await page.waitForSelector('#scenePng')};
 const pick=async(id,term)=>{await page.fill('#filter',term);await page.locator('#library [data-key="batch-kit-'+id+'"]').click();await page.waitForFunction(id=>document.querySelector('#big').dataset.ready?.endsWith('/kit-'+id),id);await page.fill('#filter','')};
 await go('atom');
 for(const a of assets){await pick(a.id,a.name);const img=await page.locator('#scenePng').getAttribute('href');assert(img.includes('kit-'+a.id));report.atoms.push({id:a.id,realFactory:true,canonicalPng:img});}
 await page.screenshot({path:root+'/preview/factory-atoms.png'});
 await go('module');
 for(const a of assets)for(const w of ['frame','stone']){const id=a.id+'-'+w;await pick(id,a.name);report.modules.push({id,realFactory:true});}
 await page.screenshot({path:root+'/preview/factory-modules.png'});assert.equal(errors.length,0);await page.close();
 const offline=process.argv[2];assert(offline&&fs.existsSync(offline));assert.equal(fs.readdirSync(path.dirname(offline)).length,1,'portable folder contains external assets');
 for(const width of [1120,568]){const c=await browser.newContext({offline:true,viewport:{width,height:800}}),p=await c.newPage(),err=[],net=[];p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});await p.goto(pathToFileURL(offline).href);
 const images=await p.evaluate(async()=>{const ims=[...document.images].filter(i=>i.getAttribute('src'));await Promise.all(ims.map(i=>i.decode()));return ims.length});assert.equal(images,34);assert.equal(await p.locator('article.card').count(),8);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 await p.locator('[data-full]').first().click();await p.waitForFunction(()=>document.querySelector('#zoom').open&&document.querySelector('#zoom img').naturalWidth===256);await p.locator('#close').click();assert.equal(await p.locator('#zoom').evaluate(e=>e.open),false);assert.equal(err.length,0);assert.equal(net.length,0);report.html.push({width,images,zoom:true,noNetwork:true,errors:err});if(width===1120)await p.screenshot({path:root+'/preview/offline-review.png'});await c.close();}
 await browser.close();browser=null;
 fs.writeFileSync(root+'/verify-report.json',JSON.stringify(report,null,2)+'\n');console.log('actual factory',report.atoms.length,report.modules.length,'offline widths',report.html.length);
}finally{if(browser)await browser.close();server.kill()}
