import{createCanvas,loadImage}from'@napi-rs/canvas';import{readFileSync,writeFileSync}from'node:fs';import{load}from'../../../tools/workbench/frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig}=await load('animation'),image=p=>loadImage('public/assets/'+p),data=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,data);globalThis.document={createElement:()=>createCanvas(1,1)};const skins=bindResidentLibrary(bindHero(hero));const sheet={skins,assembly:lib,production:await image('actors/production.webp')};
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='ruins_scholar');const recipe={...lib.cells[cell],slots:{}};await lib.prepare(recipe.slots);
const r={};for(const [i,d]of ['down','se','right','ne','up'].entries()){
const pose={dir:i===0?'down':i===4?'up':'right',aimAngle:(2-i)*Math.PI/4,phase:0,stride:0,time:0,moving:false};
const live=sampleActorRig({...sheet,assembly:withRecipe(lib,cell,recipe)},cell,pose,{x:0,y:0},27).live;
r[d]=live.layers.map(l=>({name:l.name,x:l.x,y:l.y,rotation:l.rotation,scaleX:l.scaleX,scaleY:l.scaleY,part:l.part}));
}
writeFileSync('art-source/characters/dot-mineral-appraiser/native-pivots.json',JSON.stringify(r,null,2)+'\n');for(const[d,a]of Object.entries(r))console.log(d,a.map(l=>[l.name,...[l.x,l.y,l.rotation,l.scaleX,l.scaleY].map(x=>Number(x.toFixed(2)))]))
