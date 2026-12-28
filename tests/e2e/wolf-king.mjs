import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const dir = '.verify/king';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [];
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome' });
  for (const [width, height] of [
    [960, 540],
    [568, 320],
    [844, 390],
  ]) {
    const touch = width < 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) errors.push(m.text());
    });
    page.on('requestfailed', (r) => errors.push(r.url()));
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const loaded = Promise.all(['forest_wolf','wolf_king'].map(name =>
      page.waitForResponse(r => r.url().endsWith('/monsters/' + name + '.png') && r.ok())));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await loaded;
    const wait = (fn) => page.waitForFunction(fn, null, { timeout: 5000 });
    const cdp = touch ? await page.context().newCDPSession(page) : null;
    const send = (type, touchPoints=[]) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const shot = tag => page.screenshot({path:dir+'/'+width+'-'+tag+'.png'});
    const read = () => page.evaluate(()=>{
      const g=window.__pixelIsekai.game,m=window.king;
      return {hp:g.player.hp,life:m.hp,x:m.x,y:m.y,target:[m.targetX,m.targetY],
        cd:m.attackCd,attack:m.attackT,cast:m.castT,second:m.secondPounce,hero:[g.player.x,g.player.y]};
    });
    async function dodge(down){
      const key=down?'s':'w';
      if(touch){
        const r=await page.locator('#joystick').boundingBox();
        const x=r.x+r.width/2,y=r.y+r.height/2;
        await send('touchStart',[{x,y}]);
        await send('touchMove',[{x,y:y+(down?1:-1)*r.height/2}]);
      }else await page.keyboard.down(key);
      await wait(()=>Math.abs(window.__pixelIsekai.game.player.y-window.king.targetY)>17);
      if(touch)await send('touchEnd');else await page.keyboard.up(key);
    }
    for(const avoid of [false,true]){
      const pos=await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword');
        g.fadeIn=0;g.debugSetDayHour(1,11);
        const m=window.king=g.monsters.find(m=>m.wolfKing);
        g.debugWarp((m.x-8)/16-2,(m.y-8)/16);
        return [m.x,m.y,m.hp,m.name];
      });
      const rendered=await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        const {forest_wolf,wolf_king}=g.assets.sprites;
        const wolves=g.sceneSnapshot().actors.filter(a=>a.type==='forest_wolf');
        return {renderer:document.body.dataset.renderer,unique:forest_wolf!==wolf_king,
          size:[wolf_king.naturalWidth,wolf_king.naturalHeight],kings:wolves.filter(a=>a.wolfKing).map(a=>a.id),
          ordinary:wolves.filter(a=>!a.wolfKing).length,id:'monster:'+g.monsterId(window.king)};
      });
      assert.ok(rendered.unique && rendered.ordinary>=2);
      assert.deepEqual(rendered.size,[1152,384]);
      assert.deepEqual(rendered.kings,[rendered.id]);
      console.log(width,pos,rendered.renderer,rendered.kings);
      await wait(()=>window.king.castT>0);
      const first=await read();
      assert.equal(first.hp,60);
      if(avoid)await dodge(true);else await shot('first');
      await wait(()=>window.king.attackT>0.1);
      assert.equal((await read()).hp,60);
      await wait(()=>window.king.secondPounce && window.king.castT>0);
      const second=await read();
      console.log('second',second);
      assert.equal(second.hp,avoid?60:44);
      assert.ok(Math.hypot(second.x-first.target[0],second.y-first.target[1])<0.1);
      if(avoid){
        assert.ok(second.target[1]-first.target[1]>14);
        await dodge(false);
      }else await shot('second');
      await wait(()=>window.king.attackT>0.1);
      assert.equal((await read()).hp,second.hp);
      await wait(()=>window.king.attackCd>1.35);
      const counter=await read();
      console.log('counter',counter);
      assert.equal(counter.hp,avoid?60:28);
      assert.ok(Math.hypot(counter.x-second.target[0],counter.y-second.target[1])<0.1);
    }
    await shot('counter');
    if(touch){
      const r=await page.locator('[data-act="attack"]').boundingBox();
      await send('touchStart',[{x:r.x+r.width/2,y:r.y+r.height/2}]);
    }else await page.keyboard.down('j');
    await wait(()=>window.king.hp<112);
    assert.ok((await read()).cd>0.65);
    await page.waitForFunction(()=>window.king.dead,null,{timeout:14000});
    if(touch)await send('touchEnd');else await page.keyboard.up('j');
    await page.waitForTimeout(800);
    console.log('won',await read());
    const loot = await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.equipment.weapon,g.equipment.finds?.rolls,g.ownedWeapons];
    });
    assert.equal(loot[0],'iron_sword');
    assert.deepEqual(loot[1],['fang']);
    const tap = async(x,y)=>{
      const r=await page.locator('canvas').first().boundingBox();
      await tapPanel(page,r,x,y);
    };
    async function equip(fang){
      if(touch){
        await page.locator('.tbtn.pause').tap();
        await page.waitForSelector('body[data-game-mode="pause"]');
        await tapPanel(page,await page.locator('canvas').first().boundingBox(),180,59);
      }
      else await page.keyboard.press('b');
      await wait(()=>window.__pixelIsekai.game.mode==='panel');
      if(touch)await tap(166,26);else await page.keyboard.press('3');
      await wait(()=>window.__pixelIsekai.game.panelTab===2);
      if(touch)await tap(34,159);
      await page.waitForTimeout(220);
      const offer=await page.evaluate(()=>{
        const inv=window.__pixelIsekai.game.buildInventory();
        return inv.choices[inv.choice];
      });
      console.log(width,offer.name,offer.reach,offer.damage);
      assert.equal(offer.reach,fang?1.25:1);
      assert.equal(offer.owned,true);
      if(fang)await shot('fang');
      if(touch)await tap(356,235);else await page.keyboard.press('Enter');
      await page.waitForFunction(name=>window.__pixelIsekai.game.weaponDef().name===name,offer.name,{timeout:3000});
      await page.waitForTimeout(180);
      const restored=await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        if(!g.debugLoadSlot(2))throw Error('load');
        g.debugPlay();g.fadeIn=0;
        return [g.weaponDef().name,g.buildInventory().current.damage,g.swordDamage(),g.weaponDef().reach];
      });
      assert.deepEqual(restored,[offer.name,offer.damage,offer.damage,offer.reach]);
      return offer.damage;
    }
    async function strike(power,fang){
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        const {isSolidAt}=g.activeCollision();
        const road=Array.from({length:17},(_,i)=>163+i).find(y=>
          [-6,0,6].every(dy=>Array.from({length:65},(_,i)=>2520+2*i).every(x=>!isSolidAt(x,y*16+8+dy))));
        if(!road)throw Error('Missing training lane');
        g.debugWarp(160,road);
        window.targets=[28,68,84].map(dx=>{
          const t=g.debugSpawnMonster('goblin',dx,-2,100);
          g.entities.monsterActions(t).rewrite(4,false);
          return t;
        });
      });
      await page.waitForTimeout(250);
      if(touch)await page.locator('[data-act="attack"]').tap();
      else await page.keyboard.press('j',{delay:80});
      await wait(()=>window.targets[0].hp<100);
      const result=await page.evaluate(()=>window.targets.map(m=>[100-m.hp,!!m.lastCrit]));
      console.log(width,fang,power,result);
      for(const [i,[damage,crit]] of result.entries()){
        const normal=Math.round(power*0.92);
        assert.equal(damage,i===0||(i===1&&fang)?Math.round(normal*(crit?1.5:1)):0);
      }
      await page.waitForTimeout(1250);
      // The first two post-load rolls in the production stream are critical hits.
      for(let i=0;i<2;i++){
        const hp=await page.evaluate(()=>window.targets[0].hp);
        if(touch)await page.locator('[data-act="attack"]').tap();
        else await page.keyboard.press('j',{delay:80});
        await page.waitForFunction(before=>window.targets[0].hp<before,hp,{timeout:3000});
        const again=await page.evaluate(()=>[window.targets[0].hp,window.targets[0].lastCrit]);
        console.log('repeat',width,fang,hp-again[0],again[1]);
        assert.equal(hp-again[0],Math.round(Math.round(power*0.92)*(again[1]?1.5:1)));
        await page.waitForTimeout(1200);
      }
    }
    const fangPower=await equip(true);
    await strike(fangPower,true);
    const basePower=await equip(false);
    assert.equal(fangPower-basePower,2);
    await strike(basePower,false);
    // Return to the saved plain spear after the range probes. Re-equip the
    // actual first kill reward, then use the forge panel and reload its save.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2)) throw Error('plain spear save');
      g.debugPlay();g.fadeIn=0;
    });
    assert.equal(await equip(true),fangPower);
    const before=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.inventory.grant({ear:1,gel:2,coin:8});
      g.openForge();
      return [g.items.ear,g.items.gel,g.items.coin,g.equipment.finds.selectedSerial];
    });
    if(touch)await tap(96,222);else await page.keyboard.press('9');
    await wait(()=>window.__pixelIsekai.game.forgeSel===8);
    const preview=await page.evaluate(()=>window.__pixelIsekai.game.forgeView());
    assert.match(preview.tip,/#7 · 单把强化/);
    assert.match(preview.details[1],/狼牙·旅者长枪 \+1/);
    await shot('upgrade');
    if(touch)await tap(320,224);else await page.keyboard.press('Enter');
    await wait(()=>window.__pixelIsekai.game.levels.traveler_spear===1);
    const resumed=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('upgrade save');
      g.debugPlay();g.fadeIn=0;
      const m=window.king=g.monsters.find(m=>m.wolfKing);
      g.debugWarp((m.homeX-8)/16-2,(m.homeY-8)/16);
      return [g.items.ear,g.items.gel,g.items.coin,g.equipment.finds.selectedSerial,
        g.buildInventory().current.damage,g.swordDamage(),g.weaponDef().reach,m.dead,m.respawnT];
    });
    console.log(width,'resumed',resumed);
    assert.deepEqual(resumed.slice(0,7),[before[0]-1,before[1]-2,before[2]-8,before[3],
      fangPower+1,fangPower+1,1.25]);
    await page.waitForFunction(()=>!window.king.dead,null,{timeout:30000});
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game,m=window.king;
      g.debugWarp((m.x-8)/16-2,(m.y-8)/16);
    });
    if(touch){
      const r=await page.locator('[data-act="attack"]').boundingBox();
      await send('touchStart',[{x:r.x+r.width/2,y:r.y+r.height/2}]);
    }else await page.keyboard.down('j');
    await wait(()=>window.king.hp<112);
    const hit=await page.evaluate(()=>[112-window.king.hp,!!window.king.lastCrit]);
    console.log(width,'rematch',fangPower+1,hit);
    assert.equal(hit[0],Math.round(Math.round((fangPower+1)*0.92)*(hit[1]?1.5:1)));
    await page.waitForFunction(()=>window.king.dead,null,{timeout:14000});
    if(touch)await send('touchEnd');else await page.keyboard.up('j');
    const repeat=await page.evaluate(()=>window.__pixelIsekai.game.equipment.finds);
    console.log(width,'repeat',repeat.instances);
    assert.equal(repeat.selectedSerial,before[3]);
    assert.equal(repeat.rolls.length,2);
    assert.equal(repeat.rolls.filter(r=>r==='fang').length,1);
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  console.log('errors',errors);
  await browser?.close();await server.close();
}
