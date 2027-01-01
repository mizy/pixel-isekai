import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {auditSceneProp} from '../../../.agents/skills/pixel-benchmark/scripts/atom-scene-prop.mjs';
const here=new URL('./',import.meta.url),m=JSON.parse(readFileSync(new URL('asset-manifest.json',here))),item=m.items.find(x=>x.id==='dot-fl-broken-arch');
// Authored after directly inspecting actual aligned art, independent of the bbox score.
// Central open visual path through the arch, not a collision/navigation contract.
const roi=[28,24,8,33];
async function load(n){const im=await loadImage(readFileSync(new URL(n,here))),c=createCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);return c;}
function pixels(c){return {width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data};}
function audit(c,d){const {width,data}=pixels(c),[x,y,w,h]=roi.map(n=>n*d);let clear=0,total=0;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){total++;if(data[(j*width+i)*4+3]<8)clear++;}return {density:d,clear,total,coverage:clear/total,status:clear/total>=.99?'OBSERVED':'REVIEW'};}
const originals=[],blocked=[],sheet=createCanvas(520,300),g=sheet.getContext('2d');
for(const d of [1,4]){
 const c=await load(item['art'+d+'x']),f=createCanvas(c.width,c.height),ctx=f.getContext('2d');ctx.drawImage(c,0,0);ctx.fillStyle='#25272d';ctx.fillRect(...roi.map(n=>n*d));
 originals.push({data:pixels(c),measurement:audit(c,d)});blocked.push({data:pixels(f),measurement:audit(f,d)});
 if(d===4){for(const [i,p] of [c,f].entries()){g.fillStyle='#8aa17a';g.fillRect(i*260,0,260,260);g.drawImage(p,i*260,0);g.strokeStyle='#f6c973';g.strokeRect(i*260+roi[0]*4,roi[1]*4,roi[2]*4,roi[3]*4);g.fillStyle='#1a2738';g.fillRect(i*260,260,260,40);g.fillStyle='white';g.font='16px sans-serif';g.fillText(i?'Filled negative':'Actual transparent corridor',i*260+8,284);}}
}
const measure=arr=>auditSceneProp({id:item.id,low:arr[0].data,high:arr[1].data,canvas:item.logicalCanvas,anchor:item.anchor,sourceSize:item.sourceSize});
const baseline=measure(originals),negative=measure(blocked);
assert(originals.every(x=>x.measurement.status==='OBSERVED'));assert(blocked.every(x=>x.measurement.status==='REVIEW'));
const receipt={scope:'independent visual transparency corridor, never a collision or navigability claim',roi,original:originals.map(x=>x.measurement),filledNegative:blocked.map(x=>x.measurement),generalStructureOriginal:baseline.structuralScore,generalStructureFilled:negative.structuralScore,generalStructureFilledStatus:negative.status,notIncludedInOfficialScore:true};
writeFileSync(new URL('preview/arch-opening.json',here),JSON.stringify(receipt,null,2)+'\n');writeFileSync(new URL('preview/arch-opening.png',here),sheet.toBuffer('image/png'));console.log(receipt);
