import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {chromium} from 'playwright-core';import assert from 'node:assert/strict';
const root=path.resolve('art-source/chapter-one/A-npc-occupational-gear'),url=pathToFileURL(root+'/review.html').href;
const b=await chromium.launch({channel:'chrome',headless:true});const results=[];
try{for(const width of [1120,390]){
 const p=await b.newPage({viewport:{width,height:920}});let errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('data:')&&!r.url().startsWith('file:'))requests.push(r.url())});
 await p.goto(url);await p.locator('#after').evaluate(i=>i.decode());
 for(const id of ['geln','balo','pip']){
  await p.locator('button[data-actor="'+id+'"]').click();
  for(const action of ['idle','walk','run','greet']){
   await p.locator('#action').selectOption(action);
   for(const direction of ['down','se','right','ne','up','nw','left','sw']){
    await p.locator('#dir').selectOption(direction);await p.locator('#after').evaluate(i=>i.decode());
    assert.notEqual(await p.locator('#before').getAttribute('src'),await p.locator('#after').getAttribute('src'));
   }
  }
 }
 await p.locator('#play').click();const old=await p.locator('#after').getAttribute('src');await p.waitForTimeout(220);assert.notEqual(old,await p.locator('#after').getAttribute('src'));await p.locator('#stop').click();
 for(const id of ['ranger','balo']){await p.locator('[data-mix="'+id+'"]').click();await p.locator('#mixAction').selectOption('walk');assert.equal(await p.locator('#mixEight img').count(),8)}
 assert.equal(await p.locator('#parts img').count(),95);assert.equal(await p.locator('#atlas img').count(),4);
 await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));if(document.documentElement.scrollWidth>innerWidth+1)throw Error('horizontal overflow')});
 await p.locator('[data-actor="geln"]').click();await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:root+'/preview/review-'+width+'.png'});
 assert.equal(errors.length,0);assert.equal(requests.length,0);results.push({width,actors:3,directions:8,actions:4,rawParts:95,sourceSheets:4,mixedActors:2,actualMotionChanged:true,errors,requests});await p.close();
 }
 fs.writeFileSync(root+'/preview/portable-report.json',JSON.stringify(results,null,2)+'\n');console.log(results);
}finally{await b.close()}
