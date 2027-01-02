// Authored thin foliage alpha coverage, not a universal smoothing aesthetic metric.
import assert from'node:assert/strict';
export function alphaArea(low,high,d=4){
 assert(Number.isInteger(d)&&d>=2&&high.width===low.width*d&&high.height===low.height*d&&low.data.length===low.width*low.height*4&&high.data.length===high.width*high.height*4);
 const area=[];for(let y=0;y<low.height;y++)for(let x=0;x<low.width;x++){let a=0;for(let j=0;j<d;j++)for(let i=0;i<d;i++)a+=high.data[((y*d+j)*high.width+x*d+i)*4+3];area.push(a/(d*d*255));}
 return area;
}
export function auditThinAlpha(low,high,d=4){
 const area=alphaArea(low,high,d);let support=0,partial=0,mae=0,partialMAE=0,retained=0,massLow=0,massHigh=0,falseOpaque=0,falseClear=0;
 for(const [i,a]of area.entries()){
  const b=low.data[i*4+3]/255;massLow+=b;massHigh+=a;
  if(a>.0625){support++;mae+=Math.abs(a-b);}
  if(a>.0625&&a<.5){partial++;partialMAE+=Math.abs(a-b);if(b>=.0625)retained++;}
  if(b>=.5&&a<.5)falseOpaque++;if(b<.5&&a>=.5)falseClear++;
 }
 const m={support,partial,mae:support?mae/support:1,partialMAE:partial?partialMAE/partial:1,thinRetained:partial?retained/partial:0,massRatio:massHigh?massLow/massHigh:0,falseOpaque,falseClear};
 const fields={meaningfulThin:partial>=30,coverageError:m.mae<=.01&&m.partialMAE<=.01,thinSupport:m.thinRetained>=.98,mass:m.massRatio>=.98&&m.massRatio<=1.02};
 return {...m,fields,status:Object.values(fields).every(Boolean)?'OBSERVED':'FAIL'};
}
export function mutateThin(low,high,mode){
 const data=new Uint8ClampedArray(low.data),area=alphaArea(low,high);
 assert(['erase','inflate'].includes(mode));
 for(const [i,a] of area.entries())if(a>.0625&&a<.5){data[i*4+3]=mode==='erase'?0:255;if(mode==='erase')data.fill(0,i*4,i*4+3);}
 return {...low,data};
}
// Pixel support preservation through this asset's own transparent source pack;
// not a mandatory original-art reference library.
export function auditSourceAlpha(original,raw,crop){
 const [x,y,w,h]=crop;assert(w-x===raw.width&&h-y===raw.height&&x>=0&&y>=0&&w<=original.width&&h<=original.height);
 let originalOpaque=0,removed=0,added=0;
 for(let j=0;j<original.height;j++)for(let i=0;i<original.width;i++){
  const a=original.data[(j*original.width+i)*4+3]>=128,b=i>=x&&i<w&&j>=y&&j<h&&raw.data[((j-y)*raw.width+i-x)*4+3]>=128;if(a)originalOpaque++;if(a&&!b)removed++;if(b&&!a)added++;
 }
 const retention=originalOpaque?(originalOpaque-removed)/originalOpaque:0;
 return {originalOpaque,removed,added,retention,status:originalOpaque>100&&retention>=.995?'OBSERVED':'FAIL'};
}
export function measuredThinAlpha(r){
 const s=r?.actual;if(!s||r.status!=='OBSERVED'||s.status!=='OBSERVED'||!(s.partial>=30&&s.mae<=.01&&s.partialMAE<=.01&&s.thinRetained>=.98&&s.massRatio>=.98&&s.massRatio<=1.02)||!['meaningfulThin','coverageError','thinSupport','mass'].every(k=>s.fields?.[k]===true)||r.negatives?.map(n=>n.mode).join(',')!=='first-lanczos,erase,inflate'||!r.negatives.every(n=>n.measurement.status==='FAIL'))return 'PENDING';
 return 'OBSERVED';
}
