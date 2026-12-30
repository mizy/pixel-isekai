// Optional diagnostic only: normal routes never substitute a texture
// or delay for a visual sample. Shared game tests retain original assertions.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
export async function installAtlasProbe(page,kind,native,broken,subjects=[kind]){
 let requests=0;
 const file=process.env.DOT_QUALITY_ATLAS;
 if(file){
  assert.ok(native&&!broken,'candidate requires healthy native atlases');
  // Loading the shared atlas library also requests skins that never enter this trial.
  assert.ok(subjects.includes(kind),'candidate must be in the encounter selection: '+kind);
  const body=await readFile(file);
  await page.route('**/rigs/'+kind+'-*.png',async route=>{
   await route.fulfill({contentType:'image/png',body});
   requests++;
  });
 }
 return (subject=kind)=>subject===kind?requests:0;
}
export async function lateSelfWindup(wait,record,phase){
 if(!process.env.DOT_SELF_POSE_REVIEW)return;
 const fn=phase===2
  ?()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss==='unfinished_self'&&m.bossPhase===2&&m.castT>.12&&m.castT<.24)
  :()=>window.__pixelIsekai.game.valley.monsters.some(m=>m.fieldBoss==='unfinished_self'&&m.castT>.12&&m.castT<.24);
 await wait(fn);
 const release=await record(phase===2?'self-phase2-windup-ready':'self-windup-ready');
 if(phase===2)assert.equal(release.boss.phase,2);
 assert.ok(release.boss.cast>0&&release.boss.cast<.24);
}

// A normal game route must load the new actual art source, not route-substitute
// arbitrary bytes. The original images remain available on disk.
export async function verifyAtelierTextures(page){
 if(!process.env.DOT_ATELIER_TEXTURES&&!process.env.DOT_ATELIER_WALL_TEXTURES)return null;
 const specs=[['large_canvas',198,174],['drawing_table',162,102]];
 if(process.env.DOT_ATELIER_WALL_TEXTURES)specs.push(['window',102,105],['empty_frame',90,102],['pinned_studies',150,93],['paper_cabinet',126,144]);
 const art=await page.evaluate(ids=>Object.fromEntries(ids.map(id=>{
  const img=window.__pixelIsekai.game.assets.atelier[id];
  return [id,{src:img.src,size:[img.naturalWidth,img.naturalHeight],complete:img.complete}];
 })),specs.map(x=>x[0]));
 for(const [id,w,h] of specs){
  assert.ok(art[id].complete);assert.ok(art[id].src.endsWith('/atelier-refinement-v2/'+id+'-v2.png'));assert.deepEqual(art[id].size,[w,h]);
 }
 return art;
}
// Real game route, no camera or time warp. A steady player may idle while
// the scene's authored texture frames continue; unrelated pixels may animate.
export async function sampleAtelierWallMotion(page,sceneSnap,key){
 if(!process.env.DOT_ATELIER_WALL_TEXTURES)return;
 let start;
 for(let i=0;i<4;i++){
  if(i)await page.waitForTimeout(650);
  const shot=await sceneSnap(key+'-wall-motion-'+i);
  assert.equal(shot.room,key);
  if(!start)start=shot;
  else assert.ok(Math.hypot(shot.at[0]-start.at[0],shot.at[1]-start.at[1])<1,'player moved during texture sample');
 }
}

// Real original touch: record one isolated paper-double defeat, no changes to
// HP, monster list, animation, time, save, camera, or renderer.
export async function samplePaperEcho(page,feet,record,attack,bossProof,receiptPath){
 if(process.env.DOT_PUPPET_ECHO_PROOF!=='1')return;
 const read=()=>page.evaluate(()=>{
  const g=window.__pixelIsekai.game,m=g.valley.monsters.find(v=>v.fieldBoss==='faceless_puppet'&&!v.dead),
    e=g.valley.monsters.filter(v=>v.echo),s=g.sceneSnapshot();
  return{hero:[g.player.x,g.player.y],heroHp:g.player.hp,boss:m&&{hp:m.hp,at:[m.x,m.y]},echo:e.map(v=>({hp:v.hp,dead:v.dead,at:[v.x,v.y]})),actors:s.actors.filter(v=>v.echo).map(v=>({id:v.id,at:[v.x,v.y],creature:v.creature,echo:v.echo})),tick:s.tick,time:s.time,paperExit:s.paperExit??null};
 });
 const initial=await read();assert.ok(initial.echo.some(e=>e.hp===1&&!e.dead));
 await feet(163,120);
 await record('puppet-echo-isolated-before');
 const before=await read(),target=before.echo.find(e=>e.hp===1&&!e.dead);
 assert.ok(target&&before.boss,'live echo and true boss required');
 assert.ok(Math.hypot(target.at[0]-before.hero[0],target.at[1]-before.hero[1])<22,'echo must be in melee reach');
 assert.ok(Math.hypot(before.boss.at[0]-before.hero[0],before.boss.at[1]-before.hero[1])>44,'true boss must be separate');
 const fixed=process.env.DOT_PUPPET_ECHO_FIXED==='1';
 const sample=page.evaluate(fixed=>{
  const g=window.__pixelIsekai.game;
  return new Promise(resolve=>{
   const frames=[];let seenLive=false,firstGone=-1;const start=performance.now();
   function frame(now){const e=g.valley.monsters.filter(v=>v.echo),s=g.sceneSnapshot(),m=g.valley.monsters.find(v=>v.fieldBoss==='faceless_puppet'&&!v.dead);
    const v={ms:now-start,tick:s.tick,time:s.time,bossHp:m?.hp,echo:e.map(x=>({hp:x.hp,dead:x.dead,at:[x.x,x.y]})),actors:s.actors.filter(x=>x.echo).map(x=>({id:x.id,at:[x.x,x.y],creature:x.creature,echo:x.echo})),paperExit:s.paperExit??null};
    frames.push(v);if(v.echo.some(x=>x.hp===1&&!x.dead))seenLive=true;
    if(seenLive&&firstGone<0&&!v.echo.some(x=>x.hp>0&&!x.dead))firstGone=frames.length-1;
    if(now-start>=1400||firstGone>=0&&frames.length-firstGone>=(fixed?44:10))resolve({seenLive,firstGone,frames});else requestAnimationFrame(frame);
   }requestAnimationFrame(frame);
  });
 },fixed);
 await page.waitForTimeout(70);await attack.tap({timeout:2000});
 const visuals=[];
 if(fixed){
  for(const [label,min] of [['start',1],['middle',6],['late',11]]){
   await page.waitForFunction(min=>{const x=window.__pixelIsekai.game.sceneSnapshot().paperExit;return !!x&&x.frame>=min;},min,{timeout:1800});
   const before=await read();await record('puppet-echo-dissolve-'+label);const after=await read();
   visuals.push({label,before,after});
   assert.ok(before.paperExit&&after.paperExit,'dissolve screenshot crossed exit: '+label);
  }
 }
 const trace=await sample;
 const after=await read();await record('puppet-echo-isolated-after');
 const evidence={label:'puppet-echo-actual-frame-trace',before,after,visuals,...trace};
 bossProof.push(evidence);
 await writeFile(receiptPath,JSON.stringify(evidence,null,2)+'\n');
 // Keep the full route assertions. This opt-in probe separately proves a real
 // isolated echo defeat; it does not assert an effect exists when it does not.
 assert.ok(trace.seenLive&&trace.firstGone>=0,JSON.stringify({before,after,trace},null,2));
 assert.ok(trace.frames.every(x=>x.bossHp===before.boss.hp),'true boss HP changed during isolated paper-echo probe');
 assert.equal(after.boss?.hp,before.boss.hp,'paper echo must not damage true boss');
 if(fixed){
  const exit=trace.frames.slice(trace.firstGone).filter(x=>x.paperExit);
  assert.ok(exit.length>5,'actual paper exit frames absent');
  assert.equal(exit[0].paperExit.clip,'false_dissolve');
  assert.ok(exit[0].paperExit.alpha>0&&exit[0].paperExit.alpha<=.48);
  assert.ok(exit.every((x,i)=>!x.actors.length&&x.echo.every(e=>e.dead||e.hp<=0)&&(!i||x.paperExit.frame>=exit[i-1].paperExit.frame&&x.paperExit.alpha<=exit[i-1].paperExit.alpha)));
  assert.ok(exit.at(-1).paperExit.alpha<exit[0].paperExit.alpha);
  assert.equal(after.paperExit,null,'dissolve did not finish');
  assert.ok(visuals.every(v=>v.before.paperExit&&v.after.paperExit));
 }
}
