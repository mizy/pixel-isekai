import assert from 'node:assert/strict';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {auditTerrain} from '../../../.agents/skills/pixel-benchmark/scripts/atom-terrain-seam.mjs';
const root=new URL('./',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('asset-manifest.json',root)));
const imgs=new Map();
const loadStart=performance.now();
for(const r of [...manifest.materials,...manifest.grassVariants,...manifest.routes])for(const den of [1,4]){
 const im=await loadImage(readFileSync(new URL(r['art'+den+'x'],root)));
 const c=createCanvas(im.width,im.height),ctx=c.getContext('2d');ctx.drawImage(im,0,0);
 const data=ctx.getImageData(0,0,im.width,im.height).data;imgs.set(r.id+'/'+den,{width:im.width,height:im.height,data});
}
const loadedMs=performance.now()-loadStart,started=performance.now(),result=auditTerrain(manifest,imgs),measuredMs=performance.now()-started;
assert.equal(result.count,57);
function inject(id,modify){
 const img=imgs.get(id),copy={...img,data:img.data.slice()},patch=new Map(imgs);modify(copy);patch.set(id,copy);
 return auditTerrain(manifest,patch);
}
const route='earth-2/1',rid='earth-2';
const breakEdge=im=>{const i=(im.width*12+im.width-1)*4;im.data[i]=im.data[i]===255?0:255;};
const breakStripe=im=>{for(let y=1;y<im.height-1;y++){const i=(y*im.width+im.width-2)*4;im.data[i]=255-im.data[i];im.data[i+1]=255-im.data[i+1];im.data[i+2]=255-im.data[i+2];}};
const edge=inject(route,breakEdge);
const alpha=inject('meadow-v1/4',im=>{im.data[((im.width*10)+10)*4+3]=0;});
const stripe=inject(route,breakStripe);
const row=(r,id)=>r.rows.find(a=>a.id===id),before=row(result,rid),fault=row(edge,rid),alphaFault=row(alpha,'meadow-v1'),striped=row(stripe,rid);
assert(fault.badEdges>0&&fault.status==='FAIL','actual corrupted connected edge must be detected');
assert(!alphaFault.texture&&alphaFault.status==='FAIL','actual transparent hole must be detected');
assert.equal(striped.badEdges,before.badEdges,'inner stripe deliberately retains exact boundary');
assert(striped.densities[0].gradientWorst>before.densities[0].gradientWorst,'inner stripe gradient anomaly not measured');
const receipt={...result,loadedMs,measuredMs,sourceFiles:imgs.size,derivedVariants:manifest.grassVariants.length,realNegatives:[
 {id:route,kind:'actual RGB edge mutation',expected:'FAIL',before:before.status,after:fault.status,badEdges:fault.badEdges,detected:true},
 {id:'meadow-v1/4',kind:'actual alpha hole',expected:'FAIL',after:alphaFault.status,detected:true},
 {id:route,kind:'second-column stripe preserves boundary',exactSeamUnchanged:true,beforeGradientWorst:before.densities[0].gradientWorst,afterGradientWorst:striped.densities[0].gradientWorst,expected:'diagnostic only',detected:true}
],scope:'Actual scene factory tile images, native PNG readback independently of pack.py edgeCheck. Static structural score only, no artistic, cast shadow, perspective or runtime-map acceptance.'};
writeFileSync(new URL('benchmark-v2-terrain.json',root),JSON.stringify(receipt,null,2)+'\n');
const peer=imgs.get('earth-8/1'),left=imgs.get(route),board=createCanvas(3*312,184),ctx=board.getContext('2d');ctx.fillStyle='#20304a';ctx.fillRect(0,0,board.width,board.height);ctx.imageSmoothingEnabled=false;ctx.fillStyle='white';ctx.font='13px sans-serif';
function tile(im,x,y){const c=createCanvas(im.width,im.height),cctx=c.getContext('2d'),d=cctx.createImageData(im.width,im.height);d.data.set(im.data);cctx.putImageData(d,0,0);ctx.drawImage(c,x,y,im.width*3,im.height*3);}
for(const [i,[label,mutate]] of [['original compatible tiles',()=>{}],['edge pixel mutation',breakEdge],['inner stripe (edge unchanged)',breakStripe]].entries()){const im={...left,data:left.data.slice()};mutate(im);tile(im,i*312+12,26);tile(peer,i*312+12+144,26);ctx.fillText(label,i*312+12,17);}
writeFileSync(new URL('benchmark-v2-terrain-negative.png',root),board.toBuffer('image/png'));
console.log({tiles:result.count,observed:result.observed,fail:result.failed,checks:result.rows.reduce((n,r)=>n+r.compatibilityEdges,0),loadedMs,measuredMs,negatives:receipt.realNegatives});
