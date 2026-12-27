import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

const dir='.verify/temper';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const errors=[];
let browser;
try {
  browser=await chromium.launch({channel:'chrome'});
  for (const [width,height] of [[568,320],[844,390],[960,540]]) {
    const touch=width<960;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');
      g.debugGiveWeapon('traveler_spear');
      g.debugGiveWeapon('iron_sword');
      g.inventory.grant({herb:4,ear:4,gel:8,coin:48});
      g.openForge();
    });
    const box=await page.locator('canvas').first().boundingBox();
    async function input(x,y,key){
      if(touch)await tapPanel(page,box,x,y);
      else await page.keyboard.press(key,{delay:65});
      await page.waitForTimeout(180);
    }
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.forgeSel,g.items.herb,g.items.ear,g.items.gel,g.items.coin,g.weaponDef().id,
        g.equipment.finds?.instances??[],g.forgeMsg,g.forgeView().error];
    });
    const footer=()=>page.evaluate(()=>window.__pixelIsekai.game.forgeView().footer);
    await input(243,24,'d');
    assert.deepEqual((await read()).slice(0,7),[9,4,4,8,48,'iron_sword',[]]);
    assert.equal(await footer(),'打造并升至 +2 共需 36金 6凝胶 3哥布林耳 2月光草 · 材料足够');
    await page.screenshot({path:dir+'/'+width+'-preview.png'});
    await input(310,226,'Enter');
    const first=await read();
    console.log(width,first);
    assert.deepEqual(first.slice(0,6),[9,2,4,6,36,'iron_sword']);
    assert.match(first[6][0].roll,/^wind[123]$/);
    await input(310,226,'Enter');
    assert.deepEqual(await read(),first);
    await input(90,105,'2');
    assert.equal(await footer(),'打造并升至 +2 共需 36金 6凝胶 5哥布林耳 · 缺 1哥布林耳');
    assert.equal((await read())[8],'');
    await page.screenshot({path:dir+'/'+width+'-short.png'});
    await input(310,226,'Enter');
    const next=await read();
    console.log(width,next);
    assert.deepEqual(next.slice(0,6),[10,2,2,4,24,'iron_sword']);
    assert.match(next[6][0].roll,/^edge[123]$/);
    assert.equal(next[6][0].serial,2);
    assert.deepEqual(next[6].slice(1),first[6]);
    await page.screenshot({path:dir+'/'+width+'-result.png'});
    await input(243,24,'d');
    assert.equal((await read())[0],0);
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('load');
      return [g.items.herb,g.items.ear,g.items.gel,g.items.coin,g.weaponDef().id,g.equipment.finds.instances];
    }),next.slice(1,7));
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugPlay();g.fadeIn=0;
      const {herb,ear,gel,coin}=g.items;
      g.inventory.spend({herb,ear,gel,coin});
      g.openForge();
    });
    await input(243,24,'d');
    assert.equal(await footer(),'打造并升至 +2 共需 36金 6凝胶 3哥布林耳 2月光草 · 缺 36金 6凝胶 3哥布林耳 2月光草');
    assert.ok((await read())[8]);
    await page.screenshot({path:dir+'/'+width+'-empty.png'});
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally { console.log(errors);await browser?.close();await server.close(); }
