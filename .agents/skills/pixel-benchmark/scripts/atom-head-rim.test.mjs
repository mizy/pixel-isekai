import test from 'node:test';import assert from 'node:assert/strict';import {rimGate} from './atom-head-rim.mjs';
import {readFileSync} from 'node:fs';
test('rim diagnostic refuses inadequate or inconsistent support',()=>{
 assert.equal(rimGate({support:0,covered:0,coverage:0}),'PENDING');
 assert.equal(rimGate({support:100,covered:99,coverage:100}),'PENDING');
 assert.equal(rimGate({support:100,covered:95,coverage:95}),'REVIEW');
 assert.equal(rimGate({support:100,covered:96,coverage:96}),'OBSERVED');
});
test('real archived eight-direction holdout demonstrates the rim had independent failures and final pass',()=>{
 const p='art-source/chapter-one/A-fourth-heads-throughput-v2/preview/',a=JSON.parse(readFileSync(p+'hair-holdout-before-margin.json')),b=JSON.parse(readFileSync(p+'hair-holdout.json'));
 assert(a.failures.length>0);assert(a.failures.every(x=>rimGate(x.scalpRim)==='REVIEW'));assert.equal(b.failures.length,0);
 assert.equal(b.results.reduce((n,r)=>n+r.rows.length,0),240);assert(b.results.every(r=>r.rows.every(x=>rimGate(x.scalpRim)==='OBSERVED')));
});
