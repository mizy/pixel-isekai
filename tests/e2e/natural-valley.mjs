import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runRoute} from './natural-route.mjs';

// After natural-seal.mjs --resume, run with approach, lamp, then memory.
// Each branch imports the same untouched snapshot taken before the choice.
const route=process.argv[2];
assert.ok(['approach','lamp','memory'].includes(route));
const input=route==='approach'?'natural-ending-epilogue':'valley-approach-ferry';
const buffer=await readFile('.verify/'+input+'.json');
await runRoute(buffer,'.verify/valley-'+route,async({page,press,wait,walk,record,finish,installObserver})=>{
 const read=()=>page.evaluate(()=>{
   const g=window.__pixelIsekai.game;
   return {story:[g.quest.stage,g.flags.epilogue,g.flags.bossDefeated,g.flags.endingSeen,
     g.capturedStrongholds().length,g.flags.tidesDefended],used:g.quest.portalUsed,
     choice:g.quest.valleyChoice??null,valley:!!g.valley,items:{...g.items},
     x:g.player.x,y:g.player.y,hp:g.player.hp,maxHp:g.player.maxHp,mp:g.player.mp,returnPos:g.valley?.returnPos};
 });
 const start=await read();
 assert.deepEqual(start.story,[10,true,true,true,0,0]);
 assert.equal(start.choice,null);
 assert.equal(start.items.crown,1);
 await page.waitForTimeout(1000);
 if(route==='approach'){
   assert.equal(start.used,false);
   await walk(2952,2264);
   const gate=await record('gate');
   assert.equal(gate.object,'portal');
   await press('e');
   await wait(()=>window.__pixelIsekai.game.mode==='valley_gate');
   await press('Escape');
   await wait(()=>window.__pixelIsekai.game.mode==='play');
   assert.equal((await read()).used,false);
   await press('e');
   await wait(()=>window.__pixelIsekai.game.mode==='valley_gate');
   await press('Enter');
   await wait(()=>!!window.__pixelIsekai.game.valley);
   await installObserver();
   await page.waitForTimeout(1100);
   await walk(1256,536);
   const ferry=await record('ferry');
   assert.match(ferry.object,/摆渡人/);
   const arrived=await read();
   assert.deepEqual(arrived.story,start.story);
   assert.equal(arrived.choice,null);
   assert.equal(arrived.used,true);
   assert.deepEqual(arrived.items,start.items);
   return;
 }
 assert.ok(start.used&&start.valley);
 const mode=m=>page.waitForFunction(v=>window.__pixelIsekai.game.mode===v,m,{timeout:5000});
 const reload=async()=>{
   await page.reload();
   await page.waitForSelector('body[data-ready="1"]');
   await page.waitForTimeout(950);
   await press('Enter');
   await mode('play');
   await page.waitForTimeout(1100);
   await installObserver();
 };
 const verify=async(inValley)=>{
   const current=await read();
   assert.equal(current.valley,inValley);
   assert.equal(current.used,true);
   assert.equal(current.choice,route);
   assert.deepEqual(current.story,start.story);
   assert.deepEqual(current.items,start.items);
   return current;
 };
 await press('e');await mode('valley_choice');
 await press('Escape');await mode('play');
 assert.equal((await read()).choice,null);
 await press('e');await mode('valley_choice');
 await press(route==='lamp'?'1':'2');
 await mode('dialogue');
 await verify(true);
 // Reload mid-dialogue to prove that the decision was already committed.
 await reload();
 const loaded=await verify(true);
 assert.deepEqual([loaded.x,loaded.y],[start.x,start.y]);
 await press('e');await finish();
 await verify(true);
 const lamp=route==='lamp';
 await walk(lamp?1288:1224,504);
 assert.equal(await page.evaluate(()=>window.__pixelIsekai.game.valleyStoryPrompt()),null);
 await walk(lamp?1224:1288,504);
 const effect=await record('effect');
 assert.match(effect.object,lamp?/灯下休息/:/观看渡口记忆/);
 if(lamp){
   const full=(await read()).mp;
   await press('f');
   await page.waitForTimeout(650);
   const spent=(await read()).mp;
   assert.ok(spent<full);
   await press('e');
   assert.equal((await read()).mp,full);
   assert.equal((await read()).hp,start.maxHp);
   console.log('MP',full,spent,(await read()).mp);
 }else{
   await press('e');await mode('dialogue');
   const text=await page.evaluate(()=>window.__pixelIsekai.game.conversation.read().lines.map(l=>l.text).join(''));
   assert.match(text,/两面蓝旗/);
   await finish();
 }
 await verify(true);
 await walk(200,1016);
 await press('e');
 await wait(()=>!window.__pixelIsekai.game.valley);
 const back=await verify(false);
 assert.deepEqual([back.x,back.y],[start.returnPos.x,start.returnPos.y]);
 await reload();
 const after=await verify(false);
 assert.deepEqual([after.x,after.y],[back.x,back.y]);
 assert.equal(after.hp,lamp?start.maxHp:start.hp);
 await record('returned');
 await press('e');await mode('valley_gate');await press('Enter');
 await wait(()=>!!window.__pixelIsekai.game.valley);
 await verify(true);
 console.log('return and revisit',route,back.x,back.y);
});
