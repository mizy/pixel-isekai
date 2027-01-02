import {headOutput} from '../../../.agents/skills/pixel-benchmark/scripts/atom-head-output.mjs';
// Intended repo path art-source/chapter-one/A-fourth-heads-throughput-v2/native-check.mjs
// Run in pixel-isekai root. Actual game renderer, same pose before/after; no cast mutation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p), json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const previous=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
let skin;try{skin=bindHero(hero);}finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const ids=['lily','nico'];
const directions=['down','se','right','ne','up','nw','left','sw'];
const actual=['down','right','right','right','up','left','left','left'];
const native=['down','se','right','ne','up','ne','right','se'];
const actions={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]};
const out=headOutput(process.env.DOT_HEAD_RUN,'art-source/chapter-one/A-fourth-heads-throughput-v2/preview');mkdirSync(out,{recursive:true});
const c=createCanvas(320,640),ctx=c.getContext('2d');
const records=[],beforeAfter=createCanvas(8*112+160,ids.length*2*156),g=beforeAfter.getContext('2d');
g.fillStyle='#20304a';g.fillRect(0,0,beforeAfter.width,beforeAfter.height);g.font='13px sans-serif';g.fillStyle='white';
const sha=data=>createHash('sha256').update(data).digest('hex');
const bodyLayers=l=>l.layers.filter(v=>!['head','nod','hair','hat'].includes(v.name)).map(v=>[v.name,v.x,v.y,v.rotation,v.scaleX,v.scaleY,v.alpha,v.part]);
function render(cell,recipe,dir,action,phase){
 const body=recipe.body==='sturdy'?'male':recipe.body==='child'?'female':recipe.body;
 const n=lib.bases[body].views[native[dir]].frames[action]?.length;
 assert(n,'native action missing '+recipe.id+'/'+action);
 const pose={dir:actual[dir],aimAngle:((2-dir)*Math.PI/4),phase:0,...actionPose(action,phase,n)};
 const leveled=withRecipe(lib,cell,recipe);
 const rig=sampleActorRig({...sheets,assembly:leveled},cell,pose,{x:160,y:600},12).live;
 assert(rig&&rig.layers.length);
 ctx.clearRect(0,0,320,640);drawSkin(ctx,rig);
 const data=ctx.getImageData(0,0,320,640).data;
 let minX=320,minY=640,maxX=-1,maxY=-1;
 for(let y=0;y<640;y++)for(let x=0;x<320;x++){if(data[(y*320+x)*4+3]>=128){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
 assert(maxX>=minX&&maxY>=minY,'empty frame');
 return {rig,hash:sha(data),bounds:[minX,minY,maxX,maxY]};
}
const castBefore=sha(readFileSync('public/assets/actors/cast.json'));
for(const [index,id] of ids.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===id);assert(Number.isFinite(cell),id);
 const original=lib.cells[cell],recipe={...original,slots:{...original.slots,face:'dot-'+id+'-face',hair:'dot-'+id+'-hair'}};
 await lib.prepare(original.slots);await lib.prepare(recipe.slots);
 let count=0,changed=0,faceVisible=0,hairVisible=0,bodyStable=0,hatPresent=0;const actionRows=[];
 for(let dir=0;dir<8;dir++)for(const [action,phases] of Object.entries(actions)){
  const hashes=[];
  for(const phase of phases){
   const a=render(cell,original,dir,action,phase);
   if(action==='idle'&&phase===.5){g.drawImage(c,45,120,230,470,160+dir*112,index*312,112,150);}
   const b=render(cell,recipe,dir,action,phase);
   if(action==='idle'&&phase===.5){g.drawImage(c,45,120,230,470,160+dir*112,index*312+156,112,150);}
   count++;if(a.hash!==b.hash)changed++;hashes.push(b.hash);
   const same=JSON.stringify(bodyLayers(a.rig))===JSON.stringify(bodyLayers(b.rig));if(same)bodyStable++;
   const face=lib.items[native[dir]].face[recipe.slots.face].head,hair=lib.items[native[dir]].hair[recipe.slots.hair].head;
   if(b.rig.layers.some(l=>sourceMatch(l,face)))faceVisible++;
   if(b.rig.layers.some(l=>sourceMatch(l,hair)))hairVisible++;
   if(b.rig.layers.some(l=>l.name==='hat'))hatPresent++;
  }
  actionRows.push({dir:directions[dir],action,unique:new Set(hashes).size});
 }
 g.fillText(id,10,index*312+64);g.fillText(original.body+' / old',10,index*312+84);
 g.fillText(id,10,index*312+220);g.fillText(original.body+' / candidate',10,index*312+240);
 // A hat intentionally hiding hair is reported, not an unobservable "pass".
 assert(faceVisible===count,id+' candidate face not present in native frame');
 assert(changed>0,id+' candidate never changed the result');
 records.push({id,body:original.body,originalSlots:original.slots,candidateSlots:recipe.slots,frames:count*2,compared:count,changed,faceVisible,hairVisible,bodyStable,hatPresent,actionRows});
}
assert.equal(sha(readFileSync('public/assets/actors/cast.json')),castBefore);
assert.deepEqual(lib.missing,[]);
writeFileSync(out+'/native-role-comparison.png',beforeAfter.toBuffer('image/png'));
writeFileSync(out+'/report.json',JSON.stringify({actors:records,frames:records.reduce((n,a)=>n+a.frames,0),castUnchanged:true},null,2)+'\n');
console.log(records.map(a=>({id:a.id,body:a.body,frames:a.frames,face:a.faceVisible,hair:a.hairVisible,changed:a.changed,bodyStable:a.bodyStable,hat:a.hatPresent})));
