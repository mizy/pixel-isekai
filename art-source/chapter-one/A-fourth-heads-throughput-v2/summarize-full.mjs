import assert from 'node:assert/strict';import {readFileSync,writeFileSync} from 'node:fs';
const here=new URL('./',import.meta.url),label=process.argv[2]??'heads4-186-final';
assert(/^[a-zA-Z0-9_-]{1,75}$/.test(label));
const read=p=>JSON.parse(readFileSync(p)),gate=read('.verify/atoms/'+label+'-profile-gate.json');
assert.equal(gate.assetCount,186);assert.equal(gate.candidateEligible,186);assert.equal(gate.formalAccepted,0);
const profiles={},reports={};
for(const r of gate.runs){const name=r.scope.profile,q=read('.verify/atoms/'+r.name+'/quality.json'),old=read('.verify/atoms/'+r.name+'/report.json');reports[name]=q;const rows=q.assets;
 const legacyRows={};for(const a of old.rows)legacyRows[a.status]=(legacyRows[a.status]??0)+1;
 const legacyFailures=old.rows.filter(x=>x.status==='FAIL').map(x=>({id:x.id,target:x.target,frames:x.metrics?.frames?.length??null,issues:[...new Set((x.metrics?.frames??[]).flatMap(f=>f[2]))]}));
 profiles[name]={bodyScope:r.scope.bodyScope,wallMs:r.elapsedMs,measurementMs:q.provenance.suiteMeasurementMs,count:rows.length,eligible:rows.filter(a=>a.candidateEligible).length,formal:rows.filter(a=>a.status==='PASS').length,hard:rows.reduce((n,a)=>n+a.hardFailures.length,0),minScore:Math.min(...rows.map(a=>a.candidateScore)),maxScore:Math.max(...rows.map(a=>a.candidateScore)),minCoverage:Math.min(...rows.map(a=>a.coverage)),sGrade:rows.filter(a=>a.candidateGrade==='S').length,pairCount:q.provenance.pairs,legacyRows,legacyFailures};
 assert.equal(legacyRows.FAIL,4);assert.equal(rows.length,186);
}
const rows=reports.full.assets.map(a=>({id:a.slot+'/'+a.id,slot:a.slot,candidate:a.candidateEligible,formal:a.status==='PASS',grade:a.candidateGrade,score:a.candidateScore,status:a.status,coverage:a.coverage,hard:a.hardFailures.length,dimensions:Object.fromEntries(Object.entries(a.dimensions).map(([k,v])=>[k,v.score])),profileScores:Object.fromEntries(Object.entries(reports).map(([k,q])=>[k,q.assets.find(x=>x.slot===a.slot&&x.id===a.id).candidateScore]))}));
const result={schema:'atom-v2-release-candidate-summary-v1',scope:'Native sealed three-profile candidate quality; independent standard approval pending; old role failures preserved.',status:gate.status,assetCount:gate.assetCount,candidateEligible:gate.candidateEligible,formalAccepted:gate.formalAccepted,fingerprint:gate.fingerprint,referenceDigest:gate.referenceDigest,animationRevision:gate.animationRevision,required:gate.required,legacyProcessExitCodes:gate.legacyProcessExitCodes,profiles,assets:rows};
writeFileSync(new URL('preview/expanded-186-quality-summary.json',here),JSON.stringify(result,null,2)+'\n');console.log({status:result.status,profiles,grades:rows.reduce((a,r)=>(a[r.grade]=(a[r.grade]??0)+1,a),{})});
