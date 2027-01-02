// Native before/after across supported action poses; guard against changes
// to the head/legs/weapon/unrelated layers; measure physical cloth seams.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {rasterizer,union,distance} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {armReview} from '../../../.agents/skills/pixel-benchmark/scripts/atom-arms.mjs';
import {actionPose,motionProfiles,phaseList} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const native=['down','se','right','ne','up','ne','right','se'],dirs=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'];
const raster=rasterizer(drawSkin),c=createCanvas(192,192),ctx=c.getContext('2d');
const root='art-source/chapter-one/A-atom-benchmark-v2-repair/',fit=JSON.parse(readFileSync(root+'coat-fit.json')).targets;
const hosts=['male','female','sturdy'].map(body=>({cell:+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body),label:body}));
const miraCell=+Object.keys(lib.cells).find(k=>lib.cells[k].id==='mira');
const cases=['mage-coat','mira'].flatMap(id=>hosts.map(h=>({...h,id}))).concat([{cell:miraCell,label:'official Mira',id:'mira',official:true}]);
const board=createCanvas(175+8*140,cases.length*2*160),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const apply=(id,variant)=>{for(const [d,parts] of Object.entries(fit[id]))for(const [bone,v] of Object.entries(parts)){
 const p=lib.items[d].coat[id][bone];p.box=v[variant].box;if(Number.isFinite(v[variant].shoulderX))p.shoulderX=v[variant].shoulderX;
}};
for(const [id,views] of Object.entries(fit)){await lib.prepare({coat:id});for(const [d,bones] of Object.entries(views))for(const [bone,v] of Object.entries(bones)){const p=lib.items[d].coat[id][bone];assert.deepEqual(p.box,v.after.box);if(Number.isFinite(v.after.shoulderX))assert.equal(p.shoulderX,v.after.shoulderX);}}
const sha=d=>createHash('sha256').update(d).digest('hex');
function contact(a,b){if(!a?.size||!b?.size)return null;let min=Infinity;for(const p of a){if(b.has(p))return 0;min=Math.min(min,distance(b,p%192+.5,Math.floor(p/192)+.5));}return Math.max(0,min-1);}
function seam(rig,i){const f=raster(rig),torso=union(f,'body','skirt','scarf','nearCoat','farCoat'),out={};const ar=armReview(f,dirs[i],true);
for(const side of ['near','far']){const a=f.groups[side+'Arm'],h=f.groups[side+'Hand'];out[side]={body:contact(a,torso),hand:contact(a,h),anchorShoulder:ar.arms[side]?.shoulderGap,anchorJoint:ar.arms[side]?.jointGap};}
return out;}
const snapshots=[];
for(const [j,v] of cases.entries()){
 const host=lib.cells[v.cell],slots=v.official?{...host.slots,coat:v.id}:{coat:v.id};
 await lib.prepare(slots);const matrix={};
 for(const [k,variant] of ['before','after'].entries()){
  apply(v.id,variant);const results={};const y=(j*2+k)*160;
  g.fillText(v.id+': '+v.label,5,y+62);g.fillText(variant,5,y+80);
  for(let i=0;i<8;i++)for(const action of Object.keys(motionProfiles.batch)){
   const base=host.body==='sturdy'?'male':host.body,n=lib.bases[base].views[native[i]].frames[action]?.length;if(!n)continue;
   const phases=phaseList(action,'batch',n);
   for(const [f,phase] of phases.entries()){
    const rig=sampleActorRig({...sheets,assembly:withRecipe(lib,v.cell,{...host,slots})},v.cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,...actionPose(action,phase,n)},{x:96,y:164},3).live;
    ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);const pixels=ctx.getImageData(0,0,192,192).data;
    const key=dirs[i]+'/'+action+'/'+f;results[key]={hash:sha(pixels),seam:seam(rig,i),unrelated:sha(JSON.stringify(rig.layers.filter(l=>!['body','scarf','nearCoat','farCoat','nearArm','farArm','nearHand','farHand'].includes(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part])))};
    if(action==='run'&&f===1){g.drawImage(c,25,40,142,142,175+i*140,y,135,145);g.fillText(dirs[i],225+i*140,y+157);}
   }
  }matrix[variant]=results;
 }
 let changed=0;const before=[],after=[],worse=[],remaining=[];let unrelated=0;
 for(const [key,a] of Object.entries(matrix.before)){const b=matrix.after[key];if(a.hash!==b.hash)changed++;if(a.unrelated!==b.unrelated)unrelated++;for(const side of ['near','far'])for(const site of ['body','hand']){const x=a.seam[side][site],z=b.seam[side][site];if(x!=null&&z!=null){before.push(x);after.push(z);if(z>x+1)worse.push({key,side,site,before:x,after:z});if(z>1)remaining.push({key,side,site,before:x,after:z});}}}
 const record={target:v.id,host:v.label,frames:Object.keys(matrix.before).length,changed,unrelated,contacts:before.length,beforeWorst:Math.max(...before),afterWorst:Math.max(...after),beforeSeparated:before.filter(x=>x>1).length,afterSeparated:after.filter(x=>x>1).length,worseCount:worse.length,worse:worse.slice(0,20),remaining:remaining.slice(0,30)};
 snapshots.push(record);
 assert.equal(unrelated,0);assert.equal(record.afterSeparated,0);assert.equal(record.worseCount,0);
}
for(const id of Object.keys(fit))apply(id,'after');
writeFileSync(root+'preview/coat-native-before-after.png',board.toBuffer('image/png'));
writeFileSync(root+'preview/coat-native-before-after.json',JSON.stringify({snapshots},null,2)+'\n');
console.log(snapshots.map(({target,host,frames,contacts,beforeWorst,afterWorst,beforeSeparated,afterSeparated,worseCount})=>({target,host,frames,contacts,beforeWorst,afterWorst,beforeSeparated,afterSeparated,worseCount})));
