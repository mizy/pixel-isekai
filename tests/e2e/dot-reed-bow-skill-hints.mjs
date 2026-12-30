// Real skill long-press hints from the existing acquired A/B saved game.
// Preview is not a cast. Check layout bounds and resource/cooldown invariance.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const out=resolve(process.argv[2]),fixtures=resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),rows=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);
 const box=await p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,box,x,y);await p.waitForTimeout(200)},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
 await tap(240,169);await mode('slots');const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'real-A-B.json',mimeType:'application/json',buffer:fs.readFileSync(join(fixtures,width+'-actual-A-B-local.json'))});await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(500);
 assert.equal(await p.evaluate(() => window.__pixelIsekai.game.activeSceneId()), 'world',
   '短弓专项需要主世界存档。请先回到主世界保存，再导入对照档。');
 await p.evaluate(()=>{const g=window.__pixelIsekai.game;const h=g.world.playerSpawn;if(g.world.circleBlocked(h.x,h.y,6))throw Error('invalid original safe town start');g.motion.relocate(h);g.camToPlayer(true);});
 const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return {slots:[...g.skillSlots],mp:g.player.mp,cd:{...g.player.skillCd},pending:!!g.pendingSkill,attack:g.player.attackT};});
 const cdp=await p.context().newCDPSession(p);
 for(const [plan,ids,expected] of [['A',['fire','frost','dodge'],['普攻收招后补射','可接闪避脱离','不耗魔、无伤害']],['B',['gust','starlight','crescent'],['接普攻','保护自己','接连段']]]){
  if(plan==='B'){
   await p.locator('.tbtn.pause').tap();await mode('pause');await tap(180,59);await mode('panel');await tap(166,26);await tap(80,78);await tap(207,139);await tap(304,233);await tap(405,232);await tap(343,125);await tap(438,26);await mode('play');
  }
  assert.deepEqual((await state()).slots,ids);
  for(const [i,id] of ids.entries()){
   const initial=await state(),button=p.locator('[data-act="skill'+(i+1)+'"]'),r=await button.boundingBox();assert.ok(r);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
   await p.waitForSelector('#skill-tip:not([hidden])',{timeout:2000});
   const tip=await p.locator('#skill-tip').evaluate(e=>{const r=e.getBoundingClientRect();return {text:e.innerText,x:r.x,y:r.y,width:r.width,height:r.height,scrollHeight:e.scrollHeight,clientHeight:e.clientHeight};});
   assert.ok(tip.text.includes(expected[i]),tip.text);assert.ok(tip.x>=0&&tip.y>=0&&tip.x+tip.width<=width+1&&tip.y+tip.height<=height+1);assert.ok(tip.scrollHeight<=tip.clientHeight+1);
   await p.screenshot({path:join(out,width+'-'+plan+'-'+id+'.png')});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForSelector('#skill-tip',{state:'hidden'});
   const after=await state();assert.ok(after.mp+0.01>=initial.mp&&!after.pending);assert.ok(after.cd[id]<=initial.cd[id]+.01);
   rows.push({width,height,plan,id,tip,initialMP:initial.mp,afterMP:after.mp,initialCD:initial.cd[id],afterCD:after.cd[id]});
  }
 }
 await cdp.detach();await p.close();
}assert.deepEqual(errors,[]);assert.equal(rows.length,12);console.log('DOT_SKILL_HINTS_ACTUAL_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual real acquired A/B save; original safe player spawn; long press all 6 skills with existing touch control on both sizes; no cast',rows,errors},null,2));await browser.close();await server.close();}
