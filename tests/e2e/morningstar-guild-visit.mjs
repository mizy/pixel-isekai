import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
// Run against a local production preview. Pass width and optionally a previous exported game slot.
const base=process.argv[4]??'http://localhost:5184/';
const dir='.verify/guild';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const width=Number(process.argv[2]),height=({568:320,844:390,960:540})[width],old=!!process.argv[3],out='.verify/guild/'+width+(old?'-old':'-new');
const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,recordVideo:{dir:'.verify/guild',size:{width,height}}});
const errors=[],trace=[],sleep=t=>page.waitForTimeout(t);
page.setDefaultTimeout(6000);
for(const [event,report] of Object.entries({console:m=>m.type()==='error'&&m.text(),requestfailed:r=>r.url(),response:r=>r.status()>=400&&r.url(),pageerror:e=>e.stack}))page.on(event,e=>{const msg=report(e);if(msg){if(!errors.length)console.log(msg);errors.push(msg)}});
const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:30000});await sleep(800)};
const tap=async(x,y)=>{await tapPanel(page,await page.locator('#game-canvas-webgpu').boundingBox(),x,y);await sleep(290)};
const mode=m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
const view=()=>page.evaluate(()=>{
 const g=window.__pixelIsekai.game,p=g.player;
 return {dir:p.dir,mode:g.mode,area:g.activeSceneId(),x:p.x,y:p.y,hp:p.hp,max:p.maxHp,mp:p.mp,maxMp:p.maxMp,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,prompt:g.currentPrompt(),art:Object.keys(g.assets.roomArt?.['morningstar-guild']??{}).length};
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
 const gate=await page.evaluate(()=>window.__pixelIsekai.game.world.objectInteractables.find(o=>o.id==='guild_door'));
 await walk(gate.x,gate.y+14,6);
 const home=await shot('door');assert.match(home.prompt,/进入晨星冒险者公会/);
 await act();const start=await shot('inside');assert.equal(start.area,'morningstar-guild');assert.equal(start.art,28);
 await walk(62,114);const board=await shot('board');assert.match(board.prompt,/委托告示板/);await act();await mode('dialogue');await shot('notice');
 for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213);
 await mode('play');
 // Walk both sides of the actual existing waiting bench before the service desk.
 await walk(70,167);await shot('bench-behind');await walk(70,207);await shot('bench-front');
 await walk(198,180);const before=await shot('desk');assert.match(before.prompt,/米拉/);
 const viewport=await page.evaluate(()=>{const g=window.__pixelIsekai.game;return {w:g.viewW,h:g.viewH}});
 const deskCanvas=await page.locator('#game-canvas-webgpu').boundingBox(),cx=(416-viewport.w)/2,cy=(256-viewport.h)/2;
 const left=(215-cx)*deskCanvas.width/viewport.w+deskCanvas.x,top=(116-cy)*deskCanvas.height/viewport.h+deskCanvas.y;
 const clip={x:Math.floor(left),y:Math.floor(top),width:Math.ceil(17*deskCanvas.width/viewport.w),height:Math.ceil(18*deskCanvas.height/viewport.h)};
 const bellFrames=[];
 for(let i=0;i<4;i++){await sleep(200);const pixels=await page.screenshot({path:out+'-bell-'+i+'.png',clip});bellFrames.push(createHash('sha256').update(pixels).digest('hex'));}
 assert.ok(new Set(bellFrames).size>=2,'actual near-reception bell pixels should move');
 trace.push({name:'bell-motion',frames:bellFrames,clip});
 await act();await mode('dialogue');await shot('mira');
 for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213);
 await mode('play');const after=await shot('registered');
 if(!old){assert.equal(home.stage,0);assert.equal(after.stage,1);assert.equal(after.coin,home.coin+20)}
 else{assert.equal(after.stage,home.stage);assert.equal(after.coin,home.coin)}
 assert.equal(after.ink,home.ink);
 await act();await mode('dialogue');for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213);await mode('play');const repeat=await shot('repeat');
 assert.deepEqual([repeat.coin,repeat.ink,repeat.stage],[after.coin,after.ink,after.stage]);
 // Walk the independent archive corridor and return to the reception front.
 await walk(300,206);await shot('archive');await walk(198,180);
 const saved=await shot('save');await reload();const loaded=await shot('loaded');
 assert.deepEqual([loaded.area,loaded.x,loaded.y,loaded.dir],[saved.area,saved.x,saved.y,saved.dir]);
 assert.deepEqual([loaded.coin,loaded.ink,loaded.stage],[saved.coin,saved.ink,saved.stage]);
 await act();await mode('dialogue');for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213);await mode('play');const loadedRepeat=await shot('reloaded-repeat');
 assert.deepEqual([loadedRepeat.coin,loadedRepeat.ink,loadedRepeat.stage],[saved.coin,saved.ink,saved.stage]);
 await walk(184,202);await walk(184,232,3);await shot('exit');await act();const town=await shot('town');
 assert.deepEqual([town.area,town.x,town.y],['world',home.x,home.y]);await act();const again=await shot('again');
 assert.deepEqual([again.area,again.x,again.y],[start.area,start.x,start.y]);
 await walk(184,232,3);await act();await reload();const end=await shot('end');
 assert.deepEqual([end.area,end.x,end.y],['world',home.x,home.y]);assert.deepEqual([end.coin,end.ink,end.stage],[after.coin,after.ink,after.stage]);assert.deepEqual(errors,[]);
 console.log('PASS',out,trace.length);
} catch(e){await page.screenshot({path:out+'-fail.png'});console.log(await view().catch(()=>null));throw e}
finally{await writeFile(out+'.json',JSON.stringify({errors,trace}));await page.close();await page.video().saveAs(out+'.webm');await page.video().delete();await browser.close()}
