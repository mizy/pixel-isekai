// Local view of the original scene's two live guards. Controlled start and
// clock only; neither spawns nor AI are edited.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3]??root+'/.verify/forest-life-guard-motion';
fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const records=[],errors=[];
try{
 for(const [width,height] of [[568,320],[844,390]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);g.debugWarp(274,198);g.debugSetDayHour(1,23)});
 const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return {player:[g.player.x,g.player.y],guard:g.monsters.filter(m=>m.role==='guard'&&m.strongholdId==='camp'&&!m.dead).map(m=>({x:m.x,y:m.y,homeX:m.homeX,homeY:m.homeY})),hp:g.player.hp,renderer:document.body.dataset.renderer}});
 const before=await state();assert.equal(before.guard.length,2);assert.equal(before.renderer,'webgpu');
 await p.screenshot({path:out+'/'+width+'-guard-before.png'});
 // Move the player toward the original northern-east junction, leave the
 // guard AI to respond naturally and sample the existing positions.
 const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),x=stick.x+stick.width/2,y=stick.y+stick.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 try{await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-stick.height/2}]});await p.waitForTimeout(650);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
 await p.waitForTimeout(150);const after=await state();assert.equal(after.guard.length,2);
 assert.ok(Math.hypot(after.player[0]-before.player[0],after.player[1]-before.player[1])>3);
 assert.ok(before.guard.some((m,i)=>Math.hypot(m.x-after.guard[i].x,m.y-after.guard[i].y)>1),'live original guard moves');
 await p.screenshot({path:out+'/'+width+'-guard-after.png'});records.push({width,height,before,after});await p.close();
 }
 assert.deepEqual(errors,[]);console.log('PASS two-width live original guard motion across actual camp ground; controlled start, real player touch');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({records,errors,controlledStartAndClock:true},null,2)+'\n');await browser.close();await server.close();}
