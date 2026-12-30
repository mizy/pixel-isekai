// 286.3 content and interaction proof. Actual historical world save for
// Aila's clue. Finale cases use explicitly controlled copies of that save
// with pre-cleared studio marks; not a claim of real Boss completion.
import fs from 'node:fs';import {resolve,join} from 'node:path';import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const out=resolve(process.argv[2]),file=resolve(process.argv[3]),raw=fs.readFileSync(file),prior=JSON.parse(raw);
assert.equal(prior.quest.stage,10);assert.ok(prior.flags.epilogue);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}}),browser=await chromium.launch({channel:'chrome'}),rows=[],errors=[];
try{for(const [width,height,kind,ending,x] of [[568,320,'aila',null,0],[568,320,'home','studio_home',176],[844,390,'stay','studio_stay',304],[844,390,'locked','studio_beyond',240],[568,320,'beyond','studio_beyond',240]]){
 if(process.env.DOT_ENDING_CASE&&process.env.DOT_ENDING_CASE!==kind)continue;
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
 const trace=[],moves=[],tap=async(x,y)=>{await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),x,y);await p.waitForTimeout(220);},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:8000});
 const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return{area:g.activeSceneId(),room:g.valley?.studio?.room.key??null,mode:g.mode,x:b.x,y:b.y,stage:g.quest.stage,items:{...g.items},choice:g.quest.valleyChoice??null,prompt:g.valley?g.valleyStoryPrompt():g.currentPrompt(),endings:['studio_home','studio_stay','studio_beyond'].filter(id=>g.pages.has(id)),bridge:g.pages.has('valley_bridge'),guard:g.pages.has('valley_guard_defeated'),toasts:g.toasts.map(t=>t.text)};});
 const snap=async label=>{const s=await read();const f=kind+'-'+width+'-'+label+'.png';await p.screenshot({path:join(out,f)});trace.push({label,file:f,...s});console.log(kind,label,s.room,s.prompt,s.endings);return s;};
 const waitReady=async()=>{await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(700);};
 const act=async()=>{await p.locator('[data-act="interact"]').tap();await p.waitForTimeout(250);};
 const open=async()=>{await mode('dialogue');return p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(l=>l.text));};
 const reveal=()=>p.waitForFunction(()=>{const d=window.__pixelIsekai.game.dialogue;return d&&d.charT>=d.lines[d.index].text.length/36;},null,{timeout:8000});
 async function finish(){for(let i=0;i<18&&(await read()).mode==='dialogue';i++)await tap(240,213);await mode('play');}
 async function walk(x,y){
  const route=await p.evaluate(([x,y])=>{const g=window.__pixelIsekai.game,p=g.player,room=g.valley?.studio?.room,q=room??g.world,step=room?2:8,N=8192,idx=(a,b)=>Math.round(b/step)*N+Math.round(a/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(p.x,p.y),end=idx(x,y),queue=[start],prev=new Map([[start,-1]]);
   for(let i=0;i<queue.length&&i<80000&&!prev.has(end);i++)for(const k of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N]){const [a,b]=xy(k);if(!prev.has(k)&&!q.circleBlocked(a,b,6)){prev.set(k,queue[i]);queue.push(k);}}
   if(!prev.has(end))throw Error('no original route to '+x+','+y);const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const points=[];for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])points.push(xy(ids[i]));points.push([x,y]);return points;
  },[x,y]);
  const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);assert.ok(stick);const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
  await send('touchStart');try{for(const [a,b] of route){let ok=false;for(let i=0;i<900;i++){const s=await read();assert.equal(s.mode,'play');const dx=a-s.x,dy=b-s.y,d=Math.hypot(dx,dy);if(d<2.6){ok=true;break;}let k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(14);}assert.ok(ok,'stuck on real route '+a+','+b);}}finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(150);}moves.push({x,y,end:await read()});
 }
 await p.goto(server.resolvedUrls.local[0]);await waitReady();await tap(240,169);await mode('slots');
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);
 let buffer=raw;
 if(kind!=='aila'){
  const d=JSON.parse(raw);d.pages=[...new Set([...(d.pages??[]).filter(v=>!['studio_home','studio_stay','studio_beyond','valley_bridge','valley_guard_defeated'].includes(v)),'valley_knight_defeated','studio_puppet','studio_color','studio_self',...(kind==='beyond'?['valley_bridge','valley_guard_defeated']:[])])];
  d.region={id:'faded-valley',studio:'finale',x:240,y:145};assert.ok(d.quest.valleyChoice);buffer=Buffer.from(JSON.stringify(d));
 }
 await picker.setFiles({name:kind==='aila'?'real-original-world.json':'controlled-cleared-studio.json',mimeType:'application/json',buffer});await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(450);
 const initial=await read();assert.equal(initial.stage,10);
 if(kind==='aila'){
  assert.equal(initial.area,'world');
  const target=await p.evaluate(()=>{const g=window.__pixelIsekai.game,n=g.npcs.find(n=>n.id==='aila');if(!n)throw Error('original NPC unavailable');for(const [dx,dy] of [[0,18],[0,22],[-18,0],[18,0],[0,-18]]){const x=n.x+dx,y=n.y+dy;if(!g.world.circleBlocked(x,y,6)){g.motion.relocate({x,y});g.camToPlayer(true);g.fadeIn=0;return{n:[n.x,n.y],at:[x,y]};}}throw Error('no actual NPC approach');});
  assert.match((await read()).prompt??'',/艾拉/);await act();const lines=await open();assert.match(lines.join(''),/北桥的残线和北岸守卫/);
  for(let i=0;i<12;i++){await reveal();const d=await p.evaluate(()=>{const a=window.__pixelIsekai.game.dialogue;return a.lines[a.index].text;});if(d.includes('北桥'))break;await tap(240,213);}
  await snap('hidden-clue');await finish();assert.equal((await read()).stage,initial.stage);rows.push({kind,width,height,lines,target,initial,trace});await p.close();continue;
 }
 assert.equal(initial.room,'finale');assert.deepEqual(initial.endings,[]);
 await walk(x,104);
 if(kind==='locked'){
  const base=await snap('locked-before');assert.equal(base.bridge,false);assert.equal(base.guard,false);await act();await p.waitForFunction(()=>window.__pixelIsekai.game.toasts.some(t=>t.text.includes('补绘北桥并击败北岸守卫')));
  // Let the earlier room-entry notice expire so the actual queued lock hint is visible.
  await p.waitForFunction(()=>window.__pixelIsekai.game.toasts[0]?.text.includes('补绘北桥并击败北岸守卫'),null,{timeout:4000});await p.waitForTimeout(180);
  const blocked=await snap('locked-hint');assert.equal(blocked.mode,'play');assert.deepEqual(blocked.endings,[]);assert.deepEqual(blocked.items,initial.items);
  await walk(240,232);assert.match((await read()).prompt??'',/深厅/);await act();await p.waitForFunction(()=>window.__pixelIsekai.game.valley.studio.room.key==='deep');await snap('back-to-deep');
  rows.push({kind,width,height,initial,trace,moves});await p.close();continue;
 }
 if(kind==='beyond'){assert.ok(initial.bridge&&initial.guard);}
 await act();const lines=await open();assert.match(lines[0],/第零笔画的是你/);assert.match(lines[1],kind==='home'?/童年的画册.*窗台/:kind==='stay'?/名字写回纸上.*画册留在窗台/:/北桥的残线.*第零笔/);
 await reveal();await snap('xiaoman');await tap(240,213);await reveal();await snap('ending-preview-text');assert.deepEqual((await read()).endings,[]);await finish();assert.match((await read()).prompt??'',/确认落笔/);await act();await p.waitForFunction(mark=>window.__pixelIsekai.game.pages.has(mark),ending,{timeout:6000});
 const chosen=await snap('ending-confirmed');assert.deepEqual(chosen.endings,[ending]);assert.deepEqual(chosen.items,initial.items);assert.ok(chosen.toasts.some(t=>t.includes('南门返回自由探索')));
 await p.locator('.tbtn.pause').tap();await mode('pause');await tap(240,186);await p.waitForFunction(()=>window.__pixelIsekai.game.pauseConfirm!==null);await tap(240,166);await mode('title');
 const getSave=()=>p.evaluate(()=>window.__pixelIsekai.game.debugExportText(0));const save=await getSave();await p.reload();await waitReady();assert.equal(await getSave(),save);await p.keyboard.press('Enter');await mode('play');
 const resumed=await snap('saved-continue');assert.deepEqual(resumed.endings,[ending]);assert.match(resumed.prompt??'',/回看结局/);
 await act();const revisit=await open();assert.deepEqual(revisit.slice(0,2),lines.slice(0,2));await finish();assert.deepEqual((await read()).endings,[ending]);assert.deepEqual((await read()).items,initial.items);
 await walk(240,232);assert.match((await read()).prompt??'',/深厅/);await act();await p.waitForFunction(()=>window.__pixelIsekai.game.valley.studio.room.key==='deep');const returned=await snap('back-to-deep');assert.deepEqual(returned.endings,[ending]);assert.deepEqual(returned.items,initial.items);
 rows.push({kind,width,height,lines,revisit,initial,chosen,resumed,returned,trace,moves});await p.close();
}assert.deepEqual(errors,[]);assert.equal(rows.length,process.env.DOT_ENDING_CASE?1:5);console.log('DOT_TWO_CHAPTER_ENDING_STORY_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual prior original world Aila clue; controlled completed studio fixture, actual dialogue, hidden requirement rejection, actual confirmation, persistent choice and real south door; does not claim real Boss completion',rows,errors},null,2));await browser.close();await server.close();}
