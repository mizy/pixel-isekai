import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const dir='.verify/boss';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try {
  for (const [width,height] of [[844,390],[568,320],[960,540]]) {
    const touch=width!==960;
    if (!touch && process.argv.includes("--phone")) continue;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:4500});
    for(const [id,dmg,life] of [['slime_king',11,84],['stone_guardian',15,148],['moon_water_demon',13,124]]) {
      for (const avoid of [false,true]) {
        const start=await page.evaluate(id=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
          g.debugSetDayHour(1,11);
          const bosses=g.monsters.filter(m=>m.fieldBoss===id);
          if(bosses.length!==1) throw Error('Spawn count '+id+': '+bosses.length);
          const m=window.field=bosses[0];
          const sheet=g.assets.sprites[id];
          if (!sheet || sheet.naturalWidth!==1152 || sheet.naturalHeight!==384 ||
            !sheet.src.endsWith('/monsters/'+id+'.png')) throw Error('Missing atlas '+id);
          const vertical=id==='stone_guardian';
          const direction=[1,-1].find(d=>Array.from({length:vertical?33:52},(_,i)=>i)
            .every(i=>!g.world.circleBlocked(m.x+(vertical?0:i*d),m.y+(vertical?i*d:0),5)));
          if(!direction)throw Error('No horizontal lane at '+m.x+','+m.y);
          g.debugWarp((m.x+(vertical?0:24*direction)-8)/16,(m.y+(vertical?32*direction:0)-8)/16);
          return {life:m.hp,hero:g.player.hp,direction,name:m.name,anchor:[m.x,m.y]};
        },id);
        console.log(width,id,avoid,start);
        assert.equal(start.life,life);
        await wait(()=>window.field.castT>0);
        if (!avoid) await page.screenshot({path:dir+'/'+width+'-'+id+'.png'});
        else {
          const sign=start.direction*(id==='stone_guardian'?-1:1);
          const cdp=touch?await page.context().newCDPSession(page):null;
          const vertical=id==='stone_guardian';
          const key=vertical?(sign===1?'s':'w'):(sign===1?'d':'a');
          if (touch) {
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(vertical?0:sign*b.width/2),y:y+(vertical?sign*b.height/2:0)}]});
          } else await page.keyboard.down(key);
          await wait(()=>{
            const p=window.__pixelIsekai.game.player,m=window.field;
            const d=Math.hypot(p.x-m.x,p.y-m.y);
            return m.fieldBoss==='stone_guardian'?d<13:d>45;
          });
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          else await page.keyboard.up(key);
        }
        await wait(()=>window.field.attackT>0.1);
        assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.player.hp),start.hero);
        await wait(()=>window.field.attackCd>0.8 && !window.field.attackT);
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game,m=window.field;
          return {hp:g.player.hp,anchor:[m.x,m.y],at:[g.player.x,g.player.y],
            snapshot:g.sceneSnapshot().actors.find(a=>a.fieldBoss===m.fieldBoss)?.fieldBoss};
        });
        console.log('rest',result);
        assert.equal(result.snapshot,id);
        assert.deepEqual(result.anchor,start.anchor);
        assert.equal(result.hp,start.hero-(avoid?0:dmg));
        if (avoid) {
          const loot=await page.evaluate(()=>{
            const g=window.__pixelIsekai.game,m=window.field;
            const hp=m.hp;
            g.damageMonster(m,7,'sword',{kb:0,stun:0});
            const counter=hp-m.hp;
            g.damageMonster(m,m.hp,'sword');
            const first=g.equipment.finds?.rolls?.length;
            g.damageMonster(m,99,'sword');
            return {counter,dead:m.dead,respawn:m.respawnT,first,repeat:g.equipment.finds?.rolls?.length};
          });
          if (id==='moon_water_demon') {
            const bag=await page.evaluate(()=>window.__pixelIsekai.game.buildInventory().kit.bag);
            assert.deepEqual(bag.items.map(item=>item.style),['银鬃戒']);
            assert.equal(bag.marks,1);
          }
          console.log('counter / finish probe',loot);
          assert.deepEqual(loot,{counter:7,dead:true,respawn:17,first:1,repeat:1});
        }
      }
    }
    await page.close();
  }
  console.log('errors',errors);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
