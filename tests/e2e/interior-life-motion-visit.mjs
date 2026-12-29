// Four original actual rooms: controlled legal outside approach, genuine
// interact entry, natural game clock, 8fps real images. No new room or reward.
import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';import {chromium} from 'playwright-core';import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/interior-life-motion';
fs.mkdirSync(out,{recursive:true});const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const cases=[['tavern_door','moon-deer-tavern','soup-steam',134,66,44,39],['guild_door','morningstar-guild','banner',101,51,34,37],['smithy_door','morningstar-smithy','water-barrel',69,185,40,39],['tower_door','star-tower','open-tome',131,97,34,25]];
const results=[],errors=[];
try{for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
 await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:12000});
 const rows=[];
 for(const [door,room,label,x,y,w,h] of cases){
  const at=await p.evaluate(door=>{const g=window.__pixelIsekai.game,o=g.world.objectInteractables.find(x=>x.id===door);if(!o)throw Error('original door absent '+door);
   for(const [dx,dy] of [[0,14],[8,14],[-8,14],[14,8],[-14,8],[0,22]]){
    const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.findInteractable()?.id===door)return {x:g.player.x,y:g.player.y};
   }throw Error('no real original door position '+door);
  },door);await p.locator('[data-act="interact"]').tap();
  await p.waitForFunction(room=>window.__pixelIsekai.game.activeSceneId()===room,room,{timeout:10000});
  await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:12000});await p.waitForTimeout(300);
  const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot();return {room:g.activeSceneId(),camera:{x:(g.areas.bounds().width-s.viewport.width)/2,y:(g.areas.bounds().height-s.viewport.height)/2},viewport:s.viewport,hero:[g.player.x,g.player.y],time:s.time,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage}});
  const before=await read(),sx=width/before.viewport.width,sy=height/before.viewport.height;
  const clip={x:Math.round((x-before.camera.x)*sx),y:Math.round((y-before.camera.y)*sy),width:Math.round(w*sx),height:Math.round(h*sy)};
  assert.ok(clip.x>=0&&clip.y>=0&&clip.x+clip.width<=width&&clip.y+clip.height<=height,JSON.stringify({room,clip,before}));
  const lanternClip=room==='moon-deer-tavern'?{x:Math.round((95-before.camera.x)*sx),y:Math.round((65-before.camera.y)*sy),width:Math.round(14*sx),height:Math.round(16*sy)}:null;
  const dir=out+'/'+width+'-'+label;fs.mkdirSync(dir,{recursive:true});const times=[],hashes=[],lanternHashes=[],start=performance.now();
  for(let i=0;i<32;i++){
   const wait=start+i*125-performance.now();if(wait>0)await p.waitForTimeout(wait);
   times.push(performance.now()-start);await p.screenshot({path:dir+'/'+String(i).padStart(3,'0')+'.png'});
   if(i%4===0){const image=await p.screenshot({clip});hashes.push(createHash('sha256').update(image).digest('hex'));await fs.promises.writeFile(dir+'/crop-'+i+'.png',image);if(lanternClip){const lantern=await p.screenshot({clip:lanternClip});lanternHashes.push(createHash('sha256').update(lantern).digest('hex'));await fs.promises.writeFile(dir+'/lantern-'+i+'.png',lantern);}}
  }
  assert.ok(new Set(hashes).size>=3,'visible detail crop should move '+label+' '+JSON.stringify({clip,before}));
  if(lanternClip)assert.ok(new Set(lanternHashes).size>=3,'actual existing wall wick changes');
  const after=await read();assert.deepEqual([after.room,after.hero,after.coin,after.ink,after.stage],[before.room,before.hero,before.coin,before.ink,before.stage]);
  // Real original southern exit: walk on the existing walkable spine.
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),cx=stick.x+stick.width/2,cy=stick.y+stick.height/2;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy}]});
  try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:cx,y:cy+stick.height*.48}]});await p.waitForFunction(()=>window.__pixelIsekai.game.currentPrompt()==='返回晨星镇',null,{timeout:6000});}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
  const back=await read();assert.ok(Math.hypot(back.hero[0]-at.x,back.hero[1]-at.y)<2);
  rows.push({room,label,clip,before,after,back,at,distinctCropFrames:new Set(hashes).size,lanternClip,distinctLanternFrames:new Set(lanternHashes).size,times});
 }
 results.push({width,height,rows});await p.close();
}
assert.deepEqual(errors,[]);console.log('PASS four actual doors and returns, natural visible steam/banner/water/tome motion and no gameplay state changes');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledOutsideApproaches:true,actualDoorInput:true,naturalClock:true},null,2)+'\n');await browser.close();await server.close();}
