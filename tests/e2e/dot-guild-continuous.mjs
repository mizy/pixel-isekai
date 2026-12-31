import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
const errors=[],trace=[];
p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return {area:g.activeSceneId(),mode:g.mode,x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,mp:b.mp,stage:g.quest.stage,kills:g.quest.kills,totalKills:g.quest.totalKills,coin:g.items.coin,ink:g.items.ink,potion:g.items.potion,prompt:g.currentPrompt(),guide:g.questTargetPos()?.label??null};});
const record=(label,state,extra={})=>{trace.push({label,state,...extra});console.log(label,JSON.stringify(state));fs.writeFileSync(join(out,'progress.json'),JSON.stringify({trace,errors},null,2));};
const snap=async label=>{const s=await read();record(label,s);await p.screenshot({path:join(out,label+'.png'),timeout:120000});return s;};
async function tap(id){const b=await p.locator('[data-act="'+id+'"]').boundingBox();assert.ok(b,id);await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);await p.waitForTimeout(180);}
async function dialogue(){await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');return p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));}
async function finish(){
 for(let i=0;i<30&&(await read()).mode==='dialogue';i++){const b=await p.locator('#game-canvas-webgpu').boundingBox();await tapPanel(p,b,240,213);await p.waitForTimeout(180);}
 await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');
}
const cdp=await p.context().newCDPSession(p);
async function walk(x,y,stop=3.5){
 const plan=await p.evaluate(([x,y])=>{
  const g=window.__pixelIsekai.game,b=g.player,q=g.areas.inn()?.data??g.world,step=g.areas.inn()?2:8,N=8192,id=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step];
  const blocked=(x,y,r=7)=>q.circleBlocked(x,y,r)||(!g.areas.inn()&&g.pages.blocked(x,y,r));const a=id(b.x,b.y),z=id(x,y),queue=[a],prev=new Map([[a,-1]]);
  for(let i=0;i<queue.length&&i<160000&&!prev.has(z);i++)for(const j of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N])if(!prev.has(j)&&!blocked(...xy(j),7)){queue.push(j);prev.set(j,queue[i]);}
  if(!prev.has(z))throw Error('no original route '+x+','+y);
  const list=[];for(let j=z;j!==-1;j=prev.get(j))list.push(xy(j));list.reverse();list[0]=[b.x,b.y];list[list.length-1]=[x,y];
  const direct=(u,v)=>{const n=Math.ceil(Math.hypot(v[0]-u[0],v[1]-u[1])/3);for(let k=0;k<=n;k++)if(blocked(u[0]+(v[0]-u[0])*k/Math.max(1,n),u[1]+(v[1]-u[1])*k/Math.max(1,n),7))return false;return true;};
  const corners=[];for(let i=0;i<list.length-1;){let j=i+1;for(let k=i+2;k<list.length&&k<=i+28;k++){if(!direct(list[i],list[k]))break;j=k;}corners.push(list[j]);i=j;}
  return {corners,steps:list.length-1};
 },[x,y]);
 const stick=await p.locator('#joystick').boundingBox();assert.ok(stick);
 const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
 await send('touchStart');
 try{for(const [a,b] of plan.corners){let arrived=false;for(let i=0;i<1000;i++){const s=await read();assert.equal(s.mode,'play');const dx=a-s.x,dy=b-s.y,d=Math.hypot(dx,dy);if(d<(a===x&&b===y?stop:3.2)){arrived=true;break;}const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(16);}if(!arrived){const stuck=await read(),detail=await p.evaluate(([a,b])=>{const g=window.__pixelIsekai.game;return{actual:{x:g.player.x,y:g.player.y},target:{x:a,y:b},staticBlocked:g.world.circleBlocked(a,b,7),pageBlocked:g.pages.blocked(a,b,7)}},[a,b]);record('route-stuck',stuck,{detail,plan});throw Error('stuck on original route '+JSON.stringify(detail));}}}
 finally{await send('touchEnd');await p.waitForTimeout(220);}
 record('walk '+x+','+y,await read(),{steps:plan.steps,corners:plan.corners.length});
}
const near=([tx,tz])=>p.evaluate(([tx,tz])=>{const game=window.__pixelIsekai.game,w=game.world;for(const [dx,dz] of [[0,0],[0,1],[1,0],[-1,0],[0,-1],[0,2],[2,0],[-2,0],[0,-2]]){const x=(tx+dx)*16+8,y=(tz+dz)*16+8;if(!w.circleBlocked(x,y,7)&&!game.pages.blocked(x,y,7))return [x,y];}throw Error('no legal waypoint');},[tx,tz]);
try{
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
 await p.evaluate(()=>{window.doorEvents=[];for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{const el=e.target.closest?.('.tbtn');if(el)window.doorEvents.push({type,action:el.dataset.act,t:performance.now()});},true);});
 const setup=await p.evaluate(()=>{const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:2};s.flags={...s.flags,swordBought:true,outfitBought:true,fireLearned:true};s.equipment={...s.equipment,sword:true,weapon:'apprentice_sword',outfit:'adventurer'};s.ownedWeapons=['apprentice_sword'];s.player={...s.player,level:5,hp:130,mp:60};s.items={...s.items,potion:8};s.day=1;s.hours=9;s.region={id:'morningstar-guild',x:198,y:180};return {imported:g.debugImportSave(JSON.stringify(s),0),loaded:g.debugLoadSlot(0)};});
 assert.ok(setup.imported&&setup.loaded);const initial=await snap('guild-initial');assert.equal(initial.area,'morningstar-guild');assert.equal(initial.stage,2);
 await tap('interact');const accept=await dialogue();assert.match(accept.join(''),/东市.*农田.*史莱姆/);await finish();const accepted=await snap('quest-accepted');assert.equal(accepted.stage,3);assert.equal(accepted.potion,initial.potion+1);
 await walk(184,202);await walk(184,232,1.5);
 const doorProbe=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,inn=g.areas.inn(),el=document.querySelector('[data-act="interact"]'),r=el?.getBoundingClientRect(),top=r?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2):null;return{target:inn?.data.target(g.player),returnPos:inn?.returnPos,slot:g.activeSlot,saveFailed:g.saveFailed,toast:g.toasts.map(t=>t.text),top:top?.closest('.tbtn')?.dataset.act,events:window.doorEvents.slice(-20)};});
 await p.waitForFunction(()=>window.__pixelIsekai.game.currentPrompt()==='返回晨星镇');
 record('door-before',await read(),{probe:await doorProbe()});
 await p.waitForTimeout(200);
 await tap('interact');await p.waitForTimeout(800);
 record('door-first-touch',await read(),{probe:await doorProbe()});
 if((await read()).area!=='world'){
 const b=await p.locator('[data-act="interact"]').boundingBox(),pts=[{x:b.x+b.width/2,y:b.y+b.height/2}];
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pts});await p.waitForTimeout(120);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(800);
 record('door-same-cdp-touch',await read(),{probe:await doorProbe()});
 }
 if((await read()).area!=='world'){await snap('door-still-inside');throw Error('actual interaction remains inside following both real touch methods');}
 const exit=await snap('guild-exit');fs.writeFileSync(join(out,'actual-guild-exit.json'),await p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0)));
 for(const tile of [[160,163],[174,166],[185,155],[195,150],[200,160]])await walk(...await near(tile),5);
 for(let k=0;k<45&&(await read()).stage===3;k++){
  const s=await read();if(s.hp<45&&s.potion>0){await tap('potion');await p.waitForTimeout(250);}
  const target=await p.evaluate(()=>{const g=window.__pixelIsekai.game,p=g.player;const m=g.activeMonsters().filter(m=>!m.dead&&!m.elite&&m.kind==='slime').sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];if(!m)return null;const d=Math.hypot(m.x-p.x,m.y-p.y);if(d<23)return {x:m.x,y:m.y,d,near:true};const candidates=[];for(let i=0;i<12;i++){const a=i*Math.PI/6,x=Math.round((m.x+Math.cos(a)*16)/8)*8,y=Math.round((m.y+Math.sin(a)*16)/8)*8;if(!g.world.circleBlocked(x,y,7)&&!g.pages.blocked(x,y,7))candidates.push({x,y});}candidates.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));return {...candidates[0],d};});
  if(!target||target.d>200){const g=await p.evaluate(()=>{const game=window.__pixelIsekai.game,t=game.questTargetPos();if(!t)return null;const q=game.world;for(const [dx,dy] of [[0,16],[16,0],[-16,0],[0,-16],[0,24]]){const x=Math.round((t.x+dx)/8)*8,y=Math.round((t.y+dy)/8)*8;if(!q.circleBlocked(x,y,7)&&!game.pages.blocked(x,y,7))return{x,y};}return null;});assert.ok(g,'no next actual guide');await walk(g.x,g.y,8);continue;}
  if(!target.near){await walk(target.x,target.y,7);continue;}
  // Attack through the existing touch button, no injected damage or monster.
  await tap('attack');await p.waitForTimeout(330);
  const after=await read();if(after.kills!==s.kills)await snap('kill-'+after.kills);
 }
 const reward=await snap('farm-reward');fs.writeFileSync(join(out,'actual-farm-reward.json'),await p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0)));assert.equal(reward.stage,4);assert.equal(reward.kills,3);assert.ok(reward.coin>=accepted.coin+20);assert.ok(reward.ink>=accepted.ink+10);
 for(const tile of [[200,160],[195,150],[185,155],[174,166],[160,163]])await walk(...await near(tile),5);
 // World gate coordinates from the actual original object.
 const door=await p.evaluate(()=>{const g=window.__pixelIsekai.game,d=g.world.objectInteractables.find(o=>o.id==='guild_door');for(const [dx,dy] of [[0,8],[0,12],[-8,8],[8,8],[0,0]]){const x=Math.round((d.x+dx)/8)*8,y=Math.round((d.y+dy)/8)*8;if(!g.world.circleBlocked(x,y,7)&&!g.pages.blocked(x,y,7))return{x,y};}return null;});assert.ok(door);await walk(door.x,door.y,3.5);
 await tap('interact');await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='morningstar-guild');await walk(198,180,4);
 await tap('interact');const report=await dialogue();assert.match(report.join(''),/第三只.*尾款.*20 金币.*10 墨.*不会再发一次/);await finish();const returned=await snap('guild-returned');assert.equal(returned.coin,reward.coin);assert.equal(returned.ink,reward.ink);

 // Genuine pause, title, reload, and touch Continue, using the exact save.
 const panelTap=async(x,y)=>{await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),x,y);await p.waitForTimeout(200);};
 await p.locator('.tbtn.pause').tap();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='pause');await panelTap(240,186);await p.waitForFunction(()=>window.__pixelIsekai.game.pauseConfirm!==null);await panelTap(240,166);await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='title');const saved=JSON.parse(await p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0)));fs.writeFileSync(join(out,'actual-post-farm-save.json'),JSON.stringify(saved));assert.equal(saved.quest.stage,4);assert.equal(saved.items.coin,returned.coin);assert.equal(saved.items.ink,returned.ink);
 await p.reload();await p.waitForSelector('body[data-ready="1"]',{timeout:90000});const readback=JSON.parse(await p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0)));const semantic=s=>Object.fromEntries(Object.entries(s).filter(([k])=>!['savedAt','playTime'].includes(k)));assert.deepEqual(semantic(readback),semantic(saved));await snap('title-continue');await panelTap(240,112);await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');const resumed=await snap('continue');assert.equal(resumed.stage,4);assert.equal(resumed.kills,3);assert.equal(resumed.coin,returned.coin);assert.equal(resumed.ink,returned.ink);assert.equal(resumed.area,'morningstar-guild');assert.deepEqual(errors,[]);
 console.log('DOT_GUILD_FARM_CONTINUOUS_PASS');
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'controlled stage2 starter equipment at legal original guild desk; after setup single continuous actual touch acceptance, guild exit, page-lock-aware walking, three actual slimes, original reward, actual return to Mira, actual pause/title/reload/touch continue; no injected reward or damage, no new equipment purchase claim.',trace,errors},null,2));await browser.close();await server.close();}
