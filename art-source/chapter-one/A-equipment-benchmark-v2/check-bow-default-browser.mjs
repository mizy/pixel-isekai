import {chromium} from 'playwright-core';import assert from 'node:assert/strict';import {writeFileSync} from 'node:fs';
const origin=process.env.DOT_WORKBENCH_ORIGIN??'http://127.0.0.1:5296',out=new URL('preview/',import.meta.url),b=await chromium.launch({channel:'chrome',headless:true}),results=[];
try{for(const [width,height] of [[1440,900],[390,844]]){
 const p=await b.newPage({viewport:{width,height}}),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400&&!r.url().includes('favicon'))errors.push(r.url()+':'+r.status());});
 await p.goto(origin+'/quality');await p.waitForSelector('#rows .asset');assert.equal(await p.locator('#rows .asset').count(),182);
 await p.locator('#diagnostics summary').click();await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-card').length===5);
 await p.locator('#diagnostic-category').selectOption('equipment');await p.waitForFunction(()=>document.querySelectorAll('.diagnostic-row').length===28);
 assert.match(await p.locator('#diagnostic-detail').innerText(),/替换弓候选未覆盖；不计入装备原子统计/);
 assert.equal(await p.getByText('默认弓视觉对照（不计分）',{exact:true}).count(),1);
 for(const [name,mime] of [['bow-control-report','application/json'],['bow-control-preview','image/png']]){const r=await p.request.get(origin+'/quality-diagnostics/equipment/'+name);assert.equal(r.status(),200);assert(r.headers()['content-type'].includes(mime));}
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);await p.screenshot({path:new URL('bow-quality-'+width+'.png',out).pathname});
 results.push({width,characters:182,equipmentRows:28,defaultBowEvidence:true,candidateBow:'NOT_COVERED',noOverflow:true,errors});await p.close();
}}finally{await b.close();}
writeFileSync(new URL('bow-browser-review.json',out),JSON.stringify(results,null,2)+'\n');console.log(results);
