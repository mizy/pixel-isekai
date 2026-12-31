import assert from 'node:assert/strict';import fs from 'node:fs';import {resolve,join} from 'node:path';import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const browserServer=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']}),rows=[],errors=[];
try{
 for(const [width,height,hour] of [[844,390,12],[568,320,22]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  await p.goto(browserServer.resolvedUrls.local[0]+(width===568?'?quality=low':''));await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
  const setup=await p.evaluate(hour=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:3};s.flags={...s.flags,swordBought:true,outfitBought:true,fireLearned:true};s.equipment={...s.equipment,sword:true,weapon:'apprentice_sword',outfit:'adventurer'};s.ownedWeapons=['apprentice_sword'];s.player={...s.player,level:5,hp:110,mp:45,x:166*16+8,y:225*16+8};s.items={...s.items,potion:9,coin:0,ink:0};s.day=1;s.hours=hour;s.seenRegions=['晨星镇'];s.discoveries={};return{imported:g.debugImportSave(JSON.stringify(s),0),loaded:g.debugLoadSlot(0)}},hour);assert.ok(setup.imported&&setup.loaded);
  await p.waitForTimeout(300);
  const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return{x:b.x,y:b.y,mode:g.mode,area:g.activeSceneId(),hp:b.hp,mp:b.mp,maxHp:b.maxHp,stage:g.quest.stage,prompt:g.currentPrompt(),items:{...g.items},blocked:g.world.circleBlocked(b.x,b.y,6)||g.pages.blocked(b.x,b.y,6),low:g.lowDetail};});
  const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.debugCollectSave();return{discoveries:s.discoveries,day:s.day,hours:s.hours,player:{hp:g.player.hp,maxHp:g.player.maxHp,x:g.player.x,y:g.player.y},items:{...g.items},stage:g.quest.stage};});
  const result={width,height,hour,initial:await read(),legs:[],dialogs:[]};rows.push(result);assert.equal(result.initial.area,'world');assert.equal(result.initial.stage,3);assert.equal(result.initial.blocked,false);if(width===568)assert.equal(result.initial.low,true);
  const flush=()=>fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors},null,2));
  async function walk(label,tx,tz,poi=null){
   const route=await p.evaluate(({tx,tz,poi})=>{const g=window.__pixelIsekai.game,b=g.player,w=g.world,step=8,N=8192,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),legal=(x,y,r)=>!w.circleBlocked(x,y,r)&&!g.pages.blocked(x,y,r),obj=poi?g.interactables.find(o=>o.id===poi):null;let requested={x:tx*16+8,y:tz*16+8};if(poi&&!obj)throw Error('missing target '+poi);
    const targets=new Set();for(let dz=-16;dz<=16;dz+=8)for(let dx=-16;dx<=16;dx+=8){let x=requested.x+dx,y=requested.y+dz;if(!legal(x,y,9))continue;if(obj&&Math.hypot(x-obj.x,y-obj.y)>Math.min(20,obj.r-2))continue;if(!obj&&(dx!==0||dz!==0))continue;targets.add(idx(x,y));}
    if(!targets.size&&!obj){for(const [dx,dy]of [[8,0],[-8,0],[0,8],[0,-8]])if(legal(requested.x+dx,requested.y+dy,9))targets.add(idx(requested.x+dx,requested.y+dy));}
    if(!targets.size)throw Error('no legal target '+poi+' '+tx+','+tz);
    const open=[start],prev=new Map([[start,-1]]);let end=targets.has(start)?start:-1;
    for(let i=0;i<open.length&&i<190000&&end===-1;i++){for(const k of [open[i]+1,open[i]-1,open[i]+N,open[i]-N]){if(prev.has(k))continue;const [x,y]=xy(k),[px,py]=xy(open[i]);if(!legal(x,y,7)||!legal((x+px)/2,(y+py)/2,7))continue;prev.set(k,open[i]);open.push(k);if(targets.has(k)){end=k;break;}}}if(end===-1)throw Error('route blocked '+poi+' '+tx+','+tz);const a=[];for(let j=end;j!==start;j=prev.get(j))a.push(j);a.push(start);a.reverse();const corners=[];for(let i=1;i<a.length-1;i++)if(a[i]-a[i-1]!==a[i+1]-a[i])corners.push(xy(a[i]));corners.push(xy(end));return{corners,steps:a.length-1,requested,point:xy(end),poi};},{tx,tz,poi});
   const stick=await p.locator('#joystick').boundingBox();assert.ok(stick);const cdp=await p.context().newCDPSession(p);let samples=0;const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
   await send('touchStart');try{for(const [x,y] of route.corners){let ok=false;for(let i=0;i<800;i++){const s=await read();assert.equal(s.mode,'play',JSON.stringify({label,s}));assert.equal(s.area,'world');assert.ok(s.hp>0);const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);samples++;if(d<2.5){ok=true;break;}const k=(d>15?.94:.45)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(16);}assert.ok(ok,'stuck '+label+' '+x+','+y);}}finally{await send('touchEnd');await cdp.detach();}
   await p.waitForTimeout(180);const end=await read();assert.equal(end.blocked,false);result.legs.push({label,route,samples,end});flush();console.log('south road actual walk',width,label,samples,end.hp);
  }
  async function interact(label,prompt,match){
   let before=await state();const loc=await read();assert.match(loc.prompt??'',prompt);
   await p.screenshot({path:join(out,width+'-'+label+'-approach.png'),timeout:120000});
   const b=await p.locator('[data-act="interact"]').boundingBox();assert.ok(b);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue',{},{timeout:5000});
   let lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));assert.match(lines.join(''),match);
   await p.screenshot({path:join(out,width+'-'+label+'-dialog.png'),timeout:120000});
   for(let i=0;i<30&&(await read()).mode==='dialogue';i++){await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),240,213);await p.waitForTimeout(160);}
   assert.equal((await read()).mode,'play');let after=await state();assert.equal(after.stage,before.stage);result.dialogs.push({label,lines,before,after});flush();return{before,after};
  }
  async function fish(){
   await walk('fish-approach',146,312,'poi_fishing_river');
   const before=await state();assert.match((await read()).prompt??'',/月影河钓鱼点/);
   await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
   for(let i=0;i<30&&(await read()).mode==='dialogue';i++){await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),240,213);await p.waitForTimeout(160);}
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='fishing',null,{timeout:5000});
   await p.waitForFunction(()=>window.__pixelIsekai.game.fishingView()?.phase==='bite',null,{timeout:10000});
   await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),175,214);
   await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play',null,{timeout:10000});
   const after=await state();assert.ok(after.discoveries.fishing_river.opened);assert.equal(after.items.coin,before.items.coin+2);assert.equal(after.items.herb,before.items.herb+1);result.dialogs.push({label:'fish-caught',before,after});flush();
  }
  async function chest(){await walk('chest-approach',148,282,'poi_chest_south');const r=await interact('chest-first',/旧木箱·南野/,/箱角.*箱子撬了开来/);assert.equal(r.after.items.coin,r.before.items.coin+4);assert.equal(r.after.items.ink,r.before.items.ink+2);}
  async function npc(label,tx,tz,id,prompt,line){await walk(label,tx,tz,id);const r=await interact(label,prompt,line);assert.deepEqual(r.before.items,r.after.items);return r;}
  await npc('keeper-intro',166,224,'npc_south_keeper',/守驿人·诺伊/,/两条路.*旧木箱.*湿石.*试钓/);
  await walk('road-south',159,236);await walk('road-mid',159,267);await walk('river-approach',159,286);
  await npc('netmender-intro',171,295,'npc_river_netmender',/补网人·芮娜/,/钓鱼点.*旧木箱/);
  await walk('camp',176,298,'poi_camp_south');const camp=await interact('camp-first',/河畔野营地/,/营地/);assert.equal(camp.after.items.coin,camp.before.items.coin+2);
  if(width===844){
   await chest();await npc('netmender-chest-only',171,295,'npc_river_netmender',/补网人·芮娜/,/旧箱终于等到归人.*鱼竿/);await fish();
  }else{
   await fish();await npc('netmender-fish-only',171,295,'npc_river_netmender',/补网人·芮娜/,/鱼漂动起来了/);await chest();
  }
  await npc('netmender-both',171,295,'npc_river_netmender',/补网人·芮娜/,/既找到了旧箱.*旧鱼竿.*火塘/);
  await npc('netmender-repeat',171,295,'npc_river_netmender',/补网人·芮娜/,/既找到了旧箱/);
  await walk('road-return',159,286);await walk('road-mid-return',159,267);await walk('road-north',159,236);
  await npc('keeper-return',166,224,'npc_south_keeper',/守驿人·诺伊/,/旧木箱里有补给.*两条归路/);
  assert.equal((await state()).items.coin,8);assert.equal((await state()).items.ink,2);assert.equal((await state()).items.herb,1);
  result.final=await state();result.passed=true;flush();await p.close();console.log('DOT_SOUTH_ROAD_CONTENT_WIDTH_PASS',width,hour);
 }
 assert.ok(rows.every(r=>r.passed));assert.deepEqual(errors,[]);console.log('DOT_SOUTH_ROAD_CONTENT_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'candidate content source controlled legal Lv5 stage3 start; two-width actual touch route from south station through river camp, chest & fishing in both orders, netmender and keeper return; no mid-route relocate or injected rewards',rows,errors},null,2));await browser.close();await browserServer.close();}
