import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const server=await createServer({server:{host:'127.0.0.1',port:0}});
await server.listen();
const browser=await chromium.launch({channel:'chrome'}),errors=[];
try {
  const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await page.goto(server.resolvedUrls.local[0]+'tools/art/factory/?moves');
  await page.waitForSelector('body[data-ready="1"]');
  const ids=await page.locator('#weapon option').evaluateAll(nodes=>nodes.map(n=>n.value));
  assert.ok(ids.includes('relic')&&ids.includes('iron_sword'));
  let count=0;
  await mkdir('.verify/factory-moves',{recursive:true});
  for(const id of ids){
    await page.selectOption('#weapon',id);
    const buttons=page.locator('nav button');
    const n=await buttons.count();
    assert.equal(n,id==='relic'?3:4);
    for(let i=1;i<n;i++){
      await buttons.nth(i).tap();
      await page.tap('#contact');
      for(const dir of ['right','left','up','down']){
        await page.selectOption('#dir',dir);
        assert.equal(await page.locator('canvas').getAttribute('data-rig'),'live');
        assert.equal(await page.locator('#phase').innerText(),'出手');
        count++;
        if(dir==='right')await page.screenshot({path:'.verify/factory-moves/'+id+i+'.png'});
      }
    }
  }
  for(const [width,height] of [[844,390],[568,320]]){
    await page.setViewportSize({width,height});
    await page.selectOption('#weapon','relic');
    await page.selectOption('#dir','right');
    await page.tap('#contact');
    await page.tap('#bones');
    const t=async()=>Number(await page.locator('#time').inputValue());
    const contact=await t();
    await page.tap('#prev');
    assert.ok(await t()<contact);
    await page.tap('#step');
    assert.ok(Math.abs(await t()-contact)<1e-6);
    assert.deepEqual(await page.evaluate(()=>[document.body.scrollWidth,document.body.scrollHeight]),[width,height]);
    await page.screenshot({path:'.verify/factory-moves/console'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log(count,'poses checked, 2 landscape layouts');
} finally {
  await browser.close();
  await server.close();
}
