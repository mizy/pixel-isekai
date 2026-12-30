// Actual production old-save A/B review. The zero-ink, unchosen prior save
// is already at the ferryman. Art alone changes; use real touch paths and
// the original two mutually exclusive outcome interactions.
import fs from 'node:fs';import {resolve,join} from 'node:path';import {createHash} from 'node:crypto';
import {chromium} from 'playwright-core';import {preview} from 'vite';import {tapPanel} from '../../scripts/verify/panelPoint.mjs';import assert from 'node:assert/strict';
const before=resolve(process.argv[2]),out=resolve(process.argv[3]),fixture=resolve(process.argv[4]);fs.mkdirSync(out,{recursive:true});
const rows=[],errors=[],browser=await chromium.launch({channel:'chrome'});
// The world clock resumes during a genuine town detour. Reconcile only
// independently scheduled holding income whose actual deadline advanced;
// no general allowance for unexplained quest rewards or spending.
function assertWorldIncome(a,b){
 assert.ok(b.abs>=a.abs-1e-6&&b.abs-a.abs<2,'unexpected elapsed world hours');
 const due=[];
 let ink=0,coin=0;
 for(const [id,old] of Object.entries(a.holds)){
  const now=b.holds[id];assert.ok(now);
  assert.equal(now.captured,old.captured);assert.equal(now.anchorLevel,old.anchorLevel);
  if(now.nextYieldAbs===old.nextYieldAbs)continue;
  assert.ok(old.captured&&old.nextYieldAbs>0&&old.nextYieldAbs<=b.abs+1e-6,'unexplained holding deadline '+id);
  assert.ok(now.nextYieldAbs>old.nextYieldAbs&&now.nextYieldAbs>=a.abs+2-1e-6&&now.nextYieldAbs<=b.abs+2+1e-6,'invalid next yield '+id);
  assert.ok([1,2].includes(old.anchorLevel));
  const received=old.anchorLevel===2?{ink:4,coin:3}:{ink:2,coin:2};ink+=received.ink;coin+=received.coin;
  due.push({id,level:old.anchorLevel,before:old.nextYieldAbs,after:now.nextYieldAbs,...received});
 }
 assert.deepEqual(b.items,{...a.items,ink:a.items.ink+ink,coin:a.items.coin+coin});
 return {from:a.abs,to:b.abs,due,delta:{ink,coin}};
}

try{for(const [tag,root] of [['before',before],['after',process.cwd()]]){
 if(process.env.DOT_TAG&&process.env.DOT_TAG!==tag)continue;
 const server=await preview({root,configFile:false,preview:{host:'127.0.0.1',port:0}});
 try{for(const [width,height] of [[568,320],[844,390]])for(const choice of ['lamp','memory']){
  if(process.env.DOT_CASE&&process.env.DOT_CASE!==width+'-'+choice)continue;
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  const fault=process.env.DOT_FAULT==='lamp-lit'&&tag==='after'&&choice==='lamp';let faulted=0;if(fault)await p.route('**/valley-ferry-volume/lamp-lit.webp',async r=>{faulted++;await r.fulfill({status:200,contentType:'image/webp',body:Buffer.from('invalid optional image')});});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const shots=[],moves=[],worldIncome=[],tap=async(x,y)=>{await tapPanel(p,await p.locator('#game-canvas-webgpu').boundingBox(),x,y);await p.waitForTimeout(200);},mode=m=>p.waitForFunction(m=>window.__pixelIsekai.game.mode===m,m,{timeout:10000});
  const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.player;return{x:b.x,y:b.y,hp:b.hp,maxHp:b.maxHp,mp:b.mp,maxMp:b.maxMp,stage:g.quest.stage,area:g.activeSceneId(),mode:g.mode,choice:g.quest.valleyChoice??null,prompt:g.valleyStoryPrompt(),items:{...g.items},clock:[g.day,g.hours],abs:g.absTime(),holds:Object.fromEntries(Object.entries(g.strongholds).map(([id,h])=>[id,{captured:h.captured,anchorLevel:h.anchorLevel,nextYieldAbs:h.nextYieldAbs}])),bridge:g.valley?.data.query.bridgeRestored,returnPos:g.valley?.returnPos};});
  async function snap(label){await p.waitForTimeout(200);const s=await read(),file=tag+'-'+width+'-'+choice+'-'+label+'.png';await p.screenshot({path:join(out,file)});shots.push({label,file,...s});return s;}
  async function dialog(){await mode('dialogue');for(let i=0;i<15&&(await read()).mode==='dialogue';i++)await tap(240,213);await mode('play');}
  async function interact(){await p.locator('[data-act="interact"]').tap();}
  async function walk(tx,tz){
   const route=await p.evaluate(([tx,tz])=>{const g=window.__pixelIsekai.game,b=g.player,q=g.valley.data.query,N=256,step=8,idx=(x,y)=>Math.round(y/step)*N+Math.round(x/step),xy=i=>[(i%N)*step,Math.floor(i/N)*step],start=idx(b.x,b.y),end=idx(tx*16+8,tz*16+8),queue=[start],prev=new Map([[start,-1]]);
    for(let i=0;i<queue.length&&!prev.has(end);i++)for(const k of [queue[i]+1,queue[i]-1,queue[i]+N,queue[i]-N]){const [x,y]=xy(k);if(!prev.has(k)&&x>=8&&y>=8&&x<q.width&&y<q.height&&!q.circleBlocked(x,y,6)){prev.set(k,queue[i]);queue.push(k);}}
    if(!prev.has(end))throw Error('original route blocked '+tx+','+tz);const ids=[];for(let k=end;k!==start;k=prev.get(k))ids.push(k);ids.push(start);ids.reverse();const corners=[];for(let i=1;i<ids.length-1;i++)if(ids[i]-ids[i-1]!==ids[i+1]-ids[i])corners.push(xy(ids[i]));corners.push(xy(end));return {corners,steps:ids.length-1};
   },[tx,tz]);
   const stick=await p.locator('#joystick').boundingBox(),cdp=await p.context().newCDPSession(p);assert.ok(stick);const send=(type,dx=0,dy=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:stick.x+stick.width*(1+dx)/2,y:stick.y+stick.height*(1+dy)/2}]});
   await send('touchStart');try{for(const [x,y] of route.corners){let ok=false;for(let i=0;i<900;i++){const s=await read();assert.equal(s.area,'faded-valley');if(s.mode==='dialogue'){await send('touchEnd');await dialog();await send('touchStart');continue;}assert.equal(s.mode,'play');const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);if(d<2.8){ok=true;break;}const k=(d>12?.98:.5)/d;await send('touchMove',dx*k,dy*k);await p.waitForTimeout(15);}assert.ok(ok,'stuck at '+x+','+y);}}
   finally{await send('touchEnd');await cdp.detach();await p.waitForTimeout(120);}moves.push({tx,tz,steps:route.steps,end:await read()});
  }
  await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]');await p.waitForTimeout(650);await tap(240,169);await mode('slots');
  const [picker]=await Promise.all([p.waitForEvent('filechooser'),tap(240,194)]);await picker.setFiles({name:'original-zero-ink-ferry.json',mimeType:'application/json',buffer:fs.readFileSync(fixture)});
  await p.waitForFunction(()=>window.__pixelIsekai.game.slotMsg.startsWith('导入成功'));await tap(348,74);await mode('play');await p.waitForTimeout(550);
  const initial=await read();assert.equal(initial.area,'faded-valley');assert.equal(initial.choice,null);assert.equal(initial.items.ink,0);
  const assets=await p.evaluate(()=>{const a=window.__pixelIsekai.game.assets.env?.props??{};return Object.entries(a).filter(([id])=>id.startsWith('valley-ferry-volume-')).map(([id,entry])=>({id,w:entry[0].img.naturalWidth,h:entry[0].img.naturalHeight,ox:entry[0].ox,oy:entry[0].oy}));});
  assert.equal(assets.length,tag==='after'?(fault?4:5):0);if(fault){assert.ok(faulted>0);assert.ok(!assets.some(a=>a.id==='valley-ferry-volume-lamp-lit'));}
  await walk(78,33);await p.waitForTimeout(3500);await snap('neutral');
  await interact();await mode('valley_choice');const choiceBefore=await snap('choice');assert.equal(choiceBefore.choice,null);
  await tap(240,choice==='lamp'?115:178);await p.waitForFunction(choice=>window.__pixelIsekai.game.quest.valleyChoice===choice,choice);await dialog();await p.waitForTimeout(350);await snap('chosen');
  async function animate(which,tx,tz){
   await p.waitForTimeout(650);
   const r=await p.evaluate(({which,tx,tz,tag})=>{const s=window.__pixelIsekai.game.sceneSnapshot(),sx=innerWidth/s.viewport.width,sy=innerHeight/s.viewport.height,x=tx*16+8,y=tz*16+8;
     const [dx,dy,w,h]=which==='lamp'?[-6,-26,12,10]:tag==='before'?[8,-24,12,10]:[8,-14,12,10];
     return {camera:s.camera,clip:{x:Math.round((x+dx-s.camera.x)*sx),y:Math.round((y+dy-s.camera.y)*sy),width:Math.round(w*sx),height:Math.round(h*sy)}};
   },{which,tx,tz,tag});
   const c=r.clip;assert.ok(c.x>=0&&c.y>=0&&c.x+c.width<=width&&c.y+c.height<=height);
   const hashes=[];for(let i=0;i<8;i++){const cam=await p.evaluate(()=>window.__pixelIsekai.game.sceneSnapshot().camera);assert.ok(Math.hypot(cam.x-r.camera.x,cam.y-r.camera.y)<.01,'camera drift');const bytes=await p.screenshot({clip:c});hashes.push(createHash('sha256').update(bytes).digest('hex'));fs.writeFileSync(join(out,tag+'-'+width+'-'+choice+'-'+which+'-phase-'+i+'.png'),bytes);await p.waitForTimeout(230);}
   const distinct=new Set(hashes).size;
   console.log(tag,width,choice,which,'phase count',distinct);
   assert.ok(which===choice?distinct>=2:distinct===1,JSON.stringify({tag,width,choice,which,distinct}));
   return {which,distinct,clip:c,hashes};
  }
  // Stand on the next original dry tile: an idle hero on the lamp's base
  // can overlap the small glass crop, obscuring the actual texture phase.
  await walk(76,32);const lView=await snap('lamp');const lampMotion=await animate('lamp',76,31);await walk(76,31);const l=await snap('lamp-interaction');
  if(choice==='lamp'){assert.match(l.prompt??'',/灯下休息/);await p.evaluate(()=>window.__pixelIsekai.game.debugSetPlayerHp(15,5));await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.player.hp===window.__pixelIsekai.game.player.maxHp);const healed=await snap('lamp-restored');assert.equal(healed.mp,healed.maxMp);}else assert.equal(l.prompt,null);
  await walk(80,32);const mView=await snap('memory');const memoryMotion=await animate('memory',80,31);await walk(80,31);const m=await snap('memory-interaction');
  if(choice==='memory'){assert.match(m.prompt??'',/观看渡口记忆/);await interact();await mode('dialogue');const line=await p.evaluate(()=>window.__pixelIsekai.game.dialogue.lines.map(v=>v.text).join(''));assert.match(line,/两面蓝旗/);await p.waitForFunction(()=>{const d=window.__pixelIsekai.game.dialogue;return d&&d.charT>=d.lines[d.index].text.length/36;});await snap('memory-read');await dialog();}else assert.equal(m.prompt,null);
  await walk(78,33);const revisited=await snap('revisit');assert.deepEqual(revisited.items,initial.items);assert.deepEqual(revisited.clock,initial.clock);await interact();await dialog();
  const end=await read();assert.equal(end.choice,choice);assert.deepEqual(end.items,initial.items);assert.equal(end.stage,initial.stage);
  // Both original cross-river corridors remain the same geometry. Real free
  // bridge repair and the complete south crossing, zero ink preserved.
  const bridgeState=await p.evaluate(()=>{const q=window.__pixelIsekai.game.valley.data.query;return {north:Array.from({length:10},(_,i)=>q.circleBlocked((42+i)*16+8,49*16+8,6)),south:Array.from({length:12},(_,i)=>q.circleBlocked((42+i)*16+8,79*16+8,6))};});
  assert.ok(bridgeState.north.some(Boolean));assert.ok(bridgeState.south.every(v=>!v));
  if(tag==='after'){
   const warp=async(tx,tz)=>p.evaluate(([tx,tz])=>{const g=window.__pixelIsekai.game;const x=tx*16+8,y=tz*16+8;if(g.valley.data.query.circleBlocked(x,y,6))throw Error('not a legal actual starting point');g.motion.relocate({x,y});g.camToPlayer(true);g.fadeIn=0;},[tx,tz]);
   if(choice==='lamp'){await warp(53,49);await snap('north-draft');await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.valley.data.query.bridgeRestored);await walk(42,49);await snap('north-crossed');}
   else {await warp(53,79);await walk(42,79);await snap('south-crossed');}
   assert.deepEqual((await read()).items,initial.items);
   await warp(13,63);await walk(12,63);await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');const returned=await snap('world-return');assert.equal(returned.choice,choice);assert.deepEqual([returned.x,returned.y],[initial.returnPos.x,initial.returnPos.y]);assert.deepEqual(returned.items,initial.items);
   if(process.env.DOT_REENTER==='1'){
    const gate=await p.evaluate(()=>{const g=window.__pixelIsekai.game;return {x:g.world.portal.x,y:g.world.portal.y,player:[g.player.x,g.player.y],prompt:g.currentPrompt()};});
    // Original return position should still be within this original portal.
    assert.ok(Math.hypot(gate.player[0]-gate.x,gate.player[1]-gate.y)<36,JSON.stringify(gate));
    await interact();await mode('valley_gate');await tap(137,185);
    await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='faded-valley');const reentered=await snap('reentered');
    assert.equal(reentered.choice,choice);worldIncome.push(assertWorldIncome(returned,reentered));console.log('reentry holding income',width,choice,JSON.stringify(worldIncome.at(-1)));
    await warp(78,33);await interact();await dialog();const repeated=await snap('reentry-revisit');assert.equal(repeated.choice,choice);assert.deepEqual(repeated.items,reentered.items);
    await warp(13,63);await walk(12,63);await interact();await p.waitForFunction(()=>window.__pixelIsekai.game.activeSceneId()==='world');const second=await snap('second-return');worldIncome.push(assertWorldIncome(repeated,second));assert.equal(second.choice,choice);
   }
  }
  assert.deepEqual(errors,[]);rows.push({tag,width,height,choice,assets,faulted,initial,choiceBefore,lView,mView,l,m,revisited,end,bridgeState,shots,moves,worldIncome,lampMotion,memoryMotion});await p.close();
  console.log('PASS',tag,width,choice);
 }}finally{await server.close();}
}console.log('DOT_VALLEY_FERRY_VOLUME_ACTUAL_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'actual imported old zero-ink ferry save, original touch choice and outcome interactions, real new bridge/south crossing and world return, controlled route segment arrivals; fixed valley lighting excluded from day/night claims',rows,errors},null,2));await browser.close();}
