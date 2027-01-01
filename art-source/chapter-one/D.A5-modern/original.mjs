import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {fileURLToPath} from 'node:url';import {createCanvas,loadImage,GlobalFonts} from '@napi-rs/canvas';import {runnerImport} from 'vite';
const root=path.dirname(fileURLToPath(import.meta.url)),m=async f=>(await runnerImport(path.resolve(f),{configFile:false})).module;
globalThis.document={createElement:()=>createCanvas(1,1)};
const {bindHero}=await m('src/assets/index.ts'),{drawActor,sampleActorRig}=await m('src/animation/index.ts'),{OUTFIT_BY_ID}=await m('src/data/equipment/outfits.ts'),{stageArrival}=await m('src/scenes/prologue/arrivalStage.ts');
assert.equal(OUTFIT_BY_ID.civil.portrait,16);assert.equal(OUTFIT_BY_ID.adventurer.portrait,0);
const hero=await loadImage('public/assets/web/dawn-hero.webp'),production=await loadImage('public/assets/actors/production.webp'),sheets={hero,skill:hero,royal:hero,royalSkill:hero,skins:[bindHero(hero)],production};
const dirs=['down','se','right','ne','up','nw','left','sw'],cv=createCanvas(640,260),ctx=cv.getContext('2d');
ctx.fillStyle='#233b4d';ctx.fillRect(0,0,cv.width,cv.height);
const data=[],sha=x=>createHash('sha256').update(x).digest('hex');
for(const [i,dir]of dirs.entries()){
 for(const moving of [false,true]){
  const c=createCanvas(80,130),b=c.getContext('2d'),pose={dir:'down',aimAngle:(2-i)*Math.PI/4,moving,time:0.45,phase:0,stride:4,sprint:false,sheets};
  const r=sampleActorRig(sheets,0,pose,{x:40,y:112},2.2);assert(r?.live?.layers?.length||r?.live);
  drawActor(b,0,40,112,pose,2.2);const png=c.toBuffer('image/png');ctx.drawImage(c,80*i,130*Number(moving));
  data.push({dir,aimAngle:pose.aimAngle,moving,hash:sha(png)});
 }
}
const duplicates = [false,true].map(moving=>({moving,unique:new Set(data.filter(x=>x.moving===moving).map(x=>x.hash)).size,groups:Object.values(data.filter(x=>x.moving===moving).reduce((g,x)=>{(g[x.hash]??=[]).push(x.dir);return g},{})).filter(x=>x.length>1)}));
assert(duplicates.every(x=>x.unique===8),JSON.stringify(duplicates));
fs.writeFileSync(path.join(root,'existing-eight.png'),cv.toBuffer('image/png'));
const frames=[2,3,4,5,6,7,8.3,8.7,11,34,38,55],ac=createCanvas(frames.length*90,135),ax=ac.getContext('2d'),stage=[];
ax.fillStyle='#233b4d';ax.fillRect(0,0,ac.width,ac.height);
for(const [i,t]of frames.entries()){
 const view=stageArrival({checkpoint:'fall',t,hold:0,confirm:0,hero:{sprint:false,stride:0,x:0,y:0,dir:'down',moving:false},mira:{x:0,y:0,dir:'down',moving:false}});
 const c=createCanvas(90,135),cx=c.getContext('2d');drawActor(cx,0,45,110,{...view.pose,sheets},2);const bytes=c.toBuffer('image/png');
 ax.drawImage(c,i*90,0);ax.fillStyle='#fff';ax.font='12px sans-serif';ax.fillText(String(t)+'s',i*90+8,128);
 stage.push({t,dir:view.pose.dir,clip:view.pose.customClip??null,hx:view.hx,hy:view.hy,hash:sha(bytes)});
}
fs.writeFileSync(path.join(root,'existing-arrival.png'),ac.toBuffer('image/png'));
assert(stage.some(x=>x.clip?.id==='arrival'));assert(stage.some(x=>x.clip===null));
fs.writeFileSync(path.join(root,'original.json'),JSON.stringify({source:'unmodified production actor renderer and actual stageArrival',outfit:OUTFIT_BY_ID.civil,eight:data,duplicates,stage},null,2)+'\n');console.log('ORIGINAL_EIGHT_AND_STAGE_PASS',data.length,stage.length,duplicates);
