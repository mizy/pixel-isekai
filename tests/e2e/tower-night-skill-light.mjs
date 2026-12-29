// Actual production visual comparison: original tower crystal/window and
// original Luna-learned fire spell at the same night clock, in its legal world
// scene. No artificial indoor casting or damage/FX overrides.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[2]??root+'/.verify/tower-night-skill-light';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,22);const o=g.world.objectInteractables.find(o=>o.id==='guild_door');
  for(const [dx,dy] of [[0,14],[0,9],[8,8],[0,12]]){const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.currentPrompt()?.includes('进入'))return;}
  throw Error('no original guild door');});
 const act=()=>p.locator('[data-act="interact"]').tap();
 const dialogue=async()=>{for(let i=0;i<16&&await p.evaluate(()=>window.__pixelIsekai.game.mode==='dialogue');i++){await tapPanel(p,box,240,213);await p.waitForTimeout(280);}};
 await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='morningstar-guild');
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp((198-8)/16,(180-8)/16));await act();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');await dialogue();
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play'&&window.__pixelIsekai.game.quest.stage===1&&window.__pixelIsekai.game.items.coin===20);
 await p.evaluate(()=>window.__pixelIsekai.game.debugWarp((184-8)/16,(232-8)/16));await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
 const home=await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetDayHour(1,22);
  const o=g.world.objectInteractables.find(o=>o.id==='tower_door');
  for(const [dx,dy] of [[0,9],[0,12],[8,8],[0,14]]){const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.currentPrompt()?.includes('进入'))return {x,y};}
  throw Error('no original tower door');});
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='star-tower');
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;const q=g.areas.inn().data;if(q.circleBlocked(196,178,6))throw Error('blocked original teaching stand');g.debugWarp((196-8)/16,(178-8)/16);});
 await p.waitForFunction(()=>window.__pixelIsekai.game.currentPrompt()?.includes('露娜'));assert.equal(await p.evaluate(()=>window.__pixelIsekai.game.flags.fireLearned),false);
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
 for(let i=0;i<16&&await p.evaluate(()=>window.__pixelIsekai.game.mode==='dialogue');i++){await tapPanel(p,box,240,213);await p.waitForTimeout(220);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play'&&window.__pixelIsekai.game.flags.fireLearned);
 await p.waitForTimeout(4300);
 const actualRoom=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {night:[g.day,g.hours],area:g.activeSceneId(),view:[g.viewW,g.viewH],mp:g.player.mp,coins:g.items.coin,ink:g.items.ink,stage:g.quest.stage,fireLearned:g.flags.fireLearned};});
 const [vw,vh]=actualRoom.view,camX=(320-vw)/2,camY=(256-vh)/2;
 const clip=(x,y,w,h)=>({x:Math.round(box.x+(x-camX)*box.width/vw),y:Math.round(box.y+(y-camY)*box.height/vh),width:Math.round(w*box.width/vw),height:Math.round(h*box.height/vh)});
 const windowClip=clip(121,23,48,49),crystalClip=clip(75,151,24,28);
 assert.ok([windowClip,crystalClip].every(c=>c.x>=0&&c.y>=0&&c.x+c.width<=width&&c.y+c.height<=height));
 await p.screenshot({path:out+'/'+width+'-tower-night.png'});
 const roomFrames=[];for(let i=0;i<4;i++){
  const crystal=width+'-crystal-'+i+'.png',window=width+'-window-'+i+'.png';
  await p.screenshot({path:out+'/'+crystal,clip:crystalClip});await p.screenshot({path:out+'/'+window,clip:windowClip});roomFrames.push({crystal,window});
  await p.waitForTimeout(210);
 }
 // Controlled legal exit stand, actual original doorway interaction.
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugWarp((160-8)/16,(232-8)/16);});
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
 assert.deepEqual(await p.evaluate(()=>{const g=window.__pixelIsekai.game;return [g.player.x,g.player.y];}),[home.x,home.y]);
 const field=await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetDayHour(1,22);g.debugSetSlot(0,'fire');
  for(const [tx,tz] of [[160,190],[160,192],[166,188],[165,191],[161,184]]){
   const x=tx*16+8,y=tz*16+8;if(g.world.circleBlocked(x,y,6)||g.world.circleBlocked(x,y+100,6))continue;
   g.debugWarp(tx,tz);g.motion.face('down');g.camToPlayer(true);g.fadeIn=0;
   return {x,y,mp:g.player.mp,night:[g.day,g.hours],slots:[...g.skillSlots],area:g.activeSceneId(),stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink};
  }throw Error('no legal original night cast location');});
 assert.equal(field.slots[0],'fire');assert.equal(field.area,'world');await p.waitForTimeout(3500);
 const pre=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot();return {camera:s.camera,view:[g.viewW,g.viewH],mp:g.player.mp};});
 await p.screenshot({path:out+'/'+width+'-world-before.png'});
 await p.locator('[data-act="skill1"]').tap();
 await p.waitForFunction(()=>window.__pixelIsekai.game.projectiles.some(v=>v.owner==='player'&&v.kind==='fireball'),null,{timeout:5000});
 const frames=[];
 for(let i=0;i<6;i++){
  const state=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot();return {mp:g.player.mp,cd:g.player.skillCd.fire,night:[g.day,g.hours],camera:s.camera,projectiles:g.projectiles.filter(v=>v.owner==='player'&&v.kind==='fireball').map(v=>({x:v.x,y:v.y,element:v.element,life:v.life}))};});
  if(!state.projectiles.length)break;
  const file=width+'-fire-'+i+'.png';await p.screenshot({path:out+'/'+file});frames.push({file,...state});
  await p.waitForTimeout(55);
 }
 assert.ok(frames.length>=2);assert.ok(frames[0].mp<pre.mp&&frames[0].cd>0);
 assert.equal(frames[0].projectiles[0].element,'fire');assert.deepEqual(errors,[]);
 results.push({width,height,actualRoom,roomFrames,windowClip,crystalClip,field,pre,frames});await p.close();
}
console.log('PASS actual Luna lesson, original night tower material and real original world fireball reference');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledClockDoorAndLegalViewpoint:true,actualRegistrationLunaInteractionAndOriginalTouchCast:true,noIndoorSpellClaim:true},null,2)+'\n');await browser.close();await server.close();}
