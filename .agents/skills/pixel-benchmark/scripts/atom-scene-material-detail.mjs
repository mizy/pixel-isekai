// Independent authored material detail check: spatial support and display-code luma,
// not a universal aesthetic metric or physical light measurement.
import assert from 'node:assert/strict';
import{auditMaterialAccent,dungeonAccents,alterMaterialAccent}from'./atom-scene-material-accent.mjs';
const q=(a,f)=>{const p=(a.length-1)*f,i=Math.floor(p);return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*(p-i);};
const matching=(r,g,b,a)=>a>=128&&g-r>8&&b-r>0;
const specs=Object.freeze({'dot-df-jade-chest':{minSpan:.40,minTop:.20,minBottom:.20,minLumaQ25:45,medianY:[.30,.71]},'dot-df-rune-pillar':{minSpan:.55,minTop:.20,minBottom:.20,minLumaQ25:45,medianY:[.25,.70]}});
export const dungeonMaterialDetails=Object.freeze(Object.fromEntries(Object.entries(specs).map(([id,cut])=>[id,Object.freeze({...dungeonAccents[id],detail:cut})])));
export function auditMaterialDetail(im,d,c){
 const presence=auditMaterialAccent(im,d,c),[x,y,w,h]=c.roi,v=[],luma=[],xs=[];let upper=0,lower=0;const z=c.detail;assert(z&&[z.minSpan,z.minTop,z.minBottom,z.minLumaQ25,...z.medianY].every(Number.isFinite),'explicit authored material detail thresholds');
 for(let j=y*d;j<(y+h)*d;j++)for(let i=x*d;i<(x+w)*d;i++){const k=(j*im.width+i)*4,[r,g,b,a]=im.data.slice(k,k+4);if(!matching(r,g,b,a))continue;const vY=(j-y*d+.5)/(h*d);v.push(vY);xs.push((i-x*d+.5)/(w*d));luma.push(.2126*r+.7152*g+.0722*b);if(vY<.5)upper++;else lower++;}
 const n=v.length;assert.equal(n,presence.inMatched);v.sort((a,b)=>a-b);xs.sort((a,b)=>a-b);luma.sort((a,b)=>a-b);
 const vertical=n?{q10:q(v,.1),q50:q(v,.5),q90:q(v,.9),extent:(v.at(-1)-v[0])+1/(h*d),upper:upper/n,lower:lower/n}:null,displayLuma=n?{q25:q(luma,.25),median:q(luma,.5)}:null;
 const span=n?vertical.q90-vertical.q10:0;
 const fields={presence:presence.status==='OBSERVED',verticalSpan:n>0&&span>=z.minSpan,center:n>0&&vertical.q50>=z.medianY[0]&&vertical.q50<=z.medianY[1],bothHalves:n>0&&vertical.upper>=z.minTop&&vertical.lower>=z.minBottom,brightness:n>0&&displayLuma.q25>=z.minLumaQ25};
 return {density:d,status:Object.values(fields).every(Boolean)?'OBSERVED':'FAIL',fields,presence,matched:n,vertical,span,displayLuma,horizontalMedian:n?q(xs,.5):null};
}
// Actual source mutations, preserving alpha exactly. Positive color/brightness variants
// are temporary controls only, not separate assets or an alternative artistic template.
export function perturbMaterialDetail(im,d,c,mode){
 if(mode==='flat'||mode==='spill')return alterMaterialAccent(im,d,c,mode);
 const data=new Uint8ClampedArray(im.data),[x,y,w,h]=c.roi,idx=[];
 for(let j=y*d;j<(y+h)*d;j++)for(let i=x*d;i<(x+w)*d;i++){const k=(j*im.width+i)*4;if(data[k+3]>=128)idx.push(k);}
 if(mode==='stripe'){
  const colors=idx.map(k=>[...data.slice(k,k+3)]),yes=colors.filter(([r,g,b])=>matching(r,g,b,255)),no=colors.filter(([r,g,b])=>!matching(r,g,b,255));
  const ordered=[...yes,...no];idx.forEach((k,i)=>data.set(ordered[i],k));
 }else if(mode==='near-black'){
  for(const k of idx)if(matching(...data.slice(k,k+4)))data.set([0,9,1],k);
 }else{
  const gains={cool:[.92,1.02,1.08],warm:[1.05,.97,.95],dim:[.72,.72,.72]}[mode];assert(gains,'known color control');
  for(let k=0;k<data.length;k+=4)for(let c=0;c<3;c++)data[k+c]=Math.round(data[k+c]*gains[c]);
 }
 assert(im.data.every((v,i)=>i%4!==3||v===data[i]),'alpha modified');return {...im,data};
}
export function auditDetailSet(id,low,high){
 const contract=dungeonMaterialDetails[id];assert(contract,'known authored detail scope');
 const samples=[auditMaterialDetail(low,1,contract),auditMaterialDetail(high,4,contract)];
 const positives=['cool','warm','dim'].map(mode=>({mode,samples:[[low,1],[high,4]].map(([im,d])=>auditMaterialDetail(perturbMaterialDetail(im,d,contract,mode),d,contract))}));
 const negatives=['stripe','near-black'].map(mode=>({mode,samples:[[low,1],[high,4]].map(([im,d])=>auditMaterialDetail(perturbMaterialDetail(im,d,contract,mode),d,contract))}));
 const status=samples.every(x=>x.status==='OBSERVED')&&positives.every(x=>x.samples.every(y=>y.status==='OBSERVED'))&&negatives.every(x=>x.samples.every(y=>y.status==='FAIL'&&y.presence.status==='OBSERVED'))?'OBSERVED':'REVIEW';
 return {id,contract,status,samples,positives,negatives};
}
function goodSample(s,z){return s?.status==='OBSERVED'&&s.matched===s.presence?.inMatched&&s.matched>0&&s.presence.status==='OBSERVED'&&['presence','verticalSpan','center','bothHalves','brightness'].every(k=>s.fields?.[k]===true)&&Number.isFinite(s.span)&&s.span===s.vertical?.q90-s.vertical?.q10&&s.span>=z.minSpan&&s.vertical.q50>=z.medianY[0]&&s.vertical.q50<=z.medianY[1]&&s.vertical.upper>=z.minTop&&s.vertical.lower>=z.minBottom&&s.displayLuma?.q25>=z.minLumaQ25;}
export function materialDetailStatus(r){
 const c=dungeonMaterialDetails[r?.id];if(!c||r.status!=='OBSERVED'||JSON.stringify(r.contract)!==JSON.stringify(c))return 'PENDING';
 const pair=a=>a?.length===2&&a[0].density===1&&a[1].density===4;
 if(!pair(r.samples)||!r.samples.every(x=>goodSample(x,c.detail))||r.positives?.map(x=>x.mode).join(',')!=='cool,warm,dim'||!r.positives.every(x=>pair(x.samples)&&x.samples.every(y=>goodSample(y,c.detail)))||r.negatives?.map(x=>x.mode).join(',')!=='stripe,near-black'||!r.negatives.every(x=>pair(x.samples)&&x.samples.every(y=>y.status==='FAIL'&&y.presence.status==='OBSERVED'&&(x.mode==='stripe'?y.fields.bothHalves===false&&y.fields.verticalSpan===false:y.fields.brightness===false))))return 'PENDING';
 return 'OBSERVED';
}
