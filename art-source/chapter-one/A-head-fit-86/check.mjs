import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {load} from '../../../tools/workbench/frames.mjs';

const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const json=p=>JSON.parse(readFileSync(p)), image=p=>loadImage('public/assets/'+p);
const source=json('art-source/actor-parts/bodies/profiles.json');
const baseline=process.argv.includes('--baseline');
assert.deepEqual(source,json('src/assets/atlases/bodies.json'));
for(const [k,v] of Object.entries(source))assert.equal(v.head,k==='child'||baseline?1:.86);
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,p=>json('public/assets/'+p));
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);globalThis.document=previous;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','right','right','right','up','left','left','left'];
const names=['down','se','right','ne','up','nw','left','sw'];
const headLayers=['head','hair','hat'];
const pose=(i,moving)=>({dir:dirs[i],aimAngle:((2-i)*Math.PI)/4,moving,phase:0,stride:moving?.375:0,time:.43});
const canvas=createCanvas(320,640),ctx=canvas.getContext('2d');
const out='.verify/atoms/dot-head-fit-targeted';mkdirSync(out,{recursive:true});
const hash=(x)=>createHash('sha256').update(x).digest('hex');
function render(rig) {
 ctx.clearRect(0,0,320,640);drawSkin(ctx,rig);
 return hash(ctx.getImageData(0,0,320,640).data);
}
function sample(cell,recipe,i,moving) {
 return sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,pose(i,moving),{x:160,y:600},12).live;
}
function layers(rig){return rig.layers.filter(l=>!headLayers.includes(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.alpha,l.part]);}
const cast=[];
for(const [key,recipe] of Object.entries(lib.cells)){
 const cell=+key;await lib.prepare(recipe.slots);
 const frames=[];
 for(const moving of [false,true])for(let i=0;i<8;i++){
  const rig=sample(cell,recipe,i,moving),pixels=render(rig);
  frames.push({pixels,nonHead:hash(JSON.stringify(layers(rig)))});
 }
 cast.push({id:recipe.id,body:recipe.body,frames});
}
if (baseline) {
 writeFileSync(out+'/before-cast.json',JSON.stringify(cast,null,2)+'\n');
 console.log('baseline native frames',cast.length*16);
 process.exit(0);
}
const before=json(out+'/before-cast.json'),summary=[];
for(const [i,actor] of cast.entries()){
 const old=before[i];assert.equal(actor.id,old.id);assert.equal(actor.frames.length,old.frames.length);
 let changed=0;
 for(const [j,frame] of actor.frames.entries()){
  assert.equal(frame.nonHead,old.frames[j].nonHead,actor.id+'/'+j+' non-head transforms');
  if(frame.pixels!==old.frames[j].pixels)changed++;
  if(actor.body==='child')assert.equal(frame.pixels,old.frames[j].pixels,'child render changed');
 }
 summary.push({id:actor.id,body:actor.body,changed,frames:16});
}
assert(summary.filter(a=>a.body!=='child'&&a.changed>0).length>=20);
const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='rosa');
const recipe={...lib.cells[cell],slots:{...lib.cells[cell].slots,face:'dot-rosa-face',hair:'dot-rosa-hair'}};
await lib.prepare(recipe.slots);
const part=lib.items.down.hair['dot-rosa-hair'].head,selected=[...part.box],old=[-172.5,-337,345,325];
// Original source landmarks from rosa-down-face-raw.png, not inferred from the output under test.
const regions={leftEye:[.305,.596,.13,.09],rightEye:[.714,.596,.13,.09],leftBrow:[.27,.44,.13,.035],rightBrow:[.73,.44,.13,.035],mouth:[.5,.84,.11,.035]};
function occlusion(rig) {
 const h=rig.layers.find(l=>l.name==='head'),hair=rig.layers.find(l=>l.name==='hair');
 assert(h&&hair);
 ctx.clearRect(0,0,320,640);drawSkin(ctx,{...rig,layers:[hair],trail:0,flash:0,echoes:[]});
 const p=ctx.getImageData(0,0,320,640).data;
 return Object.fromEntries(Object.entries(regions).map(([name,[cx,cy,rx,ry]])=>{
  let covered=0,total=0;
  for(let iy=-20;iy<=20;iy++)for(let ix=-20;ix<=20;ix++){
   if(ix*ix+iy*iy>400)continue;
   const u=((cx+ix/20*rx)*h.part.width-h.part.pivotX)*h.scaleX,v=((cy+iy/20*ry)*h.part.height-h.part.pivotY)*h.scaleY;
   const x=Math.round(h.x+u*Math.cos(h.rotation)-v*Math.sin(h.rotation)),y=Math.round(h.y+u*Math.sin(h.rotation)+v*Math.cos(h.rotation));
   assert(x>=0&&x<320&&y>=0&&y<640);total++;if(p[(y*320+x)*4+3]>=128)covered++;
  }
  return [name,+(covered/total).toFixed(3)];
 }));
}
const board=createCanvas(3*220,275),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='15px sans-serif';
const measurements={};
for(const [i,[name,box]] of [['before',old],['after',selected],['negative: smaller/lower',[-146.625,-319,293.25,276.25]]].entries()){
 part.box=box;
 const rig=sample(cell,recipe,0,false);
 measurements[name]=occlusion(rig);render(rig);
 g.drawImage(canvas,80,200,160,195,i*220+10,20,200,230);g.fillText(name,i*220+10,17);
}
part.box=selected;
const pass=m=>m.leftEye<=.1&&m.rightEye<=.1&&m.mouth<=.02;
assert(!pass(measurements.before)&&pass(measurements.after)&&!pass(measurements['negative: smaller/lower']));
assert.equal(lib.missing.length,0);
writeFileSync(out+'/review.png',board.toBuffer('image/png'));
writeFileSync(out+'/report.json',JSON.stringify({purpose:'Targeted native fit pilot; thresholds calibrated for normal forward-facing Rosa, not a global hair style rule',base:'42aee732',regions,measurements,cast:summary},null,2)+'\n');
console.log({nativeFrames:summary.length*32,actors:summary.length,adultChanged:summary.filter(a=>a.body!=='child'&&a.changed>0).length,unchanged:summary.filter(a=>a.changed===0),measurements});
