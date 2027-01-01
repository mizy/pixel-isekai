import assert from 'node:assert/strict';import test from 'node:test';import fs from 'node:fs';import {resolve} from 'node:path';import {runnerImport} from 'vite';
const {interiorDetail,paintInteriorArt,INTERIOR_ART_LAYOUTS}=(await runnerImport(resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const make=()=>{const calls=[];return {calls,c:{save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(...v){calls.push(['fill',...v,this.globalAlpha]);},ellipse(){},fill(){},createRadialGradient(){return{addColorStop(){}}},drawImage(im,...v){calls.push(['image',im.id,...v])},translate(){},rotate(t){calls.push(['rotate',t])}}}};
const manifest={};for(const [id,path] of [['moon-deer-tavern','moon-deer'],['morningstar-guild','morningstar-guild'],['morningstar-smithy','morningstar-smithy'],['star-tower','star-tower']]){
 const a=JSON.parse(fs.readFileSync('public/assets/ai/interiors/'+path+'/room-art.json')).assets;
 manifest[id]=Object.fromEntries(a.map(v=>[v.id,{...v,img:{id:v.id}}]));
}
test('real material textures for steam, wick and quench ripple change locally, without geometry or missing-source fallback',()=>{
 const makeFx=()=>{const calls=[];return{calls,c:{save(){},restore(){},drawImage(img,...args){calls.push({id:img.id,args,alpha:this.globalAlpha,filter:this.filter});},fillRect(){throw Error('hand-made effect geometry');}}};};
 const tavern=manifest['moon-deer-tavern'],smithy=manifest['morningstar-smithy'];
 for(const id of ['tavern_soup_cauldron','tavern_soup_bowl','wall_lantern','smithy_water_barrel']){
  const a=makeFx(),b=makeFx(),source=(id==='smithy_water_barrel'?smithy:tavern)[id],steam=tavern.tavern_steam_texture;interiorDetail(a.c,id,100,200,1,.7,source,steam);interiorDetail(b.c,id,100,200,1,1.2,source,steam);assert.ok(a.calls.length&&b.calls.length);assert.notDeepEqual(a.calls,b.calls,id);
  for(const v of [...a.calls,...b.calls]){assert.equal(v.id,id.startsWith('tavern_soup')?'tavern_steam_texture':id);const [x,y,w,h]=v.args.slice(-4);assert.ok(Math.abs(x-100)<24&&y<200&&y>142&&w<=24&&h<=20,id+' local real texture');}
 }
 const c=makeFx();interiorDetail(c.c,'unknown',0,0,1,0);interiorDetail(c.c,'tavern_soup_cauldron',100,200,1,1);assert.deepEqual(c.calls,[]);
});
test('cloth rod and book binding stand still while the rest paints different source-position rows',()=>{
 for(const [room,id,count] of [['morningstar-guild','guild_compass_banner',3],['star-tower','tower_v2_open_tome',1]]){
  const a=make(),b=make(),old=make();const l=INTERIOR_ART_LAYOUTS[room],images=manifest[room];
  paintInteriorArt(a.c,images,l,[],{time:0,receptionNear:false});paintInteriorArt(b.c,images,l,[],{time:1,receptionNear:false});paintInteriorArt(old.c,images,l,[]);
  const select=s=>s.calls.filter(v=>v[0]==='image'&&v[1]===id);
  const fa=select(a),fb=select(b),fo=select(old);
  assert.equal(fo.length,count);assert.equal(fa.length,fb.length);assert.notDeepEqual(fa,fb,id);
  const n=fa.length/count;assert.ok(Number.isInteger(n)&&n>3);
  for(let i=0;i<count;i++)assert.deepEqual(fa[i*n],fb[i*n],id+' attachment');
 }
});
test('233: reduced-motion field draws the original static material cue in every room without temporal texture effects',()=>{
 for(const [room,focus] of [['moon-deer-tavern','rosa'],['morningstar-guild','mira'],['morningstar-smithy','anvil'],['star-tower','luna']]){
  const render=time=>{const a=make(),old=a.c.fillRect;a.c.fillRect=function(...v){old.apply(this,v);if(this.fillStyle==='#ffe2a0')a.calls.push(['actual-focus',...v]);};paintInteriorArt(a.c,manifest[room],INTERIOR_ART_LAYOUTS[room],[],{time,receptionNear:true,focus,animate:false});return a.calls;};const a=render(.2),b=render(3.1);assert.deepEqual(a,b,room);assert.ok(a.some(v=>v[0]==='actual-focus'),room+' lost static cue');assert.ok(!a.some(v=>v[0]==='image'&&v[1]==='tavern_steam_texture'),room+' low detail still animating steam');assert.ok(!a.some(v=>v[0]==='rotate'),room+' low detail rotates props');
 }
});
