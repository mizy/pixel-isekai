// Production gameplay with controlled road, XP threshold and target HP.
// All swings, casts, hits and level-ups after setup use the live touch controls.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out='.verify/growth';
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
    const tap=async act=>page.locator('[data-act="'+act+'"]').tap({timeout:5000});
    const read=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game,p=g.player, panel=g.buildInventory();
      return {level:p.level,exp:p.exp,attack:g.swordDamage(),spell:g.fireballDamage(),growth:p.growth,
        history:g.progression.read().practice,points:g.skillPoints,skills:g.skills,slots:g.skillSlots,
        menu:[panel.hero.swordDmg,panel.hero.fireDmg],pending:g.progression.training.pending()};
    });
    for (const action of ['attack','skill1']) {
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
        g.debugGiveWeapon('apprentice_sword');g.story.learnFire();g.debugSetSlot(0,'fire');
        const road=Array.from({length:17},(_,i)=>163+i).find(y=>
          [-6,0,6].every(dy=>Array.from({length:42},(_,i)=>2540+2*i).every(x=>!g.activeCollision().isSolidAt(x,y*16+8+dy))));
        if(!road)throw Error('No clear road');
        g.debugWarp(160,road);
        g.motion.face('right');
        g.gainExp(39);
      });
      const before=await read();
      await tap('attack');
      await page.waitForFunction(()=>window.__pixelIsekai.game.player.attackT>0,null,{timeout:3000});
      await page.waitForFunction(()=>window.__pixelIsekai.game.player.comboT<=0,null,{timeout:4000});
      assert.deepEqual((await read()).pending,[0,0,0]);
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        g.motion.face('right');
        window.trainingTarget=g.debugSpawnMonster('goblin',24,0,1);
      });
      await tap(action);
      await page.waitForFunction(()=>window.trainingTarget.dead && window.__pixelIsekai.game.player.level===2,null,{timeout:4000});
      const after=await read();
      assert.equal(after.history.encounters,1);
      assert.deepEqual(after.growth.share,action==='attack'?[1,0,0]:[0,1,0]);
      assert.equal(after.spell-before.spell,Number(action==='skill1'));
      assert.equal(after.attack-before.attack,Number(action==='attack'));
      assert.deepEqual(after.menu,[after.attack,after.spell]);
      assert.equal(after.points,1);
      const promotion=await page.evaluate(()=>window.__pixelIsekai.game.toasts.find(t=>t.text.startsWith('Lv.2'))?.text);
      assert.equal(promotion,'Lv.2 · 技能点 +1 · '+(action==='attack'?'武技':'施法')+' +1 · 解锁星辉护体');
      await page.waitForFunction(text=>window.__pixelIsekai.game.toasts[0]?.text===text,promotion,{timeout:12000});
      await page.waitForTimeout(120);
      await page.screenshot({path:out+'/'+width+'-'+action+'-level.png'});
      await page.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugPanel(3);g.debugSaveNow()});
      await page.waitForTimeout(340);
      await page.screenshot({path:out+'/'+width+'-'+action+'.png'});
      await page.evaluate(()=>{
        const g=window.__pixelIsekai.game;
        if(!g.debugLoadSlot(2))throw Error('Slot read failed');
      });
      const restored=await read();
      assert.deepEqual(restored,after);
      results.push({width,action,after});
      console.log('PASS',width,action,after.attack,after.spell,after.growth);
    }
    // Controlled level-two save, then use only the equipment UI to save, stow and re-equip a weapon skill.
    const box=await page.locator('#game-canvas-webgpu').boundingBox();
    const panel=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(180)};
    const drawer=()=>page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      return {sheathed:!!g.equipment.sheathed,selected:g.buildInventory().kit.selected,
        set:g.equipment.loadouts?.A,slots:g.skillSlots,weapon:g.equipment.weapon,msg:g.panelMsg};
    });
    await page.evaluate(()=>{
      const g=window.__pixelIsekai.game;
      g.debugSetSlot(0,'crescent');g.debugPanel(2);g.fadeIn=0;
    });
    const prime=await read();
    const sets=async()=>{await panel(80,79);await panel(207,157);await panel(303,231)};
    await sets();await panel(301,185);await panel(340,126);
    const setup=await drawer();
    assert.equal(setup.set?.skills[0],'crescent',JSON.stringify(setup));
    await panel(33,78);await panel(288,231);
    assert.equal((await drawer()).sheathed,true);
    await sets();await panel(303,230);
    await page.screenshot({path:out+'/'+width+'-redraw.png'});
    await panel(345,230);
    assert.equal((await drawer()).sheathed,true);
    await panel(303,230);await panel(340,126);
    const equipped=await drawer();
    assert.equal(equipped.sheathed,false,JSON.stringify(equipped));
    assert.equal(equipped.weapon,setup.set.weapon);
    assert.deepEqual(equipped.slots,prime.slots);
    assert.deepEqual((await read()).history,prime.history);
    await panel(207,157);await panel(409,230);
    assert.equal((await drawer()).selected,9);
    await page.screenshot({path:out+'/'+width+'-sources.png'});
    await page.evaluate(()=>{const g=window.__pixelIsekai.game;if(!g.debugLoadSlot(2))throw Error('Missing set')});
    assert.equal((await drawer()).sheathed,false);
    assert.deepEqual((await drawer()).set,setup.set);
    console.log('PASS',width,'sheathe and restore',equipped.slots);
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  await writeFile(out+'/receipt.json',JSON.stringify({errors,results},null,2));
  await browser?.close();await server.close();
}
