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
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    page.on('requestfailed',r=>errors.push(r.url()));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:4500});
    for(const [id,dmg,life] of [['cave_bat',6,16],['bristle_boar',11,36],['spore_mushroom',7,22],['marsh_crab',8,26]]) {
      for (const avoid of [false,true]) {
        const start=await page.evaluate(id=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
          g.debugSetDayHour(1,11);
          const enemies=g.monsters.filter(m=>m.kind===id);
          if(enemies.length!==1) throw Error('Spawn count '+id+': '+enemies.length);
          const m=window.field=enemies[0];
          const sheet=g.assets.sprites[id];
          if (!sheet || sheet.naturalWidth!==1152 || sheet.naturalHeight!==384 ||
            !sheet.src.endsWith('/monsters/'+id+'.png')) throw Error('Missing atlas '+id);
          const direction=[1,-1].find(d=>Array.from({length:54},(_,i)=>i)
            .every(i=>!g.world.circleBlocked(m.x+i*d,m.y,5)) &&
            Array.from({length:38},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+20*d,m.y+i,5)));
          if(!direction)throw Error('No lane at '+m.x+','+m.y);
          g.debugWarp((m.x+20*direction-8)/16,(m.y-8)/16);
          return {life:m.hp,hero:g.player.hp,direction,name:m.name,anchor:[m.x,m.y]};
        },id);
        console.log(width,id,avoid,start);
        assert.equal(start.life,life);
        await wait(()=>window.field.castT>0);
        if (!avoid) await page.screenshot({path:dir+'/'+width+'-'+id+'.png'});
        else {
          const sign=start.direction;
          const cdp=touch?await page.context().newCDPSession(page):null;
          const vertical=id==='bristle_boar'||id==='cave_bat';
          const key=vertical?'s':(sign===1?'d':'a');
          if (touch) {
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(vertical?0:sign*b.width/2),y:y+(vertical?b.height/2:0)}]});
          } else await page.keyboard.down(key);
          await wait(()=>{
            const p=window.__pixelIsekai.game.player,m=window.field;
            return m.kind==='cave_bat'||m.kind==='bristle_boar'?p.y-m.homeY>16:Math.abs(p.x-m.homeX)>35;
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
            snapshot:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type};
        });
        console.log('rest',result);
        assert.equal(result.snapshot,id);
        if(id==='bristle_boar'||id==='cave_bat'){
          const travel=id==='bristle_boar'?52:20;
          assert.ok(Math.abs(result.anchor[0]-start.anchor[0]-start.direction*travel)<0.1);
        }else assert.deepEqual(result.anchor,start.anchor);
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
          console.log('counter / finish probe',loot);
          assert.deepEqual(loot,{counter:7,dead:true,respawn:17,first:undefined,repeat:undefined});
        }
      }
    }
    await page.close();
  }
  console.log('errors',errors);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); await server.close(); }
