// Production Chrome. Fixture supplies the starting sword and encounter position.
// Player input drives both kills. Read the automatic save between encounters.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';

const full=process.argv.includes('--full');
const dir=full?'.verify/targeted-full':'.verify/targeted';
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
    const cdp=touch?await page.context().newCDPSession(page):null;
    for(const [id,family] of [['slime_king','wind'],['stone_guardian','edge']]) {
      let previous=[];
      for(const attempt of [1,2]) {
        const start=await page.evaluate(({id,attempt,full})=>{
          const g=window.__pixelIsekai.game;
          if(attempt===1){
            g.debugNewGame(2,true);
            g.debugGiveWeapon('apprentice_sword');
            g.debugGiveWeapon('iron_sword');
            if(full){
              for(let i=0;i<6;i++)g.gear.collectSpear(()=>0,'elite');
              g.inventory.grant({gel:9998});
            }
          }
          g.debugPlay();g.fadeIn=0;g.debugSetDayHour(1,11);
          const m=window.target=g.monsters.find(m=>m.fieldBoss===id);
          g.debugWarp((m.x-8)/16-1,(m.y-8)/16);
          return [m.hp,g.weaponDef().id,g.items.gel,g.equipment.finds?.instances];
        },{id,attempt,full});
        assert.deepEqual(start.slice(0,2),[id==='slime_king'?84:148,'iron_sword']);
        if(touch){
          const b=await page.locator('[data-act="attack"]').boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
        }else await page.keyboard.down('j');
        await page.waitForFunction(()=>window.target.dead,null,{timeout:18000});
        if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        else await page.keyboard.up('j');
        if(full)await page.screenshot({path:dir+'/'+width+'-'+id+'-'+attempt+'.png'});
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game;
          const drops=g.equipment.finds.instances;
          const gel=g.items.gel,toast=g.toasts.map(t=>t.text);
          g.killMonster(window.target);
          const retry=g.items.gel;
          const repeated=g.equipment.finds.instances;
          if(!g.debugLoadSlot(2))throw Error('missing auto-save');
          return {drops,repeated,loaded:g.equipment.finds.instances,gel,retry,saved:g.items.gel,toast};
        });
        console.log(width,id,attempt,result.drops);
        assert.deepEqual(result.repeated,result.drops);
        assert.deepEqual(result.loaded,result.drops);
        if(full){
          console.log(width,id,attempt,start[2],result.gel,result.saved,result.toast);
          assert.equal(start[2],attempt===1?9998:9999);
          assert.equal(start[3].length,6);
          assert.deepEqual(result.drops,start[3]);
          assert.deepEqual([result.gel,result.retry,result.saved],[9999,9999,9999]);
          assert.ok(result.toast.some(t=>t.includes('新掉落分解')&&t.includes(attempt===1?'凝胶 +1':'未收下')));
          continue;
        }
        assert.deepEqual(result.drops.slice(1),previous);
        assert.equal(result.drops[0].serial,attempt);
        assert.match(result.drops[0].roll,new RegExp('^'+family+'[123]$'));
        previous=result.drops;
      }
    }
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugPlay();g.fadeIn=0;g.openForge();
    });
    if(touch)await tapPanel(page,await page.locator('canvas').first().boundingBox(),96,201);
    else await page.keyboard.press('8');
    await page.waitForFunction(()=>window.__pixelIsekai.game.forgeSel===7);
    const tip=await page.evaluate(()=>window.__pixelIsekai.game.forgeView().tip);
    assert.match(tip,/史莱姆王出疾风，石像守护者出锋锐/);
    await page.screenshot({path:dir+'/'+width+'-source.png'});
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  console.log('errors',errors);
  await browser?.close();server.httpServer.closeAllConnections();await server.close();
}
