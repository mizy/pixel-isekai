import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load } from './load.mjs';

const { PrologueScene } = await load('scenes');

function run(scene, dt, key = '', click = null, finished = []) {
  scene.update(dt, {
    takeClick: () => click,
    wasPressed: (name) => name === key,
  }, (skipped) => finished.push(skipped));
  return finished;
}

test('序章从同一状态导出逐字显示，首次交互补全，第二次才翻页', () => {
  const a = PrologueScene();
  const b = PrologueScene();
  run(a, 2.5);
  run(a, 0.01, 'e');
  assert.equal(a.dialogueReadout.speaker, '手机');
  assert.equal(a.dialogueReadout.complete, false);
  assert.equal(a.dialogueReadout.visibleText, '');
  run(a, 0.2);
  const partial = a.dialogueReadout;
  assert.ok(partial.visibleText.length > 0);
  assert.ok(partial.visibleText.length < partial.text.length);
  assert.ok(Object.isFrozen(partial));
  run(a, 0.01, 'e');
  const full = a.dialogueReadout;
  assert.equal(full.text, partial.text);
  assert.equal(full.visibleText, full.text);
  assert.equal(full.complete, true);
  assert.equal(partial.complete, false);
  run(a, 0.01, 'enter');
  assert.notEqual(a.dialogueReadout.text, full.text);
  assert.equal(a.dialogueReadout.complete, false);
  assert.equal(b.dialogueReadout, null);
});

test('回放卡保留短暂防误触、准确的键盘和触屏确认、自动继续', () => {
  for (const key of ['e', 'space', 'enter']) {
    const scene = PrologueScene();
    const done = [];
    run(scene, 0.1, 's', null, done);
    assert.equal(scene.phase, 'recap');
    run(scene, 0.1, key, null, done);
    assert.deepEqual(done, []);
    run(scene, 0.4, 'x', null, done);
    assert.deepEqual(done, []);
    run(scene, 0.01, key, null, done);
    assert.deepEqual(done, [true]);
    run(scene, 6, key, null, done);
    assert.deepEqual(done, [true]);
  }
  const touch = PrologueScene(), done = [];
  run(touch, 0.1, 's', null, done);
  run(touch, 0.1, '', { x: 20, y: 60 }, done);
  assert.deepEqual(done, []);
  run(touch, 0.4);
  run(touch, 0.01, '', { x: 20, y: 60 }, done);
  assert.deepEqual(done, [true]);
  const automatic = PrologueScene(), auto = [];
  run(automatic, 0.1, 's', null, auto);
  run(automatic, 5.3, '', null, auto);
  assert.deepEqual(auto, [true]);
});

test('街口到公会按新版镜头调度，保留实机快照，米拉不提前入场',async()=>{
  const {createArrival,creditStart,creditAt,creditFilm}=await load('scenes');
  const a=createArrival({});
  const base=Object.freeze({actors:Object.freeze(['player','npc:bain','npc:mira','npc:roland'].map(id=>
    Object.freeze({id,kind:id==='player'?'player':'npc',x:2500,y:2500,animation:{}})))});
  const cast=()=>a.stage().project(base).actors.map(row=>row.id);
  assert.deepEqual(cast(),['npc:bain']);
  for(const [id,seconds,portrait] of [['street',4,22],['pockets',.5,16],['meet',2,8],['witness',2,2]]){
    a.state.creditFrame=creditStart(id)+seconds*25;
    assert.equal(a.caption().portrait,portrait);
    assert.equal(cast().includes('npc:mira'),['meet','witness'].includes(id));
    assert.equal(cast().includes('npc:roland'),id==='witness');
    if(id==='street')assert.equal(a.stage().pose.customClip.id,'arrival');
    if(id==='pockets')assert.equal(a.stage().pose.customClip.id,'pockets');
    assert.notEqual(a.stage().project(base).actors[1].x,2500);
    assert.equal(base.actors[1].x,2500);
  }
  const spoken=new Set();
  for(let frame=0;frame<creditFilm.end;frame+=5){
    a.state.creditFrame=frame;
    assert.notEqual(a.stage().pose.customClip?.id,'phone');
    if(a.caption())spoken.add(a.caption().text);
  }
  assert.doesNotMatch([...spoken].join(''),/手机|信号|小镜子|扫码|补绘断桥/);
  for(const [old,shot] of Object.entries({fall:'street',bridge:'seam',after:'meet',escort:'recognize',guild:'terms'})){
    const restored=createArrival({},old);
    assert.equal(creditAt(restored.state.creditFrame).shot,shot);
    assert.equal(restored.state.checkpoint,'fall');
  }
  assert.equal(createArrival({},'fall',312).state.creditFrame,312);
});
