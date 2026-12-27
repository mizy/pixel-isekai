import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const dir='.verify/seal';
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
    // 只定位章节与人物。教学、石门交互、存档均经实际会话。
    const stage=width===568?5:width===844?6:7;
    await page.evaluate(stage=>{
      const g=window.__pixelIsekai.game;
      g.debugNewGame(2,true); g.debugPlay(); g.fadeIn=0; g.debugSetStage(stage);
    },stage);
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.quest.stage,g.flags.rewriteUnlocked,g.capturedStrongholds().length,
        g.flags.tidesDefended,g.items.scroll,g.inDungeon,g.questView().title];
    });
    async function finish(){
      await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue',null,{timeout:3000});
      for(let i=0;i<26;i++){
        if(touch)await page.touchscreen.tap(width/2,height*.8);
        else await page.keyboard.press('Enter');
        await page.waitForTimeout(120);
        if(await page.evaluate(()=>window.__pixelIsekai.game.mode!=='dialogue'))return;
      }
      throw Error('dialogue did not close');
    }
    async function door(){
      await page.evaluate(()=>window.__pixelIsekai.game.debugWarp(318,158.6));
      await page.waitForTimeout(250);
      await page.keyboard.press('e');
      await finish();
    }
    await door();
    assert.deepEqual((await read()).slice(0,6),[stage,false,0,0,0,false]);
    await page.evaluate(()=>window.__pixelIsekai.game.debugTalk('aila'));
    await finish();
    const scroll=stage===5?1:0;
    const taught=await read();
    assert.deepEqual(taught,[Math.max(stage,6),true,0,0,scroll,false,'补全封条']);
    await door();
    const entered=await read();
    assert.deepEqual(entered,[8,true,0,0,scroll,true,'地牢深处']);
    await page.reload();
    await page.waitForSelector('body[data-ready="1"]');
    assert.ok(await page.evaluate(()=>window.__pixelIsekai.game.debugLoadSlot(2)));
    const loaded=await read();
    assert.deepEqual(loaded,[8,true,0,0,scroll,false,'地牢深处']);
    await page.waitForTimeout(950);
    await door();
    assert.deepEqual(await read(),entered);
    console.log({width,stage,taught,entered,loaded});
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally { console.log(errors);await browser?.close();await server.close(); }
