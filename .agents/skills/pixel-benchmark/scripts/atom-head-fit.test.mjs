import test from 'node:test';import assert from 'node:assert/strict';
import {headBoxCandidate,searchHeadFit} from './atom-head-fit.mjs';
const b=[-100,-350,200,300];const grid={sx:[1,1.1],sy:[1],dy:[0,-20],dx:[0]};
const m=(eye,crown=100)=>({leftEye:eye,rightEye:eye,mouth:0,crown,upperScalp:crown});
test('bounded fit preserves centre unless explicitly shifted',()=>{assert.deepEqual(headBoxCandidate(b,{sx:1.1,sy:1,dy:-20,dx:2}),[-108.00000000000001,-370,220.00000000000003,300])});
test('candidate search retains hard thresholds and chooses least geometry change',()=>{const r=searchHeadFit({base:b,grid,measure:box=>box[1]===-370?m(5):m(25)});assert.equal(r.status,'CANDIDATE_FOUND');assert.equal(r.count,4);assert.equal(r.selected.dy,-20);assert.equal(r.selected.sx,1);assert.equal(r.initial.eligible,false)});
test('unknown support never produces directly approved candidate',()=>{const r=searchHeadFit({base:b,grid,measure:()=>({...m(0),crown:{faceSupport:50,occluded:100,outside:0}})});assert.equal(r.status,'REVIEW');assert.equal(r.passing,0)});
test('unsafe search size and weak thresholds refused',()=>{assert.throws(()=>searchHeadFit({base:b,grid,measure:()=>m(0),eyeMax:20}),/limits/);assert.throws(()=>searchHeadFit({base:b,grid,measure:()=>m(0),maxCandidates:2}),/count/);assert.throws(()=>searchHeadFit({base:b,grid:{...grid,sx:[2]},measure:()=>m(0)}),/bounds/)});
