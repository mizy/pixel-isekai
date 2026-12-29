// Paired before/after production review. The boss uses its original AI;
// controlled debug health is only for choosing the real phase fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import { observeCreaturePage, withCreaturePreview } from '../../scripts/verify/creature-preview.mjs';
import {preview} from 'vite';
import {tapPanel} from '../../scripts/verify/panelPoint.mjs';
const root=process.argv[2]??fileURLToPath(new URL('../../',import.meta.url)),out=process.argv[3];assert.ok(out);fs.mkdirSync(out,{recursive:true});
if(process.env.DOT_KING_TEXTURE)assert.ok(['native','broken','before','legacy'].includes(process.env.DOT_KING_TEXTURE));
const serve=()=>preview({root,configFile:root+'/vite.config.ts',preview:{host:'127.0.0.1',port:0,open:false}});
const shots=[],missing=[],errors=[];
await withCreaturePreview(async ({browser,server})=>{
 for(const [width,height] of [[568,320],[844,390]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  await observeCreaturePage(p,errors,process.env.DOT_KING_TEXTURE==='broken' && 'goblin_king');
 await p.goto(server.resolvedUrls.local[0]);await p.waitForSelector('body[data-ready="1"]',{timeout:30000});
 const kingSkin=await p.evaluate(()=>{const g=window.__pixelIsekai.game;const s=Object.getOwnPropertySymbols(g.assets.sprites).map(s=>g.assets.sprites[s]).find(o=>o?.goblin);return {skin:s?.goblin_king?.kind??null,ordinary:s?.goblin?.kind??null,source:s?.goblin_king?.image.src??null,clips:s?.goblin_king?.rig.clips.map(c=>c.id)??[]};});
 if(process.env.DOT_KING_TEXTURE){assert.equal(kingSkin.skin,process.env.DOT_KING_TEXTURE==='native'?'goblin_king':null);assert.equal(kingSkin.ordinary,'goblin');if(kingSkin.skin){assert.match(kingSkin.source,/goblin_king-/);for(const id of ['slam_windup','slam_attack','volley_windup','volley_attack','charge_windup','charge_attack','charge_stop','summon'])assert.ok(kingSkin.clips.includes(id),id);}}

  const state=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.dungeon?.boss;return {renderer:document.body.dataset.renderer,scene:g.activeSceneId(),mode:g.mode,player:[g.player.x,g.player.y],playerHp:g.player.hp,cam:g.sceneSnapshot().camera,boss:b?{x:b.x,y:b.y,hp:b.hp,phase:b.bossPhase,move:b.bossMove,cast:b.bossTelegraph,charge:b.bossChargeT}:null,adds:g.dungeon?.monsters.filter(m=>!m.dead&&m.role==='summon').length??0,projectiles:g.projectiles.filter(p=>p.owner==='enemy').length,coin:g.items.coin,ink:g.items.ink}});
  async function shot(label,scenario){const st=await state(),file=width+'-'+label+'.png';await p.screenshot({path:out+'/'+file});shots.push({width,height,label,file,scenario,state:st,kingSkin});return st;}
  async function reset(phase,near,attempt=0){
   const setup=await p.evaluate(([phase,near,attempt])=>{
    const g=window.__pixelIsekai.game;g.debugNewGame(attempt%3,true);g.debugPlay();g.debugGiveWeapon('apprentice_sword');g.debugGiveWeapon('iron_sword');g.debugEnterDungeon();g.fadeIn=0;g.debugSetDayHour(1,23);
    const b=g.dungeon.boss,d=g.dungeon.data;
    const x=near?b.x-46:b.x-10,y=near?b.y:b.y+(attempt%2? -112:112);
    if(d.circleBlocked(x,y,6))throw Error('controlled start is not original legal ground');
    g.debugWarp((x-8)/16,(y-8)/16);g.camera.move(Math.max(0,Math.min(d.width-480,x-240)),Math.max(0,Math.min(d.height-270,y-120)));
    return {phase,near,attempt,initial:[x,y],bossHome:[b.homeX,b.homeY]};
   },[phase,near,attempt]);
   await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossActive,null,{timeout:5000});
   if(phase>=2){
    await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(150));
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===2,null,{timeout:5000});
   }
   if(phase===3){
    await p.evaluate(()=>window.__pixelIsekai.game.debugBossHp(70));
    await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossPhase===3,null,{timeout:5000});
   }
   // Phase transition permits the original boss to walk. For a far scenario
   // select one new legal distant start after the transition (not during a
   // telegraph), then let the original AI choose its attack naturally.
   if(phase>=2&&!near){
    setup.phaseStart=await p.evaluate(attempt=>{
     const g=window.__pixelIsekai.game,b=g.dungeon.boss,d=g.dungeon.data;
     const points=[56,72,88,248,264,280].flatMap(y=>[400,420,438,454,470].map(x=>({x,y,distance:Math.hypot(b.x-x,b.y-y)}))).filter(q=>q.distance>=80&&!d.circleBlocked(q.x,q.y,6)).sort((a,b)=>b.distance-a.distance);
     if(!points.length)throw Error('no legal distant phase fixture');
     const q=points[Math.min(attempt%4,points.length-1)];g.debugWarp((q.x-8)/16,(q.y-8)/16);
     return {x:q.x,y:q.y,boss:[b.x,b.y],distance:q.distance};
    },attempt);
   }
   return setup;
  }
  const slam=await reset(1,true);await p.waitForFunction(()=>{const b=window.__pixelIsekai.game.dungeon?.boss;return b?.bossMove==='slam'&&b.bossTelegraph>.20},null,{timeout:7000});
  const sl=await shot('slam',slam);assert.equal(sl.boss.move,'slam');assert.ok(sl.boss.cast>0);
  // Repeated independent starts seek a real naturally selected action.
  // Missing action is a recorded evidence gap, never synthesize a cue.
  for(const [phase,move] of [[2,'volley'],[3,'charge']]){
   let found=false;
   for(let attempt=0;attempt<8&&!found;attempt++){
    const setup=await reset(phase,false,attempt);
    try{
     await p.waitForFunction(move=>{const b=window.__pixelIsekai.game.dungeon?.boss;return b?.bossMove===move&&b.bossTelegraph>.18},move,{timeout:4400});
     const st=await shot(move,setup);assert.equal(st.boss.move,move);assert.ok(st.boss.cast>0);found=true;
     if(move==='volley'){
      await p.waitForFunction(()=>window.__pixelIsekai.game.projectiles.some(p=>p.owner==='enemy'),null,{timeout:3000});
      await shot('volley-emission',setup);
     }else{
      await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.boss?.bossChargeT>0,null,{timeout:2600});await shot('charge-motion',setup);
     }
    }catch(e){if(e.name!=='TimeoutError')throw e;if(found){missing.push({width,move:move+'-emission-or-motion',attempt});break;}}
   }
   if(!found)missing.push({width,move,reason:'original AI did not select this move within these attempts'});
  }
  const second=await reset(2,true);await p.waitForFunction(()=>window.__pixelIsekai.game.dungeon?.monsters.some(m=>m.role==='summon'&&!m.dead),null,{timeout:4000});await shot('phase2-adds',second);
  const third=await reset(3,true);await shot('phase3',third);
  await p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.dungeon.boss;g.debugSetPlayerHp(g.player.maxHp,g.player.maxMp);g.debugBossHp(6);const x=b.x-21,y=b.y;if(g.dungeon.data.circleBlocked(x,y,6))throw Error('counter setup blocked');g.debugWarp((x-8)/16,(y-8)/16)});
  const button=await p.locator('[data-act="attack"]').boundingBox();const cdp=await p.context().newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:button.x+button.width/2,y:button.y+button.height/2}]});
  try{await p.waitForFunction(()=>{const d=window.__pixelIsekai.game.dungeon;return !!d&&(d.bossDefeatedHere||!d.boss||d.boss.dead)},null,{timeout:10000});}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
  await shot('defeated',third);
  // First victory actually returns the player automatically after the original
  // dialogue. Prove that outcome and reward before doing an independent
  // controlled entry to examine the real manual stone-stair exit.
  const won=await state();assert.equal(won.coin,60);assert.equal(won.ink,20);
  const box=await p.locator('#game-canvas-webgpu').boundingBox();
  for(let i=0;i<15&&(await state()).mode==='dialogue';i++){await tapPanel(p,box,240,213);await p.waitForTimeout(200);}
  await p.waitForFunction(()=>!window.__pixelIsekai.game.inDungeon,null,{timeout:5000});
  const firstReturn=await shot('first-story-return',third);assert.equal(firstReturn.scene,'world');assert.equal(firstReturn.coin,won.coin);assert.equal(firstReturn.ink,won.ink);
  await p.evaluate(()=>{const g=window.__pixelIsekai.game;g.debugEnterDungeon();const d=g.dungeon.data;g.debugWarp((d.exit.x-8)/16+0.7,(d.exit.y-8)/16);g.camera.move(0,Math.max(0,d.exit.y-135));});
  await shot('manual-stair-approach',third);await p.waitForFunction(()=>window.__pixelIsekai.game.dungeonExitPrompt(),null,{timeout:4000});
  await p.locator('[data-act="interact"]').tap();await p.waitForFunction(()=>!window.__pixelIsekai.game.inDungeon);const back=await shot('manual-stair-return',third);assert.equal(back.scene,'world');assert.equal(back.coin,won.coin);assert.equal(back.ink,won.ink);
  await p.close();
 }
},{serve});
assert.deepEqual(errors,[]);
for(const width of [568,844]){
 const labels=shots.filter(row=>row.width===width).map(row=>row.label);
 for(const label of ['slam','volley','volley-emission','phase3','defeated','first-story-return','manual-stair-return'])assert.ok(labels.includes(label),width+' '+label);
}
assert.ok(missing.every(m=>m.move==='charge'||m.move==='charge-emission-or-motion'),'missing a mandatory action');
console.log('Additional charge proofs needed:',JSON.stringify(missing));
fs.writeFileSync(out+'/receipt.json',JSON.stringify({shots,missing,errors,controlledOriginalEntryPhaseHealthStart:true,actualAttacksAndExit:true},null,2)+'\n');
