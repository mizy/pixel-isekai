import {createCanvas,loadImage}from'@napi-rs/canvas';
import{readFileSync,writeFileSync}from'node:fs';
import{load}from'../frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets'),{sampleActorRig,drawSkin}=await load('animation'),image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const D=process.argv[2]?.replace(/\/$/,'')+'/',m=JSON.parse(readFileSync(D+'assembly-completed.json')),cal=JSON.parse(readFileSync(D+'native-pivots.json')),cfg=cal.config,
hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);globalThis.document={createElement:()=>createCanvas(1,1)};
const skins=bindResidentLibrary(bindHero(hero)),sheets={skins,assembly:lib,production:await image('actors/production.webp')};
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===cfg.host),host=lib.cells[cell],recipe={...host,slots:Object.fromEntries(['face','hair','coat','skirt','socks','shoes',...(cfg.hasHat?['hat']:[])].map(s=>[s,cfg.id+'-'+s]))};await lib.prepare(recipe.slots);
// Reworked identity candidate simulates its installed original recipe in
// memory, instead of wrongly invoking temporary wardrobe face normalization.
const candidateLib=cfg.compareOriginal?{...lib,originalCast:{...(lib.originalCast??lib.cast),[host.id]:recipe}}:lib;
const view=['down','se','right','ne','up'],original=await loadImage(D+'standing/concept.png'),W=original.width,H=original.height,out=createCanvas(W,H*2),g=out.getContext('2d');
g.fillStyle='#d8d8d8';g.fillRect(0,0,out.width,out.height);g.drawImage(original,0,0);
const rows=[];
const bbox=(data,w,h)=>{let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]>=128){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return[x0,y0,x1,y1];};
for(const [i,d]of view.entries()){
 const v=m.views[d],c=createCanvas(v.end-v.start,H),a=c.getContext('2d'),orig=await loadImage(D+'preview/'+d+'-reassembled.png'),r=createCanvas(c.width,c.height),rg=r.getContext('2d');rg.drawImage(orig,0,0);
 const pose={dir:i===0?'down':i===4?'up':'right',aimAngle:(2-i)*Math.PI/4,phase:0,stride:0,time:0,moving:false};
 const live=sampleActorRig({...sheets,assembly:withRecipe(candidateLib,cell,recipe)},cell,pose,{x:v.center-v.start,y:v.foot},27/cal.uniformScale).live;
 drawSkin(a,live);g.drawImage(c,v.start,H);
 const head=createCanvas(c.width,c.height).getContext('2d');drawSkin(head,{...live,layers:live.layers.filter(l=>l.name==='head')});
 const src=rg.getImageData(0,0,c.width,c.height).data,act=a.getImageData(0,0,c.width,c.height).data,headA=head.getImageData(0,0,c.width,c.height).data,headBox=bbox(headA,c.width,c.height),bodyBox=bbox(act,c.width,c.height),ratio=(bodyBox[3]+1-headBox[1])/(headBox[3]-headBox[1]+1);
 let inter=0,union=0,headI=0,headU=0,edge=0;const headLimit=m.metrics.find(r=>r.dir===d).bareHeadBounds[1]+m.metrics.find(r=>r.dir===d).bareHeadBounds[3]+3;
 for(let k=3;k<src.length;k+=4){const A=src[k]>=128,B=act[k]>=128,y=Math.floor((k/4)/c.width),x=Math.floor(k/4)%c.width;if(A&&B)inter++;if(A||B)union++;if(y<headLimit){if(A&&B)headI++;if(A||B)headU++;}if(B&&(x===0||x===c.width-1||y===0||y===H-1))edge++}
 rows.push({dir:d,iou:inter/union,headIoU:headI/headU,edge,actualHeadBox:headBox,actualRatio:ratio,ratioPass:Math.abs(ratio-cfg.targetHeads)<=cfg.ratioTolerance});
}
writeFileSync(D+'preview/native-standing.png',out.toBuffer('image/png'));writeFileSync(D+'preview/native-standing.json',JSON.stringify(rows,null,2)+'\n');console.log(rows);
if(rows.some(r=>!r.ratioPass||r.edge||r.iou<.97))process.exitCode=1;
