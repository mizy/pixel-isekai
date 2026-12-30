// Real production entry/exit and reload from original exterior doors.
// Single bad image reaches the real optional texture decoder in an isolated
// cold browser context. Not a natural new-game walk or a physical handset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const out=process.argv[2]??'.verify/dot-tavern-tower-rugs-live';fs.mkdirSync(out,{recursive:true});
const rooms=[
 {id:'moon-deer-tavern',folder:'moon-deer',gate:'tavern_door',required:29,exit:[120,216],rugs:[['tavern_rug_deer_v1',26,124,78,90],['tavern_rug_moon_v1',104,190,34,23]]},
 {id:'star-tower',folder:'star-tower',gate:'tower_door',required:23,exit:[160,232],rugs:[['tower_rug_astral_v1',121,162,78,67],['tower_rug_study_v1',204,154,84,55]]}
];
const base=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),results=[],errors=[];
try{
 for(const room of rooms)for(const fault of [null,...room.rugs.map(r=>r[0])])for(const [width,height] of [[844,390],[568,320]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,...(fault?{serviceWorkers:'block'}:{})});let requests=0;
  const tag=room.folder+'-'+width+'-'+(fault??'healthy');
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  if(fault)await p.route('**/'+room.folder+'/'+fault+'.webp',async r=>{requests++;await r.fulfill({contentType:'image/webp',body:Buffer.from('invalid optional texture')});});
  await p.addInitScript(()=>{window.rugDraws=[];const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(...a){const g=window.__pixelIsekai?.game,art=g?.assets?.roomArt?.[g.activeSceneId()];if(art){const id=Object.entries(art).find(([,v])=>v.img===a[0])?.[0];if(id?.includes('_rug_')||id==='tavern_steam_texture'||id==='tower_v2_crystal'){window.rugDraws.push({id,dest:a.slice(-4)});if(window.rugDraws.length>800)window.rugDraws.shift();}}return draw.apply(this,a);};});
  await p.goto(base.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');
  const home=await p.evaluate(gate=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugPlay();const o=g.world.objectInteractables.find(o=>o.id===gate);for(const [dx,dy] of [[0,14],[0,9],[8,8],[0,12]]){const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.currentPrompt()?.includes('进入'))return {x,y};}throw Error('no original door '+gate);},room.gate);
  const act=()=>p.locator('[data-act="interact"]').tap(),read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return {room:g.activeSceneId(),mode:g.mode,x:g.player.x,y:g.player.y,target:g.areas.inn()?.data.target(g.player),coins:g.items.coin,ink:g.items.ink,stage:g.quest.stage,hp:g.player.hp};});
  await act();await p.waitForFunction(id=>window.__pixelIsekai.game.activeSceneId()===id,room.id);
  const stages=[];
  async function inspect(label){
   await p.waitForTimeout(500);
   const state=await p.evaluate(({room,rugs})=>{const g=window.__pixelIsekai.game,a=g.assets.roomArt[room],ids=rugs.map(r=>r[0]);return {required:Object.keys(a).filter(x=>!ids.includes(x)),images:Object.fromEntries(ids.map(id=>{const v=a[id];return [id,v?{src:v.img.src,w:v.img.naturalWidth,h:v.img.naturalHeight}:null]})),trace:window.rugDraws,controller:!!navigator.serviceWorker.controller};},{room:room.id,rugs:room.rugs});
   assert.equal(state.required.length,room.required);
   for(const [id,x,y,w,h] of room.rugs){const a=state.images[id];if(id===fault){assert.equal(a,null);assert.ok(!state.trace.some(t=>t.id===id));}else{assert.ok(a,id);assert.ok(a.src.endsWith('/'+room.folder+'/'+id+'.webp'));assert.deepEqual([a.w,a.h],[w*3,h*3]);assert.ok(state.trace.some(t=>t.id===id&&JSON.stringify(t.dest)===JSON.stringify([x,y,w,h])),id+' not painted');}}
   if(fault){assert.ok(requests>0);assert.equal(state.controller,false);}
   const effect=room.folder==='moon-deer'?'tavern_steam_texture':'tower_v2_crystal';assert.ok(state.trace.some(t=>t.id===effect),effect+' missing native effect draw');
   const file=tag+'-'+label+'.png';await p.screenshot({path:out+'/'+file});stages.push({label,file,player:await read(),requests,images:state.images,required:state.required.length,draws:[...new Map(state.trace.map(t=>[JSON.stringify(t),t])).values()]});
  }
  await inspect('entry');const entry=await read(),firstRequests=requests;
  // The real room entrance persists a safe return location. Reload via the
  // normal title Continue action; do not restore a fabricated save.
  await p.reload();await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(850);await p.keyboard.press('Enter');await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const restored=await read();
  assert.equal(restored.room,room.id);assert.deepEqual([restored.coins,restored.ink,restored.stage],[entry.coins,entry.ink,entry.stage]);if(fault)assert.ok(requests>firstRequests);
  await inspect('reload');
  // Door is adjacent to the original entry point; only real joystick input.
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{for(let i=0;i<200;i++){const s=await read(),dx=room.exit[0]-s.x,dy=room.exit[1]-s.y,d=Math.hypot(dx,dy);if(d<2.8)break;const k=(d>11?.95:.48)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}}finally{await send('touchEnd');await cdp.detach();}
  await p.waitForTimeout(160);assert.equal((await read()).target,'exit');await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');assert.deepEqual([(await read()).x,(await read()).y],[home.x,home.y]);
  results.push({room:room.id,width,height,fault,home,entry,restored,stages,exit:await read()});await p.close();console.log('PASS',tag);
 }
 assert.deepEqual(errors,[]);console.log('TAVERN_TOWER_RUG_LIVE_PASS',results.length);
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,scope:'controlled original exterior starts; actual room entry, real reload/Continue and touch return; single optional bad image; no physical device'},null,2));await browser.close();await base.close();}
