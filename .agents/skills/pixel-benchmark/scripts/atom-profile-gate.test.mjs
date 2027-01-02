import test from 'node:test';import assert from 'node:assert/strict';
import {combineProfiles} from './atom-profile-gate.mjs';
const scope=['male','female','sturdy'],req=[{profile:'quick',bodyScope:['male','female']},{profile:'full',bodyScope:scope}];
const row=(id,ok=true,formal=false)=>({slot:'shoes',id,candidateScore:96,coverage:100,hardFailures:[],candidateEligible:ok,status:formal?'PASS':'PENDING',reference:{status:formal?'approved':'candidate'}});
const report=(profile,bodyScope,assets,digest='ref',rev='rev')=>({provenance:{profile,bodyScope,referenceDigest:digest,animationRevision:rev},assets});
test('quick ready cannot mask full compatibility fail; strict intersection',()=>{
 const q=report('quick',['male','female'],[row('a'),row('b')]),f=report('full',scope,[row('a'),row('b',false)]);
 const r=combineProfiles([q,f],req);assert.equal(r.assetCount,2);assert.equal(r.candidateEligible,1);assert.equal(r.formalAccepted,0);assert.equal(r.assets.find(a=>a.id==='shoes/b').failed.length,1);
});
test('missing target and unrelated reference revisions cannot pass',()=>{
 const q=report('quick',['male','female'],[row('a'),row('b')]),f=report('full',scope,[row('a')]);
 assert.equal(combineProfiles([q],req).status,'PENDING');assert.equal(combineProfiles([q,f],req).candidateEligible,1);
 const mixed=report('full',scope,[row('a'),row('b')],'other');assert.equal(combineProfiles([q,mixed],req).status,'PENDING');
});
test('formal all through explicit approved reference only; hard/incomplete never qualify',()=>{
 const q=report('quick',['male','female'],[row('a',true,true)]),f=report('full',scope,[row('a',true,true)]);
 assert.equal(combineProfiles([q,f],req).status,'PASS');
 f.assets[0].coverage=99;assert.equal(combineProfiles([q,f],req).candidateEligible,0);
});
