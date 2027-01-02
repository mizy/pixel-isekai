import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensions, metricSpecs, lowerScore, robustScore, grade, measure, scoreAtom } from './atom-quality.mjs';
import { fromLegacy, qualityMarkdown } from './atom-quality-legacy.mjs';
const ref = { id:'reference-fixture-only', status:'approved', version:1, expectedSamples:Object.fromEntries(Object.keys(metricSpecs).map(id=>[id,['fixture']])) };
const all = (score=100) => Object.keys(metricSpecs).map(id=>measure(id,1,'fixture',{score}));
const single = (measurements,reference=null,rest={})=>scoreAtom({id:'hair-fixture',slot:'hair',measurements,reference,...rest});
test('piecewise score is continuous, bounded, monotonic and deterministic',()=>{
  assert.deepEqual([0,1,1.5,2,3,4,9].map(x=>lowerScore(x,[1,2,4])),[100,100,90,80,40,0,0]);
  assert.equal(robustScore([100,100,100,100,100,100,100,100,100,0]),50);
  assert.equal(robustScore([100,90,80,70]),77.5);
  assert.deepEqual([99,95,94,90,89,80,79,null].map(grade),['S','S','A','A','B','B','C',null]);
});
test('missing/reference-pending cannot yield a full score, even with good measurements',()=>{
  let r=single([measure('geometry.anchor',0,'forward')]);
  assert.equal(r.status,'PENDING');assert.equal(r.score,null);assert.equal(r.grade,null);
  assert.equal(r.observedScore,100);assert(r.coverage>0&&r.coverage<100);
  r=single(all());assert.equal(r.coverage,100);assert.equal(r.status,'PENDING');assert.equal(r.score,null);
  r=single([],ref);assert.equal(r.score,null);assert.equal(r.observedScore,null);assert.equal(r.coverage,0);
});
test('all measured approved metrics produce weighted full grade, without partial inflation',()=>{
  const rr=all().map(m=>({...m,score:metricSpecs[m.id].dimension==='A'?60:100}));
  const r=single(rr,ref);
  assert.equal(r.score,90);assert.equal(r.grade,'A');assert.equal(r.status,'REVIEW');assert.deepEqual(r.belowFloor,[{dimension:'A',score:60,required:80}]);
  assert.equal(Object.values(dimensions).reduce((a,b)=>a+b),100);
  assert.equal(single(all(85),ref).status,'REVIEW');
  assert.equal(single(all(70),ref).status,'FAIL');
});
test('source contract must enumerate samples and cannot pass partial coverage',()=>{
  const more={...ref,expectedSamples:{...ref.expectedSamples,'motion.coverage':['fixture','required-second-frame']}};
  const r=single(all(),more);
  assert.equal(r.status,'PENDING');assert.equal(r.score,null);
  assert(r.coverage<100);
  assert.deepEqual(r.dimensions.M.metrics.find(m=>m.id==='motion.coverage').missingSamples,['required-second-frame']);
  assert.throws(()=>single(all(),{id:'bad',version:1,status:'approved'}),/explicit sample contract/);
});
test('hard failure fails immediately and cannot be compensated by high other scores',()=>{
  let r=single([measure('assembly.requiredVisibility',25,'down',{score:0,hard:true,reason:'covers eye'})]);
  assert.equal(r.status,'FAIL');assert.equal(r.score,null);assert.equal(r.hardFailures.length,1);
  r=single(all().map(m=>m.id==='geometry.anchor'?{...m,hard:true}:m),ref);
  assert.equal(r.score,100);assert.equal(r.status,'FAIL');
});
test('declared inapplicability requires an approved contract; duplicate samples rejected',()=>{
  const r=single(all().filter(m=>m.id!=='motion.coverage'),ref,{exclusions:{'motion.coverage':'static asset contract'}});
  assert.equal(r.score,100);
  assert.throws(()=>single([],null,{exclusions:{'motion.coverage':'no contract'}}),/unapproved/);
  const m=measure('geometry.anchor',1,'down');
  assert.throws(()=>single([m,m],ref),/geometry.anchor:down/);
});
const dirs=['down','se','right','ne','up'];
const legacy=(bad=false)=>({revision:'fixture',rows:[
  {id:'ATM-003',target:'hair/test',pass:!bad,metrics:{bad:bad?['down']:[],durationMs:12,hostCounts:[Array(8).fill(20),Array(8).fill(20)]}},
  {id:'ATM-009',target:'hair/test',pass:true,metrics:{textures:dirs.map(dir=>({dir,bone:'head',solid:100,isolated:0,holes:0,soft:20,fringe:0}))}},
]});
test('legacy bridge keeps unmeasured anatomy/animation/visibility/presentation pending',()=>{
  const r=fromLegacy(legacy());
  assert.equal(r.assetCount,1);const a=r.assets[0];
  assert.equal(a.score,null);assert.equal(a.status,'PENDING');assert.equal(a.durationMs,12);
  assert.equal(a.dimensions.M.observed,null);assert.equal(a.dimensions.V.observed,null);
  assert.equal(a.dimensions.T.score,null);assert(a.dimensions.T.observed>0);
  assert.equal(a.dimensions.A.metrics.find(m=>m.id==='assembly.requiredVisibility').status,'PENDING');
  assert.match(qualityMarkdown(r),/hair\/test/);
  assert.equal(fromLegacy(legacy(true)).assets[0].status,'FAIL');
});
test('missing native sample is never counted as successful, missing source directional fails',()=>{
  const r=legacy();r.rows[0].metrics.hostCounts[0].pop();r.rows[1].metrics.textures.pop();
  const a=fromLegacy(r).assets[0];
  assert(a.hardFailures.some(f=>f.metric==='direction.source'));
  assert(a.hardFailures.some(f=>f.metric==='direction.native'));
});

test('candidate explicit slot exclusions and full observed coverage yield candidate-only score',()=>{
 const exclusion={'assembly.connection':'no arm coverage for hair'};
 const candidate={...ref,status:'candidate',exclusions:exclusion};
 const r=single(all(92).filter(m=>m.id!=='assembly.connection'),candidate,{exclusions:exclusion});
 assert.equal(r.candidateScore,92);assert.equal(r.candidateGrade,'A');assert.equal(r.candidateEligible,true);assert.equal(r.score,null);assert.equal(r.status,'PENDING');
});
