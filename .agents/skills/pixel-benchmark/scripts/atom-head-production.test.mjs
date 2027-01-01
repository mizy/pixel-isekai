import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyExpressionBuild,summarizeHeadRun} from './atom-head-production.mjs';
const a=[1,2,3,4,5,6,7,8,'#000000','#ffffff'];
test('expression source must match generated atlas exactly, not just exist',()=>{
 const key='face:dot-a-face',s={[key]:a};
 assert.equal(verifyExpressionBuild(s,{parts:{[key]:a}},['a'])[0].compiled,true);
 assert.equal(verifyExpressionBuild(s,{parts:{[key]:[...a.slice(0,-1),'#ababab']}},['a'])[0].compiled,false);
 assert.equal(verifyExpressionBuild(s,{parts:{}},['a'])[0].compiled,false);
 assert.throws(()=>verifyExpressionBuild({}, {},['../../secret']),/explicit/);
});
const report=profile=>({provenance:{profile,referenceDigest:'same',animationRevision:'same',bodyScope:['male','female','sturdy']},assets:['face','hair'].map(slot=>({slot,id:'dot-a-'+slot,candidateScore:96,candidateEligible:true,coverage:100,hardFailures:[],status:'PENDING'}))});
const roles={castUnchanged:true,actors:[{id:'a',compared:120,bodyStable:120,faceVisible:120,hairVisible:120}]};
const portrait={rows:[{id:'a',status:'OBSERVED',pause:0,blinkPass:true,negatives:[{kind:'shifted',applied:true,matched:true,expected:'REVIEW'}]}]};
test('both actual target profiles and observed portrait are required; not a formal certificate',()=>{
 const x=summarizeHeadRun(['a'],[report('batch'),report('full')],portrait,roles);assert.equal(x.status,'CANDIDATE_COMPLETE');assert.equal(x.profiles[0].formal,0);
 assert.equal(summarizeHeadRun(['a'],[report('batch')],portrait,roles).status,'REVIEW');
 assert.equal(summarizeHeadRun(['a'],[report('batch'),report('full')],{},roles).status,'REVIEW');
 const broken=report('full');broken.assets.pop();assert.equal(summarizeHeadRun(['a'],[report('batch'),broken],portrait,roles).status,'REVIEW');
});

test('changed reference and partial actual role render cannot certify',()=>{const full=report('full');full.provenance.referenceDigest='different';assert.equal(summarizeHeadRun(['a'],[report('batch'),full],portrait,roles).status,'REVIEW');assert.equal(summarizeHeadRun(['a'],[report('batch'),report('full')],portrait,{castUnchanged:true,actors:[]}).status,'REVIEW')});

test('an unobserved perturbation does not count as native diagnosis evidence',()=>{const p=structuredClone(portrait);p.rows[0].negatives[0].applied=false;assert.equal(summarizeHeadRun(['a'],[report('batch'),report('full')],p,roles).status,'REVIEW')});
