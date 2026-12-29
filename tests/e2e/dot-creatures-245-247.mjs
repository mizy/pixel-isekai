import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Debug starting positions and spear. Use actual map monsters and input for evasion.
const dir=process.argv[2]??'.verify/dot-245-247';
const expected=new Set((process.argv.find(x=>x.startsWith('--rig='))?.split('=')[1]??'').split(',').filter(Boolean));
const broken=process.argv.find(x=>x.startsWith('--broken='))?.split('=')[1];
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[];
try {
  for (const [width,height,night] of [[844,390,false],[568,320,false],[568,320,true]]) {
    const touch=width!==960;
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    page.on('pageerror',e=>{console.log(e);errors.push(e.message)});
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url());});
    page.on('requestfailed',r=>errors.push(r.url()));

    await page.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype;
      const fill=proto.fillText;
      proto.fillText=function(label,...args){
        if(window.field && label===window.cue)window.warned=true;
        return fill.call(this,label,...args);
      };
    });
    if(broken)await page.route('**/rigs/'+broken+'-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:5000});
    for(const [id,dmg,distance,cue] of [
      ['paper_crane',6,-20,'翼扫 · 出圈'],['joint_puppet',8,16,'回扫 · 去正面'],
      ['ruin_acolyte',8,36,'双石 · 走中缝'],
      ['ruin_acolyte',8,84,'双石 · 走中缝']
    ]){
      const stone=id==='ruin_acolyte';
      for(const avoid of [false,true]){
        const start=await page.evaluate(({id,distance,cue,night})=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');
          g.debugGiveWeapon('traveler_spear');g.fadeIn=0;g.debugSetDayHour(1,night?22:11);
          const enemies=g.monsters.filter(m=>m.kind===id);
          if(enemies.length!==1)throw Error('Wrong spawn count: '+id);
          const m=window.field=enemies[0];
          const sheet=g.assets.sprites[id];const rig=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.[id])?.[id];
          if(!sheet?.src.endsWith('/monsters/'+id+'.png')||sheet.naturalWidth!==1152||sheet.naturalHeight!==384)
            throw Error('Wrong atlas: '+id);
          g.debugWarp((m.x+distance-8)/16,(m.y-8)/16);
          if(g.world.circleBlocked(g.player.x,g.player.y,5))throw Error('blocked fixture');
          window.cue=cue;window.warned=false;
          const trace=window.trace={};
          const frame=()=>{
            if(window.field!==m||m.dead||trace.rest)return;
            if(m.castT>0&&!trace.cast)trace.cast=[m.dir,m.targetX-m.homeX,m.targetY-m.homeY];
            if(m.attackT>0.1&&g.player.hp!==60)trace.early=true;
            if(m.attackT>0&&m.attackT<=0.1&&!trace.hit)
              trace.hit=[m.dir,m.x-m.homeX,m.y-m.homeY,g.player.hp];
            const shards=g.projectiles.filter(p=>p.kind==='shard');
            if(shards.length===2&&!trace.pair){
              trace.pair=[shards[1].y-shards[0].y,g.player.hp,g.sceneSnapshot().projectiles.filter(p=>p.type==='shard').length];
              trace.shards=shards.map(p=>({x:p.x,y:p.y,vx:p.vx,vy:p.vy,life:p.life}));
            }
            if(trace.cast&&m.attackCd>0&&!m.attackT)trace.rest=true;
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
          return {hero:g.player.hp,anchor:[m.x,m.y],start:[g.player.x-m.x,g.player.y-m.y],rig:!!rig,rigSource:rig?.image.src??null};
        },{id,distance,cue,night});
        assert.equal(start.rig,expected.has(id)&&broken!==id);
        const label=width+'-'+(night?'night':'day')+'-'+id+'-'+distance+'-'+(avoid?'avoid':'stand');
        console.log(width,id,avoid,start);
        assert.deepEqual(start.start,[distance,0]);
        await wait(()=>window.trace.cast&&window.warned);
        if(avoid!==stone){
          const vertical=stone||id==='paper_crane';
          const key=vertical?'w':'a';
          const cdp=touch?await page.context().newCDPSession(page):null;
          if(touch){
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-(vertical?0:b.width/2),y:y-(vertical?b.height/2:0)}]});
          }else{await page.keyboard.down('Shift');await page.keyboard.down(key)}
          await wait(()=>{
            const m=window.field,p=window.__pixelIsekai.game.player;
            if(m.kind==='joint_puppet')return p.x-m.homeX<-3;
            if(m.kind==='cave_scorpion')return p.x-m.homeX<9;
            return m.homeY-p.y>(m.kind==='ruin_acolyte'?17:11);
          });
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          else{await page.keyboard.up(key);await page.keyboard.up('Shift')}
        }
        await page.screenshot({path:dir+'/'+label+'-windup.png'});
        await wait(()=>window.trace.rest);
        if(stone){
          await wait(()=>window.trace.pair);
          if(distance===84&&!avoid){
            await wait(()=>window.__pixelIsekai.game.projectiles.some(p=>p.kind==='shard' && p.x>window.field.x+35));
            await page.screenshot({path:dir+'/'+label+'-shards.png'});
          }
          if(!avoid)await wait(()=>window.__pixelIsekai.game.player.hp<60);
          else await wait(()=>window.__pixelIsekai.game.projectiles.every(p=>p.kind!=='shard'||p.x>window.__pixelIsekai.game.player.x+14));
        }
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game,m=window.field;
          return {...window.trace,hp:g.player.hp,snapshot:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type};
        });
        console.log('rest',result);
        assert.equal(result.snapshot,id);
        assert.ok(!result.early);
        assert.equal(result.cast[0],id==='joint_puppet'||id==='paper_crane'?'left':'right');
        assert.deepEqual(result.hit,[result.cast[0],id==='paper_crane'?-20:0,id==='paper_crane'?-12:0,60-(avoid||stone?0:dmg)]);
        if(stone){assert.deepEqual(result.pair,[38,60,2]);assert.ok(result.shards.every(s=>Math.abs(Math.hypot(s.vx,s.vy)-72)<1e-8));assert.ok(Math.abs((result.shards[0].y+result.shards[1].y)/2-(start.anchor[1]-10))<1e-8);}
        await page.screenshot({path:dir+'/'+label+'-rest.png'});
        results.push({width,height,night,id,distance,avoid,start,result});
        assert.equal(result.hp,start.hero-(avoid?0:dmg));
        if(avoid && width===844 && distance<84){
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
} finally { fs.writeFileSync(dir+'/receipt.json',JSON.stringify({expected:[...expected],broken:broken??null,results,errors,scope:'actual original map, original native touch, official prior fixtures; first paired shot, not synthetic'},null,2)+'\n');await browser.close();server.httpServer?.closeAllConnections(); await server.close(); }
