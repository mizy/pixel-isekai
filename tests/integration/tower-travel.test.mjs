import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {createSession}=await load('application');
const {normalizeSave,summarizeSave}=await load('saves');
const {createWorldQuery,createStarTowerRoom,STAR_TOWER_ART_LAYOUT:room,STAR_TOWER_ART_IDS:ids,INTERIOR_ART_SOURCES:sources}=await load('world');
const {Game}=(await runnerImport(resolve('src/application/sessions/game.ts'),{configFile:false})).module;
const noop=()=>{};
const gate={id:'tower_door',kind:'object',label:'星辉魔法塔',x:2353.6,y:2865.6,r:20};
const pos=g=>[g.player.x,g.player.y];
function setup(t,available=true){
 const runtime=createSession(42,1024*1024);
 const world={playerSpawn:{x:gate.x,y:gate.y+12},portal:{x:80,y:100},miniCanvas:{},
 npcSpawns:[{id:'mira',name:'米拉',portrait:8,sprite:'mira',tx:154,tz:155.2,speed:0,wander:false,range:0},{id:'luna',name:'露娜',portrait:4,sprite:'mage',tx:151,tz:179.2,speed:0,wander:false,range:0}],monsterSpawns:[],
 objectInteractables:[gate],tileKindAt:()=> 'grass',circleBlocked:()=>false,isSolidAt:()=>false,
 moveWithCollision:noop,navigation:{start:noop,dispose:noop}};
 let pressed='';const input={takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}),isSprinting:()=>false,isDown:()=>false,wasPressed:k=>k===pressed};
 const g=Game({roomArt:available?{'star-tower':{}}:{}},{},input,{...runtime,region:{create:()=>world}});
 t.after(()=>{g.dispose();runtime.dispose()});g.mode='play';g.activeSlot=0;g.prologueSeen=true;g.motion.relocate(world.playerSpawn);
 const writes=[];let ok=true;g.slots={writeSlot(slot,data){if(!ok)return false;writes.push(structuredClone(data));return true}};
 return {g,writes,allow:v=>{ok=v},press:k=>{pressed=k;g.updateForge();pressed=''}};
}


test('star tower stages only native layout-referenced images with original source receipts',()=>{
 const dir='public/assets/ai/interiors/star-tower',root='art-source/interior-isekai-v1/baked',manifest=JSON.parse(readFileSync(dir+'/room-art.json'));
 const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 assert.equal(manifest.room,room.id);const optional=sources[room.id].optionalIds;assert.equal(optional.length,2);assert.deepEqual(manifest.assets.map(a=>a.id),[...ids,...optional].sort());assert.equal(manifest.layoutSha256,sha('src/world/interiors/star-tower-layout.json'));
 assert.deepEqual(readdirSync(dir).sort(),['room-art.json',...[...ids,...optional].map(id=>id+'.webp')].sort());
 for(const a of manifest.assets){const source=a.id.startsWith('floor_tower_')&&a.id.endsWith('_v2')?'art-source/interior-isekai-v1/studies/tower-floor-material-v2/baked':optional.includes(a.id)?'art-source/interior-isekai-v1/studies/tavern-tower-rug-textures-v1/star-tower/baked':/^(smithy|tower)_v2_/.test(a.id)?'art-source/workshop-tower-life-v1/baked':root;assert.equal(a.sourceSha256,sha(source+'/'+a.id+'.png'));assert.equal(a.sha256,sha(dir+'/'+a.file));}
});
test('original outside tower door and Luna remain at original free points',()=>{
 const world=createWorldQuery(),entry=world.objectInteractables.find(o=>o.id==='tower_door');
 assert.deepEqual([entry.x,entry.y],[2353.6,2865.6]);const luna=world.npcSpawns.find(n=>n.id==='luna');assert.deepEqual([luna.tx,luna.tz],[151,179.2]);
 assert.equal(world.circleBlocked(entry.x,entry.y+14,6),false);
});
test('tower common collision keeps entrance and teaching feet safe, furniture obstructs only footprint',()=>{
 const q=createStarTowerRoom();assert.equal(ids.length,23);assert.deepEqual([q.width,q.height],[320,256]);
 for(const [x,y] of [room.entry,room.service,[room.door.at[0],232]])assert.equal(q.circleBlocked(x,y,5),false);
 for(const {at:[x,y]} of room.props)assert.equal(q.circleBlocked(x,y-1,5),true);
 assert.equal(q.target(q.entry),null);assert.equal(q.target({x:room.service[0],y:room.service[1]}),'luna');assert.equal(q.target({x:room.door.at[0],y:232}),'exit');
});
test('tower uses the same single visit and stable save, including invalid position fallback',t=>{
 const {g,writes,allow}=setup(t),home=pos(g);
 allow(false);g.handleObject(gate);assert.equal(g.activeSceneId(),'world');assert.equal(writes.length,0);
 allow(true);g.handleObject(gate);assert.equal(g.activeSceneId(),room.id);assert.deepEqual(pos(g),room.entry);
 assert.equal(g.activeMonsters().length,0);assert.equal(g.enterInn('morningstar-guild'),false);
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.motion.face('up');const save=normalizeSave(g.collectSave(0));
 assert.deepEqual(save.region,{id:room.id,x:room.service[0],y:room.service[1]});assert.deepEqual([save.player.x,save.player.y],home);assert.match(summarizeSave(save),/星辉魔法塔/);
 g.applySave(save);assert.deepEqual(pos(g),room.service);assert.equal(g.player.dir,'up');
 g.applySave(normalizeSave({...save,region:{id:room.id,x:1e6,y:-1}}));assert.deepEqual(pos(g),room.entry);
 g.motion.relocate({x:room.door.at[0],y:232});allow(false);assert.equal(g.exitInn(),false);assert.equal(g.activeSceneId(),room.id);
 allow(true);assert.ok(g.exitInn());assert.deepEqual(pos(g),home);assert.equal(writes.at(-1).region,undefined);
});
test('Luna teaches only after original registration, uses one existing flag, repeats do not grant rewards',t=>{
 const {g}=setup(t);assert.ok(g.enterInn('star-tower'));g.motion.relocate({x:room.service[0],y:room.service[1]});g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(true);assert.equal(g.flags.fireLearned,false);
 g.motion.relocate({x:room.door.at[0],y:232});assert.ok(g.exitInn());
 g.openNpcDialogue(g.npcs.find(n=>n.id==='mira'));g.closeDialogue(true);assert.equal(g.items.coin,20);assert.ok(g.enterInn('star-tower'));
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(true);assert.equal(g.flags.fireLearned,true);assert.equal(g.items.coin,20);
 const saved=normalizeSave(g.collectSave(0));g.applySave(saved);g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(true);assert.equal(g.flags.fireLearned,true);assert.equal(g.items.coin,20);assert.deepEqual(g.collectSave(0).equipment,saved.equipment);
});
test('missing tower art cannot change the world save or strand player',t=>{
 const {g,writes}=setup(t,false);const save=g.collectSave(0);assert.equal(g.enterInn('star-tower'),false);assert.equal(writes.length,0);
 g.applySave({...save,region:{id:room.id,x:room.entry[0],y:room.entry[1]}});assert.equal(g.activeSceneId(),'world');assert.deepEqual(pos(g),[save.player.x,save.player.y]);
});
