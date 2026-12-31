import assert from 'node:assert/strict';
import fs from 'node:fs';import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';import {preview} from 'vite';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const rows=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});
 const setup=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:3};s.flags={...s.flags,swordBought:true,outfitBought:true,fireLearned:true};s.equipment={...s.equipment,sword:true,weapon:'apprentice_sword',outfit:'adventurer'};s.ownedWeapons=['apprentice_sword'];s.player={...s.player,level:5,hp:130,mp:60};s.items={...s.items,potion:9};s.day=1;s.hours=9;s.region={id:'morningstar-guild',x:184,y:202};const importOk=g.debugImportSave(JSON.stringify(s),0),loadOk=g.debugLoadSlot(0);return{importOk,loadOk};});
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,inn=g.areas.inn(),el=document.querySelector('[data-act="interact"]');const r=el?.getBoundingClientRect(),top=r?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2):null;return{area:g.activeSceneId(),mode:g.mode,x:g.player.x,y:g.player.y,slot:g.activeSlot,prompt:g.currentPrompt(),target:inn?.data.target(g.player),returnPos:inn?.returnPos,saveFailed:g.saveFailed,stage:g.quest.stage,potion:g.items.potion,toast:g.toasts.map(t=>t.text),button:el?.className,visible:!!r?.width,top:top?.closest('.tbtn')?.dataset.act,events:window.exitProbe??[]};});
 await p.evaluate(()=>{window.exitProbe=[];for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{const el=e.target.closest?.('.tbtn');if(el)window.exitProbe.push({type,action:el.dataset.act,t:performance.now()});},true);});
 const beforeAll=await setup();assert.ok(beforeAll.importOk&&beforeAll.loadOk);await p.waitForTimeout(300);
 const cdp=await p.context().newCDPSession(p);
 const stick=await p.locator('#joystick').boundingBox();
 const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
 await send('touchStart');
 try{for(let i=0;i<180;i++){const s=await read();const d=232-s.y;if(d<3)break;await send('touchMove',0,d>12?.95:.45);await p.waitForTimeout(20);}}finally{await send('touchEnd');}
 await p.waitForTimeout(250);
 const before=await read();assert.equal(before.target,'exit');await p.screenshot({path:join(out,width+'-before.png'),timeout:120000});
 const button=await p.locator('[data-act="interact"]').boundingBox();
 await p.touchscreen.tap(button.x+button.width/2,button.y+button.height/2);
 await p.waitForTimeout(1000);let after=await read();rows.push({width,type:'ordinary-touch-tap',before,after});console.log(width,'tap',JSON.stringify(after));
 if(after.area!=='world'){
  const b=await p.locator('[data-act="interact"]').boundingBox(),touchPoints=[{x:b.x+b.width/2,y:b.y+b.height/2}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});await p.waitForTimeout(120);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(750);const next=await read();rows.push({width,type:'touch-120ms',before:after,after:next});console.log(width,'held',JSON.stringify(next));after=next;
 }
 if(after.area!=='world'){await p.keyboard.press('e',{delay:160});await p.waitForTimeout(750);const next=await read();rows.push({width,type:'keyboard-e',before:after,after:next});console.log(width,'keyboard',JSON.stringify(next));after=next;}
 await p.screenshot({path:join(out,width+'-after.png'),timeout:120000});await cdp.detach();await p.close();
 }
 console.log('DOT_GUILD_EXIT_MINIMAL_OBSERVED',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'independent stage3 original inn corridor; actual joystick walk to original exit, ordinary Playwright touch tap and only on failure same CDP touch/keyboard; passive pointer events only, no runtime changes',rows,errors},null,2));await browser.close();await server.close();}
