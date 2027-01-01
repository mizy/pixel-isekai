import test from 'node:test';
import assert from 'node:assert/strict';
import {compareProfileRegressions as cmp} from './atom-profile-regression.mjs';
const scope=[{profile:'quick',bodyScope:['male','female']},{profile:'full',bodyScope:['male','female','sturdy']}];
const row=(id,s=97)=>({id,candidateEligible:true,formal:false,hard:0,samples:scope.map(r=>({profileScope:r.profile+'/'+JSON.stringify(r.bodyScope),score:s,hard:0,coverage:100,candidateEligible:true,formal:false}))});
const receipt=(assets=[row('face/a'),row('hair/b')],extras={})=>({schema:'atom-profile-gate-v1',status:'CANDIDATE_COMPLETE',assetCount:assets.length,assets,required:scope,absent:[],fingerprint:{digest:'sealed'},referenceDigest:'reference',animationRevision:'animation',...extras});
test('actual repairs and explicit new passing assets are allowed, no formal promotion implied',()=>{
 const x=cmp(receipt(),receipt([row('face/a',99),row('hair/b'),row('face/c')]),{targets:['face/a'],allowedAdds:['face/c']});assert.equal(x.status,'PASS');assert.deepEqual(x.impacted,['face/a']);assert.equal(x.observations[0].formal,false);
});
test('missing asset, unlisted addition, score loss on named target and hard failures never hidden',()=>{
 const newRow=row('face/a',95);newRow.samples[1].hard=1;newRow.hard=1;newRow.candidateEligible=false;
 const x=cmp(receipt(),receipt([newRow,row('face/c')]),{targets:['face/a']});assert.equal(x.status,'REVIEW');for(const code of ['asset-disappeared','unexpected-asset-added','score-regressed','new-hard-failure','candidate-regressed'])assert.ok(x.regressions.some(r=>r.reason===code));
});
test('cross-reference comparison is diagnostic only, never certified',()=>{const x=cmp(receipt(),receipt(undefined,{referenceDigest:'changed'}));assert.equal(x.status,'PENDING');assert.equal(x.comparable,false)});
test('coverage loss, missing profile or duplicate identifiers prevent passing',()=>{
 const r=row('face/a');r.samples.pop();r.samples[0].coverage=80;
 const x=cmp(receipt(),receipt([r,row('hair/b')]));assert.equal(x.status,'REVIEW');assert.ok(x.regressions.some(r=>r.reason==='coverage-regressed'));assert.ok(x.regressions.some(r=>r.reason==='profile-disappeared'));assert.throws(()=>cmp(receipt(),receipt([row('face/a'),row('face/a')])),/duplicate/);
});
test('incomplete or unsealed receipts are pending, not passes',()=>{assert.equal(cmp(receipt(),receipt(undefined,{fingerprint:null})).status,'PENDING');assert.equal(cmp(receipt(),receipt(undefined,{absent:['full']})).status,'PENDING')});
