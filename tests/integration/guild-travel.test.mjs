import assert from 'node:assert/strict';
import {test} from 'node:test';
import {resolve} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runnerImport} from 'vite';
import {load} from './load.mjs';
const {createSession}=await load('application');
const {normalizeSave,summarizeSave}=await load('saves');
const {createMorningstarGuildRoom,MORNINGSTAR_GUILD_ART_LAYOUT:room,MORNINGSTAR_GUILD_ART_IDS:ids,INTERIOR_ART_SOURCES:sources}=await load('world');
const {Game}=(await runnerImport(resolve('src/application/sessions/game.ts'),{configFile:false})).module;
const noop=()=>{};
const gate={id:'guild_door',kind:'object',label:'冒险者公会',x:2419.2,y:2470.4,r:20};
const board={id:'board',kind:'object',label:'委托告示板',x:2480,y:2536,r:24};
const pos=g=>[g.player.x,g.player.y];
function setup(t,available=true){
 const runtime=createSession(42,1024*1024);
 const world={playerSpawn:{x:gate.x,y:gate.y+12},portal:{x:80,y:100},miniCanvas:{},
 npcSpawns:[{id:'mira',name:'米拉',portrait:8,sprite:'mira',tx:154,tz:155.2,speed:0,wander:false,range:0}],monsterSpawns:[],
 objectInteractables:[gate,board],tileKindAt:()=> 'grass',circleBlocked:()=>false,isSolidAt:()=>false,
 moveWithCollision:noop,navigation:{start:noop,dispose:noop}};
 const input={takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}),isSprinting:()=>false,isDown:()=>false,wasPressed:()=>false};
 const g=Game({districtArt:{street:{},grain:{},glen:{},rosa:{},market:{},guild:{}},roomArt:available?{'morningstar-guild':{}}:{}},{},input,{...runtime,region:{create:()=>world}});
 t.after(()=>{g.dispose();runtime.dispose()});g.mode='play';g.activeSlot=0;g.prologueSeen=true;g.motion.relocate(world.playerSpawn);
 const writes=[];let ok=true;g.slots={writeSlot(slot,data){if(!ok)return false;writes.push(structuredClone(data));return true}};
 return {g,writes,allow:v=>{ok=v}};
}
test('only guild layout-referenced original art is staged as lossless runtime files',()=>{
 const dir='public/assets/ai/interiors/morningstar-guild',root='art-source/interior-isekai-v1/baked',manifest=JSON.parse(readFileSync(dir+'/room-art.json'));
 const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
 const optional=[...new Set(room.rugs.flatMap(r=>r.art?[r.art]:[]))],staged=[...ids,...optional].sort();
 assert.equal(ids.length,28);assert.deepEqual(optional,['guild_rug_compass_v1','guild_rug_map_v1','guild_rug_waiting_v1']);
 assert.deepEqual(sources[room.id].ids,ids);assert.deepEqual(sources[room.id].optionalIds,optional);
 assert.equal(new Set(staged).size,31);
 assert.equal(manifest.room,room.id);assert.deepEqual(manifest.assets.map(a=>a.id),staged);assert.equal(manifest.layoutSha256,sha('src/world/interiors/morningstar-guild-layout.json'));
 assert.deepEqual(readdirSync(dir).sort(),['room-art.json',...staged.map(id=>id+'.webp')].sort());
 for(const a of manifest.assets){const source=optional.includes(a.id)?'art-source/interior-isekai-v1/studies/guild-rug-textures-v1/baked':a.id.startsWith('guild_v2_')?'art-source/guild-life-v1/baked':root;assert.equal(a.sourceSha256,sha(source+'/'+a.id+'.png'));assert.equal(a.sha256,sha(dir+'/'+a.file));}
});
test('guild physical bases, safe stations and routes use one interior collision owner',()=>{
 const q=createMorningstarGuildRoom();assert.equal(ids.length,28);assert.deepEqual([q.width,q.height],[608,352]);
 for(const [x,y] of [room.entry,room.service,room.quest,[room.door.at[0],328]])assert.equal(q.circleBlocked(x,y,5),false);
 for(const {at:[x,y]} of room.props)assert.equal(q.circleBlocked(x,y-1,5),true);
 assert.equal(q.target(q.entry),null);assert.equal(q.target({x:room.service[0],y:room.service[1]}),'mira');
 assert.equal(q.target({x:room.quest[0],y:room.quest[1]}),'board');
 assert.equal(q.target({x:room.door.at[0],y:328}),'exit');
});
test('guild entry and exit preserve exterior feet, local save and scene ownership; invalid local saves use entry',t=>{
 const {g,writes,allow}=setup(t),home=pos(g);
 allow(false);g.handleObject(gate);assert.equal(g.activeSceneId(),'world');assert.equal(writes.length,0);
 allow(true);g.handleObject(gate);assert.equal(g.activeSceneId(),room.id);assert.deepEqual(pos(g),room.entry);assert.equal(g.activeMonsters().length,0);
 assert.deepEqual(g.areas.bounds(),{width:608,height:352});assert.equal(g.enterInn('moon-deer-tavern'),false);
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.motion.face('up');const save=normalizeSave(g.collectSave(0));
 assert.deepEqual(save.region,{id:room.id,x:room.service[0],y:room.service[1]});
 assert.deepEqual([save.player.x,save.player.y],home);assert.match(summarizeSave(save),/晨星冒险者公会/);
 g.applySave(save);assert.deepEqual(pos(g),room.service);assert.equal(g.player.dir,'up');
 g.applySave(normalizeSave({...save,region:{id:room.id,x:-1,y:1e6}}));assert.deepEqual(pos(g),room.entry);
 g.motion.relocate({x:room.door.at[0],y:328});allow(false);assert.equal(g.exitInn(),false);assert.equal(g.activeSceneId(),room.id);
 allow(true);assert.ok(g.exitInn());assert.deepEqual(pos(g),home);assert.equal(writes.at(-1).region,undefined);
});
test('interior registration uses original Mira and board exactly once',t=>{
 const {g}=setup(t),before=g.collectSave(0);
 assert.equal(g.interactables.some(i=>i.id==='npc_mira'),false);
 assert.equal(g.sceneSnapshot().actors.some(a=>a.id==='npc:mira'),false);
 assert.equal(g.questTargetPos().label,'公会大厅 · 米拉');
 assert.ok(g.enterInn('morningstar-guild'));
 g.motion.relocate({x:room.service[0],y:room.service[1]});g.interactInn();assert.equal(g.mode,'dialogue');
 g.closeDialogue(true);assert.equal(g.items.coin,before.items.coin+20);assert.equal(g.quest.stage,1);
 g.interactInn();g.closeDialogue(true);assert.equal(g.items.coin,before.items.coin+20);
 g.motion.relocate({x:room.quest[0],y:room.quest[1]});g.interactInn();assert.equal(g.mode,'dialogue');g.closeDialogue(true);
 assert.equal(g.items.coin,before.items.coin+20);assert.equal(g.quest.stage,1);assert.deepEqual(g.collectSave(0).equipment,before.equipment);
 g.backToTitle();assert.equal(g.activeSceneId(),'world');assert.equal(g.mode,'title');
});
test('unavailable guild art fails closed without writing save or stranding the player',t=>{
 const {g,writes}=setup(t,false);const save=g.collectSave(0);assert.equal(g.enterInn('morningstar-guild'),false);assert.equal(writes.length,0);
 g.applySave({...save,region:{id:room.id,x:room.entry[0],y:room.entry[1]}});assert.equal(g.activeSceneId(),'world');assert.deepEqual(pos(g),[save.player.x,save.player.y]);
});

test('guild passage, guard response, all five interiors and save return',t=>{
 const {g}=setup(t);
 assert.ok(g.enterInn(room.id));
 assert.equal(g.inn.data.circleBlocked(230,214,5),false);
 g.motion.relocate({x:230,y:214});g.interactInn();
 assert.equal(g.inn.district.view().id,'street');
 const d=g.inn.district;
 d.advance(.1,{x:58,y:405},10);
 assert.equal(d.view().enemy.traits.hp,30);
 assert.equal(d.view().people.find(n=>n.id==='watch').links.equipped,'pike');
 for(let i=0;i<90;i++)d.advance(.1,{x:58,y:405},10);
 assert.ok(d.view().people.some(n=>n.traits.activity==='commute'));
 assert.equal(d.view().enemy,undefined);
 for(const door of d.view().doors){
   g.motion.relocate(door);g.interactInn();
   assert.equal(g.inn.district.view().label,door.name);
   const saved=normalizeSave(g.collectSave(0));
   g.applySave(saved);
   assert.equal(g.inn.district.view().label,door.name);
   g.interactInn();assert.equal(g.inn.district.view().id,'street');
 }
 g.motion.relocate({x:8,y:408});g.interactInn();
 assert.equal(g.inn.district,undefined);assert.deepEqual(pos(g),[230,214]);
});

function commute(t){
 const {g}=setup(t);
 g.worldClock.set(1,10);
 assert.ok(g.enterInn(room.id));
 g.motion.relocate({x:230,y:214});g.interactInn();
 return g;
}
const kinds=g=>g.collectSave(0).street.entries.map(e=>e.kind);
function advance(g,ticks){
 for(let i=0;i<ticks;i++)g.inn.district.advance(.1,g.player,g.hours);
}
test('seed 42 · 入口旁观也推进，近处介入改变清场归因，失效目标无法重复处理',t=>{
 const a=commute(t),b=commute(t),player=commute(t);
 for(const g of [a,b,player])advance(g,20);
 assert.deepEqual(kinds(a),['alarm','respond','evade']);
 assert.equal(player.inn.district.aid(player.player),false);
 player.motion.relocate({x:105,y:408});
 assert.match(player.currentPrompt(),/协助巡卫/);
 player.interactInn();
 assert.equal(player.inn.district.aid(player.player),false);
 for(const g of [a,b,player])advance(g,70);
 assert.deepEqual(a.collectSave(0).street,b.collectSave(0).street);
 assert.deepEqual(kinds(a),['alarm','respond','evade','strike','clear','resume']);
 assert.deepEqual(kinds(player),['alarm','respond','evade','aid','resume']);
 assert.equal(a.inn.district.view().people.find(n=>n.traits.identity==='clerk').traits.activity,'commute');
});
test('途中存档、离街、读档与直接续跑一致，旧档空白且不继承订阅',t=>{
 const a=commute(t),b=commute(t);
 advance(a,30);advance(b,30);
 const saved=normalizeSave(JSON.parse(JSON.stringify(b.collectSave(0))));
 const old=b.inn.district;
 b.interactInn();
 assert.equal(b.inn.district,undefined);
 b.interactInn();
 assert.equal(b.inn.district.view().enemy.traits.hp,22);
 assert.throws(()=>old.view(),/Disposed/);
 b.applySave(saved);
 advance(a,55);advance(b,55);
 assert.deepEqual(b.collectSave(0).street,a.collectSave(0).street);
 const {street,...legacy}=saved;
 b.applySave(normalizeSave(legacy));
 assert.deepEqual(kinds(b),[]);
 advance(b,10);
 assert.deepEqual(kinds(b),['alarm','respond']);
});
test('未提交的帧无记录，退订和跨实例隔离，定稿后午夜不复活',t=>{
 const a=commute(t),b=commute(t);
 const events=[],off=a.inn.district.on(e=>events.push(e));
 assert.throws(()=>a.inn.district.advance(.1,{x:NaN,y:0},10));
 assert.deepEqual(events,[]);
 assert.deepEqual(kinds(a),[]);
 advance(b,65);assert.deepEqual(events,[]);
 advance(a,6);off();advance(a,60);
 assert.deepEqual(events,['alarm','respond']);
 b.story.finalizePage();
 for(const g of [a,b]){g.worldClock.set(2,10);g.onNewDay();advance(g,7);}
 assert.deepEqual(kinds(a).slice(-3),['reset','alarm','respond']);
 assert.equal(b.inn.district.view().enemy,undefined);
 assert.equal(kinds(b).at(-1),'resume');
});
test('历史容量、同日重复事实、未知类型和翻页边界',t=>{
 const g=commute(t);
 const entries=Array.from({length:70},(_,i)=>({day:i+1,hour:9,kind:'alarm'}));
 const save=g.collectSave(0);
 assert.equal(normalizeSave({...save,street:{entries}}).street.entries.length,64);
 g.applySave(normalizeSave({...save,street:{entries:[entries[0],entries[0],{...entries[1],kind:'fake'}]}}));
 assert.deepEqual(kinds(g),['alarm']);
 g.chronicle.turn(10);assert.equal(g.chronicle.read().page,0);
 g.chronicle.turn(null);assert.equal(g.chronicle.read(),undefined);
});

test('在公会存读后继续未结警情，结案离街再入不重生，入夜不凭空报警',t=>{
 const g=commute(t);
 advance(g,6);
 g.interactInn();
 const hall=normalizeSave(JSON.parse(JSON.stringify(g.collectSave(0))));
 assert.equal(hall.region.district,undefined);
 g.applySave(hall);g.interactInn();
 advance(g,65);
 const closed=kinds(g);
 assert.deepEqual(closed,['alarm','respond','evade','strike','clear','resume']);
 g.interactInn();g.interactInn();advance(g,20);
 assert.equal(g.inn.district.view().enemy,undefined);
 assert.deepEqual(kinds(g),closed);
 g.worldClock.set(2,1);g.onNewDay();advance(g,10);
 assert.equal(g.inn.district.view().enemy,undefined);
 assert.deepEqual(kinds(g),[...closed,'reset']);
});
