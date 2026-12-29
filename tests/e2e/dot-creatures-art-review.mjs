// Real project art-factory UI, inspect authored key poses and native fight
// replays without duplicating the renderer, sampling code or registration.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {createServer} from 'vite';import {chromium} from 'playwright-core';
const [batch,itemId,out]=process.argv.slice(2);
if(!batch||!itemId||!out)throw Error('usage: batch id out');
fs.mkdirSync(out,{recursive:true});
const rig=JSON.parse(fs.readFileSync('.verify/art-factory/'+batch+'/'+itemId+'/creature.json'));
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false,watch:null},logLevel:'error'});
await server.listen();const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[],results=[];
try{
 for(const [width,height]of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]+'tools/art/factory/?batch='+batch+'&audit');
  await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.tap('#play');await p.selectOption('#asset',itemId);
  const proof=await p.evaluate(()=>window.report);assert.ok(proof.some(x=>x.id===itemId&&x.checks>0));
  const shots=[];
  for(const c of rig.clips){
   await p.selectOption('#clip',c.id);
   const frames=c.id==='attack'?[0,Math.floor(.75*(c.frames-1))-1,Math.round(.75*(c.frames-1)),c.frames-1]:c.id==='walk'?[0,Math.floor(c.frames/4),Math.floor(c.frames*3/4)]:c.id==='windup'?[c.frames-1]:c.id==='idle'?[Math.floor(c.frames/2)]:c.id==='hurt'?[4]:[4,c.frames-1];
   for(const frame of frames){
    await p.locator('#time').evaluate((b,f)=>{b.value=String(f);b.dispatchEvent(new Event('input'))},frame);
    await p.waitForFunction(f=>parseInt(document.querySelector('output').value)===f+1,frame);
    const name=width+'-'+c.id+'-'+frame+'.png';await p.screenshot({path:out+'/'+name});shots.push({clip:c.id,frame,file:name});
   }
  }
  results.push({width,height,shots,proof});await p.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS native factory UI key pose visual capture');
}finally{
 fs.writeFileSync(out+'/receipt.json',JSON.stringify({batch,itemId,results,errors,scope:'actual official factory UI; extra motions may be review-only, no claim natural event'},null,2)+'\n');await browser.close();await server.close()
}
