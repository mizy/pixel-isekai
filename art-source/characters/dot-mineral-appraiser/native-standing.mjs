import {createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
import{load}from'../../../tools/workbench/frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation'),image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const D='art-source/characters/dot-mineral-appraiser/',m=JSON.parse(readFileSync(D+'assembly-completed.json')),hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);globalThis.document={createElement:()=>createCanvas(1,1)};
const skins=bindResidentLibrary(bindHero(hero)),sheets={skins,assembly:lib,production:await image('actors/production.webp')};
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='ruins_scholar'),host=lib.cells[cell],recipe={...host,slots:Object.fromEntries(['face','hair','coat','skirt','socks','shoes'].map(s=>[s,'dot-mineral-appraiser-'+s]))};await lib.prepare(recipe.slots);
const view=['down','se','right','ne','up'],out=createCanvas(1774,1774),g=out.getContext('2d');g.fillStyle='#d8d8d8';g.fillRect(0,0,out.width,out.height);const original=await loadImage(D+'standing/concept.png');g.drawImage(original,0,0);
const rows=[];
for(const [i,d]of view.entries()){
 const v=m.views[d],c=createCanvas(v.end-v.start,887),a=c.getContext('2d'),orig=await loadImage(D+'preview/'+d+'-reassembled.png'),r=createCanvas(c.width,c.height),rg=r.getContext('2d');rg.drawImage(orig,0,0);
 const pose={dir:i===0?'down':i===4?'up':'right',aimAngle:(2-i)*Math.PI/4,phase:0,stride:0,time:0,moving:false};
 const live=sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,pose,{x:v.center-v.start,y:v.foot},27).live;
 drawSkin(a,live);g.drawImage(c,v.start,887);
 const src=rg.getImageData(0,0,c.width,c.height).data,act=a.getImageData(0,0,c.width,c.height).data;
 let inter=0,union=0,headI=0,headU=0,edge=0;for(let k=3;k<src.length;k+=4){const A=src[k]>=128,B=act[k]>=128,y=Math.floor((k/4)/c.width),x=Math.floor(k/4)%c.width;if(A&&B)inter++;if(A||B)union++;if(y<312){if(A&&B)headI++;if(A||B)headU++;}if(B&&(x===0||x===c.width-1||y===0||y===886))edge++}
 rows.push({dir:d,iou:inter/union,headIoU:headI/headU,edge});
}
writeFileSync(D+'preview/native-standing.png',out.toBuffer('image/png'));writeFileSync(D+'preview/native-standing.json',JSON.stringify(rows,null,2)+'\n');console.log(rows);
