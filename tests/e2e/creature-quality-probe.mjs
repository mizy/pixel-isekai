// Optional diagnostic only: normal routes never substitute a texture
// or delay for a visual sample. Shared game tests retain original assertions.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
