// Actual original-map armor and sideway claw combat comparison.
// The only controlled steps are a legal initial spawn approach and the
// isolated equal-damage flank diagnostic. Combat, evasion, and defeat use native game.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const out=process.argv[2]??'.verify/dot-creatures-239-240';
const expectRig=process.argv.includes('--rig');
const broken=process.argv.find(a=>a.startsWith('--broken='))?.split('=')[1];
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[],guards=[];
try{
 for(const [width,height,night] of [[844,390,false],[568,320,false],[568,320,true]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});p.on('requestfailed',r=>errors.push(r.url()));
  if(broken)await p.route('**/rigs/'+broken+'-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  await p.addInitScript(()=>{
   const nativeRAF=window.requestAnimationFrame.bind(window),ids=new WeakMap();let serial=0;window.dotRafCpu=[];
   window.requestAnimationFrame=fn=>{if(!ids.has(fn))ids.set(fn,++serial);const id=ids.get(fn);return nativeRAF(t=>{const before=performance.now();try{fn(t)}finally{if(window.dotRafActive&&fn!==window.dotTraceFn)window.dotRafCpu.push({id,ms:performance.now()-before})}})};
   const p=CanvasRenderingContext2D.prototype,f=p.fillText;p.fillText=function(txt,...a){if(txt==='反击'&&window.field)window.counterDrawn=true;return f.call(this,txt,...a)};});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
  const wait=fn=>p.waitForFunction(fn,null,{timeout:10000});
  for(const [kind,dmg,life] of [['shell_beetle',9,30],['marsh_crab',8,26]])for(const avoid of [false,true]){
   const start=await p.evaluate(({kind,night})=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('traveler_spear');g.debugSetDayHour(1,night?22:11);g.fadeIn=0;
    const enemies=g.monsters.filter(m=>m.kind===kind);if(enemies.length!==1)throw Error('spawn count');const m=window.field=enemies[0];
    const sheet=g.assets.sprites[kind],skin=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.[kind])?.[kind];
    const d=[1,-1].find(s=>Array.from({length:40},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+i*s,m.y,5)));
    if(!d)throw Error('no native walkable test lane');
    g.debugWarp((m.x+d*20-8)/16,(m.y-8)/16);window.counterDrawn=false;window.trace=[];window.dotRafCpu=[];window.dotRafActive=true;
    function trace(){if(window.field!==m||m.dead||window.counterDrawn)return;window.trace.push({t:performance.now(),cast:m.castT,attack:m.attackT,target:[m.targetX,m.targetY],dir:m.dir,hp:g.player.hp,xy:[m.x,m.y],hero:[g.player.x,g.player.y]});requestAnimationFrame(trace)}
    window.dotTraceFn=trace;requestAnimationFrame(trace);
    return{hp:g.player.hp,life:m.hp,anchor:[m.x,m.y],d,oldSrc:sheet.src,oldSize:[sheet.naturalWidth,sheet.naturalHeight],rig:!!skin,rigSource:skin?.image.src??null,night};
   },{kind,night});
   assert.equal(start.life,life);assert.deepEqual(start.oldSize,[1152,384]);assert.equal(start.rig,expectRig&&broken!==kind);
   await wait(()=>window.field.castT>0);
   const label=width+'-'+(night?'night':'day')+'-'+kind+'-'+(avoid?'dodge':'stand');
   const shotBefore=await p.evaluate(()=>({cast:window.field.castT,attack:window.field.attackT,player:[window.__pixelIsekai.game.player.x,window.__pixelIsekai.game.player.y]}));
   await p.screenshot({path:out+'/'+label+'-windup.png'});
   const shotAfter=await p.evaluate(()=>({cast:window.field.castT,attack:window.field.attackT}));
   if(avoid){
    const c=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+start.d*b.width/2,y}]});
    await wait(()=>Math.abs(window.__pixelIsekai.game.player.x-window.field.homeX)>35);
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
   }
   await wait(()=>window.counterDrawn);
   const result=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.field;window.dotRafActive=false;return{hp:g.player.hp,anchor:[m.x,m.y],hero:[g.player.x,g.player.y],trace:window.trace,rafCpu:window.dotRafCpu,type:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type}});
   assert.equal(result.type,kind);assert.deepEqual(result.anchor,start.anchor);assert.equal(result.hp,start.hp-(avoid?0:dmg));assert.equal(result.trace.find(t=>t.attack>.1)?.hp,start.hp);
   await p.screenshot({path:out+'/'+label+'-rest.png'});
   let defeat;
   if(avoid&&width===844){const c=await p.context().newCDPSession(p),b=await p.locator('[data-act="attack"]').boundingBox();
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    try{await wait(()=>window.field.dead);defeat=await p.evaluate(()=>({hp:window.__pixelIsekai.game.player.hp,dead:window.field.dead,respawn:window.field.respawnT,rolls:window.__pixelIsekai.game.equipment.finds?.rolls?.length??0}));assert.ok(defeat.dead&&defeat.respawn>15&&defeat.respawn<=17);assert.equal(defeat.rolls,0)}finally{await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach()}
   }
   const dt=result.trace.slice(1).map((t,i)=>t.t-result.trace[i].t).sort((a,b)=>a-b);const quantile=q=>dt[Math.ceil(dt.length*q)-1];
   const groups={};for(const s of result.rafCpu)(groups[s.id]??=[]).push(s.ms);const native=Object.values(groups).filter(x=>x.length>=Math.max(20,result.trace.length*.6)).sort((a,b)=>b.reduce((x,y)=>x+y,0)-a.reduce((x,y)=>x+y,0))[0];assert.ok(native?.length);native.sort((a,b)=>a-b);const cpuQ=q=>native[Math.ceil(native.length*q)-1];
   results.push({width,height,night,kind,avoid,start,result,defeat,shotPhase:[shotBefore,shotAfter],frameTiming:{samples:dt.length,p50:quantile(.5),p95:quantile(.95),missedOver25ms:dt.filter(x=>x>25).length,cpu:{kind:'main RAF CPU simulation and submission not GPU',samples:native.length,p50:cpuQ(.5),p95:cpuQ(.95)}}});
  }
  // Controlled equal incoming damage during the same actual beetle windup,
  // not an assertion that a player attack necessarily did nine damage.
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');const m=window.field=g.monsters.find(e=>e.kind==='shell_beetle');g.debugWarp(m.x/16,(m.y-8)/16);window.flank=[];function frame(){const dx=g.player.x-m.x;if(m.castT>0&&(!window.flank.length||(window.flank.length===1&&dx< -2))){const before=m.hp;g.damageMonster(m,9,'sword',{kb:0,stun:0});window.flank.push({dx,dy:g.player.y-m.y,cast:m.castT,reaction:m.wildReaction??null,damage:before-m.hp})}if(window.flank.length<2&&!m.attackT)requestAnimationFrame(frame)};requestAnimationFrame(frame)});
  await wait(()=>window.flank.length>0);const c=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-b.width/2,y:y+b.height/4}]});
  try{await wait(()=>window.flank.length===2||window.field.attackT>0)}finally{await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach()}
  const flank=await p.evaluate(()=>window.flank);assert.deepEqual(flank.map(s=>s.damage),[5,9]);if(expectRig)assert.deepEqual(flank.map(s=>s.reaction),['guard_tremble',null]);assert.ok(flank[0].dx>0&&flank[1].dx<0);guards.push({width,height,night,flank,scope:'controlled equal incoming damage during native windup'});
  await wait(()=>window.field.attackCd>0);assert.equal(await p.evaluate(()=>window.__pixelIsekai.game.player.hp),60);
  await p.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS native beetle and crab stand/dodge, beetle guard front/back, actual input defeat at two widths');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({expectRig,broken:broken??null,results,guards,errors,scope:'native combat from controlled original spawn, controlled equal damage guard diagnostic'},null,2)+'\n');await browser.close();await server.close()}
