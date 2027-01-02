import test from 'node:test';
import assert from 'node:assert/strict';
import {options,summarize} from './crowd.mjs';

test('GPU-CROWD-001 默认包含千人并支持独立万人档',()=>{
  assert.deepEqual(options([]).counts,[1,10,30,50,100,1000]);
  assert.deepEqual(options(['--counts=10000']).counts,[10000]);
  for(const flag of ['--counts=0','--counts=10,10','--frames=19','--warmup=-1','--count=1'])
    assert.throws(()=>options([flag]));
});

test('FPS 按总耗时计算，P95 使用最近秩，漏帧或未提交不能通过',()=>{
  const samples=Array.from({length:20},(_,i)=>({
    frameMs:i===19?50:10,sceneMs:2,submitMs:4,draws:3,submits:1,sprites:200,
  }));
  const run={count:10,samples,backend:'webgpu',rigMs:Array(20).fill(1)};
  const result=summarize(run,20);
  assert.equal(result.fps,83.33);
  assert.equal(result.p95Ms,10);
  assert.equal(result.rigP50Ms,1);
  assert.throws(()=>summarize(run,21));
  assert.throws(()=>summarize({...run,backend:'canvas'},20));
  for(const bad of [{draws:0},{submits:0},{sprites:9},{sceneMs:NaN},{frameMs:0}])
    assert.throws(()=>summarize({...run,samples:[{...samples[0],...bad},...samples.slice(1)]},20));
});

import {pauses} from './crowd-tools.mjs';
test('GC 仅计本次主线程测量区间，缺标记不得报零',()=>{
  const event=(name,ts,tid=1)=>({name,ts,dur:2000,ph:'X',pid:1,tid});
  assert.equal(pauses([]),null);
  assert.deepEqual(pauses([event('crowd-begin',1000),event('MinorGC',500),event('MajorGC',3000),
    event('MajorGC',3000,2),event('crowd-end',4000)]),{count:2,totalMs:2.5,maxMs:1.5});
});
