import {test} from 'node:test';
import assert from 'node:assert/strict';
import {referenceFingerprint,applyReferenceApprovals} from './atom-reference-approval.mjs';
const digest='a'.repeat(64);
const c={'hair/test':{id:'standard-slot/hair',version:1,status:'candidate',referenceDigest:digest,profile:'quick',bodyScope:['male','female']}};
const manifest={schema:'atom-reference-approvals-v1',approved:[{digest,slots:['hair'],profiles:['quick'],bodyScope:['male','female'],approvedBy:'test reviewer',approvedAt:'2027-01-01T12:00:00Z',evidence:'test-only receipt'}]};
test('approval is an external exact reference decision, never inferred from score',()=>{
 assert.equal(applyReferenceApprovals(c,{...manifest,approved:[]},{animationRevision:'sha'})['hair/test'].status,'candidate');
 assert.equal(applyReferenceApprovals(c,manifest,{animationRevision:'sha'})['hair/test'].status,'approved');
 assert.equal(applyReferenceApprovals(c,manifest)['hair/test'].status,'candidate');
 assert.equal(applyReferenceApprovals({'hair/test':{...c['hair/test'],profile:'batch'}},manifest,{animationRevision:'sha'})['hair/test'].status,'candidate');
 assert.equal(applyReferenceApprovals({'hair/test':{...c['hair/test'],referenceDigest:'b'.repeat(64)}},manifest,{animationRevision:'sha'})['hair/test'].status,'candidate');
 assert.throws(()=>applyReferenceApprovals(c,{...manifest,approved:[{...manifest.approved[0],evidence:''}]},{animationRevision:'sha'}),/independent review/);
});
test('reference fingerprint fixes native base and dependency provenance',()=>{
 const a=referenceFingerprint('test-1');assert.match(a,/^[a-f0-9]{64}$/);assert.equal(a,referenceFingerprint('test-1'));assert.notEqual(a,referenceFingerprint('test-2'));
});
