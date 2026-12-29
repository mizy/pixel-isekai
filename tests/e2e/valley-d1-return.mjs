// Actual D1 candidate revisit. Controlled late-game/bridge-start setup only; no new door or player warp during measured path.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/d1-east-return';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{
 for(const [width,height] of [[568,320],[844,390]])for(const choice of ['lamp','memory']){
 if(process.argv[4]&&process.argv[4]!==width+'-'+choice)continue;
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(2,true);g.debugPlay();g.debugSetStage(10);g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});g.motion.relocate(g.world.portal);g.camToPlayer(true);g.fadeIn=0;});
 const box=await p.locator('#game-canvas-webgpu').boundingBox();
 await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='valley_gate');await tapPanel(p,box,137,185);
 await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='faded-valley');
 const trace=[],shots=[],routeDialogues=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,mp:b.mp,maxMp:b.maxMp,area:g.activeSceneId(),mode:g.mode,story:g.valleyStoryPrompt(),stage:g.quest.stage,choice:g.quest.valleyChoice??null,items:{...g.items},bridge:g.valley?.data.query.bridgeRestored,hunts:g.valley?.monsters.map(m=>m.kind),clock:[g.day,g.hours],returnPos:g.valley?.returnPos}});
 const restore=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp)});
 async function warp(tx,tz){await p.evaluate(([tx,tz])=>{const g=window.__pixelIsekai.game;const x=tx*16+8,y=tz*16+8;if(g.valley.data.query.circleBlocked(x,y,6))throw Error('controlled arrival not legal');g.motion.relocate({x,y});g.camToPlayer(true);g.fadeIn=0;},[tx,tz]);}
 async function snap(label){await p.waitForTimeout(180);const s=await read(),file=width+'-'+choice+'-'+label+'.png';await p.screenshot({path:out+'/'+file});shots.push({label,file,...s});return s;}
 async function dialogue(){for(let i=0;i<12&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(220);}await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');}
 async function interact(){await p.locator('[data-act="interact"]').tap();}
 async function walk(tx,tz){
  const route=await p.evaluate(([tx,tz])=>{
   const g=window.__pixelIsekai.game,b=g.player,w=g.valley.data.query,step=8,N=256,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx((tx+.5)*16,(tz+.5)*16),queue=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<queue.length&&!prev.has(end);i++)for(const k of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N]){const [x,y]=xy(k);if(!prev.has(k)&&x>=8&&y>=8&&x<w.width&&y<w.height&&!w.circleBlocked(x,y,6)){prev.set(k,queue[i]);queue.push(k);}}
   if(!prev.has(end))throw Error('no original legal valley route '+tx+','+tz);
   const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];
   for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));
   return {corners,steps:ids.length-1};
  },[tx,tz]);
  let stick=null;
  for(let retry=0;retry<12&&!stick;retry++){
   const s=await read();assert.equal(s.area,'faded-valley');
   if(s.mode==='dialogue'){
    const lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(v=>v.text).join(''));
    assert.ok(lines.trim().length>0);routeDialogues.push({tx,tz,lines,at:[s.x,s.y]});
    await snap('route-dialogue-'+routeDialogues.length);await dialogue();
   }
   await p.waitForTimeout(100);
   stick=await p.locator('#joystick').boundingBox();
  }
  assert.ok(stick,'real touch joystick not available at '+JSON.stringify(await read()));
  const cdp=await p.context().newCDPSession(p);
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{
   for(const [x,y] of route.corners){let ok=false;for(let i=0;i<900;i++){
    let s=await read();assert.equal(s.area,'faded-valley');
    if(s.mode==='dialogue'){
     await send('touchEnd');const lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(v=>v.text).join(''));
     assert.ok(lines.trim().length>0,'actual triggered dialogue must exist');
     routeDialogues.push({tx,tz,lines,at:[s.x,s.y]});
     await snap('route-dialogue-'+routeDialogues.length);await dialogue();await send('touchStart');s=await read();
    }
    assert.equal(s.mode,'play');const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);if(d<2.8){ok=true;break;}
    const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);
   }if(!ok){await p.screenshot({path:out+'/'+width+'-'+choice+'-stuck.png'});throw Error(JSON.stringify({stuck:[x,y],current:await read(),route}));}}
  }finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(100);}
  trace.push({tx,tz,end:await read(),steps:route.steps});
 }

 const restored=choice==='memory';
 // Control start for bridge state; actual original repair, not direct flag mutation.
 if(restored){await warp(42,49);await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.valley.data.query.bridgeRestored);}
 await warp(78,33);
 await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='valley_choice');
 await tapPanel(p,box,240,choice==='lamp'?115:178);
 await p.waitForFunction(choice=>window.__pixelIsekai.game.quest.valleyChoice===choice,choice);
 await dialogue();
 const start=await snap('ferry-start');
 assert.equal(start.bridge,restored);
 // The open original eastern grass approach is deliberately used, so the
 // pigment court remains intact and the optional hunt registration is avoided.
 await walk(75,33);await walk(75,41);await snap('east-grass-north');
 await walk(75,48);await snap('east-grass-turn');
 await walk(73,48);await snap('court-edge');
 await walk(71,48);await snap('candidate-footpoint');
 const clearance=await p.evaluate(()=>{const g=window.__pixelIsekai.game,q=g.valley.data.query,b=g.player;let blocked=0;
  for(let dx=-24;dx<=24;dx+=2)for(let dy=-16;dy<=16;dy+=2)blocked+=q.circleBlocked(71*16+8+dx,48*16+8+dy,6)?1:0;
  return {blocked,actualPosition:[b.x,b.y]};});
 assert.equal(clearance.blocked,0);
 const phaseFrames=[];
 if(process.env.D1_MOTION==='1'){
  await p.waitForTimeout(650);
  const region=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot(),sx=innerWidth/s.viewport.width,sy=innerHeight/s.viewport.height;
   const x=69*16+3,y=48*16+3;return {clip:{x:Math.round((x-5-s.camera.x)*sx),y:Math.round((y-8-s.camera.y)*sy),width:Math.round(12*sx),height:Math.round(11*sy)},camera:s.camera};});
  const c=region.clip;assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=width&&c.y+c.height<=height);
  for(let i=0;i<8;i++){
   const cam=await p.evaluate(()=>window.__pixelIsekai.game.sceneSnapshot().camera);
   assert.ok(Math.hypot(cam.x-region.camera.x,cam.y-region.camera.y)<.01,'camera drift during motion');
   const file=width+'-'+choice+'-court-breeze-'+i+'.png';
   const pixels=await p.screenshot({path:out+'/'+file,clip:c});
   phaseFrames.push({file,sha256:createHash('sha256').update(pixels).digest('hex')});
   await p.waitForTimeout(190);
  }
  assert.ok(new Set(phaseFrames.map(f=>f.sha256)).size>=3,'static court breeze at '+width+' '+choice);
 }
 await walk(75,48);await snap('retreat-turn');
 await walk(75,38);await snap('return-ferry-approach');
 await walk(78,33);const returned=await snap('ferry-return');
 assert.deepEqual(returned.items,start.items);assert.equal(returned.choice,choice);
 assert.equal(returned.stage,start.stage);assert.equal(returned.bridge,start.bridge);
 assert.equal(returned.hp,start.hp);assert.ok(!returned.hunts.includes('broken_mask'),'avoidance path enrolled optional southern hunt');
 // Both original land routes remain supported; never paint a fake northern bridge.
 await walk(65,33);await walk(64,49);await walk(53,49);
 await snap('east-north-fork');
 const northBlocked=await p.evaluate(()=>window.__pixelIsekai.game.valley.data.query.circleBlocked(47*16+8,49*16+8,6));
 assert.equal(northBlocked,!restored);
 if(restored){await walk(42,49);await snap('actual-north-crossed');}
 else {
   await walk(60,49);await walk(60,65);await walk(60,79);await snap('east-south-fork');
   await walk(42,79);await snap('actual-south-crossed');
 }
 assert.deepEqual(errors,[]);
 results.push({width,height,choice,restored,clearance,northBlocked,trace,shots,routeDialogues,phaseFrames});await p.close();
 }
 console.log('PASS actual D1 path cases '+JSON.stringify(results.map(v=>({width:v.width,choice:v.choice,restored:v.restored}))));
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledStartOnly:true,actualTouchAndChoices:true,noDoorCreated:true},null,2)+'\n');await browser.close();await server.close();}
