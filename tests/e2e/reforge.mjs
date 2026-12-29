// Stock, location and tier are controlled. Selection, payments and disk I/O use production owners.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.verify/reforge';
await mkdir(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const errors=[],results=[];
let browser;
try{
  browser=await chromium.launch({channel:'chrome'});
  for(const [width,height] of [[844,390],[568,320]]){
    async function fresh(){
      const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      page.on('requestfailed',r=>errors.push(r.url()));
      await page.goto(server.resolvedUrls.local[0]);
      await page.waitForSelector('body[data-ready="1"]');
      return page;
    }
    let page=await fresh();
    const box=await page.locator('canvas').first().boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(155)};
    const shot=name=>page.screenshot({path:out+'/'+width+'-'+name+'.png'});
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const v=g.buildInventory();
      const item=g.equipment.copies.items.find(i=>i.serial===g.equipment.copies.selected);
      const spare=g.equipment.copies.items.find(i=>i.serial!==item.serial);
      return {rolls:g.rng.gearRolls(),coin:g.items.coin,gel:g.items.gel,weapon:item,spare,pending:v.kit.pending,kit:g.equipment.kit,
        selected:v.kit.selected,hp:g.player.maxHp,attack:g.swordDamage(),power:v.hero.swordDmg,attributes:v.attributes};
    });
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');
      g.inventory.grant({coin:100,gel:20});
      for(let i=0;i<2;i++)g.gear.collectHunt('boxing_gloves','boss',()=>.999);
      g.gear.cycleWeapon(0);
      g.gear.collectKit('星火甲',()=>1.5/960);
      g.debugPanel(2);g.skillSel=0;
    });
    await tap(33,78);await shot('entry');await tap(364,233);
    const base=await read();
    const before=await page.evaluate(()=>{const g=window.__pixelIsekai.game;return g.collectSave(2)});
    assert.equal(base.selected,7);
    assert.equal(base.weapon.hunt.attack,3);
    await tap(405,126);
    assert.equal((await read()).pending,'reforge');
    await shot('options');
    await tap(295,129);
    assert.equal((await read()).pending,'reroll:attack');
    await shot('offer');
    await tap(299,235);await tap(326,231);
    assert.deepEqual(await read(),base);
    await tap(405,126);await tap(295,129);await tap(411,234);
    const after=await read();
    assert.notEqual(after.rolls.forge,base.rolls.forge);
    assert.equal(after.rolls.hunt,base.rolls.hunt);
    assert.equal(after.coin,base.coin-4);
    assert.equal(after.gel,base.gel-1);
    assert.deepEqual(after.spare,base.spare);
    const value=after.weapon.hunt.attack;
    assert.ok(Number.isInteger(value)&&value>=1&&value<=3);
    assert.deepEqual(after.weapon,{...base.weapon,hunt:{...base.weapon.hunt,attack:value}});
    assert.equal(after.attack,base.attack+value-3);
    assert.equal(after.power,after.attack);
    await shot('weapon');
    await tap(80,78);await tap(37,155);await tap(292,185);
    const worn=await read();
    assert.equal(worn.hp,base.hp+4);
    await tap(410,231);await tap(338,181);await tap(295,128);
    assert.equal((await read()).pending,'reroll:attack');
    await shot('outfit');
    await tap(410,229);
    const clothing=await read();
    const atk=clothing.kit.items[0].traits.attack;
    assert.ok(atk===1||atk===2);
    assert.equal(clothing.kit.marks,base.kit.marks);
    assert.equal(clothing.attack,after.attack+atk);
    assert.equal(clothing.coin,base.coin-8);
    assert.equal(clothing.gel,base.gel-2);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('read failed');
      g.debugPanel(3);g.fadeIn=0;
    });
    const loaded=await read();
    for(const key of ['rolls','weapon','spare','kit','coin','gel','hp','attributes','attack','power'])
      assert.deepEqual(loaded[key],clothing[key],key);
    await page.waitForTimeout(240);
    await shot('role');
    // Import the exact pre-roll save through the title, in a fresh browser context with a new random seed.
    await page.close();
    page=await fresh();
    await page.waitForTimeout(650);
    const mode=name=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,name);
    await tap(240,169);await mode('slots');
    const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap(240,194)]);
    await picker.setFiles({name:'pre-roll.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(before))});
    await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
    await tap(348,74);await mode('play');await page.waitForTimeout(1200);
    await page.locator('.tbtn.pause').tap();await mode('pause');
    await tap(180,59);await mode('panel');await tap(166,26);await tap(33,78);await tap(364,233);
    assert.deepEqual((await read()).rolls,base.rolls);
    await tap(405,126);await tap(295,129);await tap(411,234);
    const repeated=await read();
    for(const key of ['rolls','weapon','spare','coin','gel','attack'])
      assert.deepEqual(repeated[key],after[key],key);
    await shot('imported');
    results.push({width,base,after,clothing,loaded,repeated});
    console.log('PASS',width,'weapon',3,value,'outfit',1,atk,'attack',base.attack,after.attack,loaded.attack);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(out+'/verification.json',JSON.stringify({errors,results},null,2));
  await browser?.close();await server.close();
}
