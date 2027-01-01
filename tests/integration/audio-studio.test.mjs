import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {statSync} from 'node:fs';
import {runnerImport} from 'vite';
import {readMix,applyMix} from '../../tools/workbench/audio-mix.mjs';
const {createScore}=(await runnerImport(resolve('src/audio/music/score.ts'),{configFile:false})).module;
const mix=readMix();
test('声音索引只指向同类资产，文件可用，曲目可被多个场景复用',()=>{
  for(const track of [...Object.values(mix.tracks),...Object.values(mix.effects)])if(track.file)
    assert.ok(statSync('public/assets/audio/'+track.file).size>10000);
  for(const e of Object.values(mix.effects))assert.equal(mix.effects[e.source].kind,e.kind);
  const routes={...mix.routes,town:'field',guild:'field'};
  const updated=applyMix(mix,{bank:'tracks',id:'field',volume:30,routes});
  assert.equal(updated.routes.town,updated.routes.guild);
  assert.equal(updated.tracks.field.volume,30);
  assert.notEqual(updated.tracks.field,mix.tracks.field);
  assert.throws(()=>applyMix(mix,{bank:'tracks',id:'field',volume:50,routes:{...routes,guild:'unknown'}}));
});
test('事件单独调音量，拒绝错误类型、任意路径、越界和原型键',()=>{
  const edit={bank:'effects',id:'hit',source:'slash',volume:0};
  const updated=applyMix(mix,edit);
  assert.equal(updated.effects.hit.source,'slash');
  assert.equal(updated.effects.hit.volume,0);
  assert.deepEqual(updated.effects.slash,mix.effects.slash);
  for(const bad of [{source:'guild'},{source:'../data'},{id:'__proto__'},{bank:'__proto__'},{volume:101},{volume:-1}]){
    assert.throws(()=>applyMix(mix,{...edit,...bad}));
  }
});
const settle=()=>new Promise(done=>setImmediate(done));
test('切场景不重播同一曲，解码迟到不会串场，关闭和销毁释放循环',async t=>{
  const requests=[],played=[],ended=[],ramps=[];
  t.mock.method(globalThis,'fetch',async url=>{
    requests.push(url);
    return {ok:true,arrayBuffer:async()=>url};
  });
  const score=createScore();
  const ctx={state:'running',currentTime:1,decodeAudioData:async data=>data,
    createGain:()=>({connect(){},disconnect(){},gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(v,t){ramps.push([v,t])}}}),
    createBufferSource:()=>({connect(){},disconnect(){},start(){played.push(this.buffer)},stop(){ended.push(this.buffer)}})};
  const update=scene=>score.update(ctx,{gain:{}},()=>{},scene,scene==='town'?'rooftops':'sky');
  update('town');assert.equal(requests.length,0);
  score.setMusic(true);
  update('town');update('guild');update('field');
  await settle();update('field');
  assert.equal(requests.length,2);
  assert.equal(played.length,1);
  assert.ok(played[0].endsWith(mix.tracks.sky.file));
  update('guild');assert.equal(played.length,1);
  update('town');update('town');
  assert.ok(played[1].endsWith(mix.tracks.rooftops.file));
  assert.deepEqual(ramps.slice(-2),[[0,2.5],[1,2.5]]);
  assert.equal(played.length,2);assert.equal(ended.length,1);
  score.setMusic(false);update('town');assert.equal(ended.length,2);
  score.dispose();assert.deepEqual(played,ended);
});
test('缺失配乐回退合成曲，禁用以后不调度新音符',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:false}));
  let notes=0;
  const score=createScore(),ctx={currentTime:2,state:'running'};
  const update=()=>score.update(ctx,{gain:{}},()=>notes++,'town');
  score.setMusic(true);update();await settle();update();
  assert.ok(notes>0);
  score.setMusic(false);notes=0;ctx.currentTime+=2;update();assert.equal(notes,0);
});
test('公会人声独立循环，离场后迟到的音频不播放，重入复用且静音停止',async t=>{
  const {AudioEngine}=(await runnerImport(resolve('src/audio/index.ts'),{configFile:false})).module;
  let loads=0,plays=0,stops=0;
  t.mock.method(globalThis,'fetch',async url=>{
    assert.match(url,/guild\.mp3$/);loads++;
    return {ok:true,arrayBuffer:async()=>url};
  });
  const audio=AudioEngine({storage:()=>null,openAudio:()=>({
    currentTime:0,state:'running',sampleRate:80,
    createBuffer:()=>({getChannelData:()=>new Float32Array(40)}),
    createBufferSource:()=>({connect(){},start(){assert.ok(this.loop);plays++},stop(){stops++;this.onended?.()}}),
    decodeAudioData:async()=>({}),close:async()=>{},
    createGain:()=>({gain:{setTargetAtTime(){}},connect(){}})
  })});
  audio.unlock();audio.guild(true);audio.guild(false);
  await settle();assert.equal(plays,0);
  audio.guild(true);audio.guild(true);
  assert.equal(plays,1);assert.equal(loads,1);
  audio.toggle();audio.guild(true);assert.equal(stops,1);
  audio.toggle();audio.guild(true);audio.stopScene();
  assert.equal(plays,2);assert.equal(stops,2);
  audio.dispose();
});
