// Actual browser review against local benchmark artifacts. Start workbench separately.
import {chromium} from 'playwright-core';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const origin=process.argv[2]??'http://127.0.0.1:5219';
const batch=process.argv[3]??'dot-v2-m4-final';
const out=process.argv[4]??'.verify/workbench/quality-ui';
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
mkdirSync(out,{recursive:true});
const q=await fetch(origin+'/quality-data/'+batch+'/summary').then(r=>r.json());
assert(q.assetCount>1);
const sample=q.assets.find(a=>a.id==='dot-rosa-hair')??q.assets[0],errors=[],checks=[];
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 for(const [width,height] of [[1440,900],[390,844]]){
  const p=await browser.newPage({viewport:{width,height}});
  p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+':'+r.status());});
  await p.goto(origin+'/quality');await p.waitForSelector('#rows .asset');
  await p.locator('#run').selectOption(batch);
  await p.waitForFunction(n=>document.querySelector('#count')?.textContent===n+' / '+n,q.assetCount);
  await p.locator('#search').fill(sample.id);await p.locator('#rows .asset').first().click();
  await p.waitForFunction(id=>document.querySelector('.detail-title')?.textContent===id,sample.id);
  await p.waitForFunction(()=>{const c=document.querySelector('canvas');if(!c)return false;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((v,i)=>i%4===3&&v>0);});
  const expected=sample.score??sample.candidateScore??sample.observedScore;
  assert.equal(await p.locator('.score-large').innerText(),expected.toFixed(1));
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.screenshot({path:out+'/'+width+'.png'});
  await p.locator('#detail').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/'+width+'-detail.png'});
  await p.locator('#search').fill('no-such-asset-xxxxxxxx');assert.equal(await p.locator('#rows .asset').count(),0);
  await p.locator('#search').fill('');assert.equal(await p.locator('#rows .asset').count(),q.assetCount);
  checks.push({width,height,batch,rows:q.assetCount,asset:sample.id,score:expected,evidence:true,noOverflow:true,emptyFilter:true});
  await p.close();
 }
 assert.deepEqual(errors,[]);
 writeFileSync(out+'/report.json',JSON.stringify({checks,errors},null,2));
 console.log(checks);
}finally{await browser.close();}
