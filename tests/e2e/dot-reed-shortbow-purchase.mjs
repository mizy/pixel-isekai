// Actual normal import of prior genuine saved run(s), then touch purchase,
// cancelled quote, comparative purchase/equip and reload. No inventory grant.
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
const input=process.argv[2],out=resolve(process.argv[3]??'.verify/reed-bow-purchase');if(!input)throw Error('prior real save required');fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),results=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);
 const box=await p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,box,x,y);await p.waitForTimeout(200)},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m);
 const saved=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game;return JSON.parse(g.debugExportText(0));});
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,v=g.buildInventory();return {mode:g.mode,coins:g.items.coin,weapon:g.equipment.weapon,owned:[...g.ownedWeapons],serial:g.equipment.copies?.selected??null,current:v.current,choice:v.choice,choices:v.choices,quote:v.weaponBudget?.purchase,level:g.player.level,stage:g.quest.stage};});
 const shot=async n=>p.screenshot({path:join(out,width+'-'+n+'.png')});
 await tap(240,169);await mode('slots');const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'prior-world-run.json',mimeType:'application/json',buffer:fs.readFileSync(input)});
 await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(700);
 const entry=await read();assert.ok(entry.owned.includes('apprentice_sword')&&!entry.owned.includes('reed_shortbow'));assert.ok(entry.coins>=40);
 async function open(){await p.locator('.tbtn.pause').tap();await mode('pause');await tap(180,59);await mode('panel');await tap(166,26);}
 async function choose(id){for(let tries=0;tries<6;tries++){const s=await read(),index=s.choices.findIndex(c=>c.id===id&&!c.serial);assert.ok(index>=0,id);const size=s.choices.length>10?9:10,start=Math.floor(s.choice/size)*size;if(index<start||index>=start+size){await tap(218,196);continue;}const i=index-start;await tap(34+46*(i%5),135+60*Math.floor(i/5));const q=await read();assert.equal(q.choices[q.choice].id,id);return q;}throw Error('no UI equipment card '+id);}
 await open();const quote=await choose('reed_shortbow');assert.equal(quote.weapon,entry.weapon);assert.equal(quote.coins,entry.coins);assert.equal(quote.quote.remainingCoins,entry.coins-20);assert.equal(quote.choices[quote.choice].icon,25);await shot('quote');
 await tap(438,26);await mode('play');const cancel=await read();assert.equal(cancel.coins,entry.coins);assert.ok(!cancel.owned.includes('reed_shortbow'));
 await open();await choose('hunting_bow');await tap(357,232);const old=await read();assert.equal(old.weapon,'hunting_bow');assert.equal(old.coins,entry.coins-20);await shot('old-owned');
 const freshQuote=await choose('reed_shortbow');assert.equal(freshQuote.current.id,'hunting_bow');assert.equal(freshQuote.choices[freshQuote.choice].speed,1.02);assert.equal(freshQuote.choices[freshQuote.choice].icon,25);assert.equal(freshQuote.current.icon,4);await shot('compare');
 await tap(357,232);const newWeapon=await read();assert.equal(newWeapon.weapon,'reed_shortbow');assert.equal(newWeapon.coins,entry.coins-40);assert.equal(newWeapon.serial??null,null);await shot('new-owned');
 await choose('hunting_bow');await tap(357,232);assert.equal((await read()).weapon,'hunting_bow');
 await choose('reed_shortbow');await tap(357,232);const reequipped=await read();assert.equal(reequipped.weapon,'reed_shortbow');assert.equal(reequipped.coins,newWeapon.coins);
 const afterTradeSave=await saved();assert.equal(afterTradeSave.items.coin,newWeapon.coins);assert.equal(afterTradeSave.equipment.weapon,'reed_shortbow');
 await tap(438,26);await mode('play');await p.keyboard.press('Escape');await mode('pause');await tap(240,186);await p.waitForFunction(()=>window.__pixelIsekai.game.pauseConfirm!==null);await tap(240,166);await mode('title');const beforeReload=await saved();assert.equal(beforeReload.equipment.weapon,'reed_shortbow');
 const due=Object.entries(beforeReload.strongholds).filter(([id,h])=>h.nextYieldAbs>afterTradeSave.strongholds[id].nextYieldAbs&&afterTradeSave.strongholds[id].nextYieldAbs>0&&h.captured).map(([id,h])=>({id,level:h.anchorLevel,before:afterTradeSave.strongholds[id].nextYieldAbs,after:h.nextYieldAbs,coin:h.anchorLevel===2?3:2}));
 assert.equal(beforeReload.items.coin-afterTradeSave.items.coin,due.reduce((n,h)=>n+h.coin,0));fs.writeFileSync(join(out,width+'-after-buy-local-fixture.json'),JSON.stringify(beforeReload));await p.reload();await p.waitForSelector('body[data-ready="1"]');const afterReload=await saved();assert.deepEqual(afterReload,beforeReload);await p.waitForTimeout(850);await p.keyboard.press('Enter');await mode('play');const restored=await read();assert.equal(restored.weapon,'reed_shortbow');assert.ok(restored.coins>=afterReload.items.coin);assert.ok(restored.owned.includes('hunting_bow')&&restored.owned.includes('reed_shortbow'));await shot('reloaded');results.push({width,height,entry:{coins:entry.coins,weapon:entry.weapon,level:entry.level,stage:entry.stage},cancel:{coins:cancel.coins,weapon:cancel.weapon},old:{coins:old.coins,current:old.current},newWeapon:{coins:newWeapon.coins,current:newWeapon.current,serial:newWeapon.serial},restored:{coins:restored.coins,weapon:restored.weapon,owned:restored.owned,titleSaveCoins:beforeReload.items.coin,titleReloadExact:true,postTradeSaveCoins:afterTradeSave.items.coin,scheduledIncome:due}});await p.close();console.log('PASS',width);
}
assert.deepEqual(errors,[]);console.log('REED_SHORTBOW_ACTUAL_PURCHASE_PASS',results.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual local integrated candidate using official 4-row icon atlas, prior real imported save, normal UI no grant; registered unique shortbow icon 25',results,errors},null,2));await browser.close();await server.close();}
