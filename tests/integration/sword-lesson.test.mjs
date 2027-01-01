import assert from 'node:assert/strict';
import {test} from 'node:test';
import {load} from './load.mjs';

const {createConversation}=await load('dialogue');
const {TOWN_DIALOGUE}=await load('data');
const {lessonMotion,actorProduction}=await load('assets');

test('Geln demonstrates before the first mistake, correction and independent combination',()=>{
  const lines=TOWN_DIALOGUE.firstSwordLesson(16);
  const cuts=lines.flatMap(({lesson})=>{
    let end=0;
    for(const [role,,start,duration] of lesson.cuts){
      assert.ok(Math.abs(start*25-Math.round(start*25))<1e-8);
      assert.ok(Math.round(start*25)>=end && duration>0);
      end=Math.round((start+duration)*25);
      assert.ok(end<=lesson.duration*25);
      assert.ok(lesson.focus==='both'||lesson.focus===role);
    }
    return lesson.cuts;
  });
  assert.deepEqual(cuts.slice(0,4).map(([role,stage,,,miss])=>[role,stage,!!miss]),
    [['master',0,false],['pupil',0,true],['master',0,false],['pupil',0,false]]);
  assert.deepEqual(cuts.slice(-9).map(([role,stage])=>[role,stage]),
    ['master','pupil','pupil'].flatMap(role=>[0,1,2].map(stage=>[role,stage])));
  const normal=actorProduction.clips['right-cut0'];
  for(const i of [0,20])assert.deepEqual(lessonMotion[i],normal[i]);
  assert.notDeepEqual(lessonMotion[12],normal[12]);
});

test('lesson advances automatically, finishes once and leaves ordinary dialogue manual',()=>{
  const lines=TOWN_DIALOGUE.firstSwordLesson(0);
  const conversation=createConversation();
  let finished=0;
  conversation.open(lines,()=>finished++);
  for(const [index,{lesson}] of lines.entries()){
    assert.equal(conversation.read().index,index);
    assert.equal(conversation.advance(lesson.duration-.1,'wait').closed,false);
    assert.equal(conversation.read().index,index);
    assert.equal(conversation.advance(.11,'wait').closed,index===lines.length-1);
  }
  conversation.close()?.();
  conversation.close()?.();
  assert.equal(finished,1);
  conversation.open([{speaker:'我',portrait:0,text:'……'}]);
  assert.equal(conversation.advance(60,'wait').closed,false);
  assert.equal(conversation.advance(0,'next').closed,true);
});

test('剑课从生手的第一剑开始，先重复练习再学后两式',()=>{
  const lines=TOWN_DIALOGUE.firstSwordLesson(16);
  const cuts=lines.flatMap(l=>l.lesson.cuts);
  const miss=cuts.findIndex(c=>c[4]);
  const combo=cuts.findIndex(c=>c[1]===1);
  assert.ok(miss>=0&&combo>miss);
  assert.ok(cuts.slice(miss+1,combo).filter(c=>c[0]==='pupil'&&c[1]===0).length>=3);
  assert.ok(lines.some(l=>l.text.includes('磨红')));
  assert.ok(lines.some(l=>l.text.includes('回来再练')));
  assert.ok(lines.every(l=>!l.text.includes('鼠标')));
});
