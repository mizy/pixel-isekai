import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const dir='.verify/hunt';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
  for(const [width,height] of [[568,320],[844,390]]){
    const mouse=false;
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const box=await page.locator('canvas').first().boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y,mouse);await page.waitForTimeout(220)};
    const shot=name=>page.screenshot({path:dir+'/'+width+'-'+name+'.png'});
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
    const pos=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugPanel(2);g.skillSel=0;g.fadeIn=0;
      return g.buildInventory().choices.findIndex(c=>c.hunt);
    });
    assert.ok(pos>=0&&pos<9);
    await tap(34+46*(pos%5),160+48*Math.floor(pos/5));
    const choice=await page.evaluate(()=>{
      const v=window.__pixelIsekai.game.buildInventory();
      return v.choices[v.choice];
    });
    assert.equal(choice.id,'boxing_gloves');
    assert.ok(choice.hunt);
    await shot('compare');
    await tap(434,234);
    await tap(357,232);
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const v=g.buildInventory().current;
      return [v.id,v.serial,v.hunt,v.locked,g.swordDamage(),v.speed,v.crit];
    });
    const expected=[choice.id,choice.serial,choice.hunt,true,choice.damage,choice.speed,choice.crit];
    assert.deepEqual(await read(),expected);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(2))throw Error('load failed');
      g.debugPanel(2);g.skillSel=5;g.fadeIn=0;
    });
    assert.deepEqual(await read(),expected);
    await page.waitForTimeout(240);
    await shot('loaded');
    console.log(width,expected);
    // Deterministic legendary fixtures. Only the award is injected, brush and attacks use touch.
    const cdp=await page.context().newCDPSession(page);
    for(const id of ['boxing_gloves','oak_staff','hunting_bow']){
      await page.evaluate(id=>{
        const g=window.g=window.__pixelIsekai.game;
        g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');
        g.gear.collectHunt(id,'boss',()=>.999);
        g.gear.cycleWeapon(0);
        if(g.weaponDef().id!==id)throw Error('missing hunt');
        g.story.unlockRewrite();g.debugWarp(160,170);g.fadeIn=0;
        window.target=g.debugSpawnMonster('goblin',id==='hunting_bow'?115:21,-2,300);
        window.rear=id==='oak_staff'?g.debugSpawnMonster('goblin',-33,-2,300):null;
      },id);
      await page.waitForTimeout(180);
      await page.locator('[data-act="brush"]').tap();
      await page.waitForFunction(()=>g.player.barrierT>0,null,{timeout:3000});
      const pad=await page.locator('[data-act="attack"]').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
      try{
        await page.waitForFunction(id=>id==='boxing_gloves'?target.launchT>0:
          id==='oak_staff'?rear.hp<300:g.projectiles.filter(p=>p.kind==='arrow').length>=3,id,{timeout:4000});
        const outcome=await page.evaluate(()=>({
          stage:g.player.attackStage,barrier:g.player.barrierT,hp:target.hp,rear:rear?.hp,
          arrows:g.projectiles.filter(p=>p.kind==='arrow').map(p=>[Math.round(Math.hypot(p.vx,p.vy)),p.dmg]),
        }));
        console.log(width,id,outcome);
        assert.ok(outcome.barrier>0);
        assert.equal(outcome.stage,id==='boxing_gloves'?1:2);
        if(id==='hunting_bow'){
          const arrows=outcome.arrows.slice(-3);
          assert.ok(arrows.every(([v])=>v===350));
          assert.deepEqual(arrows.slice(1).map(a=>a[1]),Array(2).fill(Math.ceil(arrows[0][1]/2)));
        }
      }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
