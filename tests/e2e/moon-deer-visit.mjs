import {chromium} from 'playwright-core';
import {mkdir,writeFile} from 'node:fs/promises';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
// Run against a local production preview. Pass width and optionally a previous exported game slot.
const base=process.argv[4]??'http://localhost:5184/';
const dir='.verify/inn';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const width=Number(process.argv[2]),height=({568:320,844:390,960:540})[width],old=!!process.argv[3],out='.verify/inn/'+width+(old?'-old':'-new');
const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,recordVideo:{dir:'.verify/inn',size:{width,height}}});
const errors=[],trace=[],sleep=t=>page.waitForTimeout(t);
page.setDefaultTimeout(6000);
for(const [event,report] of Object.entries({console:m=>m.type()==='error'&&m.text(),requestfailed:r=>r.url(),response:r=>r.status()>=400&&r.url(),pageerror:e=>e.stack}))page.on(event,e=>{const msg=report(e);if(msg){if(!errors.length)console.log(msg);errors.push(msg)}});
const ready=async()=>{await page.waitForSelector('body[data-ready="1"]',{timeout:30000});await sleep(800)};
const tap=async(x,y)=>{await tapPanel(page,await page.locator('#game-canvas-webgpu').boundingBox(),x,y);await sleep(290)};
const mode=m=>page.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
const view=()=>page.evaluate(()=>{
 const g=window.__pixelIsekai.game,p=g.player;
 return {dir:p.dir,mode:g.mode,area:g.activeSceneId(),x:p.x,y:p.y,hp:p.hp,max:p.maxHp,mp:p.mp,maxMp:p.maxMp,coin:g.items.coin,ink:g.items.ink,stage:g.quest.stage,prompt:g.currentPrompt(),art:Object.keys(g.assets.innArt??{}).length};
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
 const gate=await page.evaluate(()=>window.__pixelIsekai.game.world.objectInteractables.find(o=>o.id==='tavern_door'));
 await walk(gate.x,gate.y+14,6);
 const home=await shot('door');await act();const start=await shot('inside');
 assert.equal(start.area,'moon-deer-tavern');assert.equal(start.art,28);
 if(!old){await walk(114,107);await walk(59,107);await shot('north');
 await walk(114,107);await walk(114,166);await walk(53,166);await shot('aisle');
 await walk(114,166);await walk(114,181)}
 await walk(211,181);
 const before=await shot('bar');assert.match(before.prompt,/蘑菇汤/);await act();await mode('dialogue');await shot('soup');
 for(let i=0;i<16&&(await view()).mode==='dialogue';i++)await tap(240,213);
 await mode('play');const after=await shot('healed');
 assert.equal(after.hp,after.max);assert.equal(after.mp,after.maxMp);
 assert.deepEqual([after.coin,after.ink,after.stage],[home.coin,home.ink,home.stage]);
 if(old){
  await walk(114,181);await walk(114,107);await walk(59,107);await shot('north');
  await walk(114,107);await walk(114,166);await walk(53,166);await shot('aisle');
  await walk(114,166);await walk(114,181);await walk(211,181);
 }
 const saved=await shot('save');
 await reload();const loaded=await shot('loaded');
 assert.deepEqual([loaded.area,loaded.x,loaded.y,loaded.dir],[saved.area,saved.x,saved.y,saved.dir]);
 await walk(120,181);await walk(120,215,3);await shot('exit');await act();const town=await shot('town');
 assert.deepEqual([town.area,town.x,town.y],['world',home.x,home.y]);
 await act();const again=await shot('again');assert.equal(again.area,start.area);assert.deepEqual([again.x,again.y],[start.x,start.y]);
 await walk(120,215,3);await act();await reload();const end=await shot('end');
 assert.deepEqual([end.area,end.x,end.y],['world',home.x,home.y]);assert.deepEqual(errors,[]);
 console.log('PASS',out,trace.length);
} catch(e){await page.screenshot({path:out+'-fail.png'});console.log(await view().catch(()=>null));throw e}
finally{await writeFile(out+'.json',JSON.stringify({errors,trace}));await page.close();await page.video().saveAs(out+'.webm');await page.video().delete();await browser.close()}
