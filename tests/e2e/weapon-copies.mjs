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
      return {traits:g.weaponDef().traits,serial:g.equipment.copies?.selected,rank:g.levels[g.equipment.weapon],name:g.weaponDef().name,
        coins:g.items.coin,choice:g.weaponChoice,msg:g.forgeMsg};
    });
    await page.waitForTimeout(250);
    const rolled={};
    for(const [row,id,serial] of [[1,'铁剑',8],[2,'疾风双刃',9]]){
      await tap(91,54+row*21);
      await page.screenshot({path:out+'/'+width+'-odds-'+serial+'.png'});
      await tap(350,221);
      const made=await state();
      console.log(width,made);
      assert.equal(made.serial,serial);
      assert.ok(made.traits);
      rolled[serial]=made.traits;
      assert.equal(made.rank,0);
      assert.ok(made.name.includes(id));
      await tap(350,221);
      assert.deepEqual(await state(),made);
      await tap(91,54+(row+2)*21);
      await page.screenshot({path:out+'/'+width+'-upgrade-'+serial+'.png'});
      await tap(350,221);
      assert.equal((await state()).rank,1);
      assert.deepEqual((await state()).traits,made.traits);
    }
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('load failed');
      g.debugPlay();g.fadeIn=0;
      for(let i=0;i<6;i++)g.gear.collectSpear(()=>0,'elite');
      g.debugPanel(2);g.skillSel=0;
    });
    assert.equal((await state()).serial,9);
    assert.deepEqual((await state()).traits,rolled[9]);
    assert.equal((await state()).rank,1);
    await tap(216,209);
    assert.equal((await state()).choice,9);
    await page.screenshot({path:out+'/'+width+'-page2.png'});
    await tap(216,209);
    await tap(123,205);
    assert.equal((await state()).choice,7);
    await page.screenshot({path:out+'/'+width+'-compare.png'});
    const protectedItem = () => page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.gear.isLocked(8),g.gear.pendingRemoval()??null,g.items.gel];
    });
    const gel=(await protectedItem())[2];
    await tap(434,234);
    await tap(286,234);
    assert.deepEqual(await protectedItem(),[true,null,gel]);
    await page.screenshot({path:out+'/'+width+'-locked.png'});
    await tap(390,232);
    assert.equal((await state()).serial,8);
    assert.equal((await state()).rank,1);
    assert.deepEqual((await state()).traits,rolled[8]);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('load failed');
      g.debugPanel(2);g.skillSel=5;g.fadeIn=0;
    });
    assert.equal((await state()).serial,8);
    assert.deepEqual(await protectedItem(),[true,null,gel]);
    await tap(434,234);
    assert.deepEqual(await protectedItem(),[false,null,gel]);
    // Isolate the first hit of each weapon using the actual auto-save, not injected damage.
    // Also verify a synthetic maximum roll in isolation, regardless of this run's random affixes.
    for(const [serial,maximum] of [[8,0],[9,0],[8,8],[9,8],[8,10],[9,10]]){
      if(maximum){
        await page.evaluate(({serial,maximum})=>{
          const g=window.__pixelIsekai.game;
          if(!g.debugLoadSlot(2))throw Error('load failed');
          const fixture=JSON.parse(JSON.stringify(g.collectSave(2)));
          const copies=fixture.equipment.copies;
          const item=copies.items.find(i=>i.serial===serial);
          item.traits={attack:2,haste:maximum,critical:6};
          copies.selected=serial;
          fixture.equipment.weapon=item.id;
          g.applySave(fixture);
          g.debugPanel(2);g.skillSel=5;g.fadeIn=0;
        },{serial,maximum});
        await page.waitForTimeout(220);
        await page.screenshot({path:out+'/'+width+'-maximum-'+maximum+'-'+serial+'.png'});
      }
      const card=await page.evaluate(({serial,maximum})=>{
        const g=window.__pixelIsekai.game;
        if(!maximum&&!g.debugLoadSlot(2))throw Error('load failed');
        if(g.equipment.copies.selected!==serial){
          const i=Array.from({length:g.gear.optionCount()},(_,i)=>i).find(i=>g.gear.optionSerial(i)===serial);
          if(i===undefined)throw Error('copy lost');
          g.gear.cycleWeapon(i);
        }
        g.debugPanel(2);
        const current=g.buildInventory().current;
        g.debugPlay();g.fadeIn=0;
        const {isSolidAt}=g.activeCollision();
        const y=Array.from({length:17},(_,i)=>163+i).find(y=>[-6,0,6].every(dy=>
          Array.from({length:65},(_,i)=>2520+2*i).every(x=>!isSolidAt(x,y*16+8+dy))));
        if(!y)throw Error('no open road');
        g.debugWarp(160,y);
        window.target=g.debugSpawnMonster('goblin',22,-2,100);
        return current;
      },{serial,maximum});
      assert.deepEqual(card.traits,maximum?{attack:2,haste:maximum,critical:6}:rolled[serial]);
      assert.equal(card.speed,((serial===8?86:128)+card.traits.haste)/100);
      assert.equal(card.crit,((serial===8?12:30)+card.traits.critical)/100);
      assert.equal(card.serial,serial);
      assert.equal(card.damage,(serial===8?11:7)+card.traits.attack);
      if(mouse)await page.keyboard.press('j',{delay:70});
      else await page.locator('[data-act="attack"]').tap();
      await page.waitForFunction(()=>window.target.hp<100,null,{timeout:5000});
      const hit=await page.evaluate(()=>({damage:100-window.target.hp,duration:window.__pixelIsekai.game.player.attackDur}));
      const normal=Math.round(card.damage*(serial===8?1.1:.92));
      assert.ok([normal,Math.round(normal*1.5)].includes(hit.damage),JSON.stringify({hit,card}));
      assert.ok(Math.abs(hit.duration-.34/card.speed)<1e-6);
      console.log({width,serial,maximum,power:card.damage,normal,...hit});
    }
    // Compare all tiers in a synthetic five-copy inventory without changing the auto-save.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const row=JSON.parse(JSON.stringify(g.collectSave(2)));
      row.equipment.weapon='iron_sword';
      const copies=row.equipment.copies;
      delete copies.selected;
      delete row.equipment.finds;
      copies.items=[[0,0,0],[1,0,0],[2,4,0],[2,8,6],[2,10,6]].map(([attack,haste,critical],i)=>({
        serial:i+8,id:'iron_sword',rank:0,traits:{attack,haste,critical}
      }));
      g.applySave(row);
      g.fadeIn=0;
      g.debugPanel(2);
      g.skillSel=0;
    });
    await tap(216,160);
    await page.screenshot({path:out+'/'+width+'-five.png'});
    assert.equal((await state()).choice,4);
    await tap(38,26);
    await page.screenshot({path:out+'/'+width+'-bag.png'});
    await page.context().close();
  }
  assert.deepEqual(errors,[]);
} finally {
  try {
    await browser?.close();
  } finally {
    server.httpServer.closeAllConnections();
    await server.close();
  }
}
