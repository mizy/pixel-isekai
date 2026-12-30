// Same actual imported progression save and original bandit elite. Real UI
// weapon equip, controlled legal position and direction, actual held touch
// attack. Observe native arrows/HP/timing; no HP or item injection.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';import {chromium} from 'playwright-core';import {preview} from 'vite';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';
const out=resolve(process.argv[2]),fixtures=resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),errors=[],rows=[];
try{for(const [width,height] of [[844,390],[568,320]])for(const weapon of ['hunting_bow','reed_shortbow']){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);const box=await p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,box,x,y);await p.waitForTimeout(200)},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
 await tap(240,169);await mode('slots');const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'real-after-purchase.json',mimeType:'application/json',buffer:fs.readFileSync(join(fixtures,width+'-after-buy-local-fixture.json'))});await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');
 assert.equal(await p.evaluate(() => window.__pixelIsekai.game.activeSceneId()), 'world',
   '短弓专项需要主世界存档。请先回到主世界保存，再导入对照档。');
 await p.locator('.tbtn.pause').tap();await mode('pause');await tap(180,59);await mode('panel');await tap(166,26);
 const card=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,v=g.buildInventory();return {weapon:g.equipment.weapon,choices:v.choices,choice:v.choice,current:v.current,coin:g.items.coin};});
 const before=await card();if(before.weapon!==weapon){for(let tries=0;tries<6;tries++){const b=await card(),i=b.choices.findIndex(c=>c.id===weapon&&!c.serial);assert.ok(i>=0);const size=b.choices.length>10?9:10,start=Math.floor(b.choice/size)*size;if(i<start||i>=start+size){await tap(218,196);continue;}const j=i-start;await tap(34+46*(j%5),135+60*Math.floor(j/5));await tap(357,232);break;}}
 const eq=await card();assert.equal(eq.weapon,weapon);assert.equal(eq.coin,before.coin);await p.screenshot({path:join(out,width+'-'+weapon+'-card.png')});await tap(438,26);await mode('play');
 const start=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=g.monsters.find(m=>m.name==='山贼头目'&&!m.dead);if(!m)throw Error('actual elite missing');const x=m.x-76,y=m.y;if(g.world.circleBlocked(x,y,6))throw Error('blocked approach');for(let i=0;i<=12;i++)if(g.world.circleBlocked(x+76*i/12,y,3))throw Error('blocked shot lane');g.motion.relocate({x,y});g.motion.face('right');g.camToPlayer(true);g.fadeIn=0;window.dotTarget=m;
  const arrows=[],hits=[],seen=new Set();
  const firstT=g.time,firstWall=performance.now();
  let oldHp=m.hp, frame;
  // HP can also change between arrows when a saved relic triggers a delayed cut.
  const unsubscribe=g.onDamage(e=>{
    if(m.hp===oldHp)return;
    hits.push({t:g.time-firstT,tick:g.simTick,source:e.source,damage:oldHp-m.hp,remaining:m.hp});
    oldHp=m.hp;
  });
  const trace=()=>{
    for(const a of g.projectiles){
      if(a.kind!=='arrow'||seen.has(a))continue;
      seen.add(a);
      arrows.push({t:g.time-firstT,wallMs:performance.now()-firstWall,stage:g.player.attackStage,
        damage:a.dmg,velocity:Math.hypot(a.vx,a.vy),x:a.x,y:a.y});
    }
    window.dotShotTrace={arrows,hits,dead:m.dead,hp:m.hp,playerHp:g.player.hp};
    frame=requestAnimationFrame(trace);
  };
  trace();
  window.stopShotTrace=()=>{cancelAnimationFrame(frame);unsubscribe();};
  return{x,y,tx:m.x,ty:m.y,hp:m.hp,playerHp:g.player.hp,weapon:g.weaponDef().id,speed:g.weaponDef().speed};
 });
 const pad=await p.locator('[data-act="attack"]').boundingBox({timeout:8000}),cdp=await p.context().newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
 try{await p.waitForFunction(()=>window.dotShotTrace?.arrows.length>=3||window.dotShotTrace?.dead,null,{timeout:9000});await p.screenshot({path:join(out,width+'-'+weapon+'-combat.png')});}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
 await p.waitForTimeout(500);
 const trace=await p.evaluate(()=>{window.stopShotTrace();return window.dotShotTrace;});
 assert.deepEqual(trace.arrows.map(a=>a.stage),[0,1,2],'需要对同一目标射出完整三箭');
 const direct=trace.hits.filter(h=>h.source==='sword');
 assert.equal(direct.length,3,'每箭应有一次直接命中，遗物追加伤害单列');
 assert.equal(trace.hits.reduce((n,h)=>n+h.damage,0),start.hp-trace.hp);
 assert.ok(trace.playerHp>0);
 rows.push({width,height,weapon,start,card:eq.current,trace});
 console.log(width,weapon,JSON.stringify(trace));
 await p.close();
}assert.deepEqual(errors,[]);console.log('REED_BOW_ACTUAL_COMBAT_PAIR_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'two base bows with same actual imported save and original enemy, controlled initial position/face; actual touch attacks; observational, combat RNG not artificially aligned',rows,errors},null,2));await browser.close();await server.close();}
