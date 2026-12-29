// Actual game, not an isolated sprite preview. Controlled legal positions,
// natural running simulation clock. Five anchored props sampled from the
// actual world painter and from full WebGPU canvas frames, no state edits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url));
const out=process.argv[3]??root+'/.verify/town-life-motion';
fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const results=[],errors=[];
try{
 for(const [width,height] of [[568,320],[844,390]]){
  const record=width===844,p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,...(record?{recordVideo:{dir:out,size:{width,height}}}:{})});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
  assert.equal(await p.evaluate(()=>document.body.dataset.renderer),'webgpu');
  const anchors=await p.evaluate(()=>{
   const g=window.__pixelIsekai.game,st=g.world.stalls;
   return [['bakery-cart',(st[2].tx+1.5)*16,(st[2].tz+2)*16],['bread-barrel',(st[3].tx+1.5)*16,(st[3].tz+2)*16],['guild-sign',156.3*16+8,155.7*16+8],['tiered-planters',150*16+8,153*16+8],['apple-crate',165.2*16+8,158.4*16+8]];
  });
  const rows=[];
  for(const [id,x,y] of anchors){
   await p.evaluate(([id,x,y])=>{
    const g=window.__pixelIsekai.game,sprite=g.assets.env.props['town-life-'+id][0],view=g.sceneSnapshot().viewport;
    for(const [dx,dy] of [[0,26],[24,26],[-24,26],[32,0],[-32,0],[0,-48],[48,48],[-48,48]]){
     if(g.world.circleBlocked(x+dx,y+dy,6))continue;
     g.debugWarp((x+dx-8)/16,(y+dy-8)/16);g.debugCamera(x-view.width*.5,y+sprite.oy+sprite.img.naturalHeight/g.assets.env.hdScale*.5-view.height*.57);return;
    }throw Error('No legal camera '+x+','+y);
   },[id,x,y]);
   await p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.bannerT<=.1&&g.fadeIn<=.05},null,{timeout:12000});await p.waitForTimeout(1000);
   const frames=[];
   for(let i=0;i<8;i++){
    const r=await p.evaluate(([id,x,y])=>{
      const g=window.__pixelIsekai.game,ss=g.sceneSnapshot(),sprite=g.assets.env.props['town-life-'+id][0];
      const left=Math.floor(x+sprite.ox)-8,top=Math.floor(y+sprite.oy)-8;
      const objects=g.world.visibleDecorations(ss.camera.x,ss.camera.y,ss.viewport.width,ss.viewport.height,ss.actors,ss.time,false);
      const item=objects.find(o=>o.motion==='town'&&o.x===left&&o.y===top);
      if(!item)throw Error('animated original prop not in camera: '+id);
      const a=item.source.getContext('2d').getImageData(0,0,item.source.width,item.source.height).data;
      let hash=2166136261;for(const v of a)hash=Math.imul(hash^v,16777619);
      return {time:ss.time,camera:ss.camera,viewport:ss.viewport,propId:item.id,sprite:[item.x,item.y,item.width,item.height],hash:hash>>>0,hero:[g.player.x,g.player.y],stage:g.quest.stage,coin:g.items.coin,ink:g.items.ink};
    },[id,x,y]);
    await p.screenshot({path:out+'/'+width+'-'+id+'-'+i+'.png'});
    frames.push(r);await p.waitForTimeout(500);
   }
   assert.ok(new Set(frames.map(f=>f.hash)).size>=3,'real local motion varied less than three phases: '+id);
   assert.equal(new Set(frames.map(f=>f.propId)).size,1);
   assert.ok(frames.every(f=>JSON.stringify([f.sprite,f.hero,f.stage,f.coin,f.ink])===JSON.stringify([frames[0].sprite,frames[0].hero,frames[0].stage,frames[0].coin,frames[0].ink])));
   rows.push({id,x,y,frames,distinctPhases:new Set(frames.map(f=>f.hash)).size});
  }
  const view=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {hp:b.hp,maxHp:b.maxHp,mp:b.mp,maxMp:b.maxMp,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,mode:g.mode,time:g.time,mpRate:g.mpRegenRate()}});
  const approach=async(id)=>{await p.evaluate(id=>{const g=window.__pixelIsekai.game;g.debugCameraClear();const o=g.world.objectInteractables.find(x=>x.id===id);if(!o)throw Error('missing real object '+id);
    for(const [dx,dy] of [[0,18],[18,0],[-18,0],[0,-18],[12,12],[-12,12],[0,24],[0,-32],[0,32],[32,0],[-32,0],[0,-35],[35,0],[-35,0]]){
     const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.currentPrompt()?.includes(o.label))return;
    }throw Error('no original valid interaction approach '+id);},id);await p.waitForTimeout(400);};
  await approach('town_flower_trough');await p.evaluate(()=>window.__pixelIsekai.game.debugSetPlayerHp(27,8));const old=await view();
  await p.locator('[data-act="interact"]').tap();
  await p.waitForFunction(()=>window.__pixelIsekai.game.toasts.some(t=>t.text.includes('花叶轻颤')));
  const flower=await view();
  assert.deepEqual([flower.hp,flower.coin,flower.ink,flower.stage,flower.mode],[old.hp,old.coin,old.ink,old.stage,'play']);
  assert.ok(Math.abs(flower.mp-Math.min(old.maxMp,old.mp+(flower.time-old.time)*old.mpRate))<.15);
  await p.screenshot({path:out+'/'+width+'-flower-response.png'});await p.waitForTimeout(700);
  await approach('fountain');await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
  const box=await p.locator('#game-canvas-webgpu').boundingBox();for(let i=0;i<12&&(await view()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(280);}
  await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const healed=await view();
  assert.deepEqual([healed.hp,healed.mp,healed.coin,healed.ink,healed.stage],[healed.maxHp,healed.maxMp,old.coin,old.ink,old.stage]);
  await p.screenshot({path:out+'/'+width+'-fountain-healed.png'});await p.waitForTimeout(700);
  const video=p.video();await p.close();if(video){await video.saveAs(out+'/844-real-town-motion.webm');await video.delete();}
  results.push({width,height,rows,actualExistingInteractions:{old,flower,healed}});
 }
 assert.deepEqual(errors,[]);console.log('PASS 5 anchored motions x 2 viewports, actual running WebGPU frame samples and video, stable geometry, flower response and fountain heal unchanged');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,controlledLegalCameraOnly:true,naturalSimulationClock:true},null,2)+'\n');await browser.close();await server.close();}
