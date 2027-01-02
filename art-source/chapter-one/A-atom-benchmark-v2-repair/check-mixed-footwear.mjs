// Protect the exact existing fitted protagonist in all supported native motion
// frames before changing only his reusable mixed-gear fallback sock binding.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {actionPose,phaseList,motionProfiles} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
import {silhouette} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
import {rasterizer,distance} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const img=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await img('web/dawn-hero.webp'),lib=await loadAssembly(img,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await img('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'],native=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'];
const c=createCanvas(192,192),ctx=c.getContext('2d'),board=createCanvas(150+8*128,10*2*160),g=board.getContext('2d');
g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const sha=d=>createHash('sha256').update(d).digest('hex');
const raster=rasterizer(drawSkin);
function seam(rig){
 const fr=raster(rig),out={};
 for(const side of ['near','far']){
   const socks=new Set(),shoes=new Set();
   for(const row of fr.layers){if(!row.layer.name.startsWith(side))continue;
     const target=/Shoe$/.test(row.layer.name)?shoes:/^(near|far)(Boot)?(?:Foot)?$/.test(row.layer.name)?socks:null;
     if(target)for(const px of row.mask)target.add(px);
   }
   if(!socks.size||!shoes.size){out[side]=null;continue;}
   let best=Infinity;for(const px of shoes)best=Math.min(best,distance(socks,px%192+.5,Math.floor(px/192)+.5));
   out[side]=Math.max(0,best-1);
 }return out;
}
const out='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';mkdirSync(out,{recursive:true});
const heroCell=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='hero-four'),generic=+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body==='male');
const roland=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='roland'),bain=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='bain'),female=+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body==='female'),sturdy=+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body==='sturdy');
const cases=[{label:'native protagonist matched',cell:heroCell,slots:lib.cells[heroCell].slots,protect:true},
 {label:'Dawn + ranger shoes',cell:generic,slots:{socks:'dawn',shoes:'dot-ranger-shoes'}},
 {label:'Dawn + farmer shoes',cell:generic,slots:{socks:'dawn',shoes:'dot-farmer-shoes'}},
 {label:'Dawn + Balo shoes',cell:generic,slots:{socks:'dawn',shoes:'dot-balo-shoes'}},
 {label:'original Roland outfit',cell:roland,slots:lib.cells[roland].slots},
 {label:'original Bain outfit',cell:bain,slots:lib.cells[bain].slots},
 {label:'Ranger socks + Dawn shoes',cell:generic,slots:{socks:'dot-ranger-socks',shoes:'dawn'}},
 {label:'Generic Dawn complete pair',cell:generic,slots:{socks:'dawn',shoes:'dawn'}},
 {label:'Female + Dawn shoes',cell:female,slots:{socks:'navy',shoes:'dawn'}},
 {label:'Sturdy + Dawn shoes',cell:sturdy,slots:{socks:'dot-ranger-socks',shoes:'dawn'}}];
await lib.prepare({socks:'dawn'});await lib.prepare({socks:'dot-ranger-socks'});
const fits=JSON.parse(readFileSync('art-source/chapter-one/A-atom-benchmark-v2-repair/mixed-footwear-fit.json')).targets;
for(const [key,views] of Object.entries(fits)){const [slot,id]=key.split('/');await lib.prepare({[slot]:id});for(const [d,bones] of Object.entries(views))for(const [bone,v] of Object.entries(bones))if(!process.argv.includes('--trial'))assert.deepEqual(lib.items[d][slot][id][bone].box,v.after);}
function apply(variant){
 for(const [key,views] of Object.entries(fits)){const [slot,id]=key.split('/');for(const [d,bones] of Object.entries(views))for(const [bone,v] of Object.entries(bones))lib.items[d][slot][id][bone].box=v[variant];}
}
const snapshots=[];
for(const [r,v] of cases.entries()){
 const recipe={...lib.cells[v.cell],slots:v.slots};await lib.prepare(recipe.slots);
 const variants={};
 for(const [k,label] of ['before','after'].entries()){
  apply(label);
  const results={};
  for(let i=0;i<8;i++)for(const action of Object.keys(motionProfiles.full)){
   const count=lib.bases[recipe.body==='female'?'female':'male'].views[native[i]].frames[action]?.length;if(!count)continue;
   const phases=v.protect?phaseList(action,'full',count):phaseList(action,'batch',count);
   for(const [f,phase] of phases.entries()){
    const rig=sampleActorRig({...sheets,assembly:withRecipe(lib,v.cell,recipe)},v.cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,...actionPose(action,phase,count)},{x:96,y:164},3).live;
    ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);const pixels=ctx.getImageData(0,0,192,192).data,stats=silhouette(pixels,192);
    const key=dirs[i]+'/'+action+'/'+f;
    results[key]={hash:sha(pixels),detached:stats.detached,seam:v.protect?{}:seam(rig),nonLeg:sha(JSON.stringify(rig.layers.filter(l=>!/^(near|far)(Boot)?(Foot|Shoe)?$/.test(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part])))};
    if(action==='run'&&f===Math.floor(phases.length*.25)){g.drawImage(c,24,54,144,126,150+i*128,(r*2+k)*160,124,145);g.fillText(dirs[i],200+i*128,(r*2+k)*160+157);}
   }
  }
  g.fillText(v.label,4,(r*2+k)*160+65);g.fillText(label,4,(r*2+k)*160+83);variants[label]=results;
 }
 let different=0,nonLegChanges=0;const changed=[],seamBefore=[],seamAfter=[],worse=[];
 for(const [key,a] of Object.entries(variants.before)){const b=variants.after[key];if(a.hash!==b.hash){different++;changed.push(key);}if(a.nonLeg!==b.nonLeg)nonLegChanges++;
 for(const side of ['near','far'])if(a.seam[side]!=null&&b.seam[side]!=null){seamBefore.push(a.seam[side]);seamAfter.push(b.seam[side]);if(b.seam[side]>a.seam[side]+.25)worse.push({key,side,before:a.seam[side],after:b.seam[side]});}}
 const result={label:v.label,protected:v.protect,frames:Object.keys(variants.before).length,different,nonLegChanges,beforeWorst:Math.max(...Object.values(variants.before).map(a=>a.detached)),afterWorst:Math.max(...Object.values(variants.after).map(a=>a.detached)),seam:{observed:seamBefore.length,beforeWorst:seamBefore.length?Math.max(...seamBefore):null,afterWorst:seamAfter.length?Math.max(...seamAfter):null,beforeSeparated:seamBefore.filter(x=>x>1).length,afterSeparated:seamAfter.filter(x=>x>1).length,worse:worse.slice(0,30)},changed:changed.slice(0,30)};
 snapshots.push(result);
}
apply('after');
assert.equal(snapshots[0].different,0,'matched hero must be unchanged');
for(const r of snapshots.slice(1))assert.equal(r.nonLegChanges,0);
for(const r of snapshots.slice(1)){if(!process.argv.includes('--trial')){assert.equal(r.seam.afterWorst,0);assert.equal(r.seam.worse.length,0);}}
assert.deepEqual(lib.missing,[]);writeFileSync(out+'dawn-sole-native-control.png',board.toBuffer('image/png'));
writeFileSync(out+'dawn-sole-native-control.json',JSON.stringify({fits,snapshots},null,2)+'\n');console.log(snapshots);
