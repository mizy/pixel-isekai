import {rimGate} from './atom-head-rim.mjs';
// A declared independent semantic quality contract, not a new universal art score.
// Rerendered eight-direction matrix; never accept aggregates without per-frame evidence.
export const holdoutDirections=['down','se','right','ne','up','nw','left','sw'];
export const holdoutPhases={idle:[0,.5,.875],walk:[.125,.375,.75],run:[.125,.375,.75],attack:[0,.5,1],cast:[.15,.5,.85]};
const directional={down:['leftEye','rightEye','mouth','crown','upperScalp','crownLeft','crownRight'],se:['nearEye','farEye','mouth','crown','upperScalp','crownLeft','crownRight'],right:['nearEye','mouth','crown','upperScalp','crownLeft','crownRight','rearScalp'],ne:['crown','upperScalp','crownLeft','crownRight','rearScalp'],up:['crown','upperScalp','crownLeft','crownRight','backScalp','lowerBack']};
const source={down:'down',se:'se',right:'right',ne:'ne',up:'up',nw:'ne',left:'right',sw:'se'};
const key=r=>[r.dir,r.action,r.phase].join('/');
const finite=Number.isFinite,expected=holdoutDirections.flatMap(dir=>Object.entries(holdoutPhases).flatMap(([action,phases])=>phases.map(phase=>key({dir,action,phase}))));
const approx=(a,b)=>Math.abs(a-b)<1e-7;
export function gateHeadHoldout(actors,contract,report){
 if(contract===undefined)return {status:'NOT_DECLARED',actors:[],frames:0,failed:0,note:'No independent head rim holdout declared for legacy batch.'};
 const failures=[],rows=[],pending=[],require=(c,m)=>{if(!c)pending.push(m);};
 require(contract?.schema==='head-quality-contract-v1'&&contract?.holdout==='native-hair-rim-v1','declared contract missing or unsupported');
 require(Array.isArray(contract?.actors)&&JSON.stringify([...contract.actors].sort())===JSON.stringify([...actors].sort()),'actor contract mismatch');
 const rs=Array.isArray(report?.results)?report.results:[];
 require(Array.isArray(rs)&&rs.length===actors.length&&new Set(rs?.map(r=>r.id)).size===actors.length,'missing/excess actor receipts');
 for(const id of actors){
  const a=rs?.find(r=>r.id===id);if(!a||!Array.isArray(a.rows)){pending.push('missing actor '+id);continue;}
  const map=new Map(a.rows.map(r=>[key(r),r]));require(map.size===expected.length&&a.rows.length===expected.length&&expected.every(k=>map.has(k)),'missing/duplicate sample '+id);
  let count=0,passed=0;
  for(const k of expected){const r=map.get(k);if(!r)continue;count++;
   const labels=directional[source[r.dir]],tests=r.tests;
   const valid=Array.isArray(tests)&&tests.length===labels.length&&new Set(tests.map(t=>t.key)).size===labels.length&&labels.every(t=>tests.some(q=>q.key===t));
   if(!valid){pending.push('semantic region coverage '+id+'/'+k);continue;}
   let pass=true;
   for(const v of tests){
    const sane=Number.isInteger(v.total)&&v.total>0&&Number.isInteger(v.support)&&v.support>=0&&v.support<=v.total&&Number.isInteger(v.covered)&&v.covered>=0&&v.covered<=v.support&&Number.isInteger(v.outside)&&v.outside>=0&&finite(v.faceSupport)&&approx(v.faceSupport,v.support/v.total*100)&&(v.support?finite(v.occluded)&&approx(v.occluded,v.covered/v.support*100):v.occluded===null);
    if(!sane){pending.push('invalid native pixel counts '+id+'/'+k+'/'+v.key);pass=false;continue;}
    const p=v.faceSupport>=80&&v.outside===0&&v.occluded!==null&&(v.key.toLowerCase().includes('eye')?v.occluded<=10:v.key==='mouth'?v.occluded<=2:v.occluded>=96);
    require(v.pass===p,'inconsistent independent region result '+id+'/'+k+'/'+v.key);pass&&=p;
   }
   const rim=rimGate(r.scalpRim);if(rim==='PENDING')pending.push('insufficient rim support '+id+'/'+k);
   pass&&=rim==='OBSERVED';require(r.pass===pass,'inconsistent frame result '+id+'/'+k);
   if(pass)passed++;else failures.push({id,sample:k,rim,failedRegions:tests.filter(t=>!t.pass).map(t=>t.key)});
  }
  require(a.frames===count&&a.passed===passed,'actor aggregate inconsistent '+id);
  rows.push({id,frames:count,passed});
 }
 require(Array.isArray(report?.failures)&&report.failures.length===failures.length&&report.failures.every(r=>failures.some(x=>x.id===r.id&&x.sample===key(r))),'failure inventory missing or inconsistent');
 return {status:pending.length?'PENDING':failures.length?'REVIEW':'OBSERVED',actors:rows,frames:rows.reduce((n,x)=>n+x.frames,0),failed:failures.length,pending,failures,note:'Independent actual hair visibility and top scalp contour, no change to six-axis scores or formal approval.'};
}
