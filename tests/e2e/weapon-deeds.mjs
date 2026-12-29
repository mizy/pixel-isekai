// Stock, location and target HP are controlled. Selection, payments and disk I/O use production owners.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.verify/weapon-deeds';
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
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const {finds}=g.equipment;
      return {gear:finds?.instances, serial:finds?.selectedSerial, def:g.weaponDef(),
        name:g.buildInventory().current?.honor, attack:g.swordDamage(), hp:g.player.hp,
        hits:window.receipts, monster:[window.elite?.hp,window.trash?.hp],mode:g.mode};
    });
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');
      g.inventory.grant({coin:200,gel:30,ear:30});
      for(let i=0;i<2;i++)g.gear.collectSpear(()=>0,'edge','boss');
      g.gear.cycleWeapon(0);
      for(let i=0;i<2;i++) {
        const message=g.transact({kind:'upgrade',id:'traveler_spear'});
        if(g.levels.traveler_spear!==i+1)throw Error('upgrade '+message);
      }
      window.receipts=[];
      g.onDamage(e=>{if(e.source==='sword')window.receipts.push({dmg:e.dmg,flourish:e.flourish})});
      g.debugPanel(2);g.skillSel=5;
    });
    await page.waitForTimeout(240);
    const base=await read();
    assert.equal(base.serial,2);
    assert.equal(base.name.rank,2);
    assert.equal(base.name.title,undefined);
    await shot('before');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugPlay();g.fadeIn=0;
      const m=window.elite=g.monsters.find(m=>m.wolfKing);
      if(!m)throw Error('missing king');
      g.debugWarp((m.x-8)/16-1.7,(m.y-8)/16);
      g.motion.face('right');
      g.damageMonster(m,m.hp-1,'skill',{kb:0});
      window.trash=g.debugSpawnMonster('goblin',16,0,1);
    });
    await page.locator('[data-act="attack"]').tap();
    await page.waitForFunction(()=>window.receipts.length>0,null,{timeout:5000});
    await shot('contact');
    const fight=await read();
    results.push({base,fight});
    assert.deepEqual(fight.monster,[0,0],JSON.stringify(fight));
    assert.equal(fight.hits.length,2);
    assert.equal(fight.hits.filter(h=>h.flourish).length,1);
    assert.equal(fight.hits[1].flourish.name,'贯月');
    assert.equal(fight.hits[1].flourish.first,true);
    assert.equal(fight.hits[1].flourish.arcs.length,1);
    assert.equal(fight.gear.find(w=>w.serial===2).deed,'pierce');
    assert.deepEqual(fight.gear.find(w=>w.serial===1),base.gear.find(w=>w.serial===1));
    assert.deepEqual(fight.def,base.def);
    await page.waitForTimeout(1500);
    await page.locator('.tbtn.pause').tap();
    await page.waitForSelector('body[data-game-mode="pause"]');
    await tap(180,59);await tap(166,26);await tap(33,78);
    const entry=await read();
    assert.equal(entry.mode,'panel');
    assert.equal(entry.name.title.name,'贯月');
    await shot('earned');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('read failed');
      g.debugPanel(2);g.skillSel=5;g.fadeIn=0;
    });
    await page.waitForTimeout(180);
    const loaded=await read();
    assert.deepEqual(loaded.gear,entry.gear);
    assert.deepEqual(loaded.name,entry.name);
    assert.equal(loaded.attack,entry.attack);
    await shot('loaded');
    results.at(-1).loaded=loaded;
    // Same model and roll, different serial. Feed a real incoming impact to a touch-armed parry.
    // Only the follow-up thrust against its source can award the second inscription.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugPlay();g.fadeIn=0;
      const i=g.buildInventory().choices.findIndex(w=>w.serial===1);
      if(i<0)throw Error('missing #1');
      g.gear.cycleWeapon(i);
      for(let j=0;j<2;j++) {
        const message=g.transact({kind:'upgrade',id:'traveler_spear'});
        if(g.levels.traveler_spear!==j+1)throw Error('second upgrade '+message);
      }
      g.debugSetSlot(0,'parry');
      const m=window.elite=g.monsters.find(m=>m.fieldBoss==='slime_king');
      g.debugWarp((m.x-8)/16-1.42,(m.y-8)/16);
      g.motion.face('right');
      window.receipts=[];
      g.onDamage(e=>window.receipts.push({source:e.source,dmg:e.dmg,flourish:e.flourish}));
    });
    const parry=await read();
    assert.equal(parry.serial,1);
    assert.equal(parry.name.title,undefined);
    await page.locator('[data-act="skill1"]').tap();
    await page.waitForFunction(()=>{
      const g=window.__pixelIsekai.game;
      if(g.actions.shield!=='parry')return false;
      const m=window.elite;
      g.motion.interrupt(0);
      g.damagePlayer(20,m);
      if(!window.receipts.some(t=>t.source==='skill'))throw Error('missing parry receipt');
      if(g.gear.wielded().deed)throw Error('early award');
      g.damageMonster(m,m.hp-1,'skill',{kb:0});
      return true;
    },null,{timeout:3000});
    assert.equal((await read()).hp,parry.hp);
    await page.waitForFunction(()=>!window.__pixelIsekai.game.player.recoverT);
    await page.locator('[data-act="attack"]').tap();
    await page.waitForFunction(()=>window.receipts.some(e=>e.source==='sword'),null,{timeout:3500});
    const second=await read();
    results.at(-1).second=second;
    assert.equal(second.monster[0],0);
    const light=second.hits.find(e=>e.source==='sword')?.flourish;
    assert.equal(light?.name,'回牙',JSON.stringify(second));
    assert.equal(light.arcs.length,2);
    assert.equal(second.gear.find(i=>i.serial===1).deed,'riposte');
    assert.equal(second.gear.find(i=>i.serial===2).deed,'pierce');
    await page.waitForTimeout(1250);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('second read failed');
      g.debugPanel(2);g.skillSel=5;g.fadeIn=0;
    });
    await page.waitForTimeout(180);
    const final=await read();
    assert.deepEqual(final.gear,second.gear);
    assert.equal(final.name.title.name,'回牙');
    await shot('pair');
    console.log('PASS',width,'#1',final.name.title.name,'#2',loaded.name.title.name,'parry HP',parry.hp,second.hp);
    console.log('PASS',width,'spear',fight.serial,loaded.name.title.name,'HP',fight.monster,'hits',fight.hits.length);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await writeFile(out+'/verification.json',JSON.stringify({errors,results},null,2));
  await browser?.close();await server.close();
}
