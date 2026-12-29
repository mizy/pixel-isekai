// Actual production comparisons with fixed debug start (not a natural walking claim),
// plus genuine touch input on existing fountain and newly interactive flower trough.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),beforeRoot=process.argv[2],out=process.argv[3]??root+'/.verify/town-life';
assert.ok(beforeRoot);fs.mkdirSync(out,{recursive:true});
const serve=root=>preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}});
const before=await serve(beforeRoot),after=await serve(root),browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[],records=[],motions=[],interactions=[];
const cases=[['guild-west',151.5,156],['fountain',155,162],['central-market',160,160],['east-market',168,160],['east-road',174,166],['southern-houses',157,177]];
function watch(p,label){
 p.on('pageerror',e=>errors.push(label+':'+e.message));p.on('console',e=>{if(e.type()==='error')errors.push(label+':'+e.text())});p.on('requestfailed',r=>errors.push(label+':'+r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(label+':'+r.url())});
}
const pause=(p,ms)=>p.waitForTimeout(ms);
async function warp(p,x,z){
 const s=await p.evaluate(([x,z])=>{const g=window.__pixelIsekai.game;
  // Choose an actual free center identically from the two unchanged maps.
  for(const [dx,dz] of [[0,0],[0,.5],[.5,0],[-.5,0],[0,-.5],[1,0],[-1,0],[0,1],[0,-1]]){
   if(g.world.circleBlocked((x+dx)*16+8,(z+dz)*16+8,6))continue;
   g.debugWarp(x+dx,z+dz);return {x:g.player.x,y:g.player.y,area:g.activeSceneId(),blocked:false};
  }throw Error('no legal camera target '+x+','+z);
 },[x,z]);assert.equal(s.area,'world');await pause(p,700);return s;
}
async function standAt(p,id,word){
 const pos=await p.evaluate(id=>{const g=window.__pixelIsekai.game,o=g.world.objectInteractables.find(x=>x.id===id);
  if(!o)throw Error('missing valid object '+id);
  for(const [dx,dy] of [[0,18],[18,0],[-18,0],[0,-18],[12,12],[-12,12],[0,24],[0,-32],[0,32],[32,0],[-32,0],[0,-35],[35,0],[-35,0]]){
   const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;
   g.debugWarp((x-8)/16,(y-8)/16);
   if(g.currentPrompt()?.includes(o.label))return {x,y,prompt:g.currentPrompt()};
  }throw Error('no original legal interaction approach '+id);
 },id);
 await p.waitForFunction(s=>window.__pixelIsekai.game.currentPrompt()?.includes(s),word,{timeout:6000});
 await pause(p,500);return pos;
}
const view=p=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return {hp:g.player.hp,maxHp:g.player.maxHp,mp:g.player.mp,maxMp:g.player.maxMp,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,mode:g.mode,area:g.activeSceneId(),toasts:g.toasts.map(x=>x.text),time:g.time,mpRate:g.mpRegenRate()}});
try{
 for(const [width,height] of [[568,320],[844,390]])for(const [label,server] of [['before',before],['after',after]]){
  const record=width===844&&label==='after';
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,...(record?{recordVideo:{dir:out,size:{width,height}}}:{})});watch(p,width+'-'+label);
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugSetDayHour(1,12);});
  await p.waitForFunction(()=>window.__pixelIsekai.game.bannerT<=.1,null,{timeout:10000});
  for(const [id,x,z] of cases){
   const q=await warp(p,x,z);await p.screenshot({path:out+'/'+width+'-'+label+'-'+id+'.png'});records.push({width,height,label,id,...q});
   if(record&&id==='central-market')await pause(p,2400);
  }
  if(label==='after'){
   const anim=await p.evaluate(()=>{const g=window.__pixelIsekai.game,assets=Object.keys(g.assets.env.props).filter(x=>x.startsWith('town-life-'));
    const get=t=>g.world.visibleDecorations(2390,2420,480,500,[],t,false).filter(x=>x.motion==='town').map(x=>({id:x.id,pixel:x.source.toDataURL()}));
    const a=get(0),b=get(1.5);return {assets,motions:a.map(x=>({id:x.id,changed:b.find(y=>y.id===x.id)?.pixel!==x.pixel}))};
   });
   assert.equal(anim.assets.length,9);assert.equal(anim.motions.length,10);assert.ok(anim.motions.every(x=>x.changed));motions.push({width,...anim});
   const at=await standAt(p,'town_flower_trough','街角花槽');
   await p.evaluate(()=>window.__pixelIsekai.game.debugSetPlayerHp(27,8));const old=await view(p);
   await p.locator('[data-act="interact"]').tap();
   await p.waitForFunction(()=>window.__pixelIsekai.game.toasts.some(t=>t.text.includes('花叶轻颤')));
   const well=await view(p);assert.deepEqual([well.hp,well.coin,well.ink,well.stage,well.mode],[old.hp,old.coin,old.ink,old.stage,'play']);
   // Mana regenerates during live play independently of inspection. Match the
   // elapsed simulation time and normal rate; the flower trough must not refill it.
   assert.ok(Math.abs(well.mp-Math.min(old.maxMp,old.mp+(well.time-old.time)*old.mpRate))<.15);
   await p.screenshot({path:out+'/'+width+'-flower-trough-response.png'});interactions.push({width,id:'town_flower_trough',at,before:old,after:well});
   if(record)await pause(p,900);
   const fountainAt=await standAt(p,'fountain','晨星喷泉');await p.locator('[data-act="interact"]').tap();
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
   const box=await p.locator('#game-canvas-webgpu').boundingBox();
   for(let i=0;i<10&&(await view(p)).mode==='dialogue';i++){await tapPanel(p,box,240,213);await pause(p,280);}
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const healed=await view(p);
   assert.deepEqual([healed.hp,healed.mp,healed.coin,healed.ink,healed.stage],[healed.maxHp,healed.maxMp,old.coin,old.ink,old.stage]);
   await p.screenshot({path:out+'/'+width+'-fountain-healed.png'});interactions.push({width,id:'fountain',at:fountainAt,before:well,after:healed});
   if(record)await pause(p,900);
  }
  const video=p.video();await p.close();if(video){await video.saveAs(out+'/844-after-actual.webm');await video.delete();}
 }
 assert.deepEqual(errors,[]);for(const r of records.filter(x=>x.label==='before')){const a=records.find(x=>x.id===r.id&&x.width===r.width&&x.label==='after');assert.deepEqual([a.x,a.y],[r.x,r.y]);}
 console.log('PASS 24 paired screens, 9 loaded assets, 10 animation objects, both real touch interactions x2, zero errors');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,motions,interactions,errors,controlledClockAndWarps:true},null,2)+'\n');await browser.close();await before.close();await after.close();}
