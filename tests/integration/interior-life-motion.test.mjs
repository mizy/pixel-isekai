import assert from 'node:assert/strict';import test from 'node:test';import fs from 'node:fs';import {resolve} from 'node:path';import {runnerImport} from 'vite';
const {interiorDetail,paintInteriorArt,INTERIOR_ART_LAYOUTS}=(await runnerImport(resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const make=()=>{const calls=[];return {calls,c:{save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(...v){calls.push(['fill',...v,this.globalAlpha]);},ellipse(){},fill(){},createRadialGradient(){return{addColorStop(){}}},drawImage(im,...v){calls.push(['image',im.id,...v])},translate(){},rotate(t){calls.push(['rotate',t])}}}};
const manifest={};for(const [id,path] of [['moon-deer-tavern','moon-deer'],['morningstar-guild','morningstar-guild'],['morningstar-smithy','morningstar-smithy'],['star-tower','star-tower']]){
 const a=JSON.parse(fs.readFileSync('public/assets/ai/interiors/'+path+'/room-art.json')).assets;
 manifest[id]=Object.fromEntries(a.map(v=>[v.id,{...v,img:{id:v.id}}]));
}
test('steam, flickering wicks and quench ripples change locally and unknown props stay still',()=>{
 for(const id of ['tavern_soup_cauldron','tavern_soup_bowl','wall_lantern','smithy_water_barrel']){
  const a=make(),b=make();interiorDetail(a.c,id,100,200,1,0.7);interiorDetail(b.c,id,100,200,1,1.2);assert.notDeepEqual(a.calls,b.calls,id);
  assert.ok([...a.calls,...b.calls].every(v=>Math.abs(v[1]-100)<20&&v[2]<200&&v[2]>150&&v[3]<18&&v[4]<4),id+' local effect');
 }
 const c=make();interiorDetail(c.c,'unknown',0,0,1,0);assert.deepEqual(c.calls,[]);
});
test('cloth rod and book binding stand still while the rest paints different source-position rows',()=>{
 for(const [room,id,count] of [['morningstar-guild','guild_compass_banner',2],['star-tower','tower_v2_open_tome',1]]){
  const a=make(),b=make(),old=make();const l=INTERIOR_ART_LAYOUTS[room],images=manifest[room];
  paintInteriorArt(a.c,images,l,[],{time:0,receptionNear:false});paintInteriorArt(b.c,images,l,[],{time:1,receptionNear:false});paintInteriorArt(old.c,images,l,[]);
  const select=s=>s.calls.filter(v=>v[0]==='image'&&v[1]===id);
  const fa=select(a),fb=select(b),fo=select(old);
  assert.equal(fo.length,count);assert.equal(fa.length,fb.length);assert.notDeepEqual(fa,fb,id);
  const n=fa.length/count;assert.ok(Number.isInteger(n)&&n>3);
  for(let i=0;i<count;i++)assert.deepEqual(fa[i*n],fb[i*n],id+' attachment');
 }
});
