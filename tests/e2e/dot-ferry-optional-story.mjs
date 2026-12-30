// 286: real old stage-nine save, no injected side state, item, enemy or reward.
// Use actual touch UI and short original room/shore routes; long-distance
// legs start at controlled, legal original footpoints (recorded). Clock
// controlled before a scheduled pond tide, followed by real battle.
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,join} from 'node:path';

const out=resolve(process.argv[2]),fixture=resolve(process.argv[3]);
fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),rows=[],errors=[];
const scenarios=process.env.DOT_SWAP_WIDTHS==='1'?[[844,390,'light'],[568,320,'stone']]:[[568,320,'light'],[844,390,'stone']];
try{for(const [width,height,branch] of scenarios){
 if(process.env.DOT_BRANCH&&process.env.DOT_BRANCH!==branch)continue;
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 const trace=[],moves=[],controlled=[];
 const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return{mode:g.mode,area:g.activeSceneId(),x:b.x,y:b.y,hp:b.hp,level:b.level,mp:b.mp,stage:g.quest.stage,side:g.side,items:{...g.items},boots:!!g.equipment.boots,amulet:!!g.equipment.amulet,tide:{...g.tide},hours:g.hours,tidesDefended:g.flags.tidesDefended,prompt:g.currentPrompt(),sel:g.forgeSel,forgeMsg:g.forgeMsg};});
 const ready=async()=>{await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.waitForTimeout(750);};
 const tap=async(x,y)=>{await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),x,y);await p.waitForTimeout(240);};
 const mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:8000});
 const snap=async label=>{if((await state()).mode==='dialogue')await p.waitForFunction(()=>{const d=window.__pixelIsekai.game.dialogue;return d?.charT>=d.lines[d.index].text.length/36;},null,{timeout:7000});const s=await state();trace.push({label,...s});await p.screenshot({path:join(out,width+'-'+branch+'-'+label+'.png')});console.log(label,branch,s.mode,s.side,s.x,s.y,s.items.gel,s.hp);return s;};
 const act=()=>p.locator('[data-act="interact"]').tap();
 const object=id=>p.evaluate(id=>{const g=window.__pixelIsekai.game,o=g.world.objectInteractables.find(o=>o.id===id);if(!o)throw Error('missing original '+id);return{x:o.x,y:o.y};},id);
 const dialogue=async()=>{await mode('dialogue');return p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));};
 const finish=async expected=>{for(let i=0;i<22&&(await state()).mode==='dialogue';i++)await tap(240,213);await mode(expected)};
 const closeForge=async()=>{await tap(412,25);await mode('play');};
 const reload=async()=>{await p.reload();await ready();await p.keyboard.press('Enter');await mode('play');await p.waitForTimeout(400);};
 await p.goto(server.resolvedUrls.local[0]);await ready();await tap(240,169);await mode('slots');
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'real-old-game.json',mimeType:'application/json',buffer:fs.readFileSync(fixture)});
 await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(450);
 const initial=await snap('initial');assert.equal(initial.side,'idle');assert.equal(initial.stage,9);assert.equal(initial.boots,false);assert.equal(initial.amulet,false);
 // Controlled daylight, without changing side, equipment, or rewards.
 await p.evaluate(()=>window.__pixelIsekai.game.debugSetDayHour(1,12));
 async function walk(x,y,dist=3){
  const route=await p.evaluate(([x,y])=>{const g=window.__pixelIsekai.game,p=g.player,q=g.areas.inn()?.data??g.world,step=g.areas.inn()?2:8,n=8192,idx=(x,y)=>Math.round(y/step)*n+Math.round(x/step),xy=i=>[(i%n)*step,Math.floor(i/n)*step],end=idx(x,y),start=idx(p.x,p.y),list=[start],prev=new Map([[start,null]]);
   for(let i=0;i<list.length&&i<100000&&!prev.has(end);i++){const k=list[i];for(const j of [k+1,k-1,k+n,k-n])if(!prev.has(j)&&!q.circleBlocked(...xy(j),6)){list.push(j);prev.set(j,k);}}
   if(!prev.has(end))throw Error('No original route to '+x+','+y);
   const points=[[x,y]];for(let j=end;j!==start;j=prev.get(j)){if(j-prev.get(j)!==prev.get(j)-prev.get(prev.get(j)))points.push(xy(prev.get(j)));}return points.reverse();
  },[x,y]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);assert.ok(stick);
  const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');let samples=0;
  try{for(const [a,b] of route){let ok=false;for(let i=0;i<700;i++){const s=await state();assert.equal(s.mode,'play');assert.ok(s.hp>0);const dx=a-s.x,dy=b-s.y,d=Math.hypot(dx,dy);samples++;if(d<(a===x&&b===y?dist:2.6)){ok=true;break;}const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(14);}assert.ok(ok,'stuck '+[a,b]);}}
  finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}moves.push({target:[x,y],samples,end:await state()});
 }
 async function relocateNear(id,dy=30){
  const o=await object(id);
  const picked=await p.evaluate(({o,dy,id})=>{const g=window.__pixelIsekai.game;if(g.activeSceneId()!=='world')throw Error('must exit interior first');for(const [dx,y] of [[0,dy],[8,dy],[-8,dy],[16,dy],[-16,dy],[0,dy+16]]){const x=o.x+dx,z=o.y+y;if(!g.world.circleBlocked(x,z,6)){g.motion.relocate({x,y:z});g.camToPlayer(true);g.fadeIn=0;return {id,x,y:z};}}throw Error('no legal original approach '+id);},{o,dy,id});
  controlled.push(picked);
  return o;
 }
 async function smithy(){
  const door=await relocateNear('smithy_door');
  await walk(door.x+8,door.y+8,3);assert.match((await state()).prompt??'',/晨星铁匠铺/);await act();
  await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='morningstar-smithy');
  await walk(168,172);assert.match((await state()).prompt??'',/格伦/);
 }
 async function exitSmithy(){
  await walk(160,202);await walk(160,232,3);await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
 }
 async function combatNear(targetKind){
  const target=await p.evaluate(kind=>{const g=window.__pixelIsekai.game,a={x:188*16+8,y:70*16+8};
   const candidates=g.monsters.filter(m=>!m.dead&&(kind==='slime'?m.kind==='slime'&&Math.hypot(m.x-a.x,m.y-a.y)<26*16:m.role==='tide'&&m.strongholdId==='pond'));
   if(!candidates.length)throw Error('no original '+kind);
   const p=g.player;for(const m of candidates.sort((x,y)=>Math.hypot(x.x-p.x,x.y-p.y)-Math.hypot(y.x-p.x,y.y-p.y))){
    for(const [dx,dy,face] of [[-23,0,'right'],[23,0,'left'],[0,-23,'down'],[0,23,'up']]){
     const x=m.x+dx,y=m.y+dy;if(g.world.circleBlocked(x,y,6))continue;
     let open=true;for(let i=0;i<=8;i++)if(g.world.circleBlocked(x+(m.x-x)*i/8,y+(m.y-y)*i/8,3)){open=false;break;}if(!open)continue;
     g.motion.relocate({x,y});g.motion.face(face);g.camToPlayer(true);g.fadeIn=0;window.dotFerryTarget=m;return{name:m.name,kind:m.kind,role:m.role,hp:m.hp,x,y,tx:m.x,ty:m.y,face};
    }
   }throw Error('no valid actual approach '+kind);
  },targetKind);
  controlled.push({fight:targetKind,...target});const cdp=await p.context().newCDPSession(p);let shots=0;
  const attack=await p.locator('[data-act="attack"]').boundingBox({timeout:6000});assert.ok(attack);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:attack.x+attack.width/2,y:attack.y+attack.height/2}]});
  try{for(let i=0;i<220;i++){
    const s=await p.evaluate(()=>{const g=window.__pixelIsekai.game,m=window.dotFerryTarget;return{dead:m.dead,hp:m.hp,playerHp:g.player.hp,mode:g.mode,attack:g.player.attackT};});
    shots+=s.attack>0?1:0;if(s.dead)break;assert.equal(s.mode,'play');assert.ok(s.playerHp>0);
    if(i===70&&s.hp>=target.hp)throw Error('not reaching target');await p.waitForTimeout(50);
  }}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  const end=await p.evaluate(()=>({dead:window.dotFerryTarget.dead,hp:window.dotFerryTarget.hp,playerHp:window.__pixelIsekai.game.player.hp}));
  assert.ok(shots>0&&end.dead&&end.playerHp>0,'actual kill did not complete '+JSON.stringify({target,end,shots}));
  return {target,end,shots};
 }
 // Real interior dialogue. Abandon midway via reload; no false claim that Escape is refusal.
 await smithy();await act();const offer=await dialogue();assert.match(offer[0],/不是公会委托/);assert.match(offer[2],/调查完.*南岸草丛/);assert.match(offer[3],/守住池岸夜潮/);
 await snap('offer');await tap(240,213);assert.equal((await state()).side,'idle');await reload();
 assert.equal((await state()).side,'idle');assert.equal((await state()).stage,initial.stage);
 if((await state()).area==='morningstar-smithy'){await walk(168,172);}else await smithy();
 await act();assert.deepEqual(await dialogue(),offer);await finish('forge');const accepted=await snap('accepted');assert.equal(accepted.side,'shore');assert.equal(accepted.stage,initial.stage);await closeForge();await exitSmithy();
 // Actual investigation at the existing pond event.
 const pond=await relocateNear('pond',24);
 await walk(pond.x,pond.y+9,4);assert.match((await state()).prompt??'',/名钉/);await act();const clue=await dialogue();assert.match(clue.join(''),/南边草丛.*墨光/);await snap('pond-clue');
 await finish('play');assert.equal((await state()).side,'hunt');
 const slime=await combatNear('slime');await snap('slime-defeated');assert.equal((await state()).side,'forge');
 // Material pickups are real ground drops; do not assert a recipe paid until
 // the player has actually walked close enough to collect them.
 const supplyKills=[],pickups=[];
 while((await state()).items.gel<(branch==='light'?2:1)){
  const drops=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return g.drops.read().filter(d=>d.kind==='gel'&&!g.world.circleBlocked(d.x,d.y,6)).map(d=>({x:d.x,y:d.y,amount:d.amount}));});
  if(drops.length){for(const d of drops){const b=(await state()).items.gel;await walk(d.x,d.y,5);const a=(await state()).items.gel;pickups.push({d,before:b,after:a});}}
  else{assert.ok(supplyKills.length<5,'real gel never dropped');supplyKills.push(await combatNear('slime'));}
 }
 if(pickups.length)await snap('actual-material-pickup');
 // No repeated reward from visiting the marker again. Real return into smithy.
 await smithy();await act();const mid=await dialogue();assert.match(mid.join(''),/熔炉.*灯或碑/);await finish('forge');const before=await snap('forge-ready');
 const index=branch==='light'?5:6;await p.keyboard.press(String(index+1));await p.waitForTimeout(230);const quote=await snap('quote');assert.equal(quote.sel,index);
 // Select and leave without settlement, then re-open and confirm.
 await closeForge();const unspent=await state();assert.equal(unspent.side,'forge');
 for(const r of ['gel','herb','ear'])assert.equal(unspent.items[r],before.items[r]);
 await act();await dialogue();await finish('forge');await p.keyboard.press(String(index+1));await p.waitForTimeout(200);
 await tap(320,224);const crafted=await snap('crafted');assert.equal(crafted.side,branch);
 for(const [k,n] of Object.entries(branch==='light'?{gel:2,herb:1,ear:0}:{gel:1,herb:0,ear:2}))assert.equal(crafted.items[k],before.items[k]-n,k);
 assert.equal(crafted.boots,false);assert.equal(crafted.amulet,false);
 // Repeated opposite branch cannot spend again.
 await p.keyboard.press(String((index===5?6:5)+1));await tap(320,224);const refused=await snap('opposite-refused');assert.equal(refused.side,branch);for(const k of ['gel','herb','ear'])assert.equal(refused.items[k],crafted.items[k]);
 await closeForge();await exitSmithy();
 await relocateNear('pond',40);
 const hold=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {captured:g.strongholds.pond.captured,active:g.tide.active,side:g.side};});assert.ok(hold.captured&&!hold.active);
 // Controlled clock immediately before native 21h tide; never directly resolve or spawn a reward.
 await p.evaluate(()=>window.__pixelIsekai.game.debugSetDayHour(1,20.995));
 await p.waitForFunction(()=>window.__pixelIsekai.game.tide.active&&window.__pixelIsekai.game.tide.strongholdId==='pond',null,{timeout:8000});
 const tideStart=await snap('tide-start');const kills=[];
 for(let i=0;i<9&&(await state()).tide.active;i++){
  kills.push(await combatNear('tide'));await snap('tide-kill-'+i);
 }
 const reward=await snap('reward');assert.equal(reward.tide.active,false);assert.equal(reward.side,branch==='light'?'lit':'engraved');assert.equal(reward.boots,branch==='light');assert.equal(reward.amulet,branch==='stone');assert.equal(reward.tidesDefended,tideStart.tidesDefended+1);assert.equal(reward.stage,initial.stage);
 if(branch==='light')assert.equal(reward.items.potion,tideStart.items.potion+3);else assert.ok(reward.items.ink>=tideStart.items.ink+8);
 await smithy();await act();const terminal=await dialogue();assert.match(terminal.join(''),branch==='light'?/想不起她的名字.*多出来的那碗汤/:/小芦。今天一睁眼.*写回账簿/);await snap('terminal-dialogue');await finish('forge');await closeForge();
 await p.locator('.tbtn.pause').tap();await mode('pause');await tap(240,186);await p.waitForFunction(()=>window.__pixelIsekai.game.pauseConfirm!==null);await tap(240,166);await mode('title');
 const save=()=>p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0));const saved=await save();
 await p.reload();await ready();assert.equal(await save(),saved);await p.keyboard.press('Enter');await mode('play');const resumed=await snap('resumed');assert.equal(resumed.side,reward.side);assert.equal(resumed.boots,reward.boots);assert.equal(resumed.amulet,reward.amulet);assert.equal(resumed.stage,initial.stage);assert.equal(resumed.items.potion,reward.items.potion);
 // Re-read the terminal story once more after actual title Continue.
 await walk(168,172);await act();assert.deepEqual(await dialogue(),terminal);await finish('forge');await closeForge();const again=await snap('terminal-revisit');
 assert.equal(again.side,resumed.side);assert.equal(again.boots,resumed.boots);assert.equal(again.amulet,resumed.amulet);for(const r of ['gel','herb','ear','potion'])assert.equal(again.items[r],resumed.items[r]);assert.equal(again.tidesDefended,resumed.tidesDefended);assert.ok(again.items.ink-resumed.items.ink<8,'duplicate branch ink settlement');
 assert.deepEqual(errors,[]);rows.push({width,height,branch,offer,clue,mid,terminal,initial,accepted,slime,supplyKills,pickups,before,quote,crafted,refused,tideStart,kills,reward,resumed,again,trace,moves,controlled});await p.close();
}console.log('DOT_FERRY_OPTIONAL_STORY_ACTUAL_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'real old stage9 side idle save; controlled legal segment approaches and clock; actual UI and original monster combat; interrupted reload is not explicit decline',rows,errors},null,2));await browser.close();await server.close();}
