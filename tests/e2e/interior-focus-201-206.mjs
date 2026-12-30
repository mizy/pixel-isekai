// Actual original game inputs on both horizontal touch layouts. Controlled
// exterior starts for each room; all indoor travel and service selection are
// real joystick and interact actions. Baseline uses the previous production build.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[2]??root+'/.verify/interior-focus';
const expected=process.env.FOCUS_EXPECT==='1',extended=process.env.FOCUS_EXTENDED==='1',visibility=process.env.FOCUS_VISIBILITY==='1',backup=process.env.FOCUS_BACKUP==='1',low=process.env.FOCUS_LOW==='1',backupExpect=process.env.FOCUS_BACKUP_EXPECT==='1';fs.mkdirSync(out,{recursive:true});
const server=await preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome',headless:true});
const guildRugIds=['guild_rug_compass_v1','guild_rug_map_v1','guild_rug_waiting_v1'];
const rugProof=process.env.DOT_GUILD_RUGS==='1',brokenRug=process.env.DOT_GUILD_RUG_BROKEN;
if(brokenRug)assert.ok(rugProof&&guildRugIds.includes(brokenRug),'isolated optional rug fault only');
const results=[],errors=[];
try{for(const [width,height] of [[844,390],[568,320]]){
 // Keep ordinary routes on the real service-worker path. Fault injection is
 // a distinct cold-network case; the warm SW can serve a healthy cached image
 // and bypass page.route after reload, which is not a decode failure.
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,...(brokenRug?{serviceWorkers:'block'}:{})});
 let brokenRugRequests=0,firstFaultRequests=0;if(brokenRug)await p.route('**/morningstar-guild/'+brokenRug+'.webp',async route=>{brokenRugRequests++;await route.fulfill({contentType:'image/webp',body:Buffer.from('invalid optional guild rug')});});
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 await p.addInitScript(()=>{
  window.focusTrace=[];window.fadeTrace=[];window.labelTrace=[];window.fxTextureTrace=[];window.guildRugTrace=[];
  const c=CanvasRenderingContext2D.prototype,rect=c.fillRect,draw=c.drawImage,text=c.fillText;
  c.fillText=function(t,x,y,...args){if(/^(罗莎 · 热汤|米拉 · 接待|格伦 · 铁匠|露娜 · 魔法教学|▼ 回镇)$/.test(t))window.labelTrace.push({t,x,y,w:this.measureText(t).width});return text.call(this,t,x,y,...args);};
  c.fillRect=function(x,y,w,h){if(this.fillStyle==='#ffe2a0'||this.fillStyle==='#f5dbad'||this.fillStyle==='#f4e6cf')window.focusTrace.push({type:'edge',color:this.fillStyle,x,y,w,h});return rect.call(this,x,y,w,h);};
  c.drawImage=function(...args){if(args.length===5&&this.globalCompositeOperation==='source-over'&&(Math.abs(this.globalAlpha-.42)<.001||Math.abs(this.globalAlpha-.30)<.001)){const g=window.__pixelIsekai?.game,arts=g?.assets?.roomArt?.[g.activeSceneId()];const id=arts&&Object.entries(arts).find(([,v])=>v.img===args[0])?.[0];if(id)window.fadeTrace.push(id+'.png');}const g=window.__pixelIsekai?.game,art=g?.assets?.roomArt?.[g.activeSceneId()];if(art){const id=Object.entries(art).find(([,v])=>v.img===args[0])?.[0];if(id?.startsWith('guild_rug_')){window.guildRugTrace.push({id,dest:args.slice(-4)});if(window.guildRugTrace.length>400)window.guildRugTrace.shift();}if((id==='tavern_steam_texture'||(args.length===9&&['smithy_v2_hearth','tower_v2_crystal','guild_v2_notice_board','guild_compass_banner','tower_v2_open_tome','wall_lantern','smithy_water_barrel'].includes(id??'')))){window.fxTextureTrace.push({id,source:args.slice(1,5),dest:args.slice(-4)});if(window.fxTextureTrace.length>5000)window.fxTextureTrace.shift();}}const shadow=this.shadowColor;if(shadow==='#fce1a0'||shadow==='rgba(252, 225, 160, 1)'||shadow==='rgb(252, 225, 160)')window.focusTrace.push({type:'person'});return draw.apply(this,args);};
 });
 await p.goto(server.resolvedUrls.local[0]+(low?'?quality=low':''));await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 await p.evaluate(night=>{const g=window.__pixelIsekai.game;g.debugNewGame(0,true);if(night)g.debugSetDayHour(1,23);},process.env.FOCUS_NIGHT==='1');if(low)assert.equal(await p.evaluate(()=>window.__pixelIsekai.game.lowDetail),true);
 const box=await p.locator('#game-canvas-webgpu').boundingBox(),shots=[],routes=[],backupRoutes=[],darkSeen=new Set();
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,q=g.areas.inn()?.data,b=g.player;
  return {area:g.activeSceneId(),mode:g.mode,x:b.x,y:b.y,target:q?.target(b)??null,prompt:g.currentPrompt(),hp:b.hp,maxHp:b.maxHp,mp:b.mp,maxMp:b.maxMp,coins:g.items.coin,ink:g.items.ink,stage:g.quest.stage,sword:g.equipment.sword,fire:g.flags.fireLearned,inventory:JSON.stringify(g.items)};});
 const act=()=>p.locator('[data-act="interact"]').tap();
 async function dialogue(who,finish="play"){
  await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='dialogue');
  const lines=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>({speaker:l.speaker,text:l.text})));
  assert.match(lines[0].speaker,who);
  for(let i=0;i<16&&(await read()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(240);}
  await p.waitForFunction(mode=>window.__pixelIsekai.game.mode===mode,finish);return lines;
 }
 async function validateGuildRugs(label){
  if(!rugProof||!['guild-entry','guild-reentry','guild-reload-actual-focus'].includes(label))return null;
  const specs=[['guild_rug_compass_v1',165,163,67,67],['guild_rug_map_v1',263,149,100,70],['guild_rug_waiting_v1',37,161,99,55]];
  const state=await p.evaluate(ids=>{const all=window.__pixelIsekai.game.assets.roomArt,a=all['morningstar-guild'];return {required:Object.keys(a??{}).filter(id=>!ids.includes(id)),others:['moon-deer-tavern','morningstar-smithy','star-tower'].map(id=>!!all[id]),images:Object.fromEntries(ids.map(id=>{const v=a?.[id];return [id,v?{url:v.img.src,width:v.img.naturalWidth,height:v.img.naturalHeight}:null]})),trace:window.guildRugTrace};},guildRugIds);
  assert.equal(state.required.length,28);assert.ok(state.others.every(Boolean));
  assert.ok(['guild_reception_counter','floor_honey_wood','wall_north_panel'].every(id=>state.required.includes(id)));
  for(const [id,x,y,w,h] of specs){
   if(id===brokenRug){assert.equal(state.images[id],null);assert.ok(!state.trace.some(t=>t.id===id));continue;}
   const a=state.images[id];assert.ok(a,id);assert.ok(a.url.endsWith('/morningstar-guild/'+id+'.webp'));assert.deepEqual([a.width,a.height],[w*3,h*3]);
   assert.ok(state.trace.some(t=>t.id===id&&JSON.stringify(t.dest)===JSON.stringify([x,y,w,h])),id+' not actually painted at its prior rectangle');
  }
  if(brokenRug){
   assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),false,'isolated network corruption must reach the decoder');
   assert.ok(brokenRugRequests>0);
   if(label==='guild-entry')firstFaultRequests=brokenRugRequests;
   if(label==='guild-reload-actual-focus')assert.ok(brokenRugRequests>firstFaultRequests,'bad image must be re-requested on reload');
  }
  return {required:state.required,otherRooms:state.others,images:state.images,draws:[...new Map(state.trace.map(t=>[JSON.stringify(t),t])).values()],brokenRug,brokenRugRequests};
 }
 async function station(label,target){
  await p.evaluate(()=>{window.focusTrace=[];window.fxTextureTrace=[];});await p.waitForTimeout(260);
  const s=await read(),marks=await p.evaluate(()=>{const a=window.focusTrace;return [...new Map(a.map(v=>[JSON.stringify(v),v])).values()];});
  assert.equal(s.target,target,label+' '+JSON.stringify(s));
  if(expected){
   if(target===null)assert.deepEqual(marks,[],label+' stale marker');
   else if(target==='pip'||target==='geln'){assert.ok(marks.some(m=>m.type==='person'),label+' missing resident outline');assert.ok(!marks.some(m=>m.type==='edge'),label+' extra furniture highlight');}
   else {
    const hits=marks.filter(m=>m.type==='edge'&&m.color==='#ffe2a0');
    assert.ok(hits.length,label+' no material edge on actual target');
    assert.ok(!marks.some(m=>m.type==='person'),label+' double actor focus');
    const [lo,hi,y0,y1]={
     rosa:[195,225,147,162],mira:[216,230,116,132],board:[66,79,64,84],
     anvil:[62,80,133,144],luna:[146,164,106,121],
     exit:[s.area==='moon-deer-tavern'?110:s.area==='morningstar-guild'?175:150,s.area==='moon-deer-tavern'?132:s.area==='morningstar-guild'?196:172,220,246]
    }[target];
    assert.ok(hits.every(m=>m.x>=lo&&m.x<=hi&&m.y>=y0&&m.y<=y1),label+' wrong target '+JSON.stringify(hits));
   }
  }else assert.deepEqual(marks,[],label+' baseline unexpected new marker');
  const fx=await p.evaluate(()=>[...new Set(window.fxTextureTrace.map(t=>t.id))]);if(backupExpect&&low)assert.deepEqual(fx,[],label+' low detail still animates source texture');if(backupExpect&&!low&&label==='tavern-entry')assert.ok(fx.includes('tavern_steam_texture'));if(backupExpect&&!low&&label==='smithy-entry')assert.ok(fx.includes('smithy_v2_hearth'));if(backupExpect&&!low&&label==='tower-entry')assert.ok(fx.includes('tower_v2_crystal'));const file=width+'-'+label+'.png';await p.screenshot({path:out+'/'+file});const rugs=await validateGuildRugs(label);shots.push({label,file,...s,marks,fx,...(rugs?{rugs}:{})});return s;
 }
 async function occlusion(label,asset){
  await p.evaluate(()=>{window.fadeTrace=[];window.labelTrace=[];});await p.waitForTimeout(260);const current=await read();
  const traces=await p.evaluate(()=>({fade:[...new Set(window.fadeTrace)],labels:[...new Map(window.labelTrace.map(v=>[JSON.stringify(v),v])).values()]}));
  if(visibility&&asset)assert.ok(traces.fade.includes(asset),label+' missing partial fade '+JSON.stringify(traces));
  if(visibility&&!asset)assert.deepEqual(traces.fade,[],label+' unrelated furniture fade');
  if(visibility)for(const l of traces.labels){assert.ok(l.x+l.w/2<=current.x-11||l.x-l.w/2>=current.x+11||l.y+12<=current.y-33||l.y>=current.y-4,label+' label overlaps player '+JSON.stringify({l,current}));}
  assert.ok(traces.labels.length>=1);const file=width+'-'+label+'.png';await p.screenshot({path:out+'/'+file});shots.push({label,file,...current,...traces});
 }
 async function walk(x,y){
  const path=await p.evaluate(([x,y])=>{const g=window.__pixelIsekai.game,q=g.areas.inn()?.data,b=g.player,step=2,N=1024,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx(x,y),open=[start],prev=new Map([[start,null]]);
   for(let i=0;i<open.length&&!prev.has(end);i++)for(const v of [open[i]+1,open[i]-1,open[i]+N,open[i]-N])if(!prev.has(v)&&!q.circleBlocked(...xy(v),5)){prev.set(v,open[i]);open.push(v);}
   if(!prev.has(end))throw Error('No original indoor path '+x+','+y);
   const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];
   for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push([x,y]);return corners;
  },[x,y]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);
  assert.ok(stick,'touch stick');const send=(type,a=0,b=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+a)/2,y:stick.y+stick.height*(1+b)/2}]});
  await send('touchStart');try{for(const [x,y] of path){
   let reached=false;for(let i=0;i<850;i++){const s=await read();assert.equal(s.mode,'play');const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);if(d<2.8){reached=true;break;}const k=(d>11?.95:.48)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}
   if(!reached)throw Error('actual joystick stuck '+JSON.stringify({x,y,now:await read()}));
  }}finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(100);}
  routes.push({to:[x,y],end:await read(),corners:path.length});
 }
 async function enter(gate,id){
  const home=await p.evaluate(gate=>{const g=window.__pixelIsekai.game,o=g.world.objectInteractables.find(o=>o.id===gate);for(const [dx,dy] of [[0,14],[0,9],[8,8],[0,12]]){const x=o.x+dx,y=o.y+dy;if(g.world.circleBlocked(x,y,6))continue;g.debugWarp((x-8)/16,(y-8)/16);if(g.currentPrompt()?.includes('进入'))return {x,y};}throw Error('no original exterior door '+gate);},gate);
  await act();await p.waitForFunction(id=>window.__pixelIsekai.game.activeSceneId()===id,id);return home;
 }
 async function backupDoor(x,y){const room=(await read()).area;if(darkSeen.has(room))return;darkSeen.add(room);const dark={'moon-deer-tavern':[31,184],'morningstar-guild':[154,210],'morningstar-smithy':[89,192],'star-tower':[43,120]}[room];await walk(...dark);const foot=await read();await station('foot-near-dark-'+room,foot.target);
  const safe=await p.evaluate(([x,y])=>{const q=window.__pixelIsekai.game.areas.inn().data;for(const dx of [32,-32,36,-36,40,-40])for(const dy of [-12,-16,-20])if(!q.circleBlocked(x+dx,y+dy,5))return [x+dx,y+dy];throw Error('no safe original door-side position');},[x,y]);await walk(...safe);const before=await read(),stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p),direction=safe[0]>x?1:-1,samples=[];const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});await send('touchStart');try{await send('touchMove',direction*.55,.82);for(let i=0;i<14;i++){await p.waitForTimeout(40);const v=await read(),safe=await p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return !g.areas.inn().data.circleBlocked(b.x,b.y,5);});assert.ok(safe,'actual foot entered wall');samples.push({x:v.x,y:v.y,target:v.target,prompt:v.prompt});}}finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(160);}const end=await read();await station('diagonal-wall-'+room,end.target);backupRoutes.push({room,before:{x:before.x,y:before.y,target:before.target},end:{x:end.x,y:end.y,target:end.target},samples});
 }
 async function reloadInside(){const before=await read();await p.reload();await p.waitForSelector('body[data-ready="1"]',{timeout:30000});await p.waitForTimeout(850);await p.keyboard.press('Enter');await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');await p.waitForTimeout(350);const after=await read();assert.equal(after.area,before.area);assert.deepEqual([after.coins,after.ink,after.stage],[before.coins,before.ink,before.stage]);await station('guild-reload-actual-focus',after.target);backupRoutes.push({reload:{before,after}});}
 async function exit(x,y,label,home){
  if(backup)await backupDoor(x,y);
  if(extended){await walk(x-23,y-16);await station(label+'-off-door',null);}await walk(x,y);await station(label,'exit');await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');
  assert.deepEqual([(await read()).x,(await read()).y],[home.x,home.y]);
 }
 const t=await enter('tavern_door','moon-deer-tavern');await station('tavern-entry',null);
 await walk(211,180);const rosa=await station('rosa-selected','rosa');assert.match(rosa.prompt,/罗莎/);
 await p.evaluate(()=>window.__pixelIsekai.game.debugSetPlayerHp(15,5));await act();const rosaLines=await dialogue(/罗莎/);const soup=await read();assert.equal(soup.hp,soup.maxHp);assert.equal(soup.mp,soup.maxMp);assert.equal(soup.coins,rosa.coins);
 await walk(160,124);await station('bar-rear-empty',null);
 if(extended){await walk(140,130);await occlusion('counter-before',null);await walk(174,132);await occlusion('counter-overlap','bar_counter.png');await walk(140,150);await occlusion('counter-after',null);}
 await walk(92,182);assert.match((await station('pip-selected','pip')).prompt,/皮普|老皮/);await act();const pipLines=await dialogue(/皮普|老皮/);
 await walk(120,180);await station('tavern-clear',null);await exit(120,216,'tavern-exit',t);
 const m=await enter('guild_door','morningstar-guild');await station('guild-entry',null);
 await walk(198,180);const mira=await station('mira-selected','mira');assert.match(mira.prompt,/米拉/);await act();const miraLines=await dialogue(/米拉/);const reg=await read();assert.equal(reg.coins,20);assert.equal(reg.stage,1);
 await walk(120,180);await station('guild-clear',null);await walk(62,114);const board=await station('board-selected','board');assert.match(board.prompt,/委托告示板/);
 await act();const boardLines=await dialogue(/委托告示板/);const b=await read();assert.deepEqual([b.coins,b.ink,b.stage],[reg.coins,reg.ink,reg.stage]);
 await walk(140,180);await station('guild-board-left',null);await exit(184,232,'guild-exit',m);
 // Re-enter through the exact existing exterior door.
 await act();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='morningstar-guild');await station('guild-reentry',null);
 await walk(62,114);await station('board-reentry','board');await act();await dialogue(/委托告示板/);if(backup)await reloadInside();const repeat=await read();assert.deepEqual([repeat.coins,repeat.ink,repeat.stage],[reg.coins,reg.ink,reg.stage]);await exit(184,232,'guild-exit-again',m);
 if(extended){
 const s=await enter('smithy_door','morningstar-smithy');await station('smithy-entry',null);await walk(168,172);const geln=await station('geln-selected','geln');assert.match(geln.prompt,/格伦/);assert.equal(geln.sword,false);await act();await dialogue(/格伦/);const paid=await read();assert.equal(paid.coins,geln.coins-12);assert.equal(paid.sword,true);
 await act();await dialogue(/格伦/,'forge');const forgeGeln=await read();assert.equal(forgeGeln.inventory,paid.inventory);await p.keyboard.press('Escape');await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');assert.equal((await read()).inventory,paid.inventory);
 await walk(120,180);await station('smithy-clear',null);if(visibility){await walk(71,110);await station('hearth-rear-empty',null);await walk(35,155);await station('hearth-wall-empty',null);}await walk(71,166);const smith=await station('anvil-selected','anvil');assert.match(smith.prompt,/铁匠铺熔炉/);await act();await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='forge');await p.screenshot({path:out+'/'+width+'-forge-open.png'});assert.equal((await read()).inventory,paid.inventory);await p.keyboard.press('Escape');await p.waitForFunction(()=>window.__pixelIsekai.game.mode==='play');assert.equal((await read()).inventory,paid.inventory);await exit(160,232,'smithy-exit',s);
 const u=await enter('tower_door','star-tower');await station('tower-entry',null);await walk(196,178);const luna=await station('luna-selected','luna');assert.match(luna.prompt,/露娜/);assert.equal(luna.fire,false);await act();await dialogue(/露娜/);const learned=await read();assert.equal(learned.fire,true);assert.equal(learned.inventory,luna.inventory);await act();await dialogue(/露娜/);assert.equal((await read()).inventory,learned.inventory);assert.equal((await read()).fire,true);
 await walk(100,120);await occlusion('shelf-before',null);await walk(43,120);await occlusion('shelf-overlap','tower_v2_bookshelf.png');await walk(100,120);await occlusion('shelf-after',null);
 await walk(140,180);await station('tower-clear',null);await exit(160,232,'tower-exit',u);
 }else{
 const s=await enter('smithy_door','morningstar-smithy');await station('smithy-entry',null);await walk(168,172);await station('geln-selected','geln');await walk(120,180);await station('smithy-clear',null);await walk(71,166);await station('anvil-selected','anvil');await exit(160,232,'smithy-exit',s);
 const u=await enter('tower_door','star-tower');await station('tower-entry',null);await walk(196,178);await station('luna-selected','luna');await walk(140,180);await station('tower-clear',null);await exit(160,232,'tower-exit',u);
 }
 assert.deepEqual(errors,[]);results.push({width,height,shots,routes,backupRoutes,dialogs:{rosaLines,pipLines,miraLines,boardLines}});await p.close();
 }
 console.log('PASS real four-room focus, original Rosa/Pip/Mira/notice interactions, no stale target and original returns');
}finally{fs.writeFileSync(out+'/receipt.json',JSON.stringify({results,errors,expected,controlledExteriorStarts:true,actualInteriorJoystickAndInteraction:true,extended,visibility,backup,low,backupExpect},null,2)+'\n');await browser.close();await server.close();}
