import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {chromium} from 'playwright-core';import assert from 'node:assert/strict';
const root=path.resolve('art-source/chapter-one/A-npc-unified-review');const url=pathToFileURL(root+'/review.html').href;const results=[];
const b=await chromium.launch({channel:'chrome',headless:true});
try{for(const width of [1120,390]){
 const p=await b.newPage({viewport:{width,height:920}});const errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('data:')&&!r.url().startsWith('file:'))requests.push(r.url())});
 await p.goto(url);await p.locator('#mainimg').evaluate(i=>i.decode());
 const cards=p.locator('#actors button');assert.equal(await cards.count(),23);const ids=await cards.evaluateAll(c=>c.map(x=>x.dataset.actor));
 for(const id of ids){await p.locator('[data-actor="'+id+'"]').click();await p.locator('#mainimg').evaluate(i=>i.decode());for(const a of ['idle','walk','run','greet']){await p.locator('#action').selectOption(a);for(const dir of ['down','se','right','ne','up','nw','left','sw']){await p.locator('#dir').selectOption(dir);await p.locator('#mainimg').evaluate(i=>i.decode());assert.equal(await p.locator('#eight img').count(),8);}}}
 await p.locator('#turn').click();const old=await p.locator('#mainimg').getAttribute('src');await p.waitForTimeout(760);assert.notEqual(old,await p.locator('#mainimg').getAttribute('src'));await p.locator('#stop').click();await p.locator('#play').click();let motion=await p.locator('#mainimg').getAttribute('src');await p.waitForTimeout(420);assert.notEqual(motion,await p.locator('#mainimg').getAttribute('src'));await p.locator('#stop').click();
 await p.evaluate(async()=>{await Promise.all([...document.images].map(x=>x.decode()));if(document.documentElement.scrollWidth>innerWidth+1)throw Error('overflow')});
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:root+'/preview/unified-'+width+'.png'});
 assert.equal(errors.length,0,errors);assert.equal(requests.length,0,requests);results.push({width,actors:23,actions:4,directions:8,actualSelections:736,turnChanged:true,walkChanged:true,errors,requests});await p.close();
}
fs.writeFileSync(root+'/preview/portable-review.json',JSON.stringify(results,null,2)+'\n');console.log(results)
}finally{await b.close()}
