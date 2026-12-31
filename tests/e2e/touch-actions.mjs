import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const dir = '.verify/controls';
await mkdir(dir, { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [width, height] of [[844, 390], [568, 320], ...(process.argv.includes("--phone") ? [] : [[960, 540]])]) {
    const touch = width !== 960;
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', r => errors.push(r.url()));
    page.on('response', r => { if (r.status() >= 400) errors.push(r.url()); });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugNewGame(2, true);
      g.debugPlay();
      g.debugGiveWeapon('apprentice_sword');
      g.flags.rewriteUnlocked = true;
      g.flags.fireLearned = true;
      g.progression.restore({...g.progression.read(), level: 2});
      g.player.hp = 10;
      g.items.potion = 2;
      g.fadeIn = 0;
    });
    const wait = fn => page.waitForFunction(fn, null, { timeout: 3500 });
    const press = (id,key) => touch ? page.locator('[data-act="'+id+'"]').tap() : page.keyboard.press(key);
    const read = () => page.evaluate(() => {
      const g = window.__pixelIsekai.game, p = g.player;
      return [p.hp,g.items.potion,p.skillCd.fire>0,p.skillCd.rewrite>0,p.barrierT>0];
    });
    async function layout(n){
      const rects = await page.evaluate(() => [...document.querySelectorAll('.tbtn:not([hidden]),#joystick')].map(el => {
        const {x,y,width:w,height:h} = el.getBoundingClientRect();
        return {id:el.dataset.act||el.id,x,y,w,h};
      }));
      assert.equal(rects.length,n);
      for (const [i,a] of rects.entries()){
        assert.ok(a.w>=44 && a.h>=44 && a.x>=0 && a.y>=0 && a.x+a.w<=width && a.y+a.h<=height,a.id);
        for(const b of rects.slice(i+1)){
          assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y,a.id+'/'+b.id);
        }
      }
      assert.ok(rects.find(r=>r.id==='potion').x<width/2);
      const center=id=>{
        const r=rects.find(r=>r.id===id);
        return [r.x+r.w/2,r.y+r.h/2];
      };
      const [x,y]=center(rects.some(r=>r.id==='attack')?'attack':'interact');
      const arc=['skill1','skill2','skill3','jump'].map(id=>center(id));
      const radii=arc.map(([u,v])=>Math.hypot(x-u,y-v));
      assert.ok(Math.max(...radii)-Math.min(...radii)<1);
      const angles=arc.map(([u,v])=>Math.atan2(y-v,x-u)*180/Math.PI);
      angles.forEach((a,i)=>assert.ok(Math.abs(a-[-23,18,72,113][i])<.1,angles));
      assert.ok(center('pause')[1]<55);
      console.log(width, 'wheel', radii.map(Math.round), angles.map(Math.round));
      const brush = rects.find(r=>r.id==='brush');
      const scale = Math.min(width/480,height/270);
      const mapLeft = width-102*scale, mapRight = width-6*scale;
      const pause=rects.find(r=>r.id==='pause');
      assert.ok(Math.abs(mapLeft-pause.x-pause.w-8)<1);
      const tracker=await page.locator('#quest-tracker').boundingBox();
      if(tracker) assert.ok(Math.abs(tracker.x-6*scale)<1);
      assert.ok(brush.x+brush.w<=mapLeft || brush.x>=mapRight || brush.y>=height/2-17*scale);
      const size = rects.find(r=>r.id==='skill1').w;
      assert.ok(radii.every(r=>r<=size*1.63));
      for(const [i,[u,v]] of arc.entries()){
        for(const [a,b] of arc.slice(i+1))assert.ok(Math.hypot(u-a,v-b)>=size+5);
      }
      return brush;
    }
    await page.waitForTimeout(400);
    const brush = touch && await layout(9);
    if (touch) {
      const tracker=page.locator('#quest-tracker');
      const box=await tracker.boundingBox();
      assert.ok(box.height>=44 && box.x+box.width<width/2);
      assert.ok((await tracker.innerText()).trim().length>1);
      await tracker.tap();
      const details=page.locator('#hud-details[open]');
      await details.waitFor();
      assert.ok((await tracker.innerText()).startsWith(await details.locator('h2').innerText()));
      await page.screenshot({path:dir+'/'+width+'-details.png'});
      await details.locator('button').tap();
      await details.waitFor({state:'hidden'});
      assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.mode),'play');
    }
    await page.screenshot({path:dir+'/'+width+'-default.png'});
    if (touch) {
      const game = () => page.evaluate(()=> {
        const g=window.__pixelIsekai.game;
        return [!!g.jump,!!g.jump?.attack,g.player.mp,g.mode];
      });
      const mana=(await game())[2];
      await page.evaluate(()=>window.__pixelIsekai.game.motion.protect(1.2));
      await press('jump','r');
      await wait(()=>!!window.__pixelIsekai.game.jump);
      assert.deepEqual(await game(),[true,false,mana,'play']);
      assert.ok(await page.evaluate(()=>window.__pixelIsekai.game.player.invulnT>0));
      await wait(()=>!window.__pixelIsekai.game.jump&&!window.__pixelIsekai.game.player.recoverT);
      assert.deepEqual(await game(),[false,false,mana,'play']);
      const cdp=await page.context().newCDPSession(page);
      const point=async (selector,id)=>{
        const r=await page.locator(selector).boundingBox();
        return {x:r.x+r.width/2,y:r.y+r.height/2,id};
      };
      const joy=await point('#joystick',1),jump=await point('[data-act="jump"]',2);
      const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      assert.equal(await page.locator('.jump .tlabel').isVisible(),false);
      for(const id of ['skill1','skill2','skill3','brush']){
        const pt=await point('[data-act="'+id+'"]',4);
        await send('touchStart',pt);
        await page.waitForSelector('#skill-tip:not([hidden])',{timeout:1500});
        assert.match(await page.innerText('#skill-tip'),/MP.*s\n.+/);
        if(id==='skill1') await page.screenshot({path:dir+'/'+width+'-description.png'});
        await send('touchEnd');
        await page.waitForSelector('#skill-tip',{state:'hidden'});
        assert.equal((await game())[2],mana);
        assert.deepEqual((await read()).slice(2),[false,false,false]);
      }
      await send('touchStart',await point('[data-act="skill1"]',5));
      await send('touchCancel');
      await page.waitForTimeout(460);
      assert.ok(await page.locator('#skill-tip').isHidden());
      assert.deepEqual((await read()).slice(2),[false,false,false]);
      await send('touchStart',joy);
      joy.x+=24;
      await send('touchMove',joy);
      await send('touchStart',joy,jump);
      await wait(()=>!!window.__pixelIsekai.game.jump);
      const strike=await point('[data-act="attack"]',3);
      await send('touchStart',joy,jump,strike);
      await wait(()=>!!window.__pixelIsekai.game.jump?.attack);
      assert.deepEqual(await game(),[true,true,mana,'play']);
      await send('touchEnd');
      await wait(()=>!window.__pixelIsekai.game.jump&&!window.__pixelIsekai.game.player.recoverT);
      assert.deepEqual(await game(),[false,false,mana,'play']);
      await cdp.detach();
    }
    const quick=async(x,key)=>{
      if(touch)await tapPanel(page,await page.locator('canvas').first().boundingBox(),x,59);
      else await page.keyboard.press(key);
    };
    await press('pause','Escape');
    await wait(()=>window.__pixelIsekai.game.mode==='pause');
    await page.screenshot({path:dir+'/'+width+'-menu.png'});
    await quick(295,'m');
    await wait(()=>window.__pixelIsekai.game.buildHud().mapVisible===false);
    await page.keyboard.press('Escape');
    await wait(()=>window.__pixelIsekai.game.mode==='play');
    if (touch) assert.ok(await page.locator('#quest-tracker').isVisible());
    await page.screenshot({path:dir+'/'+width+'-nomap.png'});
    await press('pause','Escape');
    await wait(()=>window.__pixelIsekai.game.mode==='pause');
    await quick(295,'m');
    await wait(()=>window.__pixelIsekai.game.buildHud().mapVisible===true);
    await quick(180,'b');
    await wait(()=>window.__pixelIsekai.game.mode==='panel'&&window.__pixelIsekai.game.panelTab===0);
    await page.keyboard.press('b');
    await wait(()=>window.__pixelIsekai.game.mode==='play');
    await press('potion','h');
    await wait(()=>window.__pixelIsekai.game.items.potion===1);
    assert.deepEqual(await read(),[50,1,false,false,false]);
    await press('skill1','k');
    await wait(()=>window.__pixelIsekai.game.player.skillCd.fire>0);
    assert.deepEqual(await read(),[50,1,true,false,false]);
    await page.waitForTimeout(800);
    await press('skill2','l');
    await wait(()=>window.__pixelIsekai.game.player.skillCd.starlight>0);
    assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.player.skillCd.rewrite??0),0);
    await page.waitForTimeout(550);
    await page.evaluate(()=>window.__pixelIsekai.game.debugSetSlot(1,'gust'));
    await page.waitForTimeout(150);
    if(touch)assert.deepEqual(await layout(9),brush);
    await page.screenshot({path:dir+'/'+width+'-full.png'});
    await press('brush','f');
    await wait(()=>window.__pixelIsekai.game.player.barrierT>0);
    assert.deepEqual(await read(),[50,1,false,true,true]);
    await page.waitForTimeout(350);
    await page.screenshot({path:dir+'/'+width+'-cooling.png'});
    const mp = await page.evaluate(()=>window.__pixelIsekai.game.player.mp);
    await press('brush','f');
    await page.waitForTimeout(180);
    assert.ok(await page.evaluate(()=>window.__pixelIsekai.game.player.mp)>=mp);
    console.log(width,await read());
    const brushRow = await page.evaluate(() => {
      const g = window.__pixelIsekai.game;
      g.debugPanel(1);
      g.skillSel = 2;
      return g.buildInventory().skills[g.skillSel];
    });
    assert.equal(brushRow.id, 'rewrite');
    assert.equal(brushRow.equippedSlot, -1);
    assert.equal(brushRow.cost, (touch ? '点画笔' : '画笔 F') + ' · 无需装槽 · 6 MP');
    await page.waitForTimeout(350);
    await page.screenshot({path:dir+'/'+width+'-brush-guide.png'});
    if (touch) {
      await page.evaluate(() => {
        const g = window.__pixelIsekai.game;
        g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      });
      const main = page.locator('.tbtn.a');
      await page.waitForSelector('.a[data-act="interact"]');
      const box = await main.boundingBox();
      assert.equal(await main.locator('.cd').textContent(),'');
      assert.equal(await page.locator('[data-act="attack"]').count(),0);
      await main.tap();
      await wait(()=>window.__pixelIsekai.game.mode==='dialogue');
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        g.debugPlay();g.debugWarp(160,165);
      });
      await page.waitForSelector('.a[data-act="attack"]',{timeout:4000});
      assert.deepEqual(await main.boundingBox(),box);
      assert.equal(await main.locator('.cd').textContent(),'锁');
      assert.equal(await page.locator('[data-act="interact"]').count(),0);
      await page.evaluate(()=>window.__pixelIsekai.game.debugGiveWeapon('apprentice_sword'));
      await wait(()=>document.querySelector('.a .cd').textContent==='');
      await page.screenshot({path:dir+'/'+width+'-attack.png'});
      await main.tap();
      await wait(()=>window.__pixelIsekai.game.player.attackT>0);
      console.log(width,'bridge dialogue → locked attack → armed swing');
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  console.log('errors',errors);
  await browser.close();
  await server.close();
}
