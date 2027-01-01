// Reproduce the exact worst run pose from the quality report, with bare
// control and target-layer diagnostic masks. No production assets edited.
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from '../../../tools/workbench/frames.mjs';
import {bounds,rasterizer,union} from '../../../.agents/skills/pixel-benchmark/scripts/atom-layers.mjs';
import {sourceMatch} from '../../../.agents/skills/pixel-benchmark/scripts/atom-registration.mjs';
import {interfaceBands} from '../../../.agents/skills/pixel-benchmark/scripts/atom-material-quality.mjs';
import {silhouette} from '../../../.agents/skills/pixel-benchmark/scripts/atom-metrics.mjs';
const report=JSON.parse(readFileSync(process.argv[2]??'.verify/atoms/dot-v2-aila-library/quality.json'));
const {loadAssembly,bindHero,bindResidentLibrary,withRecipe}=await load('assets');
const {sampleActorRig,drawSkin}=await load('animation');
const image=p=>loadImage('public/assets/'+p),json=p=>JSON.parse(readFileSync('public/assets/'+p));
const hero=await image('web/dawn-hero.webp'),lib=await loadAssembly(image,json);
const prev=globalThis.document;globalThis.document={createElement:()=>createCanvas(1,1)};
const skin=bindHero(hero);if(prev===undefined)delete globalThis.document;else globalThis.document=prev;
const skins=bindResidentLibrary(skin);skins[0]=skin;
const sheets={hero,skill:hero,production:await image('actors/production.webp'),assembly:lib,skins};
const native=['down','se','right','ne','up','ne','right','se'],directions=['down','se','right','ne','up','nw','left','sw'],actual=['down','right','right','right','up','left','left','left'];
const raster=rasterizer(drawSkin),canvas=createCanvas(192,192),c=canvas.getContext('2d');
const out='art-source/chapter-one/A-atom-benchmark-v2-repair/preview/';mkdirSync(out,{recursive:true});
const rows=[];const byKey=new Map();
function hostFor(body){return +Object.keys(lib.cells).find(k=>+k>1&&lib.cells[k].body===body);}
function sample(host,slots,i){return sampleActorRig({...sheets,assembly:withRecipe(lib,host,{...lib.cells[host],slots})},host,{dir:actual[i],aimAngle:(2-i)*Math.PI/4,moving:true,sprint:true,phase:0,stride:.25,time:0},{x:96,y:164},3).live;}
function nativeImage(rig){c.clearRect(0,0,192,192);drawSkin(c,rig);return c.getImageData(0,0,192,192).data;}
function append(a,m){if(!m?.worst||!m.worst.sample.includes('/run:.25/'))return;const k=a.slot+'/'+a.id+' '+m.id;if(byKey.has(k))return;const tag=m.worst.sample.split('/run:.25/');const s=tag[0].split('/');const d=s.pop(),body=s.pop(),pair=s.join('/');const i=directions.indexOf(d);if(i<0||!body)return;const slot={[a.slot]:a.id};let combo=null;
if(m.id==='assembly.compatibility'){combo=Object.fromEntries(pair.split(' + ').map(x=>x.split('/')));if(!combo[a.slot])return;}
rows.push({slot:a.slot,id:a.id,metric:m.id,metricScore:m.score,sample:m.worst.sample,value:m.worst.value,body,direction:d,i,host:hostFor(body),bone:tag[1].split('/')[0],slots:slot,combo});byKey.set(k,true);}
for(const a of report.assets.filter(x=>!x.candidateEligible)){
 const dim=a.belowFloor[0]?.dimension;const metrics=a.dimensions[dim]?.metrics??[];
 for(const m of metrics.filter(x=>x.score<85&&x.worst))append(a,m);
}
assert(rows.length>0);
const board=createCanvas(315+4*170,rows.length*184),g=board.getContext('2d');g.fillStyle='#20304a';g.fillRect(0,0,board.width,board.height);g.font='13px sans-serif';
const tmp=createCanvas(192,192),t=tmp.getContext('2d');function paint(rig,x,y){nativeImage(rig);g.drawImage(canvas,25,54,142,126,x,y,165,146);}
function overlay(frame,control,row,x,y){const p=lib.items[native[row.i]][row.slot][row.id];const mask=new Set();
for(const layer of frame.layers)if(Object.entries(p).some(([bone,piece])=>sourceMatch(layer.layer,piece,bone)))for(const px of layer.mask)mask.add(px);
const im=t.createImageData(192,192),standard=union(control,row.bone),band=interfaceBands[row.slot]?.[row.bone],b=bounds(standard);
let supported=0,missing=0;for(const px of standard){let isROI=false;if(band&&b){const u=(px%192+.5-b.x)/b.w,v=(Math.floor(px/192)+.5-b.y)/b.h;isROI=u>=band[0]&&u<=band[2]&&v>=band[1]&&v<=band[3];}
if(isROI){supported++;if(!mask.has(px))missing++;im.data.set(mask.has(px)?[65,220,145,255]:[255,95,86,255],px*4);}else im.data.set([93,118,150,120],px*4);}
for(const px of mask)if(!standard.has(px))im.data.set([245,194,86,255],px*4);
t.clearRect(0,0,192,192);t.putImageData(im,0,0);g.imageSmoothingEnabled=false;g.drawImage(tmp,25,54,142,126,x,y,165,146);g.imageSmoothingEnabled=true;
return {targetAlpha:mask.size,standardAlpha:standard.size,roiSupported:supported,roiMissing:missing};
}
for(const [i,row] of rows.entries()){
 await lib.prepare(row.combo??row.slots);assert(Number.isFinite(row.host));
 const base=sample(row.host,{},row.i),target=sample(row.host,row.slots,row.i),ref=raster(base),a=raster(target);
 const y=i*184;g.fillStyle=i%2?'#1a2940':'#253951';g.fillRect(0,y,board.width,184);g.fillStyle='white';
 g.fillText(row.slot+'/'+row.id,8,y+23);g.fillText(row.metric,8,y+45);g.fillText(row.body+' · '+row.direction+' · '+row.bone,8,y+67);
 g.fillText('metric '+row.metricScore+'; worst '+(+row.value).toFixed(2),8,y+89);
 g.fillText('bare native control',325,y+166);g.fillText('single target',500,y+166);
 paint(base,315,y);paint(target,485,y);
 if(row.combo){const other=Object.fromEntries(Object.entries(row.combo).filter(([s])=>s!==row.slot));const bRig=sample(row.host,other,row.i),pair=sample(row.host,row.combo,row.i);
 paint(bRig,655,y);paint(pair,825,y);g.fillText('other single',672,y+166);g.fillText('pair',855,y+166);
 row.reproduced={a:silhouette(nativeImage(target),192),b:silhouette(nativeImage(bRig),192),combo:silhouette(nativeImage(pair),192)};
 }else{paint(target,655,y);row.reproduced=overlay(a,ref,row,825,y);g.fillText('source ROI / target',831,y+166);}
}
assert.deepEqual(lib.missing,[]);
writeFileSync(out+'remaining-worst-native.png',board.toBuffer('image/png'));
writeFileSync(out+'remaining-worst-native.json',JSON.stringify({sourceReport:process.argv[2]??'.verify/atoms/dot-v2-aila-library/quality.json',meaning:'exact same native run pose; green=interface alpha covered, red=missing, yellow=target outside selected standard bone. Pair panels preserve original native rendering.',rows},null,2)+'\n');
console.log(rows.length,'exact worst native diagnosis rows');
