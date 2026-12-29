// Real production game, controlled late-story progress and legal regional
// test starting points. All traversals, bridge repair and choices use touch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/valley-life-mac';fs.mkdirSync(out,{recursive:true});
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
 const trace=[],shots=[],routeDialogues=[],read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,mp:b.mp,maxMp:b.maxMp,area:g.activeSceneId(),mode:g.mode,story:g.valleyStoryPrompt(),stage:g.quest.stage,choice:g.quest.valleyChoice??null,items:{...g.items},bridge:g.valley?.data.query.bridgeRestored,clock:[g.day,g.hours],returnPos:g.valley?.returnPos}});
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
 await p.waitForTimeout(300);const base=await snap('arrival');assert.equal(base.choice,null);assert.equal(base.bridge,false);
 await walk(19,63);const clue=await snap('original-clue');assert.match(clue.story??'',/雨洗残稿/);await interact();await dialogue();
 await restore();await walk(23,56);await snap('old-house');await restore();await walk(22,70);await snap('work-yard');
 await restore();await warp(42,49);const draft=await snap('north-bridge-draft');
 assert.equal(draft.bridge,false);assert.equal(await p.evaluate(()=>window.__pixelIsekai.game.valley.data.query.circleBlocked(47*16+8,49*16+8,6)),true);
 await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.valley.data.query.bridgeRestored);
 const repaired=await snap('north-bridge-restored');assert.deepEqual(repaired.items,draft.items);assert.deepEqual([repaired.x,repaired.y],[draft.x,draft.y]);
 await restore();await walk(53,49);await snap('north-east-bank');await restore();await walk(42,49);await snap('north-west-return');
 await restore();await warp(42,79);await snap('south-west');await walk(53,79);await snap('south-east');
 await restore();await warp(78,33);await snap('ferry-neutral');await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='valley_choice');
 await tapPanel(p,box,240,choice==='lamp'?115:178);await p.waitForFunction(choice=>window.__pixelIsekai.game.quest.valleyChoice===choice,choice);await dialogue();
 await snap('ferry-result');
 await walk(76,31);const l=await snap('lamp-result');
 // Same existing lamp glass, actual natural simulation time. The inactive
 // lamp never gets the new wick; the chosen state remains the original story.
 await p.waitForTimeout(650); // the natural following camera must settle before pixel comparisons
 const lampMotion=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.sceneSnapshot(),sx=innerWidth/s.viewport.width,sy=innerHeight/s.viewport.height;
  const x=76*16+8,y=31*16+8;return {clip:{x:Math.round((x-6-s.camera.x)*sx),y:Math.round((y-26-s.camera.y)*sy),width:Math.round(12*sx),height:Math.round(10*sy)},camera:s.camera};
 });
 const c=lampMotion.clip;assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=width&&c.y+c.height<=height);
 const hashes=[],cameraHistory=[];for(let i=0;i<8;i++){
  const cam=await p.evaluate(()=>window.__pixelIsekai.game.sceneSnapshot().camera);cameraHistory.push(cam);
  assert.ok(Math.hypot(cam.x-lampMotion.camera.x,cam.y-lampMotion.camera.y)<.01,'camera did not settle at actual lamp');
  const bytes=await p.screenshot({clip:c});hashes.push(createHash('sha256').update(bytes).digest('hex'));fs.writeFileSync(out+'/'+width+'-'+choice+'-lamp-glass-'+i+'.png',bytes);await p.waitForTimeout(260);}
 lampMotion.distinctFrames=new Set(hashes).size;lampMotion.choice=choice;lampMotion.cameraHistory=cameraHistory;
 if(choice==='lamp')assert.ok(lampMotion.distinctFrames>=3,'actual chosen lamp wick does not move '+JSON.stringify(lampMotion));
 else assert.equal(lampMotion.distinctFrames,1,'unselected lamp glass unexpectedly changes '+JSON.stringify(lampMotion));
 await walk(80,31);const m=await snap('memory-result');
 if(choice==='lamp'){
  assert.match(l.story??'',/灯下休息/);assert.equal(m.story,null);await walk(76,31);
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugSetPlayerHp(15,5)});
  await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.player.hp===window.__pixelIsekai.game.player.maxHp);
  const healed=await snap('lamp-healed');assert.equal(healed.mp,healed.maxMp);
 }else{
  assert.equal(l.story,null);assert.match(m.story??'',/观看渡口记忆/);await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
  const text=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(x=>x.text).join(''));assert.match(text,/两面蓝旗/);await snap('memory-read');await dialogue();
 }
 const current=await read();assert.deepEqual(current.items,base.items);assert.deepEqual(current.clock,base.clock);
 await restore();await warp(13,63);await walk(12,63);await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
 const back=await snap('world-return');assert.equal(back.choice,choice);assert.deepEqual([back.x,back.y],[base.returnPos.x,base.returnPos.y]);assert.deepEqual(back.items,base.items);
 assert.deepEqual(errors,[]);results.push({width,height,choice,trace,shots,lampMotion,routeDialogues});await p.close();
 }
 console.log('PASS actual selected touch cases '+JSON.stringify(results.map(v=>({width:v.width,choice:v.choice})))+', original draft/restored northern bridge, south crossing, conserved outcomes and true return');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledStoryAndLocalArrival:true,actualTouchAndChoices:true},null,2)+'\n');await browser.close();await server.close();}
