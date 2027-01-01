import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {createSession}=await load('application');
const {normalizeSave,summarizeSave}=await load('saves');
const {createWorldQuery,createMorningstarSmithyRoom,MORNINGSTAR_SMITHY_ART_LAYOUT:room,MORNINGSTAR_SMITHY_ART_IDS:ids}=await load('world');
const {Game}=(await runnerImport(resolve('src/application/sessions/game.ts'),{configFile:false})).module;
const noop=()=>{};
const gate={id:'smithy_door',kind:'object',label:'晨星铁匠铺',x:2808,y:2425.6,r:18};
const anvil={id:'anvil',kind:'object',label:'铁匠铺熔炉',x:2768,y:2454.4,r:22};
const pos=g=>[g.player.x,g.player.y];
function setup(t,available=true){
 const runtime=createSession(42,1024*1024);
 const world={playerSpawn:{x:gate.x,y:gate.y+12},portal:{x:80,y:100},miniCanvas:{},
 npcSpawns:[{id:'mira',name:'米拉',portrait:8,sprite:'mira',tx:154,tz:155.2,speed:0,wander:false,range:0},{id:'geln',name:'格伦',portrait:1,sprite:'villager',tx:174.5,tz:152.4,speed:0,wander:false,range:0}],monsterSpawns:[],
 objectInteractables:[gate,anvil],tileKindAt:()=> 'grass',circleBlocked:()=>false,isSolidAt:()=>false,
 moveWithCollision:noop,navigation:{start:noop,dispose:noop}};
 let pressed='';const input={takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}),isSprinting:()=>false,isDown:()=>false,wasPressed:k=>k===pressed};
 const g=Game({roomArt:available?{'morningstar-smithy':{}}:{}},{},input,{...runtime,region:{create:()=>world}});
 t.after(()=>{g.dispose();runtime.dispose()});g.mode='play';g.activeSlot=0;g.prologueSeen=true;g.motion.relocate(world.playerSpawn);
 const writes=[];let ok=true;g.slots={writeSlot(slot,data){if(!ok)return false;writes.push(structuredClone(data));return true}};
 return {g,writes,allow:v=>{ok=v},press:k=>{pressed=k;g.updateForge();pressed=''}};
}

test('only smithy layout-referenced art is staged with exact source hashes',()=>{
 const dir='public/assets/ai/interiors/morningstar-smithy',root='art-source/interior-isekai-v1/baked',manifest=JSON.parse(readFileSync(dir+'/room-art.json'));
 const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 assert.equal(manifest.room,room.id);assert.deepEqual(manifest.assets.map(a=>a.id),ids);assert.equal(manifest.layoutSha256,sha('src/world/interiors/morningstar-smithy-layout.json'));
 assert.deepEqual(readdirSync(dir).sort(),['room-art.json',...ids.map(id=>id+'.webp')].sort());
 for(const a of manifest.assets){const source=a.id.startsWith('floor_smithy_')&&a.id.endsWith('_v2')?'art-source/interior-isekai-v1/studies/smithy-floor-material-v2/baked':/^(smithy|tower)_v2_/.test(a.id)?'art-source/workshop-tower-life-v1/baked':root;assert.equal(a.sourceSha256,sha(source+'/'+a.id+'.png'));assert.equal(a.sha256,sha(dir+'/'+a.file));}
});
test('actual outside smithy facade door has a free approach, with the original forge and Geln unchanged',()=>{
 const world=createWorldQuery(),entry=world.objectInteractables.find(o=>o.id==='smithy_door'),old=world.objectInteractables.find(o=>o.id==='anvil');
 assert.deepEqual([entry.x,entry.y],[2808,2425.6]);assert.deepEqual([old.x,old.y,old.r],[2768,2454.4,22]);
 const geln=world.npcSpawns.find(n=>n.id==='geln');assert.deepEqual([geln.tx,geln.tz],[174.5,152.4]);
 for(const [x,y] of [[entry.x,entry.y],[entry.x+8,entry.y+8],[old.x,old.y+14]])assert.equal(world.circleBlocked(x,y,6),false);
 assert.ok(Math.hypot(entry.x-old.x,entry.y-old.y)>entry.r+old.r);
});
test('smithy shares room collision and separates original smith and forge targets',()=>{
 const q=createMorningstarSmithyRoom();assert.equal(ids.length,23);assert.deepEqual([q.width,q.height],[320,256]);
 for(const [x,y] of [room.entry,room.service,room.forge,[room.door.at[0],232]])assert.equal(q.circleBlocked(x,y,5),false);
 for(const {at:[x,y]} of room.props)assert.equal(q.circleBlocked(x,y-1,5),true);
 assert.equal(q.target(q.entry),null);
 assert.equal(q.target({x:room.service[0],y:room.service[1]}),'geln');
 assert.equal(q.target({x:room.forge[0],y:room.forge[1]}),'anvil');
 assert.equal(q.target({x:room.door.at[0],y:232}),'exit');
});
test('smithy entry and exit preserve door-specific outside feet; failed save stays put',t=>{
 const {g,writes,allow}=setup(t),home=pos(g);
 allow(false);g.handleObject(gate);assert.equal(g.activeSceneId(),'world');assert.equal(writes.length,0);
 allow(true);g.handleObject(gate);assert.equal(g.activeSceneId(),room.id);assert.deepEqual(pos(g),room.entry);assert.equal(g.activeMonsters().length,0);
 assert.deepEqual(g.areas.bounds(),{width:320,height:256});assert.equal(g.enterInn('morningstar-guild'),false);
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.motion.face('up');const save=normalizeSave(g.collectSave(0));
 assert.deepEqual(save.region,{id:room.id,x:room.service[0],y:room.service[1]});assert.deepEqual([save.player.x,save.player.y],home);assert.match(summarizeSave(save),/晨星铁匠铺/);
 g.applySave(save);assert.deepEqual(pos(g),room.service);assert.equal(g.player.dir,'up');
 g.applySave(normalizeSave({...save,region:{id:room.id,x:1e6,y:-1}}));assert.deepEqual(pos(g),room.entry);
 g.motion.relocate({x:room.door.at[0],y:232});allow(false);assert.equal(g.exitInn(),false);assert.equal(g.activeSceneId(),room.id);
 allow(true);assert.ok(g.exitInn());assert.deepEqual(pos(g),home);assert.equal(writes.at(-1).region,undefined);
});
test('Geln uses original registration-dependent purchase and same forge including outdoor owner',t=>{
 const {g,press}=setup(t);g.openNpcDialogue(g.npcs.find(n=>n.id==='mira'));g.closeDialogue(true);
 assert.equal(g.items.coin,20);assert.equal(g.quest.stage,1);assert.ok(g.enterInn('morningstar-smithy'));
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.interactInn();assert.equal(g.mode,'dialogue');
 g.closeDialogue(true);assert.equal(g.items.coin,8);assert.equal(g.equipment.sword,true);
 assert.equal(g.mode,'dialogue');
 const lesson=g.dialogue.lines;
 assert.equal(lesson[0].portrait,g.heroPortrait());
 assert.match(lesson[0].text,/格伦师傅/);
 assert.match(lesson[2].text,/头一回/);
 assert.equal(lesson[1].portrait,1);
 assert.match(lesson.map(l=>l.text).join(''),/手松松.*转腰.*横着过去.*回挑.*下劈/);
 g.closeDialogue(true);assert.equal(g.mode,'play');assert.equal(g.items.coin,8);
 g.interactInn();g.closeDialogue(true);assert.equal(g.mode,'forge');assert.equal(g.items.coin,8);press('escape');assert.equal(g.mode,'play');
 g.motion.relocate({x:room.forge[0],y:room.forge[1]});g.interactInn();assert.equal(g.mode,'forge');assert.equal(g.items.coin,8);press('escape');
 g.motion.relocate({x:room.door.at[0],y:232});assert.ok(g.exitInn());g.handleObject(anvil);assert.equal(g.mode,'forge');assert.equal(g.items.coin,8);
});
test('missing smithy art cannot change the existing outside save or strand player',t=>{
 const {g,writes}=setup(t,false);const save=g.collectSave(0);assert.equal(g.enterInn('morningstar-smithy'),false);assert.equal(writes.length,0);
 g.applySave({...save,region:{id:room.id,x:room.entry[0],y:room.entry[1]}});assert.equal(g.activeSceneId(),'world');assert.deepEqual(pos(g),[save.player.x,save.player.y]);
});
