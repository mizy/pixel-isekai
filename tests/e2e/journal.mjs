import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const dir='.verify/journal';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
  for(const [width,height] of [[568,320],[844,390]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword',false);
      g.inventory.grant({coin:100,gel:20,potion:3,scroll:1,herb:2});
      g.debugSetPlayerHp(32);
    });
    const box=await page.locator('#game-canvas-webgpu').boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(230)};
    const shot=async name=>page.screenshot({path:dir+'/'+width+'-'+name+'.png',scale:'css'});
    const state=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game,v=g.buildInventory();
      return {tab:v.tab,focus:v.skillSel,weapon:g.equipment.weapon,coins:g.items.coin,hp:g.player.hp,potions:g.items.potion};
    });
    await page.locator('.tbtn.pause').tap();
    await page.waitForSelector('body[data-game-mode="pause"]');
    await tap(180,59);
    await page.waitForSelector('body[data-game-mode="panel"]');
    await shot('pack');
    await tap(126,67);await tap(34,106);
    const start=await state();
    await shot('potion');
    await tap(356,235);
    const heal=await state();
    assert.equal(heal.potions,start.potions-1);
    assert.ok(heal.hp>start.hp);
    await tap(166,26);
    const compare=await state();
    assert.equal(compare.focus,0);
    assert.equal(compare.tab,2);
    await shot('compare');
    await tap(34,72);
    assert.equal((await state()).focus,5);
    await tap(34,122);
    await tap(193,91);
    assert.deepEqual(await state(),compare);
    await tap(34,122);
    assert.deepEqual(await state(),compare);
    await tap(356,235);
    assert.equal((await state()).weapon,'iron_sword');
    await tap(80,75);
    assert.equal((await state()).focus,1);
    await shot('kit');
    await tap(172,70);
    assert.equal((await state()).focus,3);
    assert.equal((await state()).coins,start.coins);
    await tap(102,25);await shot('skills');
    await tap(235,25);await shot('role');
    await tap(434,25);
    await page.waitForSelector('body[data-game-mode="play"]');
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('journal touch OK',errors);
}finally{
  await browser.close();await server.close();
}
