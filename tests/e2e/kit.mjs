import {fire} from '../../scripts/balance/runtime.mjs';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const dir='.verify/kit';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
  for(const [width,height] of (process.argv.includes("--phone")?[[568,320],[844,390]]:[[568,320],[844,390],[960,540]])){
    const mouse=width===960;
    const page=await browser.newPage({viewport:{width,height},hasTouch:!mouse});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const box=await page.locator('canvas').first().boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y,mouse);await page.waitForTimeout(220)};
    const shot=name=>page.screenshot({path:dir+'/'+width+'-'+name+'.png'});
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return {kit:g.buildInventory().kit,atk:g.swordDamage(),fire:g.fireballDamage(),mp:g.mpRegenRate(),
        msg:g.panelMsg,coin:g.items.coin,level:g.player.level,hp:g.player.hp,maxHp:g.player.maxHp,
        attributes:g.buildInventory().attributes,growth:g.player.growth};
    });
    // Position the first encounter and pre-damage the real boss. Attack and settlement use live input.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword');
      g.inventory.grant({coin:100,gel:20});
      const m=window.king=g.monsters.find(m=>m.name.includes('银鬃狼王'));
      if(!m)throw Error('missing king');
      g.debugWarp((m.x-8)/16-1,(m.y-8)/16);
      g.damageMonster(m,m.hp-1,'skill',{kb:0});
    });
    const attack=async()=>mouse?page.keyboard.press('j',{delay:80}):page.locator('[data-act="attack"]').tap();
    await attack();
    await page.waitForFunction(()=>window.king.dead,null,{timeout:6000});
    await page.waitForTimeout(1200);
    if(mouse)await page.keyboard.press('b');else {
        await page.locator('.tbtn.pause').tap();
        await page.waitForSelector('body[data-game-mode="pause"]');
        await tapPanel(page,await page.locator('canvas').first().boundingBox(),180,59);
      }
    await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='panel');
    await tap(166,26);await tap(80,81);
    await shot('forge');
    const base=await read();
    assert.equal(base.kit.bag.items[0].style,'银鬃甲');
    assert.equal(base.kit.bag.marks,1);
    await tap(36,161);await tap(292,186);
    const armor=await read();
    assert.equal(armor.maxHp-base.maxHp,4);
    assert.equal(armor.hp,base.hp);
    assert.equal(armor.attributes.vitality,1);
    assert.equal((await read()).kit.bag.armor,1,JSON.stringify(await read()));
    await tap(126,81);await tap(207,162);await tap(300,183);await tap(305,127);
    const made=await read();
    assert.equal(made.coin,base.coin-8,JSON.stringify(made));
    assert.equal(made.kit.bag.items[1].style,'银鬃戒');
    await shot('compare');
    await tap(292,186);
    await tap(300,232);await tap(355,127);
    const up=await read();
    assert.equal(up.kit.bag.items[1].rank,1,JSON.stringify(up));
    assert.equal(up.attributes.luck,2);
    assert.deepEqual(up.growth,base.growth);
    const target=up.kit.bag.items.find(i=>i.traits.haste!==10);
    if(target){
      await tap(target.slot===1?80:126,81);await tap(36,162);
      await tap(409,233);await tap(355,127);
      assert.equal((await read()).kit.bag.marks,0);
    }
    await tap(126,81);await tap(36,162);await tap(363,185);
    const worn=await read();
    assert.equal(worn.kit.bag.items[1].locked,true);
    const [a,b]=worn.kit.bag.items;
    assert.equal(worn.atk,base.atk+a.traits.attack+b.traits.attack+4);
    assert.equal(worn.fire,base.fire+[a,b].reduce((n,x)=>n+Math.ceil(x.traits.haste/4),0));
    assert.ok(Math.abs(worn.mp-base.mp-(a.traits.critical+b.traits.critical)/30)<1e-6);
    await shot('set');
    const result=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('reload failed');
      const bag=g.equipment.kit;
      g.debugPlay();g.fadeIn=0;
      const m=window.king=g.monsters.find(m=>m.name.includes('银鬃狼王'));
      g.debugWarp((m.x-8)/16-1,(m.y-8)/16);
      return {bag,atk:g.swordDamage(),hp:m.hp,player:g.player.hp,limit:g.player.maxHp,attributes:g.buildInventory().attributes};
    });
    assert.deepEqual(result.bag,worn.kit.bag);
    assert.equal(result.atk,worn.atk);
    assert.deepEqual(result.attributes,worn.attributes);
    assert.equal(result.limit,worn.maxHp);
    await attack();
    await page.waitForFunction(hp=>window.king.hp<hp,result.hp,{timeout:5000});
    const damage=await page.evaluate(hp=>hp-window.king.hp,result.hp);
    const n=Math.round(worn.atk*1.1);
    assert.ok([n,Math.round(n*1.5)].includes(damage),JSON.stringify({damage,n,worn}));
    await shot('rematch');
    console.log({width,before:base.atk,worn:worn.atk,damage,fire:worn.fire,mp:worn.mp});
    // Reuse the saved silver set. Switch both slots using the two existing field encounters.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('reload failed');
      g.debugPlay();g.fadeIn=0;
      for(const id of ['stone_guardian','slime_king']){
        const m=g.monsters.find(m=>m.fieldBoss===id);
        g.damageMonster(m,m.hp,'skill',{kb:0});
      }
      g.debugPanel(2);g.skillSel=0;
    });
    await tap(80,79);
    await tap(91,160);await tap(287,185);
    await tap(126,81);await tap(91,160);await tap(287,185);
    const stars=await read();
    const bag=stars.kit.bag;
    assert.deepEqual([bag.armor,bag.ring],[3,4]);
    assert.equal(stars.fire,7+Math.floor((stars.level-1)/2)+stars.growth.spell+3+
      bag.items.slice(2).reduce((s,i)=>s+Math.ceil(i.traits.haste/4),0));
    await shot('ember');
    await tap(209,162);await tap(410,185);await tap(413,124);
    const crafted=await read();
    assert.equal(crafted.kit.bag.marks,bag.marks-1);
    assert.equal(crafted.kit.bag.items[4].style,'星火戒');
    assert.ok(Object.values(crafted.kit.bag.items[4].traits).filter(Boolean).length>=2);
    const shotHit=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('reload failed');
      g.debugPlay();g.fadeIn=0;
      const {isSolidAt}=g.activeCollision();
      const road=Array.from({length:17},(_,i)=>163+i).find(y=>[-12,-6,0,6].every(dy=>
        Array.from({length:84},(_,i)=>2520+2*i).every(x=>!isSolidAt(x,y*16+8+dy))));
      if(!road)throw Error('missing lane');
      g.debugWarp(160,road);g.motion.face('right');
      const t=g.createMonster('goblin',g.player.x+90,g.player.y,'normal',{hp:999});
      g.monsters.push(t);
      const hp=t.hp;
      g.castFireball();
      const crit=g.projectiles[0].crit;
      for(let i=0;i<90&&hp===t.hp;i++)g.updateProjectiles(1/60);
      return {crit,damage:hp-t.hp,rank:g.skills.fire,panel:g.fireballDamage()};
    });
    assert.equal(shotHit.panel,stars.fire);
    assert.equal(shotHit.damage,fire(90,stars.level,shotHit.rank,{kit:bag,roll:shotHit.crit?0:1}).amount);
    console.log({width,shotHit});
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  console.log('errors',errors);
  await browser.close();await server.close();
}
