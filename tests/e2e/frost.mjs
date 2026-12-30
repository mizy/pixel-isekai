// Controlled XP and enemies. Real mobile touch input for upgrade, slot selection and cast.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out='.verify/frost';
await mkdir(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const errors=[],results=[];
let browser;
try{
  browser=await chromium.launch({channel:'chrome'});
  for (const [width,height] of [[844,390],[568,320]]) {
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
      g.debugWarp(160,166);g.gainExp(106);g.debugPanel(1);
    });
    const box=await page.locator('#game-canvas-webgpu').boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(160)};
    await tap(126,228);
    await tap(285,184);
    await tap(361,232);await tap(384,232);
    await page.waitForTimeout(3100);
    await page.screenshot({path:out+'/'+width+'-skill.png'});
    const load=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const row=g.buildInventory().skills.find(s=>s.id==='frost');
      return [g.player.level,g.skillSlots[0],g.skills.frost,g.mode,g.player.growth.spell,row.desc];
    });
    assert.deepEqual(load.slice(0,5),[3,'frost',1,'panel',1]);
    // 4 base + 1 level + 2 rank + 1 spell growth, split evenly for an untrained hero.
    const damage=4+1+2+load[4];
    assert.ok(load[5].includes(damage+' 伤害'));
    await tap(435,25);
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      window.targets=[-24,24].map(x=>g.debugSpawnMonster('goblin',x,0,40));
    });
    await page.locator('[data-act="skill1"]').tap({timeout:4000});
    await page.waitForFunction(()=>window.targets.every(m=>m.stunT>0),null,{timeout:2500});
    const result=await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      const hp=window.targets.map(m=>m.hp),timer=g.player.skillCd.frost;
      g.applySave(JSON.parse(JSON.stringify(g.collectSave(2))));
      return {hp,timer,restored:[g.skills.frost,g.skillSlots[0],g.player.skillCd.frost]};
    });
    assert.deepEqual(result.hp,[40-damage,40-damage]);
    assert.ok(result.timer>5 && result.timer<=7);
    assert.deepEqual(result.restored,[1,'frost',result.timer]);
    results.push({width,...result});
    await page.close();
  }
  console.log(results,errors);
  assert.deepEqual(errors,[]);
  await writeFile(out+'/report.json',JSON.stringify(results));
}finally{await browser?.close();await server.close()}
