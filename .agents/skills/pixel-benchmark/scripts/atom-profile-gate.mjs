// Summarize independent native benchmark profiles without substituting or averaging
// their gates. A quick score cannot replace a required full motion/compatibility check.
const key=a=>a.slot+'/'+a.id,scopeKey=a=>JSON.stringify(a??[]);
function signature(q){return {profile:q?.provenance?.profile,bodyScope:q?.provenance?.bodyScope,referenceDigest:q?.provenance?.referenceDigest,animationRevision:q?.provenance?.animationRevision};}
const signatureKey=q=>JSON.stringify(signature(q));
function ids(q){
 const m=new Map();
 for(const row of q?.assets??[]){
  const id=key(row);if(!row.slot||!row.id||m.has(id))throw Error('duplicate or invalid asset '+id);
  m.set(id,row);
 }return m;
}
export function combineProfiles(reports,required){
 if(!Array.isArray(required)||!required.length||required.some(x=>!x.profile||!Array.isArray(x.bodyScope)||!x.bodyScope.length))throw Error('explicit required profile/body scopes');
 const digest=new Set(reports.map(q=>q.provenance?.referenceDigest)),revision=new Set(reports.map(q=>q.provenance?.animationRevision));
 if(digest.size!==1||revision.size!==1||!reports.length||!reports[0].provenance?.referenceDigest||!reports[0].provenance?.animationRevision)return {status:'PENDING',reason:'cannot mix standard revision / native dependency in one multi-profile certification'};
 const m=new Map();
 for(const q of reports){
  const s=signature(q),k=s.profile+'/'+scopeKey(s.bodyScope);
  if(m.has(k))throw Error('ambiguous profile report '+k);
  m.set(k,{signature:s,ids:ids(q)});
 }
 const requiredKeys=required.map(r=>r.profile+'/'+scopeKey(r.bodyScope));
 if(new Set(requiredKeys).size!==requiredKeys.length)throw Error('duplicate required profile scope');
 const absent=requiredKeys.filter(k=>!m.has(k));
 // Union all supplied asset IDs; do not let an asset disappear from a targeted profile.
 const allIds=[...new Set([...m.values()].flatMap(x=>[...x.ids.keys()]))].sort();
 const assets=allIds.map(id=>{
   const samples=requiredKeys.map(k=>{
     const a=m.get(k)?.ids.get(id);
     if(!a)return {profileScope:k,status:'MISSING',candidateEligible:false,formal:false};
     const coverage=a.coverage===100,hard=(a.hardFailures??[]).length,complete=Number.isFinite(a.candidateScore??a.score)&&coverage,eligible=complete&&!hard&&a.candidateEligible===true,formal=eligible&&a.status==='PASS'&&a.reference?.status==='approved';
     return {profileScope:k,status:a.status,score:a.score??a.candidateScore??null,hard,coverage:a.coverage,candidateEligible:eligible,formal};
   });
   return {id,candidateEligible:samples.every(x=>x.candidateEligible),formal:samples.every(x=>x.formal),hard:samples.reduce((n,p)=>n+(p.hard??0),0),failed:samples.filter(p=>!p.candidateEligible).map(p=>p.profileScope),samples};
 });
 const candidate=assets.filter(x=>x.candidateEligible).length,formal=assets.filter(x=>x.formal).length;
 return {schema:'atom-profile-gate-v1',status:absent.length?'PENDING':formal===assets.length&&assets.length?'PASS':candidate===assets.length&&assets.length?'CANDIDATE_COMPLETE':'REVIEW',referenceDigest:[...digest][0],animationRevision:[...revision][0],required,absent,assetCount:assets.length,candidateEligible:candidate,formalAccepted:formal,assets,
 note:'Strict intersection of explicit native profile/body scopes; no score average, no promotion without independently approved references.'};
}
