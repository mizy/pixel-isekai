import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Run against a local production preview. Pass width and optionally a previous exported game slot.
const base=process.argv[4]??'http://localhost:5184/';
const dir='.verify/smithy';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const width=Number(process.argv[2]),height=({568:320,844:390,960:540})[width],old=!!process.argv[3],out='.verify/smithy/'+width+(old?'-old':'-new');
const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,recordVideo:{dir:'.verify/smithy',size:{width,height}}});
const errors=[],trace=[],sleep=t=>page.waitForTimeout(t);
page.setDefaultTimeout(6000);
for(const [event,report] of Object.entries({console:m=>m.type()==='error'&&m.text(),requestfailed:r=>r.url(),response:r=>r.status()>=400&&r.url(),pageerror:e=>e.stack}))page.on(event,e=>{const msg=report(e);if(msg){if(!errors.length)console.log(msg);errors.push(msg)}});
const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:30000});await sleep(800)};
const tap=async(x,y)=>{await tapPanel(page,await page.locator('#game-canvas-webgpu').boundingBox(),x,y);await sleep(290)};
const mode=m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
const view=()=>page.evaluate(()=>{
 const g=window.__pixelIsekai.game,p=g.player;
 return {dir:p.dir,mode:g.mode,area:g.activeSceneId(),x:p.x,y:p.y,hp:p.hp,max:p.maxHp,mp:p.mp,maxMp:p.maxMp,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,prompt:g.currentPrompt(),art:Object.keys(g.assets.roomArt?.['morningstar-smithy']??{}).length,sword:g.equipment.sword,weapon:g.equipment.weapon};
});
async function shot(name){
 await sleep(250);const s=await view();console.log(name,JSON.stringify(s));trace.push({name,...s});
 await page.screenshot({path:out+'-'+name+'.png'});return s;
}
async function walk(x,y,dist=4){
 const stick=await page.locator('#joystick').boundingBox();
 const cdp=await page.context().newCDPSession(page);
 const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
 const points=await page.evaluate(([x,y])=>{
   const g=window.__pixelIsekai.game,p=g.player,q=g.areas.inn()?.data??g.world;
   const step=g.areas.inn()?2:8,n=8192;
   const idx=(x,y)=>Math.round(y/step)*n+Math.round(x/step);
   const xy=i=>[(i%n)*step,Math.floor(i/n)*step];
   const end=idx(x,y),start=idx(p.x,p.y),list=[start],prev=new Map([[start,null]]);
   for(let i=0;i<list.length&&i<70000&&!prev.has(end);i++){
     const k=list[i];
     for(const j of [k+1,k-1,k+n,k-n])if(!prev.has(j)&&!q.circleBlocked(...xy(j),6)){list.push(j);prev.set(j,k)}
   }
   if(!prev.has(end))throw Error('No path to '+x+','+y);
   const path=[[x,y]];
   for(let j=end;j!==start;j=prev.get(j)){
    if(j-prev.get(j)!==prev.get(j)-prev.get(prev.get(j)))path.push(xy(prev.get(j)));
   }
   return path.reverse();
 },[x,y]);
 await send('touchStart');
 try{
 for(const [a,b] of points){
   for(let i=0;i<=650;i++){
    const [px,py]=await page.evaluate(()=>{const p=window.__pixelIsekai.game.player;return [p.x,p.y]});
    trace.push([px,py]);const dx=a-px,dy=b-py,d=Math.hypot(dx,dy);
    if(d<(a===x&&b===y?dist:2.3))break;
    if(i===650)throw Error('stuck '+[px,py,a,b]);
    const k=(d>12 ? .98 : .48)/d;
    await send('touchMove',dx*k,dy*k);await sleep(13)
   }
 }
 }finally{await send('touchEnd');await cdp.detach()}
 await sleep(200);
}
const act=async()=>{await page.locator('[data-act="interact"]').tap();await sleep(450)};
const reload=async()=>{await page.locator('.tbtn.pause').tap();await mode('pause');await sleep(500);await page.reload();await ready();await tap(240,111);await mode('play');await sleep(350)};
try{
 await page.goto(base);await ready();
 await tap(240,old?169:126);await mode('slots');
 if(old){
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),tap(240,194)]);
  await picker.setFiles(process.argv[3]);
  await page.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
 }
 await tap(348,74);
 if(!old){await mode('prologue');await sleep(3300);await tap(427,18);await sleep(400);await tap(240,160);await sleep(2500)}
 await mode('play');await shot('start');
 const object=id=>page.evaluate(id=>window.__pixelIsekai.game.world.objectInteractables.find(o=>o.id===id),id);
 const dialogue=async()=>{for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213)};
 const closeForge=async()=>{await page.keyboard.press('Escape');await mode('play');await sleep(200)};
 if(!old){
  const guild=await object('guild_door');await walk(guild.x,guild.y+14,6);await act();assert.equal((await shot('guild-enter')).area,'morningstar-guild');
  await walk(198,180);await act();await mode('dialogue');await dialogue();await mode('play');const reg=await shot('registered');assert.equal(reg.coin,20);assert.equal(reg.stage,1);
  await walk(184,202);await walk(184,232,3);await act();assert.equal((await shot('guild-exit')).area,'world');
 }
 const anvil=await object('anvil');await walk(anvil.x,anvil.y+14,6);const outside=await shot('outside-forge');assert.match(outside.prompt,/铁匠铺熔炉/);await act();
 if(old){await mode('forge');await shot('outside-forge-open');await closeForge()}else{await mode('dialogue');await shot('outside-notice');await dialogue();await mode('play')}
 const gate=await object('smithy_door');
 await walk(gate.x+8,gate.y+8,3);const home=await shot('door');assert.match(home.prompt,/进入晨星铁匠铺/);
 await act();const start=await shot('inside');assert.equal(start.area,'morningstar-smithy');assert.equal(start.art,23);
 await walk(168,172);const before=await shot('geln');assert.match(before.prompt,/格伦/);
 if(!old){assert.equal(before.sword,false);await act();await mode('dialogue');await shot('purchase');await dialogue();await mode('play');
  const paid=await shot('paid');assert.equal(paid.coin,before.coin-12);assert.equal(paid.sword,true);assert.equal(paid.stage,home.stage);
  await act();await mode('dialogue');await dialogue();await mode('forge');const opened=await shot('geln-forge');assert.equal(opened.coin,paid.coin);await closeForge();
 }
 await walk(71,166);const forge=await shot('hearth');assert.match(forge.prompt,/铁匠铺熔炉/);
 const artView=await page.evaluate(()=>{const g=window.__pixelIsekai.game;return {w:g.viewW,h:g.viewH}});
 const artCanvas=await page.locator('#game-canvas-webgpu').boundingBox(),ax=(320-artView.w)/2,ay=(256-artView.h)/2;
 const clip={x:Math.floor((53-ax)*artCanvas.width/artView.w+artCanvas.x),y:Math.floor((112-ay)*artCanvas.height/artView.h+artCanvas.y),width:Math.ceil(37*artCanvas.width/artView.w),height:Math.ceil(27*artCanvas.height/artView.h)};
 const materialFrames=[];for(let i=0;i<4;i++){await sleep(220);const pixels=await page.screenshot({path:out+'-material-'+i+'.png',clip});materialFrames.push(createHash('sha256').update(pixels).digest('hex'));}
 assert.ok(new Set(materialFrames).size>=2,'actual workshop/tower material animation pixels must differ');
 trace.push({name:'material-motion',frames:materialFrames,clip});

 await act();await mode('forge');const forged=await shot('forge-ui');assert.equal(forged.coin,home.coin-(old?0:12));assert.equal(forged.ink,home.ink);await closeForge();
 await walk(232,194);await shot('workbench');await walk(168,172);
 const saved=await shot('save');await reload();const loaded=await shot('loaded');
 assert.deepEqual([loaded.area,loaded.x,loaded.y,loaded.dir],[saved.area,saved.x,saved.y,saved.dir]);
 assert.deepEqual([loaded.coin,loaded.ink,loaded.stage,loaded.sword],[saved.coin,saved.ink,saved.stage,saved.sword]);
 if(!old){await act();await mode('dialogue');await dialogue();await mode('forge');const loadedGeln=await shot('loaded-geln');assert.equal(loadedGeln.coin,saved.coin);assert.equal(loadedGeln.sword,true);await closeForge()}
 await walk(71,166);await act();await mode('forge');const againForge=await shot('loaded-forge');assert.equal(againForge.coin,saved.coin);await closeForge();
 await walk(160,202);await walk(160,232,3);await shot('exit');await act();const town=await shot('town');
 assert.deepEqual([town.area,town.x,town.y],['world',home.x,home.y]);await act();const again=await shot('again');
 assert.deepEqual([again.area,again.x,again.y],[start.area,start.x,start.y]);
 await walk(160,232,3);await act();await reload();const end=await shot('end');
 assert.deepEqual([end.area,end.x,end.y],['world',home.x,home.y]);assert.deepEqual([end.coin,end.ink,end.stage,end.sword],[saved.coin,saved.ink,saved.stage,saved.sword]);assert.deepEqual(errors,[]);
 console.log('PASS',out,trace.length);
} catch(e){await page.screenshot({path:out+'-fail.png'});console.log(await view().catch(()=>null));throw e}
finally{await writeFile(out+'.json',JSON.stringify({errors,trace}));await page.close();await page.video().saveAs(out+'.webm');await page.video().delete();await browser.close()}
