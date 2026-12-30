// Official factory fixed-frame four-direction comparison and actual-simulation
// contact sample. This is the factory, not a human or actual live-map playtest.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {createServer} from 'vite';import {chromium} from 'playwright-core';
const [batch,out]=process.argv.slice(2);
if(!batch||!out)throw Error('usage: batch out');
fs.mkdirSync(out,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],results=[];
try{
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]+'tools/art/factory/?batch='+batch+'&audit');
  await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.tap('#play');
  const proof=await p.evaluate(()=>window.report);
  const seek=async(frame)=>{
   await p.locator('#time').evaluate((slider,t)=>{slider.value=String(t);slider.dispatchEvent(new Event('input'))},frame);
   await p.waitForFunction(t=>parseInt(document.querySelector('output').value)===t+1,frame);
  };
  for(const stage of ['sword','phase2_sword'])for(const ver of ['original','candidate']){
   const id=ver+'-'+stage;const report=proof.find(q=>q.id===id);assert.ok(report?.checks>0);
   await p.selectOption('#asset',id);
   for(const action of ['windup','attack']){
    const clip=stage+'_'+action;await p.selectOption('#clip',clip);
    for(const frame of (action==='windup'?[8,12,16]:[0,4,8])){
     await seek(frame);
     const file=[width,id,clip,frame].join('-')+'.png';
     await p.screenshot({path:out+'/'+file});
     results.push({width,id,clip,frame,file,directions:['left','down','right','up'],scope:'official authored fixed-frame render'});
    }
   }
   const hit=report.hits.find(h=>h.clip===stage+'_attack');
   assert.ok(hit,'no actual '+stage+' contact in native replay');
   await p.tap('#duel');
   await seek(hit.tick);
   const live=await p.locator('#live-clip').textContent();assert.equal(live,stage+'_attack');
   const file=[width,id,'actual-contact',hit.tick].join('-')+'.png';await p.screenshot({path:out+'/'+file});
   results.push({width,id,clip:live,tick:hit.tick,damage:hit.damage,file,scope:'native simulation contact'});
   await p.tap('#duel');
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);
}finally{
 fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors},null,2)+'\n');
 await browser.close();await server.close();
}
console.log('PASS fixed authored four-view pose and native contact samples',results.length);
