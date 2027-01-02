// Authored local aperture/solid regions. Not a navigation or collision contract.
const clear=(name,roi)=>({name,roi,kind:'clear',threshold:32,minCoverage:.95});
const solid=(name,roi)=>({name,roi,kind:'solid',threshold:224,minCoverage:.95});
export const roadsideStructureDetails=Object.freeze({
 'dot-rs-split-rail-fence':[clear('rail-slit',[19,42,26,2]),solid('rail',[20,37,23,2]),solid('left-post',[9,32,4,4]),solid('right-post',[52,32,3,4])],
 'dot-rs-plank-footbridge':[clear('rail-hole-a',[37,20,3,2]),clear('rail-hole-b',[29,22,3,2]),clear('rail-hole-c',[22,25,2,2]),clear('rail-hole-d',[13,31,2,1]),solid('deck-core',[24,32,16,6]),solid('deck-lower',[16,38,12,5])],
 'dot-rs-bell-shrine':[clear('bell-left',[23,30,3,6]),clear('bell-right',[36,30,2,6]),solid('bell-body',[29,31,3,3]),solid('altar',[28,44,7,4])]
});
export const travelStructureDetails=Object.freeze({
 'dot-ts-stone-stairs':[clear('landing-entry',[25,26,16,2]),solid('upper-step',[25,31,14,3]),solid('middle-step',[22,40,19,3]),solid('lower-step',[18,51,26,4])],
 'dot-ts-iron-garden-gate':[clear('central-passage',[29,24,5,24]),clear('left-bar-gap',[23,34,1,4]),clear('right-bar-gap',[39,34,1,4]),solid('left-column',[9,29,6,22]),solid('right-column',[50,29,6,22])],
 'dot-ts-wayfarer-shelter':[clear('center-gap',[27,35,5,6]),clear('side-gap',[16,37,4,7]),solid('bench',[25,43,8,3]),solid('roof',[24,17,14,5]),solid('post',[35,38,2,8])],
 'dot-ts-mill-waterwheel':[clear('spoke-gap-1',[24,26,3,2]),clear('spoke-gap-2',[44,23,1,1]),clear('spoke-gap-3',[26,41,2,2]),solid('hub',[36,28,8,6]),solid('rim',[18,32,4,8]),solid('pedestal',[36,48,8,5])]
});
export const structureDetails=Object.freeze({...roadsideStructureDetails,...travelStructureDetails});
export function auditStructureDetail(im,density,contract){
 if(![1,4].includes(density)||im.width!==64*density||im.height!==64*density||im.data.length!==im.width*im.height*4||!contract?.length)return{status:'PENDING',density,regions:[]};
 const regions=contract.map(r=>{const[x,y,w,h]=r.roi.map(v=>v*density);let good=0;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const a=im.data[(yy*im.width+xx)*4+3];if(r.kind==='clear'?a<=r.threshold:a>=r.threshold)good++;}const total=w*h,coverage=good/total;return {...r,total,good,coverage,status:coverage>=r.minCoverage?'OBSERVED':'FAIL'}});
 return{density,regions,status:regions.every(r=>r.status==='OBSERVED')?'OBSERVED':'FAIL'};
}
export function perturbStructureDetail(im,density,contract,mode){
 if(!['fill-gap','erase-support'].includes(mode))throw Error('unknown fault');
 const data=Uint8ClampedArray.from(im.data);
 for(const r of contract.filter(x=>x.kind===(mode==='fill-gap'?'clear':'solid'))){const[x,y,w,h]=r.roi.map(v=>v*density);for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)data.set(mode==='fill-gap'?[22,20,19,255]:[0,0,0,0],(yy*im.width+xx)*4);}
 return{...im,data};
}
export function evaluateStructureDetails(id,low,high,sourceHashes,structuralScore){
 const contract=structureDetails[id];if(!contract)return null;
 const samples=[auditStructureDetail(low,1,contract),auditStructureDetail(high,4,contract)],negatives=['fill-gap','erase-support'].map(mode=>{const l=perturbStructureDetail(low,1,contract,mode),h=perturbStructureDetail(high,4,contract,mode);return{mode,samples:[auditStructureDetail(l,1,contract),auditStructureDetail(h,4,contract)],genericScore:structuralScore(l,h)}});
 return{id,contract,sourceHashes,samples,negatives,status:samples.every(s=>s.status==='OBSERVED')?'OBSERVED':'FAIL'};
}
export function structureDetailStatus(row){
 const c=structureDetails[row?.id];if(!c||JSON.stringify(row.contract)!==JSON.stringify(c)||row.status!=='OBSERVED'||row.samples?.length!==2||row.negatives?.length!==2||!['low','high'].every(k=>/^[a-f0-9]{64}$/.test(row.sourceHashes?.[k])))return'PENDING';
 function check(s,d,mode){return s?.density===d&&s.regions?.length===c.length&&s.status===(mode?'FAIL':'OBSERVED')&&s.regions.every((r,i)=>{const x=c[i],bad=mode===(x.kind==='clear'?'fill-gap':'erase-support'),total=x.roi[2]*x.roi[3]*d*d;return Object.entries(x).every(([k,v])=>JSON.stringify(v)===JSON.stringify(r[k]))&&r.total===total&&Number.isInteger(r.good)&&r.good>=0&&r.good<=total&&r.coverage===r.good/total&&r.status===(bad?'FAIL':'OBSERVED')&&(bad?r.good===0:r.coverage>=x.minCoverage);});}
 if(!row.samples.every((s,i)=>check(s,[1,4][i],null)))return'PENDING';
 return row.negatives.every((n,i)=>n.mode===['fill-gap','erase-support'][i]&&Number.isFinite(n.genericScore)&&n.genericScore>=0&&n.genericScore<=100&&n.samples?.length===2&&n.samples.every((s,j)=>check(s,[1,4][j],n.mode)))?'OBSERVED':'PENDING';
}
