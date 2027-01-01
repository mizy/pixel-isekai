// Native same-pose review. Old and new bindings render the exact same source;
// no candidate cast changes are persisted.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {visibilitySampler,regionsFromExpression} from '../../../.agents/skills/pixel-benchmark/scripts/atom-visibility.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const c=createCanvas(320,640),ctx=c.getContext('2d'),vis=visibilitySampler(drawSkin);
const names=['down','se','right','ne','up','nw','left','sw'],native=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'];
const variants=[{label:'female standard',id:'aila',face:undefined},{label:'Aila paired face',id:'aila',face:'dot-aila-face'},{label:'sturdy standard',id:'balo',face:undefined}];
const old=[-187.5,-343,375,366],updated=[-225,-327,450,366];
const board=createCanvas(154+8*132,3*2*169),g=board.getContext('2d');
g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';g.fillStyle='white';
const out='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';mkdirSync(out,{recursive:true});
const part=(await lib.prepare({hair:'dot-aila-hair'}),lib.items.down.hair['dot-aila-hair'].head);
assert.deepEqual(part.box,updated);
const sha=d=>createHash('sha256').update(d).digest('hex');
const expr=JSON.parse(readFileSync('src/assets/atlases/face-expressions.json')).parts;
const records=[];
for(const [j,v] of variants.entries()){
 const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===v.id),original=lib.cells[cell],recipe={...original,slots:{...original.slots,hat:'none',hair:'dot-aila-hair',...(v.face?{face:v.face}:{})}};
 await lib.prepare(recipe.slots);
 const actions={idle:[.5],run:[.125,.375,.75],attack:[0,.5,1]};
 const hashes={},measurements={};
 for(const [k,[name,box]] of [['before',old],['after',updated]].entries()){
   part.box=box;hashes[name]={};const y=(j*2+k)*169;
   g.fillText(v.label,8,y+60);g.fillText(name,8,y+80);
   for(let i=0;i<8;i++)for(const [action,phases] of Object.entries(actions))for(const phase of phases){
     const body=original.body==='sturdy'?'male':original.body;
     const n=lib.bases[body].views[native[i]].frames[action]?.length;assert(n);
     const pose={dir:actual[i],aimAngle:((2-i)*Math.PI)/4,phase:0,...actionPose(action,phase,n)};
     const rig=sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,pose,{x:160,y:600},12).live;
     ctx.clearRect(0,0,320,640);drawSkin(ctx,rig);
     const data=ctx.getImageData(0,0,320,640).data;
     const key=names[i]+'/'+action+'/'+phase;
     hashes[name][key]={image:sha(data),nonHair:sha(JSON.stringify(rig.layers.filter(l=>l.name!=='hair').map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.alpha,l.part])))};
     if(action==='idle'){
       g.drawImage(c,35,130,250,480,154+i*132,y,122,149);
       g.fillText(names[i],154+i*132+40,y+162);
       if(i===0)measurements[name]=vis(rig,regionsFromExpression(expr[v.face?'face:'+v.face:body]),['hair']).regions;
     }
   }
 }
 let changed=0,identical=0;
 for(const [key,a] of Object.entries(hashes.before)){const b=hashes.after[key];assert.equal(a.nonHair,b.nonHair,key+' non-hair layer changed');if(key.startsWith('down/')){assert.notEqual(a.image,b.image,key);changed++;}else{assert.equal(a.image,b.image,key);identical++;}}
 records.push({variant:v.label,frames:2*(changed+identical),repairedFront:changed,otherDirectionsIdentical:identical,measurements});
}
part.box=updated;assert.deepEqual(lib.missing,[]);
writeFileSync(out+'aila-native-eight-direction.png',board.toBuffer('image/png'));
writeFileSync(out+'aila-native-eight-direction.json',JSON.stringify({old,updated,records,sourceTextureUnchanged:true,castUnchanged:true},null,2)+'\n');
console.log(records.map(({variant,frames,otherDirectionsIdentical,measurements})=>({variant,frames,otherDirectionsIdentical,before:Object.fromEntries(Object.entries(measurements.before).map(([k,v])=>[k,v.occluded])),after:Object.fromEntries(Object.entries(measurements.after).map(([k,v])=>[k,v.occluded]))})));
