// Independently declared visual opening; no geometry/collision/navigation inference.
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {auditSceneProp} from './atom-scene-prop.mjs';
export const openingContract={id:'dot-fl-broken-arch',roi:[28,24,8,33]};
export function openingPixels(c){return {width:c.width,height:c.height,data:c.getContext('2d').getImageData(0,0,c.width,c.height).data};}
export function inspectOpening(c,d,roi){
 const {width,height,data}=openingPixels(c),[x,y,w,h]=roi.map(n=>n*d);
 assert([1,4].includes(d)&&roi.length===4&&roi.every(Number.isInteger)&&x>=0&&y>=0&&w>0&&h>0&&x+w<=width&&y+h<=height,'valid independent visual ROI required');
 let clear=0,total=0;for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){total++;if(data[(j*width+i)*4+3]<8)clear++;}
 return {density:d,clear,total,coverage:clear/total,status:clear/total>=.99?'OBSERVED':'REVIEW'};
}
export function filledOpening(c,d,roi){
 const f=createCanvas(c.width,c.height),ctx=f.getContext('2d');ctx.drawImage(c,0,0);ctx.fillStyle='#25272d';ctx.fillRect(...roi.map(n=>n*d));return f;
}
export function evaluateOpening(item,images,roi=openingContract.roi){
 assert(item.id===openingContract.id&&images.length===2);
 const originals=images.map((c,i)=>({data:openingPixels(c),measurement:inspectOpening(c,[1,4][i],roi)}));
 const blocked=images.map((c,i)=>{const d=[1,4][i],f=filledOpening(c,d,roi);return {data:openingPixels(f),measurement:inspectOpening(f,d,roi)};});
 const measure=arr=>auditSceneProp({id:item.id,low:arr[0].data,high:arr[1].data,canvas:item.logicalCanvas,anchor:item.anchor,sourceSize:item.sourceSize});
 const baseline=measure(originals),negative=measure(blocked);
 return {scope:'independent visual transparency corridor, never a collision or navigability claim',roi,original:originals.map(x=>x.measurement),filledNegative:blocked.map(x=>x.measurement),generalStructureOriginal:baseline.structuralScore,generalStructureFilled:negative.structuralScore,generalStructureFilledStatus:negative.status,notIncludedInOfficialScore:true};
}
export function openingCoverage(receipt){
 const same=JSON.stringify(receipt?.roi)===JSON.stringify(openingContract.roi),valid=(rows,negative)=>Array.isArray(rows)&&rows.length===2&&rows.every((r,i)=>{const d=[1,4][i],total=openingContract.roi[2]*openingContract.roi[3]*d*d;return r.density===d&&r.total===total&&Number.isInteger(r.clear)&&r.clear>=0&&r.clear<=total&&r.coverage===r.clear/total&&r.status===(r.coverage>=.99?'OBSERVED':'REVIEW')&&(negative?r.coverage===0:r.coverage>=.99);});
 if(!same||receipt?.notIncludedInOfficialScore!==true||!valid(receipt.original,false)||!valid(receipt.filledNegative,true))return 'PENDING';
 return 'OBSERVED';
}
