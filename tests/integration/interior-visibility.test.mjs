import test from 'node:test';import assert from 'node:assert/strict';import {resolve} from 'node:path';import {runnerImport} from 'vite';import fs from 'node:fs';
const load=async p=>(await runnerImport(resolve(p),{configFile:false})).module;
const {createInteriorRoom,INTERIOR_ART_LAYOUTS,interiorFocusBounds,interiorLabelPoint,interiorPlayerHead}=await load('src/world/index.ts');
const {interiorBase}=await load('src/world/interiors/interior-bases.ts');
const {artIntersection,interiorOcclusionWindow}=await load('src/world/interiors/interior-visibility.ts');
test('211: real counter and bookshelf occlusion limited to the upper pixels, original foot unchanged',()=>{
 for(const [id,propName,coords] of [['moon-deer-tavern','bar_counter',[174,132]],['star-tower','tower_spellbook_shelf',[43,120]]]){
  const r=createInteriorRoom(id),l=INTERIOR_ART_LAYOUTS[id],p=l.props.find(p=>p.id===propName),[x,y]=p.at,s=p.scale??1,foot=interiorBase(id,p.id),a=JSON.parse(fs.readFileSync('public/assets/ai/interiors/'+(id==='moon-deer-tavern'?'moon-deer':id)+'/room-art.json')).assets.find(a=>a.id===(p.art??p.id));const sprite={x:x-a.anchor.x*s,y:y-a.anchor.y*s,w:a.logicalWidth*s,h:a.logicalHeight*s},baseTop=y-foot[1]*s,player={x:coords[0],y:coords[1]};
  assert.equal(r.circleBlocked(...coords,5),false);const fade=interiorOcclusionWindow(sprite,baseTop,y,player);assert.ok(fade&&fade.w>0&&fade.h>0);assert.ok(fade.y+fade.h<=baseTop);assert.deepEqual(artIntersection(fade,interiorPlayerHead(player)),fade);assert.equal(interiorOcclusionWindow(sprite,baseTop,y,{x:x+100,y:player.y}),null);assert.equal(interiorOcclusionWindow(sprite,baseTop,y,{x, y:y+20}),null);assert.ok(r.circleBlocked(x,y-2,5));
 }
});
test('212: stable single label relocates away from both player and material; impossible placements omit rather than obscure',()=>{
 const visible={x:0,y:0,w:200,h:120},origin={x:90,y:60},head=interiorPlayerHead({x:90,y:85}),focus={x:112,y:60,w:15,h:12};const same=interiorLabelPoint(origin,46,12,[],visible);assert.deepEqual(same,origin);
 const v=interiorLabelPoint(origin,46,12,[head,focus],visible);assert.ok(v);assert.notDeepEqual(v,origin);const box={x:v.x-23,y:v.y,w:46,h:12};assert.equal(artIntersection(head,box),null);assert.equal(artIntersection(focus,box),null);assert.deepEqual(v,interiorLabelPoint(origin,46,12,[head,focus],visible));assert.equal(interiorLabelPoint(origin,46,12,[visible],visible),null);
 for(const [id,target] of [['moon-deer-tavern','rosa'],['morningstar-guild','mira'],['morningstar-guild','board'],['morningstar-smithy','anvil'],['star-tower','luna'],['star-tower','exit']])assert.ok(interiorFocusBounds(INTERIOR_ART_LAYOUTS[id],target).length>0);
});
