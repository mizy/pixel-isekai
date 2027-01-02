import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inverseFaceTransform,measureSpeechPlacement} from '../../../.agents/skills/pixel-benchmark/scripts/atom-portrait-placement.mjs';
import {load} from '../../../tools/workbench/frames.mjs';
import {runnerImport} from 'vite';
import {fileURLToPath} from 'node:url';
import {delta,eyelid} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe,faceExpressions}=await load('assets');
const {paintActorPortrait,sampleActorRig,facePose}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const ids=['portal_bookbinder'];
const out='art-source/characters/dot-portal-bookbinder-redesign/preview/portraits';mkdirSync(out,{recursive:true});
const c=createCanvas(400,400),ctx=c.getContext('2d'), size=170,board=createCanvas(size*5+130,size*ids.length),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const blink=faceExpressions.motion.blink,clock=blink.start-blink.offset;
const rows=[];
for(const [j,id] of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id),base=lib.cells[cell];
 const outfit=JSON.parse(readFileSync('art-source/characters/dot-portal-bookbinder-redesign/preview/outfit.json'));const recipe={...outfit,id:base.id};
 await lib.prepare(recipe.slots);const local={...sheets,assembly:withRecipe({...lib,originalCast:{...(lib.originalCast??lib.cast),[base.id]:recipe}},cell,recipe)};
 function frame(mood,elapsed,time,col){
  ctx.clearRect(0,0,400,400);assert(paintActorPortrait(ctx,local,cell,mood,'好，欢迎',elapsed,time,0,0,400),id);
  if(col!==undefined)g.drawImage(c,130+col*size,j*size,size,size);
  return ctx.getImageData(0,0,400,400).data;
 }
 const neutral=frame('speak',1,.25,0),talk=frame('speak',.018,.25,1),rest=frame('speak',.03,.25);
 const think=frame('think',1,.25,2),closed=frame('speak',1,clock,3),surprise=frame('surprise',.018,.25,4);
 // Same existing portrait coordinate mapping (real expression-authoring landmark).
 const rig=sampleActorRig(local,cell,{dir:'down',moving:false,phase:0,stride:0,time:clock},{x:0,y:0},1).live;
 const h=rig.layers.find(l=>l.name==='head'),anchors=faceExpressions.parts['face:'+recipe.slots.face];
 assert(anchors&&anchors.length===10,id);
 const [,,l,r,ey,rx,ry]=anchors,top=Math.min(...rig.layers.filter(l=>['head','hat','hair'].includes(l.name)).map(l=>l.y-l.scaleY*l.part.pivotY));
 const z=(400*.655)/(h.y-top),part=h.part;
 const eyes=[l,r].map(cx=>{
  const u=(cx*part.width/200-part.pivotX)*h.scaleX*z,v=(ey*part.height/200-part.pivotY)*h.scaleY*z;
  const x=200+u*Math.cos(h.rotation)-v*Math.sin(h.rotation),y=400*(.695+facePose('',1,clock,'speak').breath*.003)+v*Math.cos(h.rotation)+u*Math.sin(h.rotation);
  return eyelid(closed,400,x,y,rx*part.width/200*h.scaleX*z,ry*part.height/200*h.scaleY*z);
 });
 const changed=delta(neutral,talk),pause=delta(neutral,rest),moods=delta(think,surprise);
 rows.push({id,changed,pause,moods,voicePass:changed>3&&pause===0&&moods>100,blinkPass:eyes.every(e=>e.pass),eyes});
 g.fillText(id,8,j*size+40);
}
writeFileSync(out+'/portraits.png',board.toBuffer('image/png'));
writeFileSync(out+'/report.json',JSON.stringify({rows,frames:7},null,2)+'\n');console.log(rows);assert(rows.every(r=>r.voicePass&&r.blinkPass));
