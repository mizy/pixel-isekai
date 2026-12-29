// Initial outfits and funds are controlled. Selection, controls and disk I/O use production owners.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.verify/clothing';
await mkdir(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const errors=[],results=[];
let browser;
try{
  browser=await chromium.launch({channel:'chrome'});
  for(const [width,height] of [[844,390],[568,320]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const box=await page.locator('canvas').first().boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(155)};
    const shot=name=>page.screenshot({path:out+'/'+width+'-'+name+'.png'});
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword');
      g.inventory.grant({coin:100,gel:10});
      for(const style of ['银鬃甲','银鬃戒','星火甲','星火戒']) g.gear.collectKit(style,()=>.75);
      g.debugPanel(2);g.skillSel=5;
    });
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game, v=g.buildInventory();
      return {worn:v.worn,swap:v.swap,slot:v.kit.selected,bag:v.kit.bag,
        hp:g.player.hp,max:g.player.maxHp,dmg:g.swordDamage(),fire:g.fireballDamage(),mp:g.mpRegenRate(),
        look:g.heroPose().clothing, growth:g.player.growth,attrs:v.attributes};
    });
    const base=await read();
    await page.waitForTimeout(260);await shot('plain');
    results.push({base});
    const change=async(style,name)=>{
      const old=await read();
      const top=style.endsWith('甲');
      const list=old.bag.items.filter(i=>i.style.endsWith('甲')===top);
      const column=list.findIndex(i=>i.style===style);
      assert.notEqual(column,-1);
      await tap(top?80:126,79);
      await tap(36+column*56,150);
      const before=await read();
      assert.equal(before.slot,list[column].slot);
      assert.deepEqual(before.worn,old.worn);
      assert.deepEqual(before.look,old.look);
      await shot(name+'-offer');
      await tap(292,186);
      const after=await read();
      assert.deepEqual(after.worn,before.swap);
      assert.equal(after.max,before.swap.hp);
      assert.equal(after.dmg,before.swap.attack);
      assert.equal(after.fire,before.swap.spell);
      assert.equal(after.mp,before.swap.mana);
      assert.equal(after.hp,Math.min(after.max,old.hp));
      assert.deepEqual(after.growth,base.growth);
      assert.deepEqual(after.look?.[top?'trousers':'coat'],old.look?.[top?'trousers':'coat']);
      assert.notEqual(after.look?.[top?'coat':'trousers'],old.look?.[top?'coat':'trousers']);
      await tap(33,78);
      await shot(name);
      results.at(-1)[name]=after;
      return after;
    };
    const silver=await change('银鬃甲','coat');
    assert.equal(silver.look.coat,'silver');
    const mix=await change('星火戒','mixed');
    assert.equal(mix.look.trousers,'ember');
    const ember=await change('星火甲','ember');
    assert.equal(ember.look.coat,'ember');
    assert.equal(ember.fire-mix.fire,3);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('read failed');
      g.debugPlay();g.fadeIn=0;
    });
    await page.waitForTimeout(380);
    const reload=await read();
    assert.deepEqual(reload.look,ember.look);
    assert.deepEqual(reload.worn,ember.worn);
    await shot('world');
    await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        const road=Array.from({length:17},(_,i)=>163+i).find(y=>
          [-6,0,6].every(dy=>Array.from({length:42},(_,i)=>2540+2*i).every(x=>!g.activeCollision().isSolidAt(x,y*16+8+dy))));
        if(!road)throw Error('No clear road');
        g.debugWarp(160,road);
        g.motion.face('right');
    });
    await page.locator('[data-act="attack"]').tap({timeout:5000});
    await page.waitForFunction(()=>window.__pixelIsekai.game.player.attackT>0);
    assert.deepEqual((await read()).look,ember.look);
    await shot('swing');
    await page.waitForFunction(()=>window.__pixelIsekai.game.player.comboT<=0);
    await page.locator('.tbtn.pause').tap();
    await page.waitForSelector('body[data-game-mode="pause"]');
    await tap(180,59);await tap(166,26);await tap(33,78);
    await tap(235,25);
    assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.panelTab),3);
    await shot('role');
    await tap(166,26);await tap(33,78);
    const pants=await change('星火甲','pants');
    assert.equal(pants.look.coat,undefined);
    const empty=await change('星火戒','restored');
    assert.equal(empty.look,undefined);
    assert.deepEqual(empty.worn,base.worn);
    assert.deepEqual(empty.attrs,base.attrs);
    console.log('PASS',width,'5 swaps','HP',base.max,ember.max,empty.max,'fire',mix.fire,ember.fire,'mana',ember.mp);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(out+'/verification.json',JSON.stringify({errors,results},null,2));
  await browser?.close();await server.close();
}
