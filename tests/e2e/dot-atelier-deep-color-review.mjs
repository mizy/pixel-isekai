import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
const out=resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.DOT_CHROME,args:['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--enable-features=Vulkan','--use-vulkan=swiftshader']});
const rows=[],errors=[];
try{
 for(const [width,height,low] of [[844,390,false],[568,320,true]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
  p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text());});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
  await p.goto(server.resolvedUrls.local[0]+(low?'?quality=low':''));
  await p.waitForSelector('body[data-ready="1"]',{timeout:90000});assert.equal(await p.locator('body').getAttribute('data-renderer'),'webgpu');
  const load=cleared=>p.evaluate(cleared=>{
   const g=window.__pixelIsekai.game,s=g.debugDefaultSave(0);
   s.prologueSeen=true;s.prologueMode='skipped';s.quest={...s.quest,stage:10,portalUsed:true,valleyChoice:'lamp'};
   s.flags={...s.flags,rewriteUnlocked:true,rewriteTried:true,bossDefeated:true,firstPageFinalized:true,endingSeen:true,epilogue:true};
   s.player={...s.player,level:8,hp:150,mp:80};s.skills={...s.skills,rewrite:3};
   s.items={...s.items,potion:8};
   s.pages=['valley_knight_defeated','studio_puppet',...(cleared?['studio_color']:[])];
   s.region={id:'faded-valley',studio:'deep',x:240,y:190};
   const imported=g.debugImportSave(JSON.stringify(s),0),loaded=imported&&g.debugLoadSlot(0);
   return {imported,loaded,normalized:g.debugNormalizeSave(s)};
  },cleared);
  const read=()=>p.evaluate(()=>{const g=window.__pixelIsekai.game,b=g.valley?.monsters.find(m=>m.fieldBoss==='chroma_devourer'&&!m.dead);return{mode:g.mode,room:g.valley?.studio?.room.key,cleared:g.pages.has('studio_color'),prompt:g.valleyStoryPrompt(),hp:g.player.hp,mp:g.player.mp,x:g.player.x,y:g.player.y,lowDetail:g.lowDetail,boss:b?{hp:b.hp,x:b.x,y:b.y,castT:b.castT,stunT:b.stunT}:null};});
  async function tap(id){const box=await p.locator('[data-act="'+id+'"]').boundingBox();assert.ok(box,id);await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);}
  async function snap(label){const before=await read();await p.screenshot({path:join(out,width+'-'+label+'.png'),timeout:120000});const after=await read();const row={width,height,label,before,after};rows.push(row);fs.writeFileSync(join(out,'progress.json'),JSON.stringify({rows,errors},null,2));console.log(label,width,JSON.stringify({before,after}));return row;}
  const a=await load(false);assert.ok(a.imported&&a.loaded);await p.waitForFunction(()=>window.__pixelIsekai.game.valley?.studio?.room.key==='deep');await p.waitForTimeout(200);
  const initial=await read();assert.equal(initial.mode,'play');assert.equal(initial.cleared,false);assert.equal(initial.boss,null);if(low)assert.equal(initial.lowDetail,true);
  await snap('uncleared-entry');
  await tap('interact');await p.waitForFunction(()=>window.__pixelIsekai.game.valley?.monsters?.some(m=>m.fieldBoss==='chroma_devourer'),null,{timeout:15000});
  const cast=()=>p.waitForFunction(()=>{const g=window.__pixelIsekai.game,b=g.valley?.monsters.find(m=>m.fieldBoss==='chroma_devourer');return b&&b.castT>.4&&b.stunT<=0;},null,{timeout:20000});
  await cast();const windup=await snap('real-cast');
  assert.ok(windup.before.boss?.castT>.1);
  // Cast timing comes from the actual boss state. No injected monster/hit or animation changes.
  if(!(await read()).boss?.castT)await cast();
  await tap('brush');await p.waitForFunction(()=>{const b=window.__pixelIsekai.game.valley?.monsters.find(m=>m.fieldBoss==='chroma_devourer');return b?.stunT>0&&b.castT===0;},null,{timeout:10000});
  const stunned=await snap('actual-interrupt');assert.ok(stunned.before.boss?.stunT>0);assert.equal(stunned.before.boss.castT,0);assert.ok(stunned.before.mp<initial.mp);
  // Separately load a controlled pre-cleared fixture to inspect restored environment;
  // it is not proof that this test defeated the boss.
  const b=await load(true);assert.ok(b.imported&&b.loaded);await p.waitForFunction(()=>window.__pixelIsekai.game.valley?.studio?.room.key==='deep'&&window.__pixelIsekai.game.pages.has('studio_color'));await p.waitForTimeout(200);
  const restored=await snap('precleared-restored');assert.ok(restored.before.cleared);assert.equal(restored.before.boss,null);
  await p.close();
 }
 assert.equal(rows.length,8);assert.deepEqual(errors,[]);console.log('DOT_DEEP_COLOR_REAL_REVIEW_PASS',rows.length);
}finally{fs.writeFileSync(join(out,'receipt.json'),JSON.stringify({scope:'controlled original deep-room save fixtures; live challenge, actual cast & touch brush interrupt; separately precleared restored scene, not boss defeat; screenshot timestamp bracketed by actual states',rows,errors},null,2));await browser.close();await server.close();}
