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
  for (const [width, height] of [[568, 320], [844, 390], [960, 540]]) {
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
      return rects.find(r=>r.id==='brush');
    }
    await page.waitForTimeout(400);
    const brush = touch && await layout(9);
    await page.screenshot({path:dir+'/'+width+'-default.png'});
    await press('potion','h');
    await wait(()=>window.__pixelIsekai.game.items.potion===1);
    assert.deepEqual(await read(),[50,1,false,false,false]);
    await press('skill1','k');
    await wait(()=>window.__pixelIsekai.game.player.skillCd.fire>0);
    assert.deepEqual(await read(),[50,1,true,false,false]);
    await page.waitForTimeout(800);
    await page.evaluate(()=>window.__pixelIsekai.game.debugSetSlot(1,'gust'));
    await page.waitForTimeout(150);
    if(touch)assert.deepEqual(await layout(10),brush);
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
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  console.log('errors',errors);
  await browser.close();
  await server.close();
}
