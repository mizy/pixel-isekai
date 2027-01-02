// Re-evaluate frozen old measurements under the explicit approval, without claiming a fresh native render.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {scoreAtom} from '../../../.agents/skills/pixel-benchmark/scripts/atom-quality.mjs';
import {applyReferenceApprovals,loadReferenceApprovals,referenceFingerprint} from '../../../.agents/skills/pixel-benchmark/scripts/atom-reference-approval.mjs';
const root=new URL('./',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex'),read=f=>readFileSync(new URL(f,root));
const manifest=loadReferenceApprovals(),old='99e6d512ad9692ca989d15c9ef7d4a2fbd284b01cdc637146273bfcde63d3eed',revision='c4a0f0995a954800e2d40f3dd26da1d70c0acf02',scope=['male','female','sturdy'],current=referenceFingerprint(revision);
const names=['dot-v2-final10','dot-v2-aila-repaired','dot-v2-fresh-final','dot-v2-final10-full','dot-v2-aila-repaired-full','dot-v2-fresh-final-full','dot-v2-final5hair-negative'];
if(process.argv.includes('--capture')){
 for(const name of names){
  const path='.verify/atoms/'+name,report=JSON.parse(readFileSync(path+'/quality.json')),q=JSON.parse(readFileSync(path+'/quality-reference.json'));assert.equal(q.digest,old);assert.deepEqual(q.bodyScope,scope);assert.equal(q.animationRevision,revision);
  const dir=new URL('evidence/'+name+'/',root);mkdirSync(dir,{recursive:true});const assets=report.assets.filter(a=>['face','hair'].includes(a.slot));const receipts=[];
  for(const a of assets){const b=readFileSync(path+'/'+a.detail),file=a.detail.split('/').at(-1);writeFileSync(new URL(file,dir),b);receipts.push({id:a.id,slot:a.slot,file,sha256:sha(b),candidateScore:a.candidateScore,candidateEligible:a.candidateEligible});}
  writeFileSync(new URL('index.json',dir),JSON.stringify({run:name,originalReportSha256:sha(readFileSync(path+'/quality.json')),reference:q,receipts},null,2)+'\n');
 }
}
const rows=[];
for(const name of names){
 const base='evidence/'+name+'/',index=JSON.parse(read(base+'index.json'));assert.equal(index.reference.digest,old);assert.deepEqual(index.reference.bodyScope,scope);assert.equal(index.reference.animationRevision,revision);
 for(const a of index.receipts){
  const b=read(base+a.file);assert.equal(sha(b),a.sha256);const item=JSON.parse(gunzipSync(b));assert.equal(item.reference.referenceDigest,old);assert.equal(item.reference.profile,index.reference.profile);assert.deepEqual(item.reference.bodyScope,scope);assert.equal(item.id,a.id);assert.equal(item.slot,a.slot);
  const key=item.slot+'/'+item.id;
  const refs=applyReferenceApprovals({[key]:item.reference},manifest,{animationRevision:revision});assert.equal(refs[key].status,'approved');
  const measurements=Object.values(item.dimensions).flatMap(d=>d.metrics.flatMap(m=>m.measurements??[])),legacyHard=item.hardFailures.filter(h=>!measurements.some(m=>m.hard&&m.id===h.metric&&m.sample===h.sample));
  const result=scoreAtom({id:item.id,slot:item.slot,measurements,exclusions:item.reference.exclusions,reference:refs[key],legacyHard,durationMs:item.durationMs});
  assert.equal(result.candidateScore,item.candidateScore);assert.equal(result.candidateEligible,item.candidateEligible);assert.equal(result.score,item.candidateScore);assert.equal(result.status==='PASS',item.candidateEligible);
  assert.equal(applyReferenceApprovals({[key]:{...item.reference,referenceDigest:current}},manifest,{animationRevision:revision})[key].status,'candidate','new digest cannot inherit old approval');
  rows.push({run:name,profile:item.reference.profile,id:item.id,slot:item.slot,candidateScore:item.candidateScore,formalScore:result.score,status:result.status,grade:result.grade,coverage:result.coverage,hardFailures:result.hardFailures,sourceSha256:a.sha256,source:base+a.file});
 }
}
const good=rows.filter(r=>r.run!=='dot-v2-final5hair-negative'),negative=rows.filter(r=>r.run==='dot-v2-final5hair-negative');assert.equal(negative.length,5);assert(negative.every(x=>x.status==='FAIL'));
const latest=new Map();for(const r of good)latest.set([r.profile,r.slot,r.id].join('/'),r);
const profiles=Object.fromEntries(['batch','full'].map(p=>{const a=[...latest.values()].filter(r=>r.profile===p);return[p,{total:a.length,pass:a.filter(r=>r.status==='PASS').length,review:a.filter(r=>r.status==='REVIEW').length,fail:a.filter(r=>r.status==='FAIL').length,min:Math.min(...a.map(r=>r.formalScore)),max:Math.max(...a.map(r=>r.formalScore))}]}));
assert.equal(profiles.batch.total,15);assert.equal(profiles.batch.pass,15);assert.equal(profiles.full.total,15);assert.equal(profiles.full.pass,15);
const out={schema:'historical-reference-approval-v1',scope:'historical source measurements with old exact fingerprint; not current source approval or fresh native replay',oldDigest:old,currentDigest:current,currentStatus:'PENDING_EXPLICIT_APPROVAL',approvedBodyScope:scope,profiles,priorReviewPreserved:good.filter(r=>r.status==='REVIEW').length,negativeCases:negative.length,rows};
writeFileSync(new URL('historical-regrade.json',root),JSON.stringify(out,null,2)+'\n');console.log({profiles,priorReview:out.priorReviewPreserved,negativeCases:negative.length,current});
