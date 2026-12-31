import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']}),rows=[],errors=[];
try{for(const [width,height] of [[568,320]]){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
 const ready=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:4,kills:3,totalKills:3};s.flags={...s.flags,swordBought:true,outfitBought:true,fireLearned:true};s.player={...s.player,level:5,hp:130,mp:50};s.equipment={...s.equipment,sword:true,weapon:'apprentice_sword',outfit:'adventurer'};s.ownedWeapons=['apprentice_sword','hunting_bow','reed_shortbow'];s.items={...s.items,coin:40};return{imported:g.debugImportSave(JSON.stringify(s),0),loaded:g.debugLoadSlot(0)};});assert.ok(ready.imported&&ready.loaded);
 const mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:10000});
 const box=()=>p.locator('#game-canvas-webgpu').boundingBox(),tap=async(x,y)=>{await tapPanel(p,await box(),x,y);await p.waitForTimeout(220);};
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,v=g.buildInventory();return{tab:v.tab,skillSel:v.skillSel,choice:v.choice,choices:v.choices?.map(c=>({id:c.id,name:c.name,icon:c.icon,owned:c.owned,serial:c.serial})),coin:g.items.coin,weapon:g.equipment.weapon};});
 const pause=await p.locator('.tbtn.pause').boundingBox();await p.touchscreen.tap(pause.x+pause.width/2,pause.y+pause.height/2);await mode('pause');await tap(180,59);await mode('panel');await tap(166,26);
 async function choose(id){for(let tries=0;tries<6;tries++){const s=await read();const idx=s.choices.findIndex(c=>c.id===id&&!c.serial);assert.ok(idx>=0,id);const size=s.choices.length>10?9:10,start=Math.floor(s.choice/size)*size;if(idx<start||idx>=start+size){await tap(218,196);continue;}const i=idx-start;await tap(34+46*(i%5),135+60*Math.floor(i/5));const actual=await read();assert.equal(actual.choices[actual.choice].id,id);return {actual,i};}throw Error('could not select '+id);}
 const initial=await read();assert.equal(initial.tab,2);console.log('actual list',width,JSON.stringify(initial.choices));
 const {actual,i}=await choose('hunting_bow');const first=actual.choices.findIndex(c=>c.id==='hunting_bow'),second=actual.choices.findIndex(c=>c.id==='reed_shortbow');
 assert.ok(first>=0&&second>=0&&actual.choices[first].owned&&actual.choices[second].owned);
 assert.equal(actual.coin,initial.coin);assert.equal(actual.weapon,initial.weapon);
 const b=await box(),scale=Math.min(b.width/480,b.height/270),size=actual.choices.length>10?9:10,start=Math.floor(actual.choice/size)*size;
 const clips=[first,second].map(n=>{const i=n-start,x=12+(i%5)*46+6,y=107+Math.floor(i/5)*60+7;return{x:Math.floor(b.x+b.width/2+(x-240)*scale),y:Math.floor(b.y+b.height/2+(y-135)*scale),width:Math.ceil(32*scale),height:Math.ceil(32*scale)};});
 await p.screenshot({path:join(out,width+'-both-bows-actual.png'),timeout:120000});
 rows.push({width,height,clips,first,second,actual});console.log('both bows current actual screenshot',width,JSON.stringify(clips));
 await p.close();
}assert.equal(rows.length,1);assert.deepEqual(errors,[]);console.log('DOT_BOW_BOTH_SINGLE_CAPTURE_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'controlled original owned weapons; actual inventory UI selection and label-free screenshot clips; no purchase or animation/weapon data changes; not human blind study',rows,errors},null,2));await browser.close();await server.close();}
