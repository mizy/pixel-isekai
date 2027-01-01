// Native hair fitting search, not a renderer or automatic art approval.
// A caller supplies real source-local semantic measurements for each box.
// No candidate is selected by face/hair image alignment or lowered thresholds.
const finite=Number.isFinite;
export const defaultHeadFitGrid=Object.freeze({sx:[1,1.04,1.08,1.12],sy:[.88,.94,1,1.06],dy:[-12,-24,-36,-48,-60],dx:[-6,0,6]});
export function headBoxCandidate(base,{sx,sy,dy,dx}){
 if(!Array.isArray(base)||base.length!==4||!base.every(finite)||base[2]<=0||base[3]<=0||![sx,sy,dy,dx].every(finite)||sx<=0||sy<=0)throw Error('positive source box and finite bounded perturbation required');
 return [base[0]+base[2]*(1-sx)/2+dx,base[1]+dy,base[2]*sx,base[3]*sy];
}
const cost=({sx,sy,dy,dx})=>Math.abs(dx)*.4+Math.abs(dy)*.15+Math.abs(sx-1)*40+Math.abs(sy-1)*40;
export function searchHeadFit({base,measure,grid=defaultHeadFitGrid,eyeMax=8,mouthMax=2,crownMin=96,maxCandidates=512}){
 if(typeof measure!=='function'||!finite(eyeMax)||eyeMax<0||eyeMax>10||!finite(mouthMax)||mouthMax<0||mouthMax>2||!finite(crownMin)||crownMin<90||crownMin>100||!Number.isInteger(maxCandidates)||maxCandidates<1)throw Error('explicit safe diagnostic limits and native measurement required');
 for(const k of ['sx','sy','dy','dx'])if(!Array.isArray(grid[k])||!grid[k].length||!grid[k].every(finite))throw Error('explicit finite grid '+k);
 if(grid.sx.some(n=>n<.75||n>1.25)||grid.sy.some(n=>n<.75||n>1.25)||grid.dx.some(n=>Math.abs(n)>40)||grid.dy.some(n=>Math.abs(n)>100))throw Error('candidate box exceeds safe exploratory fit bounds');
 if(['sx','sy','dy','dx'].reduce((n,k)=>n*grid[k].length,1)+1>maxCandidates)throw Error('candidate count exceeds limit');
 const candidates=[],seen=new Set();
 function sample(p){
  const box=headBoxCandidate(base,p),key=JSON.stringify(box);if(seen.has(key))return;seen.add(key);
  const m=measure(box),regions=m?.regions??m;
  const values={};for(const name of ['leftEye','rightEye','mouth','crown','upperScalp']) {
   const a=regions?.[name];
   // Missing or insufficient actual visible source pixels cannot count as fitting.
   values[name]=typeof a==='number'?a:a?.faceSupport>=80&&a.outside===0?a.occluded:null;
   if(!finite(values[name])||values[name]<0||values[name]>100)values[name]=null;
  }
  const measurable=Object.values(values).every(finite);
  const eyes=measurable?Math.max(values.leftEye,values.rightEye):null,crown=measurable?Math.min(values.crown,values.upperScalp):null;
  candidates.push({...p,box,eyes,crown,mouth:values.mouth,regions:values,cost:cost(p),measurable,eligible:measurable&&eyes<=eyeMax&&crown>=crownMin&&values.mouth<=mouthMax});
 }
 sample({sx:1,sy:1,dy:0,dx:0});
 for(const sx of grid.sx)for(const sy of grid.sy)for(const dy of grid.dy)for(const dx of grid.dx)sample({sx,sy,dy,dx});
 const passing=candidates.filter(r=>r.eligible).sort((a,b)=>a.cost-b.cost||a.eyes-b.eyes);
 return {schema:'native-head-fit-search-v1',status:passing.length?'CANDIDATE_FOUND':'REVIEW',limits:{eyeMax,mouthMax,crownMin},initial:candidates[0],count:candidates.length,passing:passing.length,selected:passing[0]??null,top:passing.slice(0,10),candidates,note:'Numerical candidate only. Native pixel/animation holdout and artistic review before source update.'};
}
