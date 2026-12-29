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
