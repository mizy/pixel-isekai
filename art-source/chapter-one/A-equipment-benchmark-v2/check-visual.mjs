import {equipmentOutput} from '../../../.agents/skills/pixel-benchmark/scripts/atom-equipment-output.mjs';
import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {auditEquipmentSprites} from '../../../.agents/skills/pixel-benchmark/scripts/atom-equipment-visual.mjs';
const root=new URL('../',import.meta.url),args=process.argv.slice(2);
if(args.length%2)throw Error('explicit asset batch folder and visual family pairs required');
const extras=Array.from({length:args.length/2},(_,i)=>args.slice(2*i,2*i+2));
if(extras.some(([folder,family])=>!/^A-[a-z0-9-]+$/i.test(folder)||!['sword','staff'].includes(family))||new Set(extras.map(x=>x[0])).size!==extras.length)throw Error('unique explicit asset batch folder and visual family required');
const extra=extras.at(-1)?.[0],output=equipmentOutput(process.env.DOT_EQUIPMENT_RUN,extra?new URL(extra+'/preview/',root):new URL('./preview/',import.meta.url));
const batches=[['A-atomic-sword-ornaments','sword'],['A-atomic-magic-parts','staff'],['A-cc0-cethiel-weapon-atoms',null]];
batches.push(...extras);
const items=[],images=new Map(),time=performance.now();
for(const [folder,family] of batches){
 const dir=new URL(folder+'/',root),m=JSON.parse(readFileSync(new URL('asset-manifest.json',dir)));
 for(const a of m.items){
  const r={id:a.id,family:family??a.family,role:a.role,canvas:a.logicalCanvas??a.renderCanvas,socket:a.socket??a.visualSocket,grip:a.grip??a.gripAnchor??a.handPivot,densities:a.density??a.densities,source:a.source,folder};items.push(r);
  for(const d of r.densities){const im=await loadImage(readFileSync(new URL(a.art?.[String(d)]??a.files[d+'x'],dir))),c=createCanvas(im.width,im.height),ctx=c.getContext('2d');ctx.drawImage(im,0,0);images.set(r.id+'/'+d,{width:im.width,height:im.height,data:ctx.getImageData(0,0,im.width,im.height).data});}
 }
}
const loadedMs=performance.now()-time,start=performance.now(),result=auditEquipmentSprites(items,images),measuredMs=performance.now()-start;
function inject(key,modify){const original=images.get(key),im={...original,data:original.data.slice()},m=new Map(images);modify(im);m.set(key,im);return {report:auditEquipmentSprites(items,m),image:im};}
const top='astral-glass/4',lower='lily-crescent/4';
function shift(im){const old=im.data.slice(),dx=32;im.data.fill(0);for(let y=0;y<im.height;y++)for(let x=dx;x<im.width;x++){const i=(y*im.width+x)*4,j=(y*im.width+x-dx)*4;im.data.set(old.subarray(j,j+4),i);}}
function gripHole(im){const d=4;for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++)if(Math.hypot((x+.5)/d-32,(y+.5)/d-38)<2.7){const k=(y*im.width+x)*4;im.data.fill(0,k,k+4);}}
const shifted=inject(top,shift),grip=inject(lower,gripHole),read=(r,id)=>r.rows.find(x=>x.id===id);
const badTop=read(shifted.report,'astral-glass'),badGrip=read(grip.report,'lily-crescent');
assert(!badTop.socket&&badTop.status==='FAIL'&&badTop.failedPairs>0,'actual shifted artwork not detected');
assert(!badGrip.grip&&badGrip.status==='FAIL','actual grip hole not detected');
const neg=[{id:top,kind:'actual digital artwork shifted 8 logical pixels',socket:badTop.samples.find(x=>x.density===4).socketDistance,pairFailures:badTop.failedPairs,result:badTop.status,detected:true},{id:lower,kind:'clear actual grip alpha pixels only',distance:badGrip.samples.find(x=>x.density===4).gripDistance,result:badGrip.status,detected:true}];
const receipt={...result,loadedMs,measuredMs,images:images.size,scope:'Actual previous game sprite component PNG readback, all shared-resolution cross-family-local socket pairs. No runtime or art changes.',negative:neg,items};
writeFileSync(new URL('equipment-visual-quality.json',output),JSON.stringify(receipt,null,2)+'\n');
// Actual existing pixels in original/perturbed composite, no generated substitute.
const board=createCanvas(3*280,300),ctx=board.getContext('2d');ctx.fillStyle='#243341';ctx.fillRect(0,0,board.width,board.height);ctx.font='13px sans-serif';ctx.fillStyle='white';ctx.imageSmoothingEnabled=false;
function draw(im,x,y){const c=createCanvas(im.width,im.height),cc=c.getContext('2d'),d=cc.createImageData(im.width,im.height);d.data.set(im.data);cc.putImageData(d,0,0);ctx.drawImage(c,x,y,256,256);}
for(const [i,[label,t,l]] of [['Original art pair',images.get(top),images.get(lower)],['Artwork socket shifted',shifted.image,images.get(lower)],['Grip-region alpha erased',images.get(top),grip.image]].entries()){const x=i*280+12;ctx.fillText(label,x,18);draw(l,x,24);draw(t,x,24);}
writeFileSync(new URL('equipment-visual-negatives.png',output),board.toBuffer('image/png'));
console.log({parts:result.count,observed:result.observed,fail:result.failed,pairs:result.pairCount,badPairs:result.failedPairs,images:images.size,loadedMs,measuredMs,negative:neg,bad:result.rows.filter(r=>r.status==='FAIL').map(r=>({id:r.id,score:r.structuralScore,geometry:r.geometry,texture:r.texture,socket:r.socket,grip:r.grip,seam:r.seam}))});
