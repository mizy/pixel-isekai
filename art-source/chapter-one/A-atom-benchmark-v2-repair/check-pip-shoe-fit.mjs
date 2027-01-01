// Full-catalogue pairing uncovered a short shoe/sock interface failure.
// Candidate binding fit is evaluated on actual native poses and original NPCs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {rasterizer,distance} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
import {actionPose,phaseList,motionProfiles} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'],native=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'];
const c=createCanvas(192,192),ctx=c.getContext('2d'),raster=rasterizer(drawSkin),root='art-source/chapter-one/A-atom-benchmark-v2-repair/',fit=JSON.parse(readFileSync(root+'pip-shoe-fit.json')).target;
const id='dot-pip-shoes';await lib.prepare({shoes:id});
for(const [d,parts] of Object.entries(fit))for(const [bone,v] of Object.entries(parts)){const p=lib.items[d].shoes[id][bone];assert.deepEqual(p.box,v.after.box);assert.equal(p.hideBelow,v.after.hideBelow);}
const cases=['male','female','sturdy'].flatMap(body=>['navy','zip-forest-scout-socks'].map(socks=>({cell:+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body),label:body+'/'+socks,slots:{socks,shoes:id}})));
for(const role of ['pip','tom','portal_bookbinder']){const cell=+Object.keys(lib.cells).find(k=>lib.cells[k].id===role);if(Number.isFinite(cell)&&lib.cells[cell].slots.shoes===id)cases.push({cell,label:role,slots:lib.cells[cell].slots});}
const board=createCanvas(190+8*132,cases.length*2*155),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';g.fillStyle='white';
function apply(v){for(const [d,parts] of Object.entries(fit))for(const [b,record] of Object.entries(parts)){const p=lib.items[d].shoes[id][b];p.box=record[v].box;p.hideBelow=record[v].hideBelow;}}
const sha=d=>createHash('sha256').update(d).digest('hex');
function seam(rig,i){const fr=raster(rig),pieces=lib.items[native[i]].shoes[id],out={};
for(const [bone,p] of Object.entries(pieces)){const side=bone.startsWith('near')?'near':'far',shoe=new Set(),sock=new Set();
 for(const row of fr.layers){if(sourceMatch(row.layer,p,bone))for(const px of row.mask)shoe.add(px);else if(row.layer.name===side||row.layer.name===side+'Boot'||row.layer.name===side+'Foot'||row.layer.name===side+'BootFoot')for(const px of row.mask)sock.add(px);}
 if(!shoe.size||!sock.size){out[bone]=null;continue;}
 let min=Infinity;for(const x of shoe){min=Math.min(min,distance(sock,x%192+.5,Math.floor(x/192)+.5));if(min===0)break;}
 out[bone]=Math.max(0,min-1);
}
return out;}
const records=[];
for(const [j,x] of cases.entries()){
 const host=lib.cells[x.cell],recipe={...host,slots:x.slots},body=host.body==='sturdy'?'male':host.body;
 await lib.prepare(recipe.slots);const variants={};
 for(const [k,v] of ['before','after'].entries()){apply(v);const rows={};
  const y=(j*2+k)*155;g.fillText(x.label,8,y+57);g.fillText(v,8,y+75);
  for(let i=0;i<8;i++)for(const a of Object.keys(motionProfiles.batch)){
   const count=lib.bases[body].views[native[i]].frames[a]?.length;if(!count)continue;
   for(const [f,phase] of phaseList(a,'batch',count).entries()){
    const rig=sampleActorRig({...sheets,assembly:withRecipe(lib,x.cell,recipe)},x.cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,...actionPose(a,phase,count)},{x:96,y:164},3).live;
    ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);const pix=ctx.getImageData(0,0,192,192).data;
    rows[dirs[i]+'/'+a+'/'+f]={seam:seam(rig,i),hash:sha(pix),nonLeg:sha(JSON.stringify(rig.layers.filter(l=>!/^(near|far)(Boot)?(Foot|Shoe)?$/.test(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part])))};
    if(a==='run'&&f===1){g.drawImage(c,24,54,144,126,190+i*132,y,128,140);g.fillText(dirs[i],230+i*132,y+152);}
   }
  }variants[v]=rows;
 }
 let changed=0;const before=[],after=[],worse=[];for(const [k,a] of Object.entries(variants.before)){const b=variants.after[k];assert.equal(a.nonLeg,b.nonLeg);if(a.hash!==b.hash)changed++;for(const [bone,x] of Object.entries(a.seam)){const y=b.seam[bone];if(x!=null&&y!=null){before.push(x);after.push(y);if(y>x+1)worse.push({k,bone,x,y});}}}
 const rec={label:x.label,frames:Object.keys(variants.before).length,changed,comparisons:before.length,beforeWorst:Math.max(...before),afterWorst:Math.max(...after),beforeSeparated:before.filter(v=>v>1).length,afterSeparated:after.filter(v=>v>1).length,worse};assert.equal(rec.afterWorst,0);assert.equal(worse.length,0);records.push(rec);
}
apply('after');assert.deepEqual(lib.missing,[]);
writeFileSync(root+'preview/pip-shoe-native-control.png',board.toBuffer('image/png'));
writeFileSync(root+'preview/pip-shoe-native-control.json',JSON.stringify({records},null,2)+'\n');
console.log(records.map(r=>[r.label,r.frames,r.beforeSeparated,r.afterSeparated,r.beforeWorst,r.afterWorst,r.worse.length]));
