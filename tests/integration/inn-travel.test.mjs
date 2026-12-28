import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';

const {createSession}=await load('application');
const {normalizeSave,summarizeSave}=await load('saves');
const {createMoonDeerRoom,MOON_DEER_ART_LAYOUT:room}=await load('world');
const {Game}=(await runnerImport(resolve('src/application/sessions/game.ts'),{configFile:false})).module;
const noop=()=>{};
const gate={id:'tavern_door',kind:'object',label:'醉月鹿酒馆',x:2768,y:2881.6,r:20};
const pos=g=>[g.player.x,g.player.y];

function setup(t,available=true){
  const runtime=createSession(42,1024*1024);
  const world={
    playerSpawn:{x:2768,y:2894},portal:{x:80,y:100},miniCanvas:{},
    npcSpawns:['rosa','pip'].map((id,i)=>({id,name:id,portrait:i?20:5,sprite:'innkeeper',tx:175-i*4,tz:180,
      speed:0,wander:false,range:0})),
    monsterSpawns:[],objectInteractables:[gate],tileKindAt:()=> 'grass',circleBlocked:()=>false,
    isSolidAt:()=>false,moveWithCollision:noop,navigation:{start:noop,dispose:noop},
  };
  const input={takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}),isSprinting:()=>false,isDown:()=>false,wasPressed:()=>false};
  const g=Game({innArt:available?{}:undefined},{},input,{...runtime,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.mode='play';g.activeSlot=0;g.prologueSeen=true;
  g.motion.relocate(world.playerSpawn);
  const writes=[];let ok=true;
  g.slots={writeSlot(slot,data){if(!ok)return false;writes.push(structuredClone(data));return true}};
  return {g,writes,allow:v=>{ok=v}};
}

test('inn uses the common sliding movement, physical furniture bases and separate service and door zones',()=>{
  const q=createMoonDeerRoom();
  assert.equal(q.target(q.entry),null);
  assert.equal(q.target({x:120,y:215}),'exit');
  assert.equal(q.target({x:87,y:215}),null);
  assert.equal(q.target({x:211,y:126}),null);
  assert.equal(q.target({x:211,y:180}),'rosa');
  assert.equal(q.target({x:94,y:182}),'pip');
  for(const {at:[x,y]} of room.props)assert.ok(q.circleBlocked(x,y-1,5));
  for(const [x,y] of [[120,205],[114,166],[55,166],[59,107],[211,180],[120,218]])
    assert.equal(q.circleBlocked(x,y,5),false);
  for(const [x,y] of [[59,166],[84,166],[211,180]]){
    const p={x,y};
    for(let i=0;i<60;i++)q.moveWithCollision(p,0,-1,5);
    const stop=p.y;
    q.moveWithCollision(p,1,-1,5);
    assert.deepEqual(p,{x:x+1,y:stop});
    assert.ok(stop>140&&stop<y);
  }
});

test('entry and exit commit only after successful persistence, stale exits cannot affect a second visit',t=>{
  const {g,writes,allow}=setup(t);
  const home=pos(g),original=g.sceneGeneration();
  g.motion.relocate({x:80,y:100});assert.equal(g.enterInn(),false);
  g.motion.relocate({x:home[0],y:home[1]});
  allow(false);g.handleObject(gate);
  assert.equal(g.sceneGeneration(),original);assert.equal(g.activeSceneId(),'world');
  allow(true);g.handleObject(gate);
  assert.deepEqual(pos(g),room.entry);assert.equal(g.enterInn(),false);
  assert.deepEqual(g.areas.bounds(),{width:288,height:240});
  assert.equal(g.activeMonsters().length,0);
  assert.equal(g.exitInn(),false);
  assert.equal(writes.length,1);
  g.motion.relocate({x:120,y:216});
  const stale=g.exitInn;
  allow(false);assert.equal(g.exitInn(),false);
  assert.equal(g.activeSceneId(),room.id);assert.deepEqual(pos(g),[120,216]);
  allow(true);assert.ok(g.exitInn());assert.equal(writes.at(-1).region,undefined);
  assert.deepEqual(pos(g),home);assert.ok(g.enterInn());
  g.motion.relocate({x:120,y:216});
  assert.equal(stale(),false);assert.equal(g.activeSceneId(),room.id);
});

test('indoor save keeps precise feet, facing and exterior position; invalid local point uses safe entry',t=>{
  const {g}=setup(t);
  const old=g.collectSave(0);
  assert.equal(normalizeSave(old).region,undefined);
  assert.ok(g.enterInn());
  g.motion.relocate({x:211.5,y:166.5});g.motion.face('up');
  const saved=normalizeSave(g.collectSave(0));
  assert.deepEqual(saved.region,{id:room.id,x:211.5,y:166.5});
  assert.match(summarizeSave(saved),/醉月鹿/);
  assert.deepEqual([saved.player.x,saved.player.y],[old.player.x,old.player.y]);
  g.applySave(saved);assert.deepEqual(pos(g),[211.5,166.5]);assert.equal(g.player.dir,'up');
  for(const [x,y] of [[59,145],[211,150],[-10,115],[1e6,100]]){
    g.applySave(normalizeSave({...saved,region:{id:room.id,x,y}}));assert.deepEqual(pos(g),room.entry);
  }
  for(const bad of [{version:7},{prologueSeen:false,prologueMode:'none'},{region:{id:room.id,x:NaN,y:9}}])
    assert.equal(normalizeSave({...saved,...bad}).region,undefined);
  g.applySave(old);assert.equal(g.activeSceneId(),'world');assert.deepEqual(pos(g),[old.player.x,old.player.y]);
});

test('real Rosa dialogue resolves soup on completion only, keeps the original residents and rewards',t=>{
  const {g}=setup(t);
  const residents=g.npcs.map(n=>[n.id,n.x,n.y]),before=g.collectSave(0);
  g.vitals.restore(g.player.level,false,12,3);
  assert.ok(g.enterInn());g.motion.relocate({x:211,y:180});
  g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(false);
  assert.deepEqual([g.player.hp,g.player.mp],[12,3]);
  g.interactInn();g.closeDialogue(true);
  assert.deepEqual([g.player.hp,g.player.mp],[g.player.maxHp,g.player.maxMp]);
  g.motion.relocate({x:94,y:182});g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(true);
  assert.deepEqual(g.npcs.map(n=>[n.id,n.x,n.y]),residents);
  const after=g.collectSave(0);
  for(const k of ['quest','equipment','items'])assert.deepEqual(after[k],before[k]);
  g.backToTitle();assert.equal(g.mode,'title');assert.equal(g.activeSceneId(),'world');
});

test('missing room assets never strand a player or overwrite the available slot on entry',t=>{
  const {g,writes}=setup(t,false);
  const saved=g.collectSave(0);
  assert.equal(g.enterInn(),false);assert.equal(writes.length,0);
  g.applySave({...saved,region:{id:room.id,x:120,y:205}});
  assert.equal(g.activeSceneId(),'world');assert.deepEqual(pos(g),[saved.player.x,saved.player.y]);
});
