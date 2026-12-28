import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = '.verify/weapon-copies';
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
    const box=await page.locator('canvas').first().boundingBox();
    const tap=async(x,y)=>{
      await tapPanel(page,box,x,y,mouse);
      await page.waitForTimeout(220);
    };
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);
      for(const id of ['apprentice_sword','iron_sword','gale_dualblade'])g.debugGiveWeapon(id);
      g.debugPlay();
      g.fadeIn=0;
      g.inventory.grant({coin:200,ear:30,gel:30,herb:30});
      g.openForge();
    });
    const state=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return {serial:g.equipment.copies?.selected,rank:g.levels[g.equipment.weapon],name:g.weaponDef().name,
        coins:g.items.coin,choice:g.weaponChoice,msg:g.forgeMsg};
    });
    await page.waitForTimeout(250);
    for(const [row,id,serial] of [[1,'铁剑',8],[2,'疾风双刃',9]]){
      await tap(91,54+row*21);
      await tap(350,221);
      const made=await state();
      console.log(width,made);
      assert.equal(made.serial,serial);
      assert.equal(made.rank,0);
      assert.ok(made.name.includes(id));
      await tap(350,221);
      assert.deepEqual(await state(),made);
      await tap(91,54+(row+2)*21);
      await page.screenshot({path:out+'/'+width+'-upgrade-'+serial+'.png'});
      await tap(350,221);
      assert.equal((await state()).rank,1);
    }
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('load failed');
      g.debugPlay();g.fadeIn=0;
      for(let i=0;i<6;i++)g.gear.collectSpear(()=>0,'elite');
      g.debugPanel(2);g.skillSel=0;
    });
    assert.equal((await state()).serial,9);
    assert.equal((await state()).rank,1);
    await tap(216,209);
    assert.equal((await state()).choice,9);
    await page.screenshot({path:out+'/'+width+'-page2.png'});
    await tap(216,209);
    await tap(123,205);
    assert.equal((await state()).choice,7);
    await page.screenshot({path:out+'/'+width+'-compare.png'});
    await tap(390,232);
    assert.equal((await state()).serial,8);
    assert.equal((await state()).rank,1);
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await server.close();
}
