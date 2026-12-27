import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Travel only is shortened. Use actual map monsters and input for evasion.
const dir='.verify/next';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try {
  for (const [width,height] of [[844,390],[568,320],[960,540]]) {
    const touch=width!==960;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('pageerror',e=>{console.log(e);errors.push(e.message)});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype;
      const rect=proto.fillRect;
      proto.fillRect=function(x,y,w,h){
        const m=window.field;
        if(m?.kind==='thorn_vine' && this.fillStyle==='#ffe9ad' && x===-1 && w===2 && h===2){
          window.thorns.push([m.targetX,m.targetY,m.attackT]);
        }
        return rect.call(this,x,y,w,h);
      };
      const fill=proto.fillText;
      proto.fillText=function(text,...args){
        if(text==='反击' && window.field)window.counterDrawn=true;
        return fill.call(this,text,...args);
      };
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:4500});
    for(const [id,dmg,life] of [['thorn_vine',8,25],['reed_serpent',8,20],['shell_beetle',9,30],['lantern_wisp',8,21]]) {
      for (const avoid of [false,true]) {
        const start=await page.evaluate(id=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('traveler_spear');g.fadeIn=0;
          g.debugSetDayHour(1,11);
          const enemies=g.monsters.filter(m=>m.kind===id);
          if(enemies.length!==1)throw Error('Wrong spawn count: '+id);
          const m=window.field=enemies[0];
          const sheet=g.assets.sprites[id];
          if(!sheet?.src.endsWith('/monsters/'+id+'.png')||sheet.naturalWidth!==1152||sheet.naturalHeight!==384)
            throw Error('Wrong atlas: '+id);
          const distance=id==='lantern_wisp'?48:20;
          g.debugWarp((m.x+distance-8)/16,(m.y-8)/16);
          window.thorns=[];
          window.orb=false;
          window.counterDrawn=false;
          window.firstSwing=null;
          // Sample inside the page so a slow host round trip cannot skip the first swing.
          function frame(){
            if(g.projectiles.some(p=>p.owner==='enemy')&&g.player.hp===60)window.orb=true;
            if(window.field!==m || m.dead || window.counterDrawn)return;
            if(m.attackT>0.1 && !window.firstSwing)
              window.firstSwing={hp:g.player.hp,earlyCue:window.counterDrawn};
            requestAnimationFrame(frame);
          }
          requestAnimationFrame(frame);
          return {life:m.hp,hero:g.player.hp,name:m.name,anchor:[m.x,m.y]};
        },id);
        console.log(width,id,avoid,start);
        assert.equal(start.life,life);
        await wait(()=>window.field.castT>0);
        if (!avoid) await page.screenshot({path:dir+'/'+width+'-'+id+'.png'});
        else {
          const cdp=touch?await page.context().newCDPSession(page):null;
          const vertical=id!=='shell_beetle';
          const key=vertical?'s':'d';
          if (touch) {
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(vertical?0:b.width/2),y:y+(vertical?b.height/2:0)}]});
          } else await page.keyboard.down(key);
          await wait(()=>{
            const p=window.__pixelIsekai.game.player,m=window.field;
            return m.kind!=='shell_beetle'?p.y-m.homeY>16:Math.abs(p.x-m.homeX)>35;
          });
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          else await page.keyboard.up(key);
        }
        await wait(()=>window.counterDrawn);
        assert.deepEqual(await page.evaluate(()=>window.firstSwing),{hp:start.hero,earlyCue:false});
        if(id==='lantern_wisp')await wait(()=>!window.__pixelIsekai.game.projectiles.some(p=>p.owner==='enemy'));
        if(!avoid)await page.screenshot({path:dir+'/'+width+'-'+id+'-rest.png'});
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game,m=window.field;
          return {hp:g.player.hp,anchor:[m.x,m.y],at:[g.player.x,g.player.y],
            snapshot:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type};
        });
        console.log('rest',result);
        assert.equal(result.snapshot,id);
        if(id==='thorn_vine'){
          const thorns=await page.evaluate(()=>window.thorns);
          assert.ok(thorns.length>0);
          assert.ok(thorns.every(([x,y,t])=>x===start.anchor[0]+20 && y===start.anchor[1] && t>0 && t<=0.1));
        }
        assert.equal(await page.evaluate(()=>window.orb),id==='lantern_wisp');
        assert.deepEqual(result.anchor,start.anchor);
        assert.equal(result.hp,start.hero-(avoid?0:dmg));
        if(avoid && width===844){
          const cdp=await page.context().newCDPSession(page);
          const r=await page.locator('[data-act="attack"]').boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
          try{
            await page.waitForFunction(()=>window.field.dead,null,{timeout:8500});
            const end=await page.evaluate(()=>{const g=window.__pixelIsekai.game;return [g.equipment.weapon,g.player.hp,window.field.respawnT,g.equipment.finds?.rolls?.length??0];});
            console.log('kill',id,end);
            assert.equal(end[0],'traveler_spear');
            assert.equal(end[1],start.hero);
            assert.ok(end[2]>15 && end[2]<=17);
            assert.equal(end[3],0);
          }finally{
            await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          }
        }

      }
    }
    await flankBeetle(page,touch,width);
    await page.close();
  }
  console.log('errors',errors);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }

// Isolate direction from weapon RNG with two equal hits during a single windup.
async function flankBeetle(page,touch,width){
  const cdp=touch?await page.context().newCDPSession(page):null;
  const b=touch?await page.locator('#joystick').boundingBox():null;
  await page.evaluate(()=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
    const m=window.field=g.monsters.find(e=>e.kind==='shell_beetle');
    g.debugWarp(m.x/16,(m.y-8)/16);
    window.flank=[];
    function probe(){
      const dx=g.player.x-m.x;
      if(m.castT>0 && (!window.flank.length || (window.flank.length===1 && dx < -2))){
        const before=m.hp;
        g.damageMonster(m,9,'sword',{kb:0,stun:0});
        window.flank.push({dx,dy:g.player.y-m.y,cast:m.castT,damage:before-m.hp});
      }
      if(window.flank.length<2 && !m.attackT)requestAnimationFrame(probe);
    }
    requestAnimationFrame(probe);
  });
  await page.waitForFunction(()=>window.flank.length>0,null,{timeout:3000});
  if(touch){
    const x=b.x+b.width/2,y=b.y+b.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-b.width/2,y:y+b.height/4}]});
  }else{
    await page.keyboard.down('Shift');
    await page.keyboard.down('a');
    await page.keyboard.down('s');
  }
  try{
    await page.waitForFunction(()=>window.flank.length===2||window.field.attackT>0,null,{timeout:3000});
  }finally{
    if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    else {await page.keyboard.up('a');await page.keyboard.up('s');await page.keyboard.up('Shift');}
  }
  const hits=await page.evaluate(()=>window.flank);
  console.log('flank',width,hits);
  assert.deepEqual(hits.map(h=>h.damage),[5,9]);
  assert.ok(hits[0].dx>0 && hits[1].dx<0 && hits[1].cast>0);
  await page.waitForFunction(()=>window.field.attackCd>0,null,{timeout:3000});
  assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.player.hp),60);
}
