// Actual running animation + face paint on the shared native renderer, including mirrored directions.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../frames.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,faceExpressions}=await load('assets');
const {sampleActorRig,drawActorSkin,drawSkin}=await load('animation');
const img=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const lib=await loadAssembly(img,json);globalThis.document={createElement:()=>createCanvas(1,1)};
const hero=await img('web/dawn-hero.webp'),skins=bindResidentLibrary(bindHero(hero)),production=await img('actors/production.webp');
const D=process.argv[2].replace(/\/$/,'')+'/',cfg=JSON.parse(readFileSync(D+'character.json'));
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===cfg.host),host=lib.cells[cell];
const recipe={...host,slots:JSON.parse(readFileSync(D+'preview/outfit.json')).slots};await lib.prepare(recipe.slots);
const assembly=withRecipe({...lib,originalCast:{...(lib.originalCast??lib.cast),[host.id]:recipe}},cell,recipe),sheets={hero,skill:hero,skins,production,assembly};
const dirs=['down','se','right','ne','up','nw','left','sw'],motion=faceExpressions.motion.blink,clock=motion.start-motion.offset;
const W=440,H=720,score=[],board=createCanvas(8*180,3*180),g=board.getContext('2d');g.fillStyle='#25364a';g.fillRect(0,0,board.width,board.height);g.font='15px sans-serif';
const canvas=createCanvas(W,H),c=canvas.getContext('2d'),mask=createCanvas(W,H),mg=mask.getContext('2d');
for(const [i,dir] of dirs.entries()){
 const p={dir:i===0?'down':i===4?'up':i<=3?'right':'left',aimAngle:(2-i)*Math.PI/4,phase:0,stride:.375,time:.25,moving:true,sprint:false};
 const variants=[undefined,{mood:'speak',text:'好，欢迎',elapsed:.018,clock:.25},{mood:'speak',text:'',elapsed:1,clock}];
 const arrays=[];let head,crop;
 for(const [j,expression] of variants.entries()){
  const rig=sampleActorRig(sheets,cell,{...p,expression},{x:220,y:675},12);c.clearRect(0,0,W,H);drawActorSkin(c,rig);arrays.push(c.getImageData(0,0,W,H).data);
  if(!j){head=rig.live.layers.find(l=>l.name==='head');mg.clearRect(0,0,W,H);drawSkin(mg,{...rig.live,layers:rig.live.layers.filter(l=>['head','hair','hat'].includes(l.name))});
   const alpha=mg.getImageData(0,0,W,H).data;let x0=W,y0=H,x1=0,y1=0;for(let z=0;z<W*H;z++)if(alpha[z*4+3]){const x=z%W,y=Math.floor(z/W);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
   crop=[x0-8,y0-8,x1-x0+17,y1-y0+17];mg.clearRect(0,0,W,H);drawSkin(mg,{...rig.live,layers:[head]});}
  const px=i*180,py=j*180;g.fillStyle='white';g.fillText(dir+' '+['base','talk','blink'][j],px+5,py+15);const [x,y,w,h]=crop,scale=Math.min(160/w,150/h);g.drawImage(canvas,x,y,w,h,px+90-w*scale/2,py+20,w*scale,h*scale);
 }
 const a=arrays[0],hm=mg.getImageData(0,0,W,H).data,changes=[];
 for(const b of arrays.slice(1)){
  let count=0,outside=0;for(let n=0;n<a.length;n+=4)if(a[n]!==b[n]||a[n+1]!==b[n+1]||a[n+2]!==b[n+2]||a[n+3]!==b[n+3]){count++;if(!hm[n+3])outside++;}changes.push({count,outside});
 }
 const visible=['down','se','right','left','sw'].includes(dir);score.push({dir,visible,talk:changes[0],blink:changes[1]});
 assert(changes.every(x=>x.outside===0),dir+' outside head');assert(visible?changes.every(x=>x.count>0):changes.every(x=>x.count===0),dir+' visibility');
}
writeFileSync(D+'preview/native-expressions.png',board.toBuffer('image/png'));writeFileSync(D+'preview/native-expressions.json',JSON.stringify(score,null,2)+'\n');console.log(score);
