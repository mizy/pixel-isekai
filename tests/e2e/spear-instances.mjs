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
    // Use a complete legacy-format file through the browser's real file picker.
    const old = await page.evaluate(()=>{
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2,true);
      g.debugGiveWeapon('apprentice_sword');
      const data=g.collectSave(2);
      data.ownedWeapons=['apprentice_sword','traveler_spear'];
      data.equipment={...data.equipment,weapon:'traveler_spear',finds:{rolls:['edge1'],selected:'edge1'}};
      data.levels.traveler_spear=1;
      g.debugOpenSlots('manage');
      g.fadeIn=0;
      return data;
    });
    const card=await page.locator('canvas').first().boundingBox();
    await page.waitForTimeout(300);
    await page.screenshot({path:out+'/slots.png'});
    const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,card,235,205,mouse)]);
    await picker.setFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))});
    await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'),null,{timeout:4000});
    await tapPanel(page,card,346,73,mouse);
    await page.waitForFunction(()=>window.__pixelIsekai.game.activeSlot===0,null,{timeout:4000});
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if (g.levels.traveler_spear!==1 || g.equipment.finds.selectedSerial!==1) throw Error('migration');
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
      const [legacy,fresh]=pair.sort((a,b)=>a[0]-b[0]);
      assert.equal(legacy[1],fresh[1]+' +1');
      assert.equal(legacy[2],fresh[2]+1);
      await page.screenshot({path:out+'/'+width+'.png'});
      await tapPanel(page,box,356,235,mouse);
      await page.waitForFunction(n=>window.__pixelIsekai.game.equipment.finds.selectedSerial===n,target,{timeout:4000});
    }
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.gear.reset();
      if(!g.debugLoadSlot(0)) throw Error('load slot');
      return [g.equipment.finds.selectedSerial,g.equipment.finds.instances.length];
    }),[2,2]);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      for(let i=0;i<4;i++)g.gear.collectSpear(()=>0,'elite');
      g.gear.collectSpear(()=>0,'wolfKing');
      g.fadeIn=0;
      g.debugPanel(2);
      g.skillSel=0;
      if(!g.gear.spearFull())throw Error('expected full');
    });
    const tap=async(x,y)=>{
      await tapPanel(page,box,x,y,mouse);
      await page.waitForTimeout(170);
    };
    const gel=()=>page.evaluate(()=>window.__pixelIsekai.game.items.gel);
    const state=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.gear.pendingRemoval()??0,g.equipment.finds.instances.length,g.equipment.finds.selectedSerial];
    });
    await tap(80,159);
    await tap(286,235);
    assert.deepEqual(await state(),[6,7,2]);
    await page.screenshot({path:out+'/'+width+'-confirm.png'});
    await tap(286,235); // Same-point double tap must cancel.
    assert.deepEqual(await state(),[0,7,2]);
    await tap(286,235);
    await tap(35,25);
    assert.deepEqual(await state(),[0,7,2]);
    await tap(166,25);
    await tap(80,159);
    await tap(286,235);
    assert.deepEqual(await state(),[6,7,2]);
    assert.equal(await gel(),0);
    // Simulate quota exhaustion in this isolated browser context.
    await page.evaluate(()=>{
      window.writeSlotNormally = Storage.prototype.setItem;
      Storage.prototype.setItem = ()=>{ throw new DOMException('test quota','QuotaExceededError'); };
    });
    await tap(372,176);
    assert.deepEqual(await state(),[0,7,2]);
    assert.equal(await page.evaluate(()=>{
      Storage.prototype.setItem = window.writeSlotNormally;
      return window.__pixelIsekai.game.panelMsg;
    }),'保存失败，已保留长枪');
    assert.equal(await gel(),0);
    await tap(286,235);
    await tap(372,176);
    assert.deepEqual(await state(),[0,6,2]);
    assert.equal(await gel(),1);
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.gear.reset();
      if(!g.debugLoadSlot(0))throw Error('reload');
      const before=g.equipment.finds;
      g.gear.collectSpear(()=>0.999,'elite');
      return [before.instances.length,before.selectedSerial,before.rolls.includes('fang'),
        g.gear.spearFull(),g.gear.optionSerial(0),g.equipment.finds.rolls[0]];
    }),[6,2,true,true,6,'wind3']);
    assert.equal(await gel(),1);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.fadeIn=0;g.debugPanel(2);g.skillSel=0;
    });
    await tap(34,159); // Newest drop #6 now precedes the protected fang.
    await tap(286,235);
    await tap(372,176);
    assert.equal(await gel(),2);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.inventory.grant({coin:24,ear:3,gel:2});
      g.openForge();
    });
    await tap(96,222);
    await page.screenshot({path:out+'/'+width+'-recycle.png'});
    await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('test quota','QuotaExceededError')}});
    await tap(320,224);
    assert.deepEqual(await page.evaluate(()=>{
      Storage.prototype.setItem=window.writeSlotNormally;
      const g=window.__pixelIsekai.game;
      return [g.forgeMsg,g.levels.traveler_spear,g.items.coin,g.items.gel,g.items.ear];
    }),['保存失败，已撤销强化并退还材料',0,24,4,3]);
    await tap(320,224);
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.levels.traveler_spear,g.equipment.finds.instances.find(i=>i.serial===1).rank,g.items.coin];
    }),[1,1,16]);
    await tap(320,224);
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(0))throw Error('upgrade reload');
      return [g.items.gel,g.items.coin,g.items.ear,g.levels.traveler_spear,
        g.equipment.finds.selectedSerial,g.equipment.finds.instances.length,g.equipment.finds.rolls.includes('fang'),
        g.equipment.finds.instances.find(i=>i.serial===1).rank,g.equipment.finds.instances.find(i=>i.serial===2).rank];
    }),[0,0,0,2,2,6,true,1,2]);
    console.log(width,'salvage x2, rank +2 restored');
    console.log(width,'full slot: cancel, tab, confirm, reload and refill');
    console.log(width,'old save, equal rolls 1→2→1→2, slot restored #2');
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
}
