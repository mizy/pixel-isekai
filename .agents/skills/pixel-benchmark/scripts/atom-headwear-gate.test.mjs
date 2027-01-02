import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {gateHeadwear} from './atom-headwear-gate.mjs';
const dir='art-source/chapter-one/A-guild-hats-throughput-v2/',read=p=>JSON.parse(readFileSync(dir+p)),contract=read('hat-contract.json'),actual=read('preview/native-hat-quality.json');
test('headwear full actual contract, negative controls, distinct phases and exact semantic samples',()=>{
 const a=gateHeadwear(contract,actual);assert.equal(a.status,'OBSERVED');assert.equal(a.frames,960);assert.equal(a.regions,960);
 for(const mutate of [x=>x.results[0].rows.pop(),x=>x.results[0].rows[1]=x.results[0].rows[0],x=>x.results[0].rows[1].candidateHash=x.results[0].rows[0].candidateHash,x=>x.results[0].rows[0].tests.pop(),x=>x.results[0].rows[0].contact.intersection=1,x=>x.negatives[0].detached.intersection=50]){
 const broken=structuredClone(actual);mutate(broken);assert.equal(gateHeadwear(contract,broken).status,'REVIEW');}
 assert.equal(gateHeadwear(null,actual).status,'PENDING');
});
