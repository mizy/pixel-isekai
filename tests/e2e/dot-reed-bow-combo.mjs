// Same genuine A/B saved game, original named world boss, real touch skill
// and attack controls; one setup starts with the same legal approach.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';import {chromium} from 'playwright-core';import {preview} from 'vite';import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';
const out=resolve(process.argv[2]),fixtures=resolve(process.argv[3]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),errors=[],rows=[];
try{for(const [width,height] of [[844,390],[568,320]])for(const plan of ['A','B']){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);
 const box=await p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,box,x,y);await p.waitForTimeout(200)},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
 await tap(240,169);await mode('slots');const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'real-A-B-save.json',mimeType:'application/json',buffer:fs.readFileSync(join(fixtures,width+'-actual-A-B-local.json'))});await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(400);
 assert.equal(await p.evaluate(() => window.__pixelIsekai.game.activeSceneId()), 'world',
   '短弓专项需要主世界存档。请先回到主世界保存，再导入对照档。');
 if(plan==='B'){
  await p.locator('.tbtn.pause').tap();await mode('pause');await tap(180,59);await mode('panel');await tap(166,26);await tap(80,78);await tap(207,139);await tap(304,233);await tap(405,232);await tap(343,125);await tap(438,26);await mode('play');
 }
 const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.dotTarget,h=g.player;return{weapon:g.equipment.weapon,slots:[...g.skillSlots],tone:g.equipment.tone??'neutral',mp:h.mp,maxMp:h.maxMp,level:h.level,cd:{...h.skillCd},attackT:h.attackT,recoverT:h.recoverT,health:h.hp,x:h.x,y:h.y,enemy:m?{name:m.name,hp:m.hp,dead:m.dead,x:m.x,y:m.y}:null,shield:h.barrierT};});
 const before=await state();assert.deepEqual(before.slots,plan==='A'?['fire','frost','dodge']:['gust','starlight','crescent']);assert.equal(before.weapon,plan==='A'?'reed_shortbow':'gale_dualblade');
 const original=await p.evaluate(()=>{const g=window.__pixelIsekai.game;const order=['stone_guardian','moon_water_demon','wolf_king'];for(const id of order){const m=g.monsters.find(v=>!v.dead&&(v.fieldBoss===id||id==='wolf_king'&&v.wolfKing));if(!m)continue;for(const [dx,dy,face]of [[-76,0,'right'],[76,0,'left'],[0,-76,'down'],[0,76,'up']]){const x=m.x+dx,y=m.y+dy;if(g.world.circleBlocked(x,y,6))continue;let open=true;for(let i=0;i<=12;i++)if(g.world.circleBlocked(x+(m.x-x)*i/12,y+(m.y-y)*i/12,3)){open=false;break;}if(!open)continue;g.motion.relocate({x,y});g.motion.face(face);g.camToPlayer(true);g.fadeIn=0;window.dotTarget=m;return {id,name:m.name,hp:m.hp,x,y,face,tx:m.x,ty:m.y};}}throw Error('no original boss in saved world with valid approach');});console.log('original',width,plan,original);
 const stages=[],shot=async label=>p.screenshot({path:join(out,width+'-'+plan+'-'+label+'.png')});
 const ready=()=>p.waitForFunction(()=>{const g=window.__pixelIsekai.game;return g.player.attackT<=0&&g.player.recoverT<=0&&!g.pendingSkill&&!g.dash;},null,{timeout:6000});
 async function attack(){await ready();const a=await state();await p.locator('[data-act="attack"]').tap({timeout:5000});await p.waitForFunction(()=>window.__pixelIsekai.game.player.attackT>0||window.__pixelIsekai.game.projectiles.some(p=>p.kind==='arrow'),null,{timeout:4000});await p.waitForTimeout(550);const b=await state();stages.push({action:'attack',before:a,after:b});await shot('attack');}
 async function skill(index,id){await ready();await p.waitForFunction(id=>window.__pixelIsekai.game.player.skillCd[id]<=.01,id,{timeout:7000});const a=await state();await p.locator('[data-act="skill'+(index+1)+'"]').tap({timeout:5000});await p.waitForFunction(id=>(window.__pixelIsekai.game.player.skillCd[id]??0)>.01,id,{timeout:4000});await p.waitForTimeout(360);const b=await state();assert.ok(b.cd[id]>0,id+' cooldown');assert.ok(b.health>0);stages.push({action:id,before:a,after:b});await shot(id);}
 await shot('start');
 if(plan==='A'){await attack();await skill(0,'fire');await skill(1,'frost');await skill(2,'dodge');}
 else{await skill(0,'gust');await attack();await skill(2,'crescent');await skill(1,'starlight');}
 const end=await state();assert.ok(end.health>0);assert.ok(end.enemy.hp<original.hp,'actual boss damage absent');rows.push({width,height,plan,before,original,stages,end});console.log('PASS',width,plan,end.enemy.hp,end.mp);
 await p.close();
}assert.deepEqual(errors,[]);console.log('A_B_ACTUAL_COMBO_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual loaded prior game, normal A/B UI, same original boss and legal approach, actual touch control. No new skill or synthetic monster, no physical handset.',rows,errors},null,2));await browser.close();await server.close();}
