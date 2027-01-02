import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {attributePair,attributeFootwearRecord} from './atom-pair-attribution.mjs';
const make=(standard,swapLeft,swapRight,both)=>attributePair({standard,swapLeft,swapRight,both});
test('candidate standard is not self-approved and missing/contaminated control is pending',()=>{
 assert.equal(make(.03,.07,.01,.08).status,'PENDING');
 assert.equal(make(0,0,0,NaN).status,'PENDING');
 assert.equal(attributeFootwearRecord({frames:[]}).status,'PENDING');
});
test('separately identify left/right and pure interactions',()=>{
 assert.equal(make(0,.12,0,.13).route,'LEFT_SINGLE');
 assert.equal(make(0,0,.1,.1).route,'RIGHT_SINGLE');
 assert.equal(make(0,0,0,.08).route,'INTERACTION_ONLY');
 assert.equal(make(0,.12,0,.17).route,'LEFT_AND_INTERACTION');
});
test('matched pair can rescue failed single swap; no regression is not universal approval',()=>{
 assert.equal(make(0,.12,0,0).route,'PAIR_RESCUES_SINGLE');
 assert.equal(make(0,0,0,0).route,'NO_OBSERVED_REGRESSION');
});
test('real four-way native fixture isolates Dawn trousers, imported socks and pair-only fault; repair verified',()=>{
 const root=new URL('../../../../art-source/chapter-one/A-atom-benchmark-v2-repair/preview/',import.meta.url);
 const load=name=>JSON.parse(readFileSync(new URL(name,root))).records.map(r=>attributeFootwearRecord(r));
 const before=load('footwear-four-way.json'),after=load('footwear-four-way-after.json');
 assert.equal(before[0].worst.route,'LEFT_AND_INTERACTION');
 assert.equal(before[1].worst.route,'LEFT_SINGLE');
 assert.equal(before[2].worst.route,'PAIR_RESCUES_SINGLE');
 assert.equal(before[3].worst.route,'LEFT_SINGLE');
 assert.equal(before[4].worst.route,'INTERACTION_ONLY');
 assert.equal(after[3].worst.route,'NO_OBSERVED_REGRESSION');
 assert.equal(after[4].worst.route,'NO_OBSERVED_REGRESSION');
 for(const i of [0,1,2,5])assert.deepEqual(after[i],before[i]);
});
