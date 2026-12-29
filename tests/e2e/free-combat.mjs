import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try {
  for(const [width,height] of [[844,390],[568,320]]){
    const touch=width<960;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const cdp=await page.context().newCDPSession(page);
    const hold=(x,y)=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    const release=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    const wait=fn=>page.waitForFunction(fn,null,{timeout:4000});
    const shot=name=>page.screenshot({path:'.verify/free/'+width+'-'+name+'.png'});
    const button=id=>page.locator('[data-act="'+id+'"]');
    const press=(id,key)=>touch?button(id).tap():page.keyboard.press(key);
    const reset=id=>page.evaluate(id=>{
      const g=window.g=window.__pixelIsekai.game;
      g.debugNewGame(2,true);
      g.debugPlay();
      g.debugGiveWeapon('apprentice_sword');
      g.debugGiveWeapon(id);
      g.debugWarp(160,170);
      g.story.unlockRewrite();
      g.fadeIn=0;
    },id);
    await reset('boxing_gloves');
    const original = await page.evaluate(()=>g.skillSlots);
    assert.equal(original.includes('jump_slash'),false);
    await page.evaluate(()=>g.debugPanel(1));
    await page.waitForTimeout(300);
    const box=await page.locator('canvas').first().boundingBox();
    for(const i of [0,1]){
      await tapPanel(page,box,48+i*77,230,!touch);
      await page.waitForTimeout(120);
      await tapPanel(page,box,288+i*70,182,!touch);
      await page.waitForTimeout(180);
    }
    await shot('skills');
    const slots=await page.evaluate(()=>g.skillSlots);
    console.log(width,slots);
    assert.deepEqual(slots,['parry','dodge',original[1]]);
    await page.evaluate(()=>g.debugPlay());
    await page.waitForTimeout(250);
    await shot('play');
    await press('skill1','k');
    await wait(()=>g.actions.shield==='parry');
    const parry=await page.evaluate(()=>{
      const m=g.debugSpawnMonster('goblin',36,0,100);
      g.motion.interrupt(0);
      const hp=g.player.hp;
      g.damagePlayer(20,m);
      return [hp-g.player.hp,100-m.hp];
    });
    assert.deepEqual(parry,[0,12]);
    await wait(()=>!g.player.recoverT);
    const before=await page.evaluate(()=>[g.player.x,g.player.y]);
    await press('skill2','l');
    await wait(()=>g.player.skillCd.dodge>0&&!g.dash);
    const distance=await page.evaluate(([x,y])=>Math.hypot(g.player.x-x,g.player.y-y),before);
    assert.ok(Math.abs(distance-36)<.1,distance);
    await wait(()=>!g.player.skillCd.parry);
    if(touch){
      const {x,y,width:w,height:h}=await button('skill1').boundingBox();
      await hold(x+w/2,y+h/2);
    }else await page.keyboard.down('k');
    await wait(()=>g.actions.shield==='guard');
    if(touch){
      await page.waitForSelector('#skill-tip:not([hidden])',{timeout:1500});
      assert.match(await page.innerText('#skill-tip'),/长按转为举盾/);
      assert.equal(await page.evaluate(()=>g.actions.shield),'guard');
    }
    await shot('guard');
    const lost=await page.evaluate(()=>{
      g.motion.interrupt(0);
      const hp=g.player.hp;
      g.damagePlayer(20,null);
      return hp-g.player.hp;
    });
    assert.equal(lost,7);
    if(touch)await release();else await page.keyboard.up('k');
    await wait(()=>!g.actions.shield);
    for(const [id,x] of [['boxing_gloves',21],['oak_staff',43],['hunting_bow',110]]){
      await reset(id);
      await page.evaluate(x=>{
        window.m=g.debugSpawnMonster('goblin',x,-2,150);
        window.trace=[];
        const trace=()=>{
          if(window.m!==m0)return;
          window.trace.push([m.hp,m.stunT,m.launchT??0,g.projectiles.length]);
          requestAnimationFrame(trace);
        };
        const m0=m;
        trace();
      },x);
      await page.waitForTimeout(120);
      if(touch){
        const b=await button('attack').boundingBox();
        await hold(b.x+b.width/2,b.y+b.height/2);
      }else await page.keyboard.down('j');
      if(id==='boxing_gloves')await wait(()=>m.launchT>0);
      else await wait(()=>m.hp<150);
      if(touch)await release();else await page.keyboard.up('j');
      await page.waitForTimeout(110);
      await shot(id);
      const hits=await page.evaluate(()=>trace.filter((a,i)=>i&&a[0]!==trace[i-1][0]));
      console.log(width,id,hits,parry,distance,lost);
      if(id==='boxing_gloves')assert.ok(hits.length>=3&&hits.slice(0,2).every(a=>a[1]>0)&&hits[2][2]>0);
      if(id==='hunting_bow')assert.ok(await page.evaluate(()=>trace.some(a=>a[3]>0&&a[0]===150)));
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
} finally {
  console.log(errors);
  await browser.close();
  await server.close();
}
