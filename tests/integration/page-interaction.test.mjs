import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';

const { createPages } = (await runnerImport(resolve('src/application/sessions/pages.ts'), { configFile:false })).module;
const { createNpcActivity } = (await runnerImport(resolve('src/application/sessions/npcActivity.ts'), { configFile:false })).module;

const merchant = (x,y) => ({id:'npc_barlo',kind:'npc',x,y,r:28,label:'行商·巴洛'});
function scene(player, interactables, marks = [], day=8, hours=4.65) {
  const pages=createPages();pages.restore(marks);
  const session={player,interactables,pages,day,hours,quest:{stage:10},flags:{firstKill:true},capturedStrongholds:()=>['camp']};
  return {...createNpcActivity(session), pages, session};
}

test('bridge mouth: a reachable page wins over a farther merchant; closer or tied merchant stays available',()=>{
  const p={x:2568,y:2581};
  const sceneA=scene(p,[merchant(2584,2570)]);
  assert.equal(sceneA.findInteractable().id,'page_bridge');
  assert.equal(sceneA.findInteractable().label,'补绘断桥 · 试笔');
  sceneA.session.interactables=[merchant(2570,2581)];
  assert.equal(sceneA.findInteractable().id,'npc_barlo');
  sceneA.session.interactables=[merchant(2581,2581)];
  assert.equal(sceneA.findInteractable().id,'npc_barlo');
  sceneA.session.interactables=[{id:'hidden',kind:'herb',x:2568,y:2581,r:20,herbActive:false}];
  assert.equal(sceneA.findInteractable().id,'page_bridge');
  assert.deepEqual(sceneA.pages.save(),[]);
});
test('page overlap follows nearest eligible sketch; authored order breaks a true tie',()=>{
  const f=scene({x:2539,y:2568},[],['learn_bridge','wet_bridge']);
  assert.equal(f.findInteractable().id,'page_stone');
  f.session.player={x:2544,y:2568};
  assert.equal(f.findInteractable().id,'page_bridge');
  f.session.player={x:2562,y:2568};
  assert.equal(f.findInteractable().id,'page_bridge');
  assert.equal(f.findInteractable().label,'定稿 · 2 墨');
  // Missing prerequisites remain locked even if the player stands exactly at a later drawing.
  assert.equal(scene({x:2520,y:2520},[]).findInteractable(),null);
  assert.equal(scene({x:2568,y:2620},[]).findInteractable(),null);
});
test('time and outcome gates still exclude unavailable page objects; ordinary interaction remains unchanged',()=>{
  const p={x:4424,y:3208};
  const f=scene(p,[merchant(4430,3208)],[],8,12);
  assert.equal(f.findInteractable().id,'npc_barlo');
  f.session.hours=23;
  assert.equal(f.findInteractable().id,'page_vendor');
  f.session.interactables=[merchant(4424,3208)];
  assert.equal(f.findInteractable().id,'npc_barlo');
  const homecoming=scene({x:2680,y:2904},[]);
  assert.equal(homecoming.findInteractable(),null);
  homecoming.pages.rescueTraveler();
  assert.equal(homecoming.findInteractable().id,'page_return');
});
