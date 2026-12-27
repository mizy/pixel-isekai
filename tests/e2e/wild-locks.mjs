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
    await page.close();
  }
  console.log('errors',errors);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
