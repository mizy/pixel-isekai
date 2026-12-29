import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {runnerImport} from 'vite';
const {paintInteriorArt,INTERIOR_ART_LAYOUTS}=(await runnerImport(resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const actualFacade={id:'real-original-guild-atlas',naturalWidth:768,naturalHeight:768};
function mock(){const calls=[];const c={save(){},restore(){},beginPath(){},rect(){},clip(){calls.push(['clip'])},fillRect(){},ellipse(){},fill(){},createRadialGradient(){return{addColorStop(){}}},drawImage(im,...v){calls.push(['image',im.id,...v])},translate(){},rotate(){}};return{c,calls}}
for(const [id,folder] of [['star-tower','star-tower'],['moon-deer-tavern','moon-deer'],['morningstar-guild','morningstar-guild'],['morningstar-smithy','morningstar-smithy']]){
 test(id+' uses the existing architecture source and only tower has matching rose window',()=>{
  const manifest=JSON.parse(fs.readFileSync('public/assets/ai/interiors/'+folder+'/room-art.json')).assets;
  const images=Object.fromEntries(manifest.map(a=>[a.id,{...a,img:{id:a.id}}]));
  const before=mock(),after=mock();paintInteriorArt(before.c,images,INTERIOR_ART_LAYOUTS[id],[]);paintInteriorArt(after.c,images,INTERIOR_ART_LAYOUTS[id],[],undefined,actualFacade);
  const f=after.calls.filter(v=>v[0]==='image'&&v[1]===actualFacade.id);
  if(id==='star-tower'){
   assert.equal(f.length,1);assert.deepEqual(f[0].slice(2,6),[168,544,58,57]);assert.ok(f[0][6]>=112&&f[0][6]+f[0][8]<=176);
   assert.equal(before.calls.filter(v=>v[0]==='image'&&v[1]==='wall_window').length,1);
   assert.equal(after.calls.filter(v=>v[0]==='image'&&v[1]==='wall_window').length,0);
  }else assert.deepEqual(after.calls,before.calls);
 });
}
