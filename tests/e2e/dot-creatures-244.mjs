// Actual original-map wisp projectile, no synthetic shot or damage.
// Controlled legal approach and lateral touch motion; all shot physics native.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';import {preview} from 'vite';
const out=process.argv[2],expectRig=process.argv.includes('--rig'),broken=process.argv.includes('--broken');
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'}),results=[],errors=[];
try{
for(const [width,height,night] of [[844,390,false],[568,320,false],[568,320,true]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});p.on('requestfailed',r=>errors.push(r.url()));
 if(broken)await p.route('**/rigs/lantern_wisp-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
 for(const avoid of [false,true]){
 const start=await p.evaluate(({night})=>{
  const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('traveler_spear');g.debugSetDayHour(1,night?22:11);g.fadeIn=0;
  const m=window.field=g.monsters.find(m=>m.kind==='lantern_wisp');if(!m)throw Error('native spawn missing');
  const dirs=[[-1,1],[-1,-1],[1,1],[1,-1]],d=dirs.find(([x,y])=>Array.from({length:31},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+i*x,m.y,5)&&!g.world.circleBlocked(m.x+i*x,m.y-10,0))&&Array.from({length:36},(_,i)=>i).every(i=>!g.world.circleBlocked(m.x+30*x,m.y+i*y,5)));
  if(!d)throw Error('no open native shot and dodge lane');
  g.debugWarp((m.x+d[0]*30-8)/16,(m.y-8)/16);const old=g.assets.sprites.lantern_wisp,rig=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.lantern_wisp)?.lantern_wisp;
  window.trace=[];window.stopTrace=false;function tick(){if(window.stopTrace||m!==window.field)return;const shots=g.projectiles.filter(s=>s.owner==='enemy').map(s=>({x:s.x,y:s.y,vx:s.vx,vy:s.vy,life:s.life,dmg:s.dmg,kind:s.kind}));window.trace.push({time:performance.now(),cast:m.castT,attack:m.attackT,cd:m.attackCd,pos:[m.x,m.y],lock:[m.targetX,m.targetY],hp:g.player.hp,hero:[g.player.x,g.player.y],shots});requestAnimationFrame(tick)}requestAnimationFrame(tick);
  return {pos:[m.x,m.y],hero:[g.player.x,g.player.y],hp:g.player.hp,life:m.hp,dirs:d,rig:!!rig,rigSource:rig?.image.src??null,legacy:[old.naturalWidth,old.naturalHeight]};
 },{night});
 assert.equal(start.life,21);assert.equal(start.rig,expectRig&&!broken);assert.deepEqual(start.legacy,[1152,384]);
 await p.waitForFunction(()=>window.field.castT>0,null,{timeout:10000});
 const label=width+'-'+(night?'night':'day')+'-'+(avoid?'dodge':'stand');
 await p.screenshot({path:out+'/'+label+'-windup.png'});
 if(avoid){const c=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+start.dirs[1]*b.height/2}]});
  await p.waitForFunction(({y,sign})=>(window.__pixelIsekai.game.player.y-y)*sign>30,{y:start.hero[1],sign:start.dirs[1]});
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach()}
 await p.waitForFunction(()=>window.trace.some(f=>f.shots.length>0),null,{timeout:10000});
 await p.screenshot({path:out+'/'+label+'-shot.png'});
 await p.waitForFunction(()=>window.trace.some(f=>f.shots.length>0)&&window.__pixelIsekai.game.projectiles.every(s=>s.owner!=='enemy'),null,{timeout:10000});
 const result=await p.evaluate(()=>{window.stopTrace=true;const g=window.__pixelIsekai.game;return {trace:window.trace,hp:g.player.hp,pos:[window.field.x,window.field.y],hero:[g.player.x,g.player.y],actor:g.sceneSnapshot().actors.find(a=>a.type==='lantern_wisp')?.type}});
 fs.writeFileSync(out+'/'+label+'-diagnostic.json',JSON.stringify({start,result},null,2));assert.equal(result.actor,'lantern_wisp');assert.equal(result.hp,start.hp-(avoid?0:8));assert.deepEqual(result.pos,start.pos);
 const first=result.trace.find(f=>f.shots.length>0);assert.equal(first.shots.length,1);const s=first.shots[0];assert.ok(Math.abs(Math.hypot(s.vx,s.vy)-68)<1e-8);assert.ok(Math.hypot(s.x-start.pos[0],s.y-(start.pos[1]-10))<5);assert.ok(first.attack<=.1+1e-8);
 assert.ok(result.trace.slice(0,result.trace.indexOf(first)).filter(f=>f.attack>.1).every(f=>f.hp===start.hp&&f.shots.length===0));
 await p.screenshot({path:out+'/'+label+'-rest.png'});
 results.push({width,height,night,avoid,start,result,first});
 }
 await p.close();
}
assert.deepEqual(errors,[]);console.log('PASS native wisp actual single projectile, speed/origin/impact and lateral evade');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({expectRig,broken,results,errors,scope:'native original map, controlled initial position, no injected projectile'},null,2)+'\n');await browser.close();server.httpServer?.closeAllConnections();await server.close()}
