import{createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
import{load}from'../frames.mjs';
import assert from'node:assert/strict';
const D=process.argv[2]?.replace(/\/$/,'')+'/';const config=JSON.parse(readFileSync(D+'character.json')),m=JSON.parse(readFileSync(D+'assembly-completed.json'));
assert(m.proportionPass,'source head/body ratio gate must pass before binding');
const{loadAssembly,bindHero,bindResidentLibrary,withRecipe,bodyProfile}=await load('assets'),{sampleActorRig}=await load('animation'),image=p=>loadImage('public/assets/'+p),data=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,data);globalThis.document={createElement:()=>createCanvas(1,1)};const skins=bindResidentLibrary(bindHero(hero));const sheet={skins,assembly:lib,production:await image('actors/production.webp')};
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===config.host),host=lib.cells[cell];assert(host.body===config.body);
const recipe={...host,slots:{}};await lib.prepare(recipe.slots);const r={};
const dirs=['down','se','right','ne','up'];
for(const[i,d]of dirs.entries()){
 const pose={dir:i===0?'down':i===4?'up':'right',aimAngle:(2-i)*Math.PI/4,phase:0,stride:0,time:0,moving:false};
 const live=sampleActorRig({...sheet,assembly:withRecipe(lib,cell,recipe)},cell,pose,{x:0,y:0},27).live;
 r[d]=live.layers.map(l=>({name:l.name,x:l.x,y:l.y,rotation:l.rotation,scaleX:l.scaleX,scaleY:l.scaleY,part:l.part}));
}
const ratios=dirs.map(d=>-r[d].find(l=>l.name==='head').y/(m.views[d].foot-m.views[d].neckY)).sort((a,b)=>a-b);
const uniformScale=ratios[2];const result={config,bodyProfile:bodyProfile(config.body),hostProportions:host.proportions,uniformScale,ratios,views:r};
writeFileSync(D+'native-pivots.json',JSON.stringify(result,null,2)+'\n');console.log(config.name,uniformScale,dirs.map(d=>[d,r[d].map(l=>l.name)]));
