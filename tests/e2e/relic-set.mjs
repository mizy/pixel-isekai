import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = '.verify/relic-set';
await mkdir(out, { recursive:true });
const server = await preview({preview:{host:'127.0.0.1',port:0}});
const errors = [];
let browser;
try {
  browser = await chromium.launch({channel:'chrome',headless:true});
  for (const [width,height] of [[568,320],[844,390],[960,540]]) {
    const mouse = width > 900;
    const page = await browser.newPage({viewport:{width,height},hasTouch:!mouse});
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('requestfailed', r=>errors.push(r.url()));
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);
      g.debugGiveWeapon('apprentice_sword');
      g.debugPlay();
      g.fadeIn=0;
    });
    for(const marks of [[],['blade'],['brush'],['blade','brush']]){
      const damage=await page.evaluate(ids=>{
        const g=window.__pixelIsekai.game;
        g.debugPlay();
        g.pages.restore(ids);
        const hits=['sword','skill','fire'].map(source=>{
          const m=g.debugSpawnMonster('goblin',30,0,100);
          const before=m.hp;
          g.damageMonster(m,5,source,{kb:0,stun:0});
          return before-m.hp;
        });
        g.debugPanel(2);
        return hits;
      },marks);
      assert.deepEqual(damage,[marks.length===2?7:5,5,5]);
      for(const tab of [2,3]){
        if(tab===3)await page.evaluate(()=>window.__pixelIsekai.game.debugPanel(3));
        await page.waitForTimeout(160);
        await page.screenshot({path:out+'/'+width+'-'+(marks.join('-')||'none')+'-'+tab+'.png'});
      }
      console.log(width,marks,damage);
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  server.httpServer.closeAllConnections();
  await server.close();
}
