import {createServer} from 'node:http';
import{studioFiles}from'./studio-server.mjs';
import{actorInventory}from'./actor-inventory.mjs';
import{chromium}from'playwright-core';
import{writeFileSync}from'node:fs';
const path='art-source/chapter-one/dot-creature-moonbud-rabbit-v1/',files=studioFiles();
const server=createServer(async(req,res)=>{if(req.url==='/history')return res.end('[]');if(req.url==='/actor-inventory'){res.setHeader('content-type','application/json');return res.end(JSON.stringify(await actorInventory()));}try{if(await files(req.url,res))return;res.writeHead(404);res.end()}catch(e){console.error(e);res.writeHead(500);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome'}),url='http://127.0.0.1:'+server.address().port,errors=[],rows=[];
try{const page=await browser.newPage({viewport:{width:1250,height:850}});page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errors.push(r.url())});page.setDefaultTimeout(12000);
 const key='candidate/dot-creature-moonbud-rabbit-v1/actor/moonbud_rabbit/dot-moonbud-rabbit-v1';
 for(const [width,height]of [[1250,850],[844,390]]){
  await page.setViewportSize({width,height});await page.goto(url+'/actor#'+key);await page.waitForFunction(k=>document.querySelector('#big')?.dataset.ready===k,key);
  const dirs=await page.locator('#direction option').evaluateAll(x=>x.map(e=>e.value).filter(Boolean));if(dirs.length!==8)throw Error('Need all 8 directions '+dirs);
  for(const clip of ['idle','walk','windup','attack','hurt']){await page.selectOption('#clip',clip);
   for(const dir of dirs){await page.selectOption('#direction',dir);await page.locator('#seek').evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input'))});await page.waitForTimeout(20);rows.push({width,height,clip,dir,ready:await page.locator('#big').evaluate((el,k)=>el.dataset.ready===k,key)});}
  }
  await page.selectOption('#clip','walk');await page.selectOption('#direction','right');await page.locator('#seek').evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input'))});await page.waitForTimeout(60);await page.locator('#big').screenshot({path:path+'studio-'+width+'.png'});
 }
}finally{await browser.close();server.close()}
writeFileSync(path+'studio-gate.json',JSON.stringify({rows,errors},null,2)+'\n');console.log('Actual studio',rows.length,'errors',errors);if(errors.length||rows.some(r=>!r.ready))process.exitCode=1;
