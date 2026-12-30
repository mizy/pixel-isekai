// Real earlier Lv1 save through title import, no grant/skill mutation.
// UI must not assign a locked technique or spend resources on a locked slot.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';import {chromium} from 'playwright-core';import {preview} from 'vite';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';
const out=resolve(process.argv[2]),source=fs.readFileSync(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),rows=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);
 const box=await p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,box,x,y);await p.waitForTimeout(200)},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
 const snap=label=>p.screenshot({path:join(out,width+'-'+label+'.png')});
 await tap(240,169);await mode('slots');const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'early-real-save.json',mimeType:'application/json',buffer:source});await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(500);
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,v=g.buildInventory();return{level:g.player.level,stage:g.quest.stage,slots:[...g.skillSlots],skills:v.skills,sel:v.skillSel,mp:g.player.mp,maxMP:g.player.maxMp,cd:{...g.player.skillCd},points:g.skillPoints,tone:g.equipment.tone??'neutral',hud:g.touchHudState().skills,fire:g.activeSkillUnlocked('fire'),frost:g.activeSkillUnlocked('frost'),mode:g.mode};});
 const initial=await read();assert.equal(initial.level,1);assert.equal(initial.frost,false);
 const lockedSlot=initial.hud.findIndex(s=>s.locked===true);let attempted=false;
 if(lockedSlot>=0){const button=p.locator('[data-act="skill'+(lockedSlot+1)+'"]');if(await button.isVisible()){const b=await button.boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);attempted=true;}
 await p.keyboard.press(['k','l','u'][lockedSlot]);attempted=true;await p.waitForTimeout(240);}
 const cast=await read();assert.equal(cast.mp,initial.mp);assert.deepEqual(cast.cd,initial.cd);assert.deepEqual(cast.slots,initial.slots);await snap('locked-activation');
 await p.locator('.tbtn.pause').tap();await mode('pause');await tap(180,59);await mode('panel');await tap(96,26);
 const a=await read(),idx=a.skills.findIndex(s=>s.id==='frost');assert.ok(idx>=0);assert.ok(a.skills[idx].locked);await tap(49+77*(idx%3),74+52*Math.floor(idx/3));const selected=await read();assert.equal(selected.sel,idx);await snap('frost-locked');
 await tap(287,184);const rejected=await read();assert.deepEqual(rejected.slots,a.slots);assert.equal(rejected.points,a.points);assert.equal(rejected.mp,a.mp);assert.deepEqual(rejected.cd,a.cd);assert.equal(rejected.tone,a.tone);await snap('frost-rejected');
 rows.push({width,height,initial:{level:initial.level,stage:initial.stage,slots:initial.slots,mp:initial.mp,cd:initial.cd,fire:initial.fire,frost:initial.frost},lockedSlot,attempted,cast:{mp:cast.mp,cd:cast.cd,slots:cast.slots},frost:{locked:selected.skills[idx].locked,selected:idx},rejected:{slots:rejected.slots,mp:rejected.mp,cd:rejected.cd,points:rejected.points,tone:rejected.tone}});await p.close();console.log('PASS',width);
}assert.deepEqual(errors,[]);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.attempted));console.log('DOT_LOCKED_SKILL_ACTUAL_PASS',rows.length);}
finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual original earlier Lv1 save title import, real touch+keyboard activation attempt, locked frost selection and slot input, no grant or player-state edits',rows,errors},null,2));await browser.close();await server.close();}
