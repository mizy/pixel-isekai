// Actual original-map mushroom disk, vine lock and serpent bite comparison.
// The only controlled steps are a legal initial spawn approach and the
// original spawn control. Combat, evasion and defeat use native game.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const out=process.argv[2]??'.verify/dot-creatures-241-243';
const expectRig=process.argv.includes('--rig');
const broken=process.argv.find(a=>a.startsWith('--broken='))?.split('=')[1];
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[],results=[];
try{
 for(const [width,height,night] of [[844,390,false],[568,320,false],[568,320,true]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});p.on('requestfailed',r=>errors.push(r.url()));
  if(broken)await p.route('**/rigs/'+broken+'-*.png',r=>r.fulfill({contentType:'image/png',body:Buffer.from('invalid')}));
  await p.addInitScript(()=>{const p=CanvasRenderingContext2D.prototype,f=p.fillText;p.fillText=function(txt,...a){if(txt==='反击'&&window.field)window.counterDrawn=true;return f.call(this,txt,...a)};});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:60000});
  const wait=fn=>p.waitForFunction(fn,null,{timeout:10000});
  for(const [kind,dmg,life] of [['spore_mushroom',7,22],['thorn_vine',8,25],['reed_serpent',8,20]])for(const avoid of [false,true]){
   const start=await p.evaluate(({kind,night})=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('traveler_spear');g.debugSetDayHour(1,night?22:11);g.fadeIn=0;
    const enemies=g.monsters.filter(m=>m.kind===kind);if(enemies.length!==1)throw Error('spawn count');const m=window.field=enemies[0];
    const sheet=g.assets.sprites[kind],skin=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(x=>x?.[kind])?.[kind];
    const d=[1,-1].find(s=>Array.from({length:40},(_,i)=>i).every(i=>kind==='spore_mushroom'?!g.world.circleBlocked(m.x+i*s,m.y,5):!g.world.circleBlocked(m.x+20*s,m.y+i,5)));
    if(!d)throw Error('no native walkable test lane');
    g.debugWarp((m.x+d*20-8)/16,(m.y-8)/16);window.counterDrawn=false;window.trace=[];
    function trace(){if(window.field!==m||m.dead||window.counterDrawn)return;window.trace.push({cast:m.castT,attack:m.attackT,target:[m.targetX,m.targetY],dir:m.dir,hp:g.player.hp,xy:[m.x,m.y],hero:[g.player.x,g.player.y]});requestAnimationFrame(trace)}
    requestAnimationFrame(trace);
    return{hp:g.player.hp,life:m.hp,anchor:[m.x,m.y],d,oldSrc:sheet.src,oldSize:[sheet.naturalWidth,sheet.naturalHeight],rig:!!skin,rigSource:skin?.image.src??null,night};
   },{kind,night});
   assert.equal(start.life,life);assert.deepEqual(start.oldSize,[1152,384]);assert.equal(start.rig,expectRig&&broken!==kind);
   await wait(()=>window.field.castT>0);
   const label=width+'-'+(night?'night':'day')+'-'+kind+'-'+(avoid?'dodge':'stand');
   await p.screenshot({path:out+'/'+label+'-windup.png'});
   if(avoid){
    const c=await p.context().newCDPSession(p),b=await p.locator('#joystick').boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+(kind==='spore_mushroom'?start.d*b.width/2:0),y:y+(kind==='spore_mushroom'?0:b.height/2)}]});
    await p.waitForFunction(k=>{const g=window.__pixelIsekai.game,m=window.field;return k==='spore_mushroom'?Math.abs(g.player.x-m.homeX)>35:g.player.y-m.homeY>16},kind,{timeout:10000});
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();
   }
   await wait(()=>window.counterDrawn);
   const result=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.field;return{hp:g.player.hp,anchor:[m.x,m.y],hero:[g.player.x,g.player.y],trace:window.trace,type:g.sceneSnapshot().actors.find(a=>a.type===m.kind)?.type}});
   assert.equal(result.type,kind);assert.deepEqual(result.anchor,start.anchor);assert.equal(result.hp,start.hp-(avoid?0:dmg));assert.equal(result.trace.find(t=>t.attack>.1)?.hp,start.hp);
   await p.screenshot({path:out+'/'+label+'-rest.png'});
   let defeat;
   if(avoid&&width===844){const c=await p.context().newCDPSession(p),b=await p.locator('[data-act="attack"]').boundingBox();
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    try{await wait(()=>window.field.dead);defeat=await p.evaluate(()=>({hp:window.__pixelIsekai.game.player.hp,dead:window.field.dead,respawn:window.field.respawnT,rolls:window.__pixelIsekai.game.equipment.finds?.rolls?.length??0}));assert.ok(defeat.dead&&defeat.respawn>15&&defeat.respawn<=17);assert.equal(defeat.rolls,0)}finally{await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach()}
   }
   results.push({width,height,night,kind,avoid,start,result,defeat});
  }
  await p.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS native mushroom, vine and serpent stand/dodge, actual input defeat at 844 and day/night separated');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({expectRig,broken:broken??null,results,errors,scope:'native combat from controlled original spawn, immutable lock trace'},null,2)+'\n');await browser.close();server.httpServer?.closeAllConnections();await server.close()}
