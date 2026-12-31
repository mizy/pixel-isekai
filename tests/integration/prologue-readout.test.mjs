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

test('广场演出按角色读取头像，保留实机快照，交还公会镜头',async()=>{
  const {createArrival}=await load('scenes');
  const a=createArrival({circleBlocked:()=>false});
  const base=Object.freeze({actors:Object.freeze([
    Object.freeze({id:'player',kind:'player',x:2568,y:2616}),
    Object.freeze({id:'npc:bain',kind:'npc',x:2500,y:2500,animation:{}}),
  ])});
  assert.equal(a.stage().project(base).actors.length,1);
  for(const [t,portrait] of [[4,22],[6.4,16],[42,10],[44,9],[52,8]]){
    a.state.t=t;
    assert.equal(a.caption().portrait,portrait);
  }
  a.state.t=5;
  assert.equal(a.stage().pose.customClip.id,'arrival');
  assert.notEqual(a.stage().project(base).actors[1].x,2500);
  assert.equal(base.actors[1].x,2500);
  a.state.t=37.4;
  assert.ok(a.stage().stroke>0&&a.stage().stroke<1);
  a.state.checkpoint='guild';
  for(const [time,id] of [[67.5,'lower'],[71.9,'pockets'],[80,'hunger'],[99.4,'recoil'],[121,'nod']]){
    a.state.t=time;
    assert.equal(a.stage().pose.customClip.id,id);
  }
  a.state.t=125.99;
  const shot=a.stage();
  assert.equal(shot.pose.customClip,undefined);
  assert.deepEqual(shot.camera,{x:2489-240,y:2502-135});
  assert.equal(shot.project(base).actors[1],base.actors[1]);
});

test('进入画中后摸空口袋，公会段不再出现现代手机',async()=>{
  const {createArrival,guildScene}=await load('scenes');
  const scene=createArrival({circleBlocked:()=>false},'guild');
  const spoken=new Set();
  for(let t=guildScene.start;t<guildScene.end;t+=.25){
    scene.state.t=t;
    const line=scene.caption();
    if(line)spoken.add(line.text);
    assert.notEqual(scene.stage().pose.customClip?.id,'phone');
  }
  const text=[...spoken].join('');
  assert.doesNotMatch(text,/手机|信号|小镜子|扫码/);
  assert.match(text,/口袋.*住宿.*画招牌.*谋生.*登记/);
});
