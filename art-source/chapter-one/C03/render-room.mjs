import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {runnerImport} from 'vite';import {createCanvas,loadImage} from '@napi-rs/canvas';
const root=path.dirname(fileURLToPath(import.meta.url)),base='public/assets/ai/interiors/moon-deer',assetData=JSON.parse(fs.readFileSync(base+'/room-art.json'));
const {paintInteriorArt,MOON_DEER_ART_LAYOUT:layout,MOON_DEER_ART_IDS:ids,MOON_DEER_OPTIONAL_ART_IDS:optional}=(await runnerImport(path.resolve('src/world/interiors/moon-deer-art.ts'),{configFile:false})).module;
const refs=Object.fromEntries(assetData.assets.map(a=>[a.id,a])),images={};
for(const k of new Set([...ids,...optional])){const a=refs[k];if(a)images[k]={...a,img:await loadImage(base+'/'+a.file)}}
const art=await Promise.all([['rosa',6],['pip',13]].map(async([id,n])=>({id,img:await loadImage('public/assets/actors/residents/'+n+'.png'),at:layout.actors[id]})));
const c=createCanvas(576,480),ctx=c.getContext('2d');ctx.scale(2,2);
paintInteriorArt(ctx,images,layout,art.map(({at:[x,y],img,id})=>({x,y,paint(c){c.save();c.imageSmoothingEnabled=false;c.drawImage(img,0,0,96,96,x-24,y-47,48,48);c.restore()}})),{time:0,receptionNear:false,animate:false});
fs.writeFileSync(path.join(root,'original-room-render.png'),c.toBuffer('image/png'));
for(const k of ['rosa','pip','tom'])fs.copyFileSync('public/assets/ai/portraits-hd/'+k+'.png',path.join(root,k+'-original.png'));
console.log('native original room art composed',Object.keys(images).length,'existing assets; original resident frame references, no runtime scene modification');
