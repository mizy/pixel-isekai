// Native old/new boar behavior baseline; optional rig expectation after factory registration.
// Controlled legal start at the original spawn; actual input, combat and losses.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out=process.argv[2]??'.verify/dot-creatures-238';
const expectRig=process.argv.includes('--rig');
const broken=process.argv.includes('--broken');
const low=process.argv.includes('--low');
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[];
try{
 for(const [width,height] of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  if(broken)await p.route('**/rigs/bristle_boar-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  await p.addInitScript(()=>{
   const nativeRAF=window.requestAnimationFrame.bind(window);const ids=new WeakMap();let serial=0;
   window.dotRafCpu=[];
   window.requestAnimationFrame=fn=>{if(!ids.has(fn))ids.set(fn,++serial);const id=ids.get(fn);return nativeRAF(time=>{const before=performance.now();try{fn(time)}finally{if(window.dotRafActive&&fn!==window.dotTraceFn)window.dotRafCpu.push({id,ms:performance.now()-before})}})};
   const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText;
   proto.fillText=function(text,...args){if(text==='反击'&&window.field)window.counterDrawn=true;return fill.call(this,text,...args)};
  });
  await p.goto(server.resolvedUrls.local[0]+(low?'?quality=low':''));await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
  const wait=fn=>p.waitForFunction(fn,null,{timeout:9000});
  for(const [avoid,prefer] of [[false,1],[true,1],[false,-1]]){
   const start=await p.evaluate(({night,prefer})=>{
    const g=window.__pixelIsekai.game;
    g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.fadeIn=0;
    g.debugSetDayHour(1,night?22:11);
    const enemies=g.monsters.filter(m=>m.kind==='bristle_boar');
    if(enemies.length!==1)throw Error('original spawn count '+enemies.length);
    const m=window.field=enemies[0];
    const skins=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(v=>v?.cave_bat||v?.cave_scorpion||v?.bristle_boar);
    const lane=[prefer].find(d=>Array.from({length:54},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+i*d,m.y,5))&&Array.from({length:38},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+20*d,m.y+i,5)));
    if(!lane)return {unavailable:true,prefer,originalSpawn:[m.x,m.y]};
    g.debugWarp((m.x+20*lane-8)/16,(m.y-8)/16);
    window.counterDrawn=false;window.trace=[];window.dotRafCpu=[];window.dotRafActive=true;
    function frame(){
     if(window.field!==m||m.dead||window.counterDrawn)return;
     const a={t:performance.now(),x:m.x,y:m.y,dir:m.dir,cast:m.castT,attack:m.attackT,cd:m.attackCd,targetX:m.targetX,targetY:m.targetY,heroHP:g.player.hp,heroX:g.player.x,heroY:g.player.y};
     window.trace.push(a);requestAnimationFrame(frame);
    }
    window.dotTraceFn=frame;requestAnimationFrame(frame);
    return {hp:g.player.hp,boarHP:m.hp,spawn:[m.x,m.y],direction:lane,atlas:g.assets.sprites.bristle_boar.src,atlasSize:[g.assets.sprites.bristle_boar.naturalWidth,g.assets.sprites.bristle_boar.naturalHeight],rig:!!skins?.bristle_boar,batRig:!!skins?.cave_bat,scorpionRig:!!skins?.cave_scorpion,rigSource:skins?.bristle_boar?.image.src??null,night};
   },{night:width===568,prefer});
   if(start.unavailable){results.push({width,height,avoid,prefer,skipped:start});continue;}
   assert.equal(start.boarHP,36);assert.deepEqual(start.atlasSize,[1152,384]);assert.equal(start.rig,expectRig&&!broken);assert.ok(start.batRig&&start.scorpionRig,'other registered creatures shall stay active');
   await wait(()=>window.field.castT>0);
   const prefix=width+'-'+(avoid?'dodge':'stand')+(prefer===-1?'-left':'');
   await p.screenshot({path:out+'/'+prefix+'-windup.png'});
   if(avoid){
    const cdp=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+b.height/2}]});
    await wait(()=>window.__pixelIsekai.game.player.y-window.field.homeY>16);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
   }
   await wait(()=>window.counterDrawn);
   const result=await p.evaluate(()=>{
    const g=window.__pixelIsekai.game,m=window.field;
    window.dotRafActive=false;
    return{hp:g.player.hp,anchor:[m.x,m.y],hero:[g.player.x,g.player.y],rendered:document.body.dataset.renderer,low:g.lowDetail,trace:window.trace,rafCpu:window.dotRafCpu,actualType:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type};
   });
   assert.equal(result.actualType,'bristle_boar');if(low)assert.equal(result.low,true);assert.equal(result.hp,start.hp-(avoid?0:11));
   assert.ok(Math.abs(result.anchor[0]-start.spawn[0]-start.direction*52)<.1);
   const first=result.trace.find(x=>x.attack>.1);assert.equal(first?.heroHP,start.hp);
   await p.screenshot({path:out+'/'+prefix+'-recovery.png'});
   const elapsed=result.trace.slice(1).map((t,i)=>t.t-result.trace[i].t).sort((a,b)=>a-b);
   const quantile=q=>elapsed[Math.ceil(elapsed.length*q)-1];
   const groups={};for(const s of result.rafCpu)(groups[s.id]??=[]).push(s.ms);const native=Object.values(groups).filter(x=>x.length>=Math.max(20,result.trace.length*.6)).sort((a,b)=>b.reduce((x,y)=>x+y,0)-a.reduce((x,y)=>x+y,0))[0];if(!native)throw Error('missing native RAF CPU callback sample');native.sort((a,b)=>a-b);const cpuQ=q=>native[Math.ceil(native.length*q)-1];
   assert.ok(result.trace.some(t=>t.dir===(prefer===1?'right':'left')&&t.attack>0));
   let defeat;
   if(avoid&&width===844&&!broken){
    const c=await p.context().newCDPSession(p),box=await p.locator('[data-act="attack"]').boundingBox();
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    try{await wait(()=>window.field.dead);defeat=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.field;return{dead:m.dead,respawn:m.respawnT,hp:g.player.hp,rolls:g.equipment.finds?.rolls?.length??0}});assert.ok(defeat.dead&&defeat.respawn>15&&defeat.respawn<=17);assert.equal(defeat.rolls,0);}
    finally{await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();}
    await p.screenshot({path:out+'/'+prefix+'-defeat.png'});
    await p.reload();await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
    await p.keyboard.press('Enter');await wait(()=>window.__pixelIsekai.game.mode==='play');
    const reopened=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=g.monsters.find(a=>a.kind==='bristle_boar'),s=Object.getOwnPropertySymbols(g.assets.sprites).map(k=>g.assets.sprites[k]).find(x=>x?.bristle_boar||x?.cave_bat);return{spawn:!!m,home:m?[m.homeX,m.homeY]:null,rig:!!s?.bristle_boar}});
    assert.ok(reopened.spawn);assert.equal(reopened.rig,expectRig&&!broken);defeat.reopened=reopened;
   }
   results.push({width,height,avoid,prefer,start,result,defeat,frameTiming:{kind:'RAF interval, not pure rendering cost',samples:elapsed.length,p50:quantile(.5),p95:quantile(.95),cpu:{kind:'actual main RAF callback CPU incl simulation/render submission, not isolated GPU duration',samples:native.length,p50:cpuQ(.5),p95:cpuQ(.95)}}});
  }
  // Locate a real wall on a native legal attack ray from the actual spawn.
  const wall=await p.evaluate(()=>{
   const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.fadeIn=0;
   const m=window.field=g.monsters.find(x=>x.kind==='bristle_boar');const candidates=[];
   for(let i=0;i<32;i++){
    const a=2*Math.PI*i/32,dx=Math.cos(a),dy=Math.sin(a);let step=1;
    while(step<=53&&!g.world.circleBlocked(m.x+dx*step,m.y+dy*step,4.5))step++;
    const px=m.x+dx*18,py=m.y+dy*18;
    if(step>22&&step<52&&!g.world.circleBlocked(px,py,6))candidates.push({dx,dy,firstBlocked:step,px,py});
   }
   if(!candidates.length)return {available:false,spawn:[m.x,m.y]};
   const c=candidates[0];g.debugWarp((c.px-8)/16,(c.py-8)/16);
   return {...c,available:true,spawn:[m.x,m.y],hp:g.player.hp};
  });
  if(wall.available){
   await wait(()=>window.field.castT>0);
   await wait(()=>window.field.attackCd>0&&window.field.attackT===0&&window.field.castT===0);
   const end=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.field;return {hp:g.player.hp,at:[m.x,m.y],cd:m.attackCd,reaction:m.wildReaction,solid:g.world.circleBlocked(m.x,m.y,4.5)}});
   const travel=Math.hypot(end.at[0]-wall.spawn[0],end.at[1]-wall.spawn[1]);
   assert.ok(travel<52&&!end.solid&&end.cd>1.2);assert.equal(end.hp,wall.hp);if(expectRig)assert.equal(end.reaction,'crash_stop');
   await p.screenshot({path:out+'/'+width+'-wall-stop.png'});
   results.push({width,height,wall,end,travel});
  }else results.push({width,height,wall});
  await p.close();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS boar original spawn, native 52 movement/11 damage, true touch dodge at both widths/day-night');
}finally{
 fs.writeFileSync(out+'/receipt.json',JSON.stringify({expectRig,broken,low,scope:'controlled original spawn approach; native AI, timing, actual stand/touch dodge, old versus later rig expectation',results,errors},null,2)+'\n');
 await browser.close();await server.close();
}
