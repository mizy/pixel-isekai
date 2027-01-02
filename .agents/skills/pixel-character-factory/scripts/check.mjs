import { chromium } from 'playwright-core';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

const id = process.argv[2] ?? 'mira';
assert(/^[a-z][a-z0-9_-]+$/.test(id));
const candidate=process.argv.includes('--candidate');
const url = 'http://127.0.0.1:' + (process.env.STUDIO_PORT || 5219) + '/actor#'+(candidate?'resident-':'actor-') + id;
mkdirSync('.verify',{recursive:true});
const out = mkdtempSync(resolve('.verify',id+'-studio-'));
console.log(out);
const browser = await chromium.launch({channel:'chrome'});
const errors = [];
try {
  for (const [width,height] of [[1280,850],[844,390]]) {
    const touch = width < 1000;
    const p = await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch});
    p.setDefaultTimeout(8000);
    const resources = new Set();
    p.on('pageerror', e=>errors.push(e.message));
    p.on('console', m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('response', r=>{
      if(r.status()>=400)errors.push(r.url());
      if(r.ok())resources.add(new URL(r.url()).pathname);
    });
    await p.goto(url);
    await p.waitForSelector('#big[data-ready]');
    if(candidate) {
      for(const ext of ['webp','json'])assert(
        [...resources].some(path=>path.startsWith('/resident-preview/')&&path.endsWith('/'+id+'.'+ext)));
    } else {
      assert(resources.has('/assets/actors/catalog.json'));
      assert([...resources].some(path=>path.startsWith('/assets/actors/parts/')&&path.endsWith('.png')));
      assert(![...resources].some(path=>path.startsWith('/assets/actors/parts/')&&path.endsWith('.webp')));
    }
    const directions = await p.getAttribute('#direction','data-views');
    assert.equal(directions,'down,se,right,ne,up,nw,left,sw');
    const actions = await p.locator('#clip option').evaluateAll(rows=>rows.map(o=>o.value).filter(Boolean));
    const animal=(await p.innerText('#mode')).includes('四足');
    for(const key of ['run','walk','idle','jump','greet','bow',...(animal?[]:['cut0','cut1','cut2'])])assert(actions.includes(key));
    for(const key of touch?['run']:actions){
      await p.selectOption('#clip',key);
      await p.locator('#seek').evaluate((el,at)=>{
        el.value=at;
        el.dispatchEvent(new Event('input',{bubbles:true}));
      },key==='run'?500:410);
      await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      assert(await p.locator('#big[data-ready]').count(),key);
      await p.locator('#big').screenshot({path:join(out,width+'-'+key+'.png')});
    }
    await p.click('#practice');
    const state = action=>p.waitForFunction(a=>document.querySelector('#stageCanvas').dataset.action===a,action);
    await state('idle');
    if(touch){
      const box=await p.locator('#stick').boundingBox();
      const cdp=await p.context().newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
        {id:1,x:box.x+box.width*.74,y:box.y+box.height*.74}]});
      await state('run');
      assert.equal(await p.getAttribute('#stageCanvas','data-direction'),'se');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await p.tap('[data-key=k]');
    }else{
      await p.keyboard.down('d');await p.keyboard.down('s');
      await state('run');
      await p.waitForSelector('#stageCanvas[data-direction=se]');
      await p.keyboard.press('k');
    }
    await state('jump');
    await p.screenshot({path:join(out,width+'-practice.png')});
    console.log({width,actions:actions.length,directions});
    await p.close();
  }
  assert.deepEqual(errors,[]);
  writeFileSync(join(out,'check.json'),JSON.stringify({url,errors}));
} finally {
  await browser.close();
}
