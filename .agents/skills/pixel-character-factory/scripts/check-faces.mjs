import {chromium} from 'playwright-core';
import {readFileSync,mkdtempSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
mkdirSync('.verify',{recursive:true});
const out=mkdtempSync(resolve('.verify','studio-faces-'));
console.log(out);
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
  for(const id of process.argv.length>2?process.argv.slice(2):['mira','roland']){
    const page=await browser.newPage({viewport:{width:1080,height:830}});
    page.setDefaultTimeout(9000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto('http://127.0.0.1:'+(process.env.STUDIO_PORT||5219)+'/actor#candidate/D.A4-expressions/actor/'+id+'/'+id+'-speak');
    await page.waitForSelector('#faceStyle');
    for(const [label,at] of [['both',116],['closed',0],['open',119],['blink',247],['think',350],['surprise',32]]){
      await page.selectOption('#faceStyle',label==='both'?'both':'anime');
      await page.selectOption('#mood',['think','surprise'].includes(label)?label:'speak');
      await page.locator('#seek').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('input',{bubbles:true}))},at);
      await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
      await page.locator('#big[data-ready]').screenshot({path:join(out,id+'-'+label+'.png')});
    }
    const screenshot=label=>readFileSync(join(out,id+'-'+label+'.png'));
    for(const label of ['open','blink','think','surprise'])assert(!screenshot('closed').equals(screenshot(label)),id+' '+label);
    await page.close();
  }
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'check.json'),JSON.stringify({errors}));
}finally{await browser.close()}
