// Compare actual multi-profile receipts across asset edits. A repair may improve
// its named targets but must not silently degrade other assets or their coverage.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const sort=x=>[...x].sort();
const scope=r=>JSON.stringify(r.required??[]);
const index=(rows,label)=>{
 const m=new Map();
 for(const row of rows??[]){
  if(!row.id||m.has(row.id))throw Error('duplicate or missing '+label+' ID: '+row.id);
  m.set(row.id,row);
 }return m;
};
const valid=r=>r?.schema==='atom-profile-gate-v1'&&Array.isArray(r.assets)&&r.assets.length>0&&r.assets.length===r.assetCount&&r.fingerprint?.digest&&r.referenceDigest&&r.animationRevision&&Array.isArray(r.required)&&r.required.length>0&&!(r.absent??[]).length&&!['PENDING'].includes(r.status);
export function compareProfileRegressions(before,after,{targets=[],allowedAdds=[],maxScoreLoss=.05}={}){
 if(!Number.isFinite(maxScoreLoss)||maxScoreLoss<0||maxScoreLoss>1)throw Error('score regression tolerance must be 0–1');
 if(!valid(before)||!valid(after))return {status:'PENDING',reason:'complete sealed profile receipts required'};
 const comparable=before.referenceDigest===after.referenceDigest&&before.animationRevision===after.animationRevision&&scope(before)===scope(after);
 const b=index(before.assets,'before'),a=index(after.assets,'after'),target=new Set(targets),adds=new Set(allowedAdds),regressions=[],changes=[],observations=[];
 const warn=(id,profile,reason,detail)=>regressions.push({id,profile,reason,...detail});
 for(const id of target)if(!b.has(id)||!a.has(id))warn(id,null,'target-missing',{});
 for(const id of adds)if(b.has(id)||!a.has(id))warn(id,null,'expected-new-asset-not-added',{});
 for(const [id,old] of b){
  const next=a.get(id);
  if(!next){warn(id,null,'asset-disappeared',{});continue;}
  const o=index((old.samples??[]).map(p=>({...p,id:p.profileScope})),'before profile'),n=index((next.samples??[]).map(p=>({...p,id:p.profileScope})),'after profile');
  if(o.size!==before.required.length||n.size!==after.required.length)warn(id,null,'incomplete-profile-samples',{});
  if(old.candidateEligible&&!next.candidateEligible)warn(id,null,'candidate-regressed',{});
  if(old.formal&&!next.formal)warn(id,null,'formal-regressed',{});
  if(Number(next.hard??0)>Number(old.hard??0))warn(id,null,'new-hard-failure',{before:old.hard,after:next.hard});
  for(const [p,x] of o){
   const y=n.get(p);
   if(!y){warn(id,p,'profile-disappeared',{});continue;}
   if(Number(y.coverage??0)<Number(x.coverage??0))warn(id,p,'coverage-regressed',{before:x.coverage,after:y.coverage});
   if(x.candidateEligible&&!y.candidateEligible)warn(id,p,'profile-candidate-regressed',{});
   if(x.formal&&!y.formal)warn(id,p,'profile-formal-regressed',{});
   if(Number(y.hard??0)>Number(x.hard??0))warn(id,p,'profile-new-hard-failure',{});
   if(Number.isFinite(x.score)&&Number.isFinite(y.score)){
    const delta=Number((y.score-x.score).toFixed(4));
    if(delta)changes.push({id,profile:p,before:x.score,after:y.score,delta,target:target.has(id)});
    // A declared fix is not a waiver for a worse score; hard/coverage/status
    // regressions are never exempt, even on a targeted asset.
    if(delta < -maxScoreLoss)warn(id,p,'score-regressed',{delta,target:target.has(id)});
   }else if(Number.isFinite(x.score)&&!Number.isFinite(y.score))warn(id,p,'score-disappeared',{});
  }
 }
 for(const [id,row] of a)if(!b.has(id)){
  if(!adds.has(id))warn(id,null,'unexpected-asset-added',{});
  if(!row.candidateEligible||row.hard)warn(id,null,'new-asset-not-candidate',{});
  observations.push({id,added:true,candidate:row.candidateEligible,formal:row.formal});
 }
 const impacted=sort(new Set(changes.map(x=>x.id)));
 const unintended=impacted.filter(id=>!target.has(id));
 // Cross-standard numbers can be useful diagnosis but cannot establish a
 // quality regression gate, even when all observed values appear unchanged.
 return {schema:'atom-profile-regression-v1',status:!comparable?'PENDING':regressions.length?'REVIEW':'PASS',reason:!comparable?'reference, animation revision or required profile changed; cross-version comparison is diagnostic only':undefined,before:before.fingerprint.digest,after:after.fingerprint.digest,comparable,maxScoreLoss,targets:sort(target),allowedAdds:sort(adds),matched:b.size-[...b.keys()].filter(id=>!a.has(id)).length,changes,impacted,unintended,regressions,observations,note:'PASSED regression check is not formal asset acceptance. It only preserves measured quality between comparable sealed native runs.'};
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??'')).href){
 const [before,after,out,...args]=process.argv.slice(2);
 if(!before||!after||!out)throw Error('usage: atom-profile-regression.mjs <before.json> <after.json> <out.json> [--targets=a,b] [--adds=a,b]');
 const list=k=>(args.find(a=>a.startsWith('--'+k+'='))??'').split('=').slice(1).join('=').split(',').filter(Boolean);
 const report=compareProfileRegressions(JSON.parse(readFileSync(before)),JSON.parse(readFileSync(after)),{targets:list('targets'),allowedAdds:list('adds')});
 writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:report.status,reason:report.reason,matched:report.matched,changed:report.impacted?.length,regressions:report.regressions?.length,out},null,2));
 if(report.status!=='PASS')process.exitCode=1;
}
