// Original user-supplied full outfit recipes, actual native female host and
// all eight directions. Only the two calibrated sock binding boxes may change.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {actionPose} from '../../../.agents/skills/pixel-benchmark/scripts/atom-motion-quality.mjs';
import {silhouette} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const img=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await img('web/dawn-hero.webp'),lib=await loadAssembly(img,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await img('actors/production.webp'),assembly:lib,skins};
const source='art-source/chapter-one/A-user-five-character-atoms/',out='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';
const fits=JSON.parse(readFileSync(source+'sock-fit-overrides.json')).targets;
const recipes=JSON.parse(readFileSync(source+'candidate-recipes.json'));
const dirs=['down','se','right','ne','up','nw','left','sw'],native=['down','se','right','ne','up','ne','right','se'],actual=['down','right','right','right','up','left','left','left'];
const c=createCanvas(192,192),ctx=c.getContext('2d'),board=createCanvas(150+8*128,2*2*160),g=board.getContext('2d');
g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const sha=d=>createHash('sha256').update(d).digest('hex');
const cell=+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body==='female'),host=lib.cells[cell],rows=[];
const originals=['market_perfumer','tower_scribe'];
for(const [r,name] of originals.entries()){
 const recipe={...host,slots:recipes[name].slots};
 const sock=recipe.slots.socks;assert(fits[sock]);await lib.prepare(recipe.slots);
 const matrix={};
 for(const [side,variant] of ['before','after'].entries()){
   for(const [d,parts] of Object.entries(fits[sock]))for(const [bone,v] of Object.entries(parts))lib.items[d].socks[sock][bone].box=v[variant];
   const records={};
   for(let i=0;i<8;i++)for(const [action,phases] of Object.entries({idle:[.5],run:[.125,.25,.5,.75],walk:[.125,.375,.75]}))for(const phase of phases){
     const n=lib.bases.female.views[native[i]].frames[action]?.length;assert(n);
     const rig=sampleActorRig({...sheets,assembly:withRecipe(lib,cell,recipe)},cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,phase:0,...actionPose(action,phase,n)},{x:96,y:164},3).live;
     ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);const pix=ctx.getImageData(0,0,192,192).data;
     const key=dirs[i]+'/'+action+'/'+phase,stat=silhouette(pix,192);
     records[key]={detached:stat.detached,area:stat.area,pixels:sha(pix),nonLeg:sha(JSON.stringify(rig.layers.filter(l=>!/^(near|far)(Boot)?(Foot|Shoe)?$/.test(l.name)).map(l=>[l.name,l.x,l.y,l.rotation,l.scaleX,l.scaleY,l.part])))};
     if(action==='run'&&phase===.25){g.drawImage(c,24,54,144,126,150+i*128,(r*2+side)*160,124,145);g.fillText(dirs[i],200+i*128,(r*2+side)*160+157);}
   }
   g.fillText(name,4,(r*2+side)*160+65);g.fillText(variant,4,(r*2+side)*160+83);
   matrix[variant]=records;
 }
 let changed=0;for(const [k,a] of Object.entries(matrix.before)){const b=matrix.after[k];assert.equal(a.nonLeg,b.nonLeg,name+'/'+k+' non-leg layer changed');if(a.pixels!==b.pixels)changed++;}
 assert(changed>0);const stats=Object.fromEntries(Object.entries(matrix).map(([k,m])=>[k,{maxDetached:Math.max(...Object.values(m).map(x=>x.detached)),frames:Object.keys(m).length}]));
 rows.push({name,changed,stats,originalTextureUnchanged:true,nonLegStable:true});
}
assert.deepEqual(lib.missing,[]);
writeFileSync(out+'zip-sock-native-female.png',board.toBuffer('image/png'));
writeFileSync(out+'zip-sock-native-female.json',JSON.stringify({rows},null,2)+'\n');console.log(rows);
