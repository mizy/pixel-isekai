// Title import of a post-tutorial legacy save. Panel focus and proximity are controlled.
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const source=await readFile(process.argv[2]);
const out='.verify/brush-loadouts';
await mkdir(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
try{
 for(const [width,height] of [[844,390],[568,320]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  page.on('requestfailed',r=>errors.push(r.url()));
  const snap=id=>page.screenshot({path:out+'/'+width+'-'+id+'.png'});
  const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,e=g.equipment;
    return {tone:e.tone??'neutral',A:e.loadouts?.A?.tone,B:e.loadouts?.B?.tone,msg:g.panelMsg,mode:g.mode,
      barrier:g.player.barrierT,cd:g.player.skillCd.rewrite,rank:g.skills.rewrite,choice:g.quest.valleyChoice};
  });
  try{
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:7000});
    const press=k=>page.keyboard.press(k,{delay:95});
    await page.waitForTimeout(900);await press('s');await press('Enter');
    await wait(()=>window.__pixelIsekai.game.mode==='slots');
    const box=await page.locator('#game-canvas-webgpu').boundingBox();
    const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(200)};
    const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tap(240,194)]);
    await picker.setFiles({name:'legacy.json',mimeType:'application/json',buffer:source});
    await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
    await press('Enter');await wait(()=>window.__pixelIsekai.game.mode==='play');
    await page.waitForTimeout(750);
    const legacy=await read();
    assert.equal(legacy.tone,'neutral');
    // Use real panel taps and the imported skill slots. No changes to the input save.
    const skills=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return {points:g.skillPoints,slots:[...g.skillSlots],cd:g.player.skillCd.rewrite};
    });
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.mode='panel';g.focus.select('panel',1);g.focus.select('skill',0);
    });
    const beforeSkills=await skills();
    assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.buildInventory().skills.some(s=>s.id==='rewrite')),false);
    await snap('skills');
    await tap(275,26);
    await snap('brush');
    await tap(354,150);
    assert.equal((await read()).tone,'shelter');
    await tap(425,204);
    assert.equal((await read()).tone,'bind');
    await tap(293,96);
    assert.equal((await read()).tone,'neutral');
    assert.deepEqual(await skills(),beforeSkills);
    const open=async()=>{
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        g.mode='panel';g.focus.select('panel',2);g.focus.select('skill',1);g.gear.selectKit(0);
      });
      await tap(304,233);
    };
    const confirm=async(x,y)=>{await tap(x,y);await tap(343,125)};
    await tap(354,150);await open();await confirm(303,185);
    assert.equal((await read()).A,'shelter');
    await tap(275,26);await tap(425,204);await open();await confirm(405,185);
    assert.equal((await read()).B,'bind');
    await snap('sets');
    await page.evaluate(()=>{window.writeNormally=Storage.prototype.setItem;
      Storage.prototype.setItem=()=>{throw new DOMException('quota','QuotaExceededError')}});
    await confirm(303,232);
    assert.match((await read()).msg,/还原/);
    assert.equal((await read()).tone,'bind');
    await page.evaluate(()=>{Storage.prototype.setItem=window.writeNormally});
    await confirm(303,232);
    assert.equal((await read()).tone,'shelter');
    await page.evaluate(()=>{const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(g.activeSlot))throw Error('reload');g.debugPlay()});
    await page.waitForTimeout(600);
    assert.equal((await read()).tone,'shelter');
    // Imported saves can still have a cast on cooldown. Let the actual game clock expire it.
    await wait(()=>!(window.__pixelIsekai.game.player.skillCd.rewrite>0));
    await page.locator('[data-act="brush"]').tap({timeout:4000});
    await wait(()=>window.__pixelIsekai.game.player.barrierT>0);
    await page.waitForTimeout(520);
    await open();
    const active=await read();
    assert.ok(active.barrier>4+active.rank*.4 && active.cd>0);
    await confirm(404,233);
    const changed=await read();
    assert.equal(changed.tone,'bind');assert.equal(changed.choice,legacy.choice);
    assert.equal(changed.barrier,active.barrier);assert.equal(changed.cd,active.cd);
    await page.evaluate(()=>{const g=window.__pixelIsekai.game,m=g.activeMonsters().find(m=>!m.dead);
      g.debugWarp(m.x/16,m.y/16)});
    await confirm(303,232);
    assert.match((await read()).msg,/脱离战斗/);
    assert.equal((await read()).tone,'bind');
    // Controlled weapon award. The two swaps and installation use actual panel taps.
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      if(!g.debugLoadSlot(g.activeSlot))throw Error('reload');
      g.debugPlay();g.fadeIn=0;
      g.gear.collectHunt('hunting_bow','boss',()=>.999);
      g.mode='panel';g.focus.select('panel',1);g.focus.select('skill',0);
    });
    await tap(202,120);await tap(289,185);
    const state=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.weaponDef()?.id,g.skillSlots[0],g.activeSkillUnlocked('crescent'),g.touchHudState().skills[0].locked];
    });
    assert.deepEqual(await state(),['apprentice_sword','crescent',true,false]);
    for(const id of ['hunting_bow','apprentice_sword']){
      const pos=await page.evaluate(id=>{
        const g=window.__pixelIsekai.game;
        g.focus.select('panel',2);g.focus.select('skill',0);
        return g.buildInventory().choices.findIndex(c=>c.id===id);
      },id);
      assert.ok(pos>=0&&pos<10);
      await tap(34+46*(pos%5),160+48*Math.floor(pos/5));
      if(id==='hunting_bow')await snap('weapon-preview');
      await tap(357,232);
      assert.deepEqual(await state(),[id,'crescent',id==='apprentice_sword',id==='hunting_bow']);
      if(id==='hunting_bow'){
        await tap(106,26);await tap(202,120);await snap('paused');
        await tap(356,185);
        assert.deepEqual(await state(),[id,'crescent',false,true]);
      }
    }
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.inventory.grant({coin:999999-g.items.coin,ink:999999-g.items.ink});
    });
    await tap(275,26);
    await snap('caps');
    assert.deepEqual(await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return [g.panelTab,g.items.coin,g.items.ink];
    }),[4,999999,999999]);
    await tap(442,26);
    assert.equal((await read()).mode,'play');
    assert.deepEqual(errors,[]);
    console.log(width,JSON.stringify({active,changed,errors}));
  }catch(e){console.error(await read().catch(()=>null),errors);await snap('fail');throw e}
  finally{await page.close()}
 }
}finally{await browser.close();await server.close()}
