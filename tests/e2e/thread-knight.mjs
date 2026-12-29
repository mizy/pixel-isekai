// Arguments are ordinary exported valley saves after lamp and memory respectively.
// Default path uses title imports only. Optional KNIGHT_FAILURE restores a captured checkpoint
// after an actual defeat. KNIGHT_LOADOUTS uses a controlled build for explicit bow comparison.
// KNIGHT_DEFENSE=1 uses the original level-eight dual-blade saves, menu and touch buttons only.
import assert from 'node:assert/strict';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { tapPanel } from '../../scripts/verify/panelPoint.mjs';
const dir='.verify/knight-trial';
await mkdir(dir,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
try{
 for(const [i,choice] of ['lamp','memory'].entries()){
  if(process.argv[4]&&process.argv[4]!==choice)continue;
  const [width,height]=i?[568,320]:[844,390];
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  page.on('requestfailed',r=>errors.push(r.url()));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const snap=label=>page.screenshot({path:dir+'/'+width+'-'+label+'.png'});
  const read=()=>page.evaluate(()=>{
    const g=window.__pixelIsekai.game,p=g.player;
    const m=g.valley?.monsters.find(v=>v.fieldBoss==='broken_thread_knight');
    return {x:p.x,y:p.y,hp:p.hp,mode:g.mode,choice:g.quest.valleyChoice,story:g.valleyStoryPrompt(),
      guard:g.valley?.monsters.find(v=>v.name==='残线守卫')?.hp,
      knight:m&&[m.x,m.y,m.hp,m.castT,m.attackT,m.attackCd],view:[g.viewW,g.viewH]};
  });
  try{
   await page.goto(server.resolvedUrls.local[0]);
   await page.waitForSelector('body[data-ready="1"]');
   const wait=fn=>page.waitForFunction(fn,null,{timeout:5500});
   const press=k=>page.keyboard.press(k,{delay:95});
   await page.waitForTimeout(900);
   await press('s');await press('Enter');
   await wait(()=>window.__pixelIsekai.game.mode==='slots');
   const box=await page.locator('#game-canvas-webgpu').boundingBox();
   const [picker]=await Promise.all([page.waitForEvent('filechooser',{timeout:5000}),tapPanel(page,box,240,194)]);
   await picker.setFiles({name:'valley.json',mimeType:'application/json',buffer:await readFile(process.argv[2+i])});
   await wait(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));
   await press('Enter');await wait(()=>window.__pixelIsekai.game.mode==='play');
   await page.waitForTimeout(700);
   const start=await read();
   assert.equal(start.choice,choice);
   assert.deepEqual(await page.evaluate(()=>{
     const image=window.__pixelIsekai.game.assets.sprites.broken_thread_knight;
     return image&&[image.naturalWidth,image.naturalHeight,new URL(image.src).pathname.split('/').pop()];
   }),[1152,384,'broken_thread_knight.png']);
   const cdp=await page.context().newCDPSession(page);
   async function walk(tx,tz){
     const stick=await page.locator('#joystick').boundingBox();
     const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
       [{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
     await send('touchStart');
     try{
       for(let n=0;n<300;n++){
         const s=await read(),dx=tx*16+8-s.x,dy=tz*16+8-s.y,d=Math.hypot(dx,dy);
         assert.equal(s.mode,'play');
         if(d<4)return;
         const k=(d>11?.97:.52)/d;
         await send('touchMove',dx*k,dy*k);
         await page.waitForTimeout(18);
       }
       assert.fail('cannot reach '+[tx,tz]);
     }finally{await send('touchEnd')}
   }
   await walk(78,33);await snap('ferry');
   await walk(80,43);await snap('banner');
   const ready=await read();
   assert.match(ready.story,/挑战/);
   const engage=async()=>{
     await page.locator('[data-act="interact"]').tap({timeout:2000});
     await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.castT>0));
   };
   if(process.env.KNIGHT_DEFENSE==='1'){
     const tap=async(x,y)=>{await tapPanel(page,box,x,y);await page.waitForTimeout(235)};
     await page.locator('.tbtn.pause').tap();
     await wait(()=>window.__pixelIsekai.game.mode==='pause');
     await tap(180,59);await wait(()=>window.__pixelIsekai.game.mode==='panel');
     await tap(105,26);await tap(48,230);await tap(288,181);
     assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.skillSlots[0]),'parry');
     await snap('shield-slot');await tap(439,26);await wait(()=>window.__pixelIsekai.game.mode==='play');
     const center=async act=>{
       const b=await page.locator('[data-act="'+act+'"]').boundingBox({timeout:2500});
       return {x:b.x+b.width/2,y:b.y+b.height/2};
     };
     const shield=await center('skill1');
     const down=p=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
     const up=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     const cast=()=>wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.castT>.35));
     const rest=()=>wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackCd>0));
     const state=()=>page.evaluate(()=>{
       const g=window.__pixelIsekai.game,p=g.player;
       const m=g.valley.monsters.find(m=>m.fieldBoss==='broken_thread_knight');
       const a=g.sceneSnapshot().actors.find(a=>a.fieldBoss===m.fieldBoss);
       return {hp:p.hp,boss:m.hp,weapon:g.equipment.weapon,lock:[a.lockX,a.lockY],offset:[p.x-m.x,p.y-m.y],
         creature:a.creature,result:a.thrustResult,cue:m.wildReaction,shown:a.wildReaction,stun:m.stunT};
     });
     const parry=async()=>{
       const before=await state();
       await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackT>.155&&m.attackT<.245));
       await down(shield);await up();await rest();
       const after=await state();
       assert.equal(after.hp,before.hp);
       return {before,after};
     };
     await engage();
     // On the banner the main button is Interact. Its attack binding returns only after entry.
     const attack=await center('attack');
     const far=await parry();
     assert.ok(Math.hypot(...far.before.lock)>60);
     assert.equal(far.after.boss,far.before.boss);
     await walk(i?77.55:82.45,46);await cast();
     const diagonal=await state();
     assert.ok(Math.min(...diagonal.lock.map(Math.abs))>25);
     await wait(()=>window.__pixelIsekai.game.player.skillCd.parry<=0);
     await down(shield);
     try{
       await wait(()=>window.__pixelIsekai.game.actions.shield==='guard');
       await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackT>0&&m.attackT<=.21));
       await snap('diagonal-guard');await rest();
     }finally{await up()}
     const guarded=await state();
     assert.equal(diagonal.hp-guarded.hp,7);
     await walk(i?77.7:82.3,46.15);await cast();
     const near=await parry();
     assert.ok(Math.hypot(...near.before.lock)<60);
     assert.equal(near.before.boss-near.after.boss,12);
     assert.equal(near.after.result,'parried');
     assert.ok(near.after.stun>0);
     await snap('parried');
     const cut=async cue=>{
       const before=await state();
       await down(attack);await up();
       await page.waitForFunction(hp=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.hp<hp),
         before.boss,{timeout:1600});
       const after=await state();
       assert.equal(after.creature,'broken_thread_knight');
       assert.equal(after.cue,cue);assert.equal(after.shown,cue);
       assert.deepEqual(after.lock,before.lock);
       await snap(cue);await rest();
       return {before,after};
     };
     await walk(80,46.8);await cast();
     const front=await cut('front_guard');
     await walk(80,47.65);await cast();await walk(80,48.51);
     const back=await cut('rear_hit');
     await walk(78,33);
     const returned=await read();
     assert.equal(returned.knight,undefined);assert.equal(returned.guard,start.guard);
     assert.equal(returned.choice,choice);
     assert.deepEqual(errors,[]);
     const receipt={width,choice,far,diagonal,guarded,near,front,back,guard:returned.guard,errors};
     await writeFile(dir+'/'+width+'-defense.json',JSON.stringify(receipt,null,2)+'\n');
     console.log(width,choice,'far, guard, parry, front, rear',far.before.hp-far.after.hp,diagonal.hp-guarded.hp,
       near.before.boss-near.after.boss,front.before.boss-front.after.boss,back.before.boss-back.after.boss,errors);
     continue;
   }
   if(process.env.KNIGHT_FAILURE==='1'){
     const save=await page.evaluate(()=>window.__pixelIsekai.game.collectSave(0));
     await engage();
     // Stay inside the encounter despite repeated knockback. Standing on the banner leads to withdrawal.
     await walk(80,47);
     await page.waitForFunction(()=>window.__pixelIsekai.game.mode==='dead',null,{timeout:90000});
     await snap('defeat');
     await page.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.mode==='play'&&!g.valley});
     const after=await page.evaluate(()=>window.__pixelIsekai.game.collectSave(0));
     assert.ok(!after.region&&!after.pages.includes('valley_knight_defeated'));
     assert.equal(after.quest.valleyChoice,choice);
     assert.deepEqual(after.equipment,save.equipment);
     await snap('revival');
     await page.evaluate(saved=>window.__pixelIsekai.game.applySave(saved),save);
     await page.waitForTimeout(2300);
     await engage();
     assert.equal((await read()).knight[2],184);
     await snap('retry');
     assert.deepEqual(errors,[]);
     console.log(width,choice,'defeat, return to town, checkpoint retry HP 184',errors);
     continue;
   }
   await engage();await snap('cast');
   await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackCd>0));
   const hit=await read();assert.ok(hit.hp<ready.hp);
   await walk(78,37);assert.equal((await read()).knight,undefined);
   await walk(80,43);await engage();
   await walk(83,43);
   await wait(()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss&&m.attackCd>0));
   await snap('miss');
   const miss=await read();assert.equal(miss.hp,hit.hp);
   await walk(78,33);
   const end=await read();
   assert.equal(end.knight,undefined);
   assert.equal(end.guard,start.guard);
   assert.equal(end.choice,choice);
   assert.match(end.story,/摆渡人/);
   await walk(80,43);await engage();
   await walk(80,47);
   const attack=page.locator('[data-act="attack"]');
   const button=await attack.boundingBox();
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
     x:button.x+button.width/2,y:button.y+button.height/2}]});
   try{
     await page.waitForFunction(()=>!window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss),null,{timeout:17000});
   }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
   const win=await read();
   assert.ok(win.hp>0&&win.mode==='play'&&win.guard===42&&win.choice===choice);
   await snap('victory');
   await walk(80,43);await engage();
   assert.equal((await read()).knight[2],184);
   await walk(78,33);
   console.log('trial and rematch',win.hp);
   const studio=()=>page.evaluate(()=>{
     const g=window.__pixelIsekai.game;
     return {room:g.valley.studio?.room.key,choice:g.quest.valleyChoice,monsters:g.valley.monsters.length,
       gear:g.equipment,mark:g.pages.has('valley_knight_defeated'),prompt:g.valleyStoryPrompt()};
   });
   const interact=async()=>{await page.locator('[data-act="interact"]').tap({timeout:2500});await page.waitForTimeout(800);};
   const prior=await studio();
   assert.ok(prior.mark);
   await walk(71,48);
   await interact();
   assert.equal((await studio()).room,'foyer');
   await snap('foyer');
   await walk(8.5,5);
   await interact();
   assert.equal((await studio()).room,'gallery');
   await snap('gallery');
   const feet=(x,y)=>walk((x-8)/16,(y-8)/16);
   const fight=async(name,x,y)=>{
     await interact();
     const enemy=()=>page.evaluate(()=>{
       const g=window.__pixelIsekai.game;
       return g.valley.monsters.map(m=>[m.name,m.hp,m.dead,m.x,m.y,m.castT]);
     });
     console.log(name,'started',await enemy());
     assert.ok((await enemy()).length);
     await snap(name+'-attack');
     await feet(x,y);
     const box=await attack.boundingBox();
     assert.ok(box);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
       x:box.x+box.width/2,y:box.y+box.height/2}]});
     try{
       await page.waitForFunction(()=>window.__pixelIsekai.game.valley.monsters.every(m=>m.dead),null,{timeout:21000});
     }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});console.log(name,await enemy())}
     await snap(name+'-clear');
     assert.ok((await read()).hp>0);
   };
   await feet(112,120);await feet(144,120);
   await fight('puppet',210,120);
   await feet(327,104);await interact();
   assert.equal((await studio()).room,'deep');
   await feet(240,190);await fight('color',240,139);
   await feet(423,144);await interact();
   assert.equal((await studio()).room,'finale');
   await feet(240,190);await fight('self',240,139);
   await feet(i?304:176,104);await interact();
   await wait(()=>window.__pixelIsekai.game.mode==='dialogue');
   await snap('ending');
   for(let k=0;k<10&&(await read()).mode==='dialogue';k++){await press('Enter');await page.waitForTimeout(220)}
   await wait(()=>window.__pixelIsekai.game.mode==='play');
   assert.match((await read()).story,/确认落笔/);
   await interact();
   const mark=i?'studio_stay':'studio_home';
   assert.ok(await page.evaluate(id=>window.__pixelIsekai.game.pages.has(id),mark));
   await feet(240,232);await interact();
   assert.equal((await studio()).room,'deep');
   await feet(240,232);await interact();
   assert.equal((await studio()).room,'gallery');
   await feet(112,120);
   await walk(6.5,14);
   await interact();
   assert.equal((await studio()).room,'foyer');
   await walk(8.5,12.875);
   await interact();
   const back=await studio();
   assert.equal(back.room,undefined);
   assert.equal(back.choice,choice);
   assert.deepEqual(back.gear,prior.gear);
   assert.ok(back.mark);
   console.log('studio return',back.prompt,mark);
   // After the natural route, compare two controlled loadouts at the same progress.
   // The gloves are the actual drop. Only the bow is issued by a test fixture.
   if(process.env.KNIGHT_LOADOUTS){
     await walk(80,43);
     const base=await page.evaluate(()=>window.__pixelIsekai.game.collectSave(0));
     for(const id of ['boxing_gloves','hunting_bow']){
       const gear=await page.evaluate(({base,id})=>{
         const g=window.__pixelIsekai.game;
         g.applySave({...base,skillSlots:['fire','gust','crescent']});
         const item=id==='boxing_gloves'?g.equipment.copies.items.find(w=>w.id===id):
           g.gear.collectHunt(id,'boss',()=>.75);
         const option=Array.from({length:g.gear.optionCount()},(_,i)=>i).find(i=>g.gear.optionSerial(i)===item.serial);
         if(option===undefined)throw Error('slot missing');
         g.gear.cycleWeapon(option);
         const data=g.collectSave(0);
         g.applySave(data);
         return {id:g.equipment.weapon,selected:g.equipment.copies.selected,serial:item.serial,
           slots:g.skillSlots,hp:g.player.hp,roll:item.hunt};
       },{base,id});
       console.log('controlled',gear);
       assert.equal(gear.id,id);assert.equal(gear.selected,gear.serial);assert.ok(!gear.slots.includes('parry'));
       await page.waitForTimeout(2200);
       await engage();
       if(id==='boxing_gloves')await walk(80,47);
       const box=await attack.boundingBox();
       await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
         x:box.x+box.width/2,y:box.y+box.height/2}]});
       try{
         await page.waitForFunction(()=>!window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss),null,{timeout:23000});
       }finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
       const result=await read();
       assert.equal(result.mode,'play');assert.equal(result.choice,choice);
       console.log('rematch',id,result.hp);
       if(id==='hunting_bow'){
         await page.waitForTimeout(1600);
         await page.evaluate(()=>{
           const g=window.__pixelIsekai.game;
           g.mode='panel';g.focus.select('panel',2);g.focus.select('skill',1);g.gear.selectKit(0);
         });
         const screen=await page.locator('#game-canvas-webgpu').boundingBox();
         const tap=async(x,y)=>{await tapPanel(page,screen,x,y);await page.waitForTimeout(300)};
         await tap(304,233);await tap(303,185);await tap(343,125);
         await snap('loadout');
         assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.equipment.loadouts?.A?.weapon),id);
         await tap(210,195);await snap('temper');
         const marks=await page.evaluate(()=>window.__pixelIsekai.game.equipment.kit.marks);
         await tap(401,183);await tap(343,125);
         const result=await page.evaluate(()=>[window.__pixelIsekai.game.equipment.kit.marks,window.__pixelIsekai.game.weaponDef().hunt.haste]);
         assert.deepEqual(result,[marks-1,12]);
         console.log('loadout and temper',result);
       }
     }
   }
   console.log(width,choice,ready.hp,hit.hp,miss.hp,end.guard,end.view,errors);
   assert.deepEqual(errors,[]);
  }catch(e){console.log(await read().catch(()=>null),errors);await snap('fail').catch(()=>{});throw e}
  finally{await page.close()}
 }
}finally{await browser.close();await server.close()}
