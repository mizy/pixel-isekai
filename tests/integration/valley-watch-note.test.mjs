import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setup,VALLEY,normalizeSave,load,runnerImport,resolve} from './valley-fixture.mjs';
const {valleyWatchNoteLines,VALLEY_GUARD_MARK,VALLEY_BRIDGE_MARK}=await load('data');
const {createValleyQuery}=(await runnerImport(resolve('src/world/generation/valley.ts'),{configFile:false})).module;
const {valleyWestVillageMark}=(await runnerImport(resolve('src/world/generation/valley-west-village.ts'),{configFile:false})).module;
const point=p=>({x:p.tx*16+8,y:p.tz*16+8});

test('optional letter is physically the original old hearth and both original routes remain legal',()=>{
 const pos=point(VALLEY.watchNote);
 assert.equal(valleyWestVillageMark(VALLEY.watchNote.tx,VALLEY.watchNote.tz),'scuffed-hearth');
 for(const repaired of [false,true]){
  const q=createValleyQuery(repaired);
  assert.ok(!q.circleBlocked(pos.x,pos.y,6));assert.ok(q.reachable(q.entry.x,q.entry.y,pos.x,pos.y));
  assert.ok(q.reachable(pos.x,pos.y,q.entry.x,q.entry.y));assert.ok(q.reachable(q.entry.x,q.entry.y,q.destination.x,q.destination.y));
  for(const loc of [VALLEY.clue,VALLEY.bridgeWest,VALLEY.destination])assert.ok(Math.hypot(pos.x-point(loc).x,pos.y-point(loc).y)>80);
 }
});

test('letter reflects real guard, bridge and ferry facts, without inventing a new condition',()=>{
 const early=valleyWatchNoteLines(false,false);
 assert.match(early.join(''),/桑弥.*拦住所有人.*残线守卫.*南面的圆石路绕行.*免费补绘/);
 const late=valleyWatchNoteLines(true,true,'lamp');assert.match(late.join(''),/北岸已经安静.*桥已经补绘.*渡口那盏灯/);
 assert.doesNotMatch(late.join(''),/仍有残线守卫/);
 const mem=valleyWatchNoteLines(true,true,'memory');assert.match(mem.join(''),/拼回的记忆/);assert.notDeepEqual(mem,late);
 assert.deepEqual(valleyWatchNoteLines(false,false),early);
});

for(const choice of [undefined,'lamp','memory'])test('actual story interaction can be skipped or repeated without writes, resources or progression: '+(choice??'unselected'),t=>{
 const {g,writes}=setup(t);const completed=choice!==undefined;
 const initial=g.collectSave(0);g.applySave(normalizeSave({...initial,quest:{...initial.quest,portalUsed:true,...(choice?{valleyChoice:choice}:{})},pages:completed?[VALLEY_BRIDGE_MARK,VALLEY_GUARD_MARK]:[],items:{...initial.items,coin:20,ink:0}}));g.mode='play';assert.ok(g.enterValley());
 // No quest requirement: the original route/exit works before reading the new letter.
 assert.notEqual(g.valleyStoryPrompt(),'[E] 查看旧灶 · 守桥人的信');assert.equal(g.quest.valleyChoice,choice);
 const p=point(VALLEY.watchNote);g.motion.relocate(p);const before=g.collectSave(0);const n=writes.length;
 for(let i=0;i<2;i++){
  assert.match(g.valleyStoryPrompt(),/守桥人的信/);assert.ok(g.interactValleyStory());assert.equal(g.mode,'dialogue');
  assert.deepEqual(g.dialogue.lines.map(l=>l.text),valleyWatchNoteLines(completed,completed,choice));g.closeDialogue(false);
  assert.equal(writes.length,n);assert.deepEqual(g.items,before.items);assert.deepEqual(g.collectSave(0).pages,before.pages);assert.equal(g.quest.valleyChoice,choice);
 }
 const save=g.collectSave(0);g.applySave(normalizeSave(save));assert.match(g.valleyStoryPrompt(),/守桥人的信/);assert.ok(g.interactValleyStory());assert.deepEqual(g.dialogue.lines.map(l=>l.text),valleyWatchNoteLines(completed,completed,choice));g.closeDialogue(false);
 g.motion.relocate(g.valley.data.query.exit);assert.ok(g.exitValley());assert.equal(g.quest.valleyChoice,choice);
});
