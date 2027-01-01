// Four-way independent controls, exact native run pose; no shared-runtime patches.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {silhouette} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
import {rasterizer,bounds} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const dirs=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'];
const raster=rasterizer(drawSkin),c=createCanvas(192,192),ctx=c.getContext('2d');
const board=createCanvas(260+4*170,(process.argv.includes('--full-catalogue')?4:6)*180),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.fillStyle='white';g.font='13px sans-serif';
const fullCatalogue=process.argv.includes('--full-catalogue');
const cases=fullCatalogue?[
 {body:'male',direction:'se',socks:'navy',shoes:'dot-pip-shoes'},
 {body:'male',direction:'se',socks:'zip-forest-scout-socks',shoes:'dot-pip-shoes'},
 {body:'female',direction:'ne',socks:'navy',shoes:'dot-pip-shoes'},
 {body:'sturdy',direction:'se',socks:'zip-forest-scout-socks',shoes:'dot-pip-shoes'}
]:[
 {body:'male',direction:'down',socks:'dawn',shoes:'dot-farmer-shoes'},
 {body:'male',direction:'down',socks:'dawn',shoes:'dot-balo-shoes'},
 {body:'male',direction:'se',socks:'dawn',shoes:'dawn'},
 {body:'male',direction:'se',socks:'zip-market-perfumer-socks',shoes:'dot-forest_hunter-shoes'},
 {body:'male',direction:'se',socks:'zip-tower-scribe-socks',shoes:'dot-pip-shoes'},
 {body:'female',direction:'se',socks:'dawn',shoes:'dot-balo-shoes'}
];
const out='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';mkdirSync(out,{recursive:true});
const suffix=(fullCatalogue?'-full-catalogue':'')+(process.argv.includes('--after')?'-after':'');
function sample(body,slots,i){const cell=+Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body);
return sampleActorRig({...sheets,assembly:withRecipe(lib,cell,{...lib.cells[cell],slots})},cell,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,moving:true,sprint:true,phase:0,stride:.25,time:0},{x:96,y:164},3).live;}
function render(rig){ctx.clearRect(0,0,192,192);drawSkin(ctx,rig);return silhouette(ctx.getImageData(0,0,192,192).data,192);}
function layerSummary(rig){const f=raster(rig);const side={};for(const k of ['near','far']){
 const rows=f.layers.filter(x=>x.layer.name.startsWith(k)&&/^(near|far)(Boot)?(Foot|Shoe)?$/.test(x.layer.name));
 side[k]=rows.map(x=>({name:x.layer.name,x:x.layer.x,y:x.layer.y,rotation:x.layer.rotation,scaleX:x.layer.scaleX,scaleY:x.layer.scaleY,mask:bounds(x.mask),binding:x.layer.binding,alpha:x.mask.size}));
 }return side;}
const records=[];
for(const [r,a] of cases.entries()){
 const standard=a.body==='male'?{socks:'dot-ranger-socks',shoes:'dot-ranger-shoes'}:{socks:'navy',shoes:'dot-rena-shoes'};
 const choices=[['standard pair',standard],['shoe swap only',{...standard,shoes:a.shoes}],['sock swap only',{...standard,socks:a.socks}],['both swaps',{socks:a.socks,shoes:a.shoes}]];
 const frames=[];
 for(const [k,[label,slots]] of choices.entries()){
   await lib.prepare(slots);
   const directions=[];
   for(let i=0;i<8;i++){const rig=sample(a.body,slots,i),s=render(rig);directions.push({direction:dirs[i],detached:s.detached,area:s.area,layers:layerSummary(rig)});
     if(dirs[i]===a.direction){const x=260+k*170,y=r*180;g.drawImage(c,26,54,140,126,x,y,165,148);g.fillText(label,x+5,y+154);g.fillText('detached '+(s.detached*100).toFixed(2)+'%',x+5,y+170);}
   }frames.push({label,slots,directions});
 }
 g.fillText(a.body+' · '+a.direction,8,r*180+30);g.fillText(a.socks,8,r*180+54);g.fillText(a.shoes,8,r*180+78);
 records.push({...a,standard,frames});
}
assert.deepEqual(lib.missing,[]);
writeFileSync(out+'footwear-four-way'+suffix+'.png',board.toBuffer('image/png'));
writeFileSync(out+'footwear-four-way'+suffix+'.json',JSON.stringify({purpose:'Existing candidate controls, not a new approval; same native renderer, exact run phase and all eight directions.',records},null,2)+'\n');
for(const r of records)console.log(r.body,r.direction,r.socks,r.shoes,r.frames.map(f=>[f.label,+(100*f.directions.find(d=>d.direction===r.direction).detached).toFixed(2),+(100*Math.max(...f.directions.map(d=>d.detached))).toFixed(2)]));
