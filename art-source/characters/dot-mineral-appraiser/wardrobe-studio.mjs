import {createServer} from 'node:http';
import{studioFiles}from'../../../tools/workbench/studio-server.mjs';
import{actorInventory}from'../../../tools/workbench/actor-inventory.mjs';
import{chromium}from'playwright-core';
import{writeFileSync}from'node:fs';
import assert from'node:assert/strict';
const path='art-source/characters/dot-mineral-appraiser/preview/wardrobe-fit/',files=studioFiles();
const server=createServer(async(req,res)=>{if(req.url==='/history')return res.end('[]');if(req.url==='/actor-inventory'){res.setHeader('content-type','application/json');return res.end(JSON.stringify(await actorInventory()));}try{if(await files(req.url,res))return;res.writeHead(404);res.end()}catch(e){console.error(e);res.writeHead(500);res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome'}),url='http://127.0.0.1:'+server.address().port,errors=[],rows=[];
try{
 const page=await browser.newPage({viewport:{width:1250,height:850}});page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(String(e)));page.on('response',r=>{if(r.status()>=400&&!r.url().endsWith('favicon.ico'))errors.push(r.url())});page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await page.goto(url+'/actor');await page.waitForSelector('#big[data-ready="actor-mira"]');
 const query=page.locator('.actorRack input'),filter=page.locator('.actorRack select');
 const choose=async key=>{await query.fill(key);const p=page.locator('[data-part="'+key+'"]');await p.waitFor({state:'visible'});await p.click();assert.equal(await p.getAttribute('aria-pressed'),'true');};
 const caps=await page.locator('[data-npc]').evaluateAll(n=>n.map(x=>x.dataset.npc));assert(caps.includes('vera')&&caps.includes('bain'));
 for(const[width,height]of [[1250,850],[844,390]])for(const id of ['vera','bain']){
  await page.setViewportSize({width,height});await page.locator('#filter').fill('');await page.locator('[data-npc="'+id+'"]').click();await page.waitForSelector('#big[data-ready="actor-'+id+'"]');
  await filter.selectOption('全部');await page.selectOption('#direction','down');await page.selectOption('#clip','idle');await page.locator('#pause').click();
  const pixels=()=>page.locator('#big').evaluate(c=>c.toDataURL());await page.waitForTimeout(100);const before=await pixels();
  await choose('coat/dot-mineral-appraiser-coat-wardrobe');await choose('socks/dot-mineral-appraiser-socks-wardrobe');await page.waitForTimeout(100);const after=await pixels();
  assert.notEqual(after,before);assert.equal(await page.inputValue('#wardrobeSet'),'custom');
  for(const clip of ['idle','walk','run','cast']){await page.selectOption('#clip',clip);for(const dir of ['down','se','right','ne','up','nw','left','sw']){await page.selectOption('#direction',dir);await page.locator('#seek').evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input'))});await page.waitForTimeout(20);rows.push({width,height,id,clip,dir,ready:await page.locator('#big').evaluate((e,uid)=>e.dataset.ready==='actor-'+uid,id)});}}
  await page.selectOption('#direction','down');await page.selectOption('#clip','idle');await page.waitForTimeout(60);await page.locator('#big').screenshot({path:path+'studio-'+id+'-'+width+'.png'});
 }
 // Original artistic outfit remains a separate selection, not overwritten by the fit.
 await page.setViewportSize({width:1250,height:850});await page.locator('#filter').fill('');await page.locator('[data-npc="ruins_scholar"]').click();await page.waitForSelector('#big[data-ready="actor-ruins_scholar"]');await filter.selectOption('全部');
 for(const s of ['face','hair','coat','skirt','socks','shoes'])await choose(s+'/dot-mineral-appraiser-'+s);await query.fill('');const hat=page.locator('.actorRack summary[data-slot="hat"]');if(!await hat.evaluate(n=>n.parentElement.open))await hat.click();await hat.locator('..').getByRole('button',{name:'无',exact:true}).click();assert((await hat.innerText()).includes('无'));await page.selectOption('#clip','walk');await page.selectOption('#direction','right');await page.waitForTimeout(100);await page.locator('#big').screenshot({path:path+'studio-original.png'});
}finally{await browser.close();server.close();}
writeFileSync(path+'studio-report.json',JSON.stringify({rows,errors},null,2)+'\n');console.log('Actual studio combinations',rows.length,'errors',errors);if(errors.length||rows.some(r=>!r.ready))process.exitCode=1;
