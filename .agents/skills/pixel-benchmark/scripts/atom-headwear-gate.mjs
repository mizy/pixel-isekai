// Explicit visual coverage for hats; no auto-approval or inference of missing face landmarks.
const sha=/^[a-f0-9]{64}$/;
export function gateHeadwear(contract,report){
 const fail=(reason)=>({status:'REVIEW',reason});
 if(contract?.schema!=='headwear-native-contract-v1'||!contract.hats?.length||new Set(contract.hats).size!==contract.hats.length||!contract.hosts||contract.directions?.length!==8||new Set(contract.directions).size!==8||!contract.actions||!contract.landmarks||!contract.thresholds||!report?.results||report.castUnchanged!==true)return {status:'PENDING',reason:'missing declared native contract or report'};
 const expected=contract.hats.length*Object.keys(contract.hosts).length,seen=new Set(),t=contract.thresholds;
 if(report.results.length!==expected||report.failure?.length!==0||report.negatives?.length!==contract.hats.length)return fail('native coverage or explicit failure');
 let frames=0,regions=0;
 for(const group of report.results){
  const host=contract.hosts[group.host],key=group.host+'/'+group.id;
  if(!host||!contract.hats.includes(group.id)||seen.has(key)||group.body!==host.body)return fail('unexpected or repeated host/hat');seen.add(key);
  const shots=new Map();
  for(const row of group.rows??[]){const id=row.direction+'/'+row.action+'/'+row.phase;if(shots.has(id))return fail('duplicated native sample');shots.set(id,row);}
  let expectedShots=0,expectedRegions=0;
  for(const d of contract.directions)for(const [action,phases]of Object.entries(contract.actions)){
   const distinct=new Set();
   for(const phase of phases){
    expectedShots++;const s=shots.get(d+'/'+action+'/'+phase);
    if(!s||!s.bound||!s.otherStable||!s.changed||s.pass!==true||!sha.test(s.controlHash)||!sha.test(s.candidateHash)||s.controlHash===s.candidateHash)return fail('missing, wrong or unchanged native shot');
    distinct.add(s.candidateHash);
    const c=s.contact;if(!Number.isInteger(c?.count)||!Number.isInteger(c.intersection)||c.intersection>c.count||c.intersection<t.minimumContactPixels||!Number.isFinite(c.coverage)||Math.abs(c.coverage-c.intersection/c.count*100)>1e-9||c.coverage<t.minimumContactPercent)return fail('contact failure');
    const keys=contract.landmarks[host.landmarks]?.[d]??[],observed=s.tests??[];expectedRegions+=keys.length;
    if(observed.length!==keys.length||new Set(observed.map(x=>x.key)).size!==keys.length||!keys.every(k=>observed.some(x=>x.key===k)))return fail('wrong or incomplete semantic region coverage');
    for(const r of observed){if(!Number.isInteger(r.total)||r.total<=0||!Number.isInteger(r.support)||!Number.isInteger(r.covered)||r.support<=0||r.support>r.total||r.covered>r.support||r.covered<0||r.outside!==0||!Number.isFinite(r.faceSupport)||Math.abs(r.faceSupport-r.support/r.total*100)>1e-9||r.faceSupport<t.minimumFaceSupport||!Number.isFinite(r.occluded)||Math.abs(r.occluded-r.covered/r.support*100)>1e-9||r.occluded>(r.key==='mouth'?t.maxMouth:t.maxEye)||r.pass!==true)return fail('semantic landmark failure');}
   }
   if(distinct.size!==phases.length)return fail('repeated native action phase pixels');
  }
  if(shots.size!==expectedShots||group.count!==expectedShots||group.passed!==expectedShots||group.regions!==expectedRegions)return fail('group coverage mismatch');
  frames+=expectedShots;regions+=expectedRegions;
 }
 const negativeIds=new Set();
 for(const n of report.negatives){if(!contract.hats.includes(n.id)||negativeIds.has(n.id)||n.eyeDetected!==true||n.detachDetected!==true||!Object.entries(n.lowered??{}).some(([k,v])=>k.toLowerCase().includes('eye')&&v.occluded>t.maxEye)||!Number.isInteger(n.detached?.intersection)||n.detached.intersection>=t.minimumContactPixels)return fail('negative control did not detect');negativeIds.add(n.id);}
 return {status:'OBSERVED',groups:seen.size,frames,regions,negativeHats:negativeIds.size,scope:'declared native phase/region completeness and contact; not formal approval'};
}
