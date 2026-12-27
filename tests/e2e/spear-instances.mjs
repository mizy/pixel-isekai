import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = '.verify/spear-instances';
await mkdir(out, { recursive:true });
const server = await preview({preview:{host:'127.0.0.1',port:0}});
const errors = [];
let browser;
try {
  browser = await chromium.launch({channel:'chrome',headless:true});
  for (const [width,height] of [[568,320],[844,390],[1280,720]]) {
    const mouse = width > 900;
    const page = await browser.newPage({viewport:{width,height},hasTouch:!mouse});
    page.on('pageerror', e=>errors.push(e.message));
    page.on('console', m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('requestfailed', r=>errors.push(r.url()));
    page.on('response', r=>{if(r.status()>=400)errors.push(r.url())});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(()=>{
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2,true);
      g.debugGiveWeapon('apprentice_sword');
      g.gear.restore({...g.gear.read(),ownedWeapons:['apprentice_sword','traveler_spear'],
        equipment:{...g.equipment,weapon:'traveler_spear',finds:{rolls:['edge1'],selected:'edge1'}}});
      g.gear.collectSpear(()=>0,'elite');
      g.fadeIn=0;
      g.debugPanel(2);
      g.skillSel=0;
    });
    const box = await page.locator('canvas').first().boundingBox();
    for (const target of [2,1,2]) {
      await tapPanel(page,box,34,159,mouse);
      await page.waitForTimeout(180);
      const pair = await page.evaluate(()=>{
        const v=window.__pixelIsekai.game.buildInventory();
        return [v.current,v.choices[v.choice]].map(i=>[i.serial,i.name,i.damage]);
      });
      assert.deepEqual(pair.map(i=>i[0]),[3-target,target]);
      assert.deepEqual(pair[0].slice(1),pair[1].slice(1));
      await page.screenshot({path:out+'/'+width+'.png'});
      await tapPanel(page,box,356,235,mouse);
      await page.waitForFunction(n=>window.__pixelIsekai.game.equipment.finds.selectedSerial===n,target,{timeout:4000});
    }
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.gear.reset();
      if(!g.debugLoadSlot(2)) throw Error('load slot');
      return [g.equipment.finds.selectedSerial,g.equipment.finds.instances.length];
    }),[2,2]);
    console.log(width,'old save, equal rolls 1→2→1→2, slot restored #2');
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
}
