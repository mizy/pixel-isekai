import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {gateHeadHoldout} from './atom-head-holdout-gate.mjs';import {summarizeHeadRun} from './atom-head-production.mjs';
const base='art-source/chapter-one/A-fourth-heads-throughput-v2/',read=p=>JSON.parse(readFileSync(base+p)),ids=['lily','nico'],contract=read('head-quality-contract.json'),bad=read('preview/hair-holdout-before-margin.json'),good=read('preview/hair-holdout.json');
test('the actual historic false green still fails the declared extra gate',()=>{
 const old=read('preview/rim-first-targeted.json');assert.equal(old.status,'CANDIDATE_COMPLETE');
 const first=gateHeadHoldout(ids,contract,bad),last=gateHeadHoldout(ids,contract,good);
 assert.equal(first.status,'REVIEW');assert.equal(first.frames,240);assert.equal(first.failed,30);
 assert.equal(last.status,'OBSERVED');assert.equal(last.frames,240);assert.equal(last.failed,0);
});
test('missing or duplicated native frame/region and manipulated aggregate cannot be accepted',()=>{
 assert.equal(gateHeadHoldout(ids,contract,undefined).status,'PENDING');assert.equal(gateHeadHoldout(ids,null,good).status,'PENDING');assert.equal(gateHeadHoldout(ids,undefined,undefined).status,'NOT_DECLARED');
 let r=structuredClone(good);r.results[0].rows[0]=r.results[0].rows[1];assert.equal(gateHeadHoldout(ids,contract,r).status,'PENDING');
 r=structuredClone(good);r.results[0].rows[0].tests.pop();assert.equal(gateHeadHoldout(ids,contract,r).status,'PENDING');
 r=structuredClone(good);r.results[0].rows[0].scalpRim.coverage=100.1;assert.equal(gateHeadHoldout(ids,contract,r).status,'PENDING');
 r=structuredClone(bad);r.failures=[];assert.notEqual(gateHeadHoldout(ids,contract,r).status,'OBSERVED');
});
test('the composed candidate gate cannot ignore a real declared holdout defect',()=>{
 const archived=read('preview/final-targeted.json');
 const profiles=archived.profiles.map(p=>({provenance:{profile:p.profile,referenceDigest:p.referenceDigest,animationRevision:p.animationRevision,bodyScope:p.bodyScope},assets:p.rows.map(r=>({slot:r.id.split('/')[0],id:r.id.split('/')[1],candidateScore:r.score,candidateEligible:r.eligible,coverage:r.coverage,hardFailures:[],status:'PENDING'}))}));
 const portrait=read('preview/portraits/placement-report.json'),roles=read('preview/report.json');
 assert.equal(summarizeHeadRun(ids,profiles,portrait,roles,contract,bad).status,'REVIEW');
 assert.equal(summarizeHeadRun(ids,profiles,portrait,roles,contract,undefined).status,'REVIEW');
 assert.equal(summarizeHeadRun(ids,profiles,portrait,roles,contract,good).status,'CANDIDATE_COMPLETE');
});
test('fresh near-threshold poses are distinct from the archived group samples, not just new labels',()=>{
 const p=read('preview/near-threshold-sweep.json');assert.equal(p.rows.length,16);assert.equal(p.observed,16);assert.equal(p.review,0);assert.equal(p.notCovered,0);
 const seen=new Set();for(const r of p.rows){
  assert.equal(r.distinctFromOriginal,true);assert(!r.oldPixelHashes.includes(r.pixelHash));assert(!r.oldLayerHashes.includes(r.layerHash));assert(!r.oldPhases.includes(r.actualPhase));assert(r.tests.every(t=>t.pass));assert(r.scalpRim.coverage>=96);
  const key=[r.id,r.dir,r.action,r.pixelHash].join('/');assert(!seen.has(key));seen.add(key);
 }
});
