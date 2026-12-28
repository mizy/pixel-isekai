import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Debug starting positions and spear. Use actual map monsters and input for evasion.
const dir='.verify/valley-hunts';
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
      proto.fillText=function(label,...args){
        if(window.field && label===window.cue)window.warned=true;
        return fill.call(this,label,...args);
      };
    });
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForSelector('body[data-ready="1"]');
    const wait=fn=>page.waitForFunction(fn,null,{timeout:5000});
    const cdp=touch?await page.context().newCDPSession(page):null;
    for(const [kind,tx,tz,distance,cue,dmg] of [
      ['ink_moth',21,36,5,'墨粉 · 留正面',6],
      ['brush_imp',64,17,20,'横扫 · 贴近',8],
      ['hourglass',82,15,22,'沙环 · 留中心',8],
      ['thread_soldier',18,14,10,'盾推 · 绕背',9],
      ['chroma_leech',37,26,20,'吸血 · 横移',8],
      ['broken_mask',77,63,72,'三裂 · 穿隙',7],
    ]){
      for(const avoid of [false,true]){
        console.log('start',width,kind,avoid);
        const hp=await page.evaluate(({kind,tx,tz,distance,cue})=>{
          const g=window.__pixelIsekai.game;
          g.debugNewGame(2,true);g.debugPlay();
          g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('traveler_spear');
          g.debugSetStage(10);
          g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});
          g.motion.relocate(g.world.portal);
          if(!g.enterValley())throw Error('gate');
          const x=tx*16+8,y=tz*16+8;
          g.motion.relocate({x:x+120,y});
          g.updateValleyGuard(1/60);
          const m=window.field=g.valley.monsters.find(m=>m.kind===kind);
          if(!m||Math.hypot(m.x-x,m.y-y)>1)throw Error('spawn '+kind);
          const sprite=g.assets.sprites[kind];
          if(!sprite.src.endsWith('/'+kind+'.png')||sprite.naturalWidth!==1152)throw Error('sheet');
          g.motion.relocate({x:m.x+distance,y:m.y});
          g.camToPlayer(true);g.motion.advanceProtection(10);g.fadeIn=0;
          window.cue=cue;window.warned=false;
          const t=window.trace={shards:0,rest:false,actor:false};
          const frame=()=>{
            if(window.field!==m)return;
            if(m.castT>0)t.cast=true;
            if(t.cast&&!m.attackT&&m.attackCd>0)t.rest=true;
            t.actor ||= g.sceneSnapshot().actors.some(a=>a.type===kind);
            t.shards=Math.max(t.shards,g.projectiles.filter(p=>p.kind==='shard').length);
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
          return g.player.hp;
        },{kind,tx,tz,distance,cue});
        await wait(()=>window.trace.cast&&window.warned);
        const bait=['ink_moth','hourglass'].includes(kind);
        const horizontal=['thread_soldier','brush_imp'].includes(kind);
        if(avoid!==bait){
          const key=horizontal?'a':'w';
          if(touch){
            const b=await page.locator('#joystick').boundingBox();
            const x=b.x+b.width/2,y=b.y+b.height/2;
            await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
            await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-(horizontal?b.width/2:0),y:y-(horizontal?0:b.height/2)}]});
          }else await page.keyboard.down(key);
          await wait(()=>{
            const m=window.field,p=window.__pixelIsekai.game.player;
            if(m.kind==='thread_soldier')return p.x<m.x-1;
            if(m.kind==='brush_imp')return p.x<m.x+11;
            return m.y-p.y>(m.kind==='broken_mask'?18:m.kind==='chroma_leech'?8:12);
          });
          if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          else await page.keyboard.up(key);
        }
        if(!avoid)await page.screenshot({path:dir+'/'+width+'-'+kind+'.png'});
        await wait(()=>window.trace.rest);
        if(kind==='broken_mask')await wait(()=>window.trace.shards===3&&!window.__pixelIsekai.game.projectiles.length);
        const result=await page.evaluate(()=>{
          const g=window.__pixelIsekai.game,m=window.field;
          return {...window.trace,hp:g.player.hp,x:g.player.x-m.x,y:g.player.y-m.y};
        });
        console.log(JSON.stringify(result));
        assert.ok(result.actor);
        assert.equal(result.hp,hp-(avoid?0:dmg));
        if(avoid&&width===844){
          if(kind==='broken_mask'){
            // Bring the test player into melee range after all three shards are gone.
            await page.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.field;
              g.motion.relocate({x:m.x+22,y:m.y});g.motion.face('left')});
          }
          const r=await page.locator('[data-act="attack"]').boundingBox();
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
          try{
            await page.waitForFunction(()=>window.field.dead,null,{timeout:9000});
            const marks=await page.evaluate(()=>window.__pixelIsekai.game.pages.save());
            assert.ok(marks.includes('seen_'+kind)&&!marks.includes('valley_guard_defeated'));
            console.log('kill',kind);
          }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
        }
      }
    }
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{console.log('errors',errors);await browser.close();await server.close()}
