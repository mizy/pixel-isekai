import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile:false })).module;
const { createSession } = await load('application');
const { ST } = await load('story');

export function setup(t, both=true, input={}, forge) {
  const runtime=createSession(44,1024*1024);
  const world={playerSpawn:{x:80,y:100},portal:{x:80,y:100},miniCanvas:{},
    npcSpawns:[],monsterSpawns:[],objectInteractables:[],tileKindAt:()=> 'grass',circleBlocked:()=>false,navigation:{start(){},dispose(){}}};
  const streams=forge ? {...runtime.streams,forge} : runtime.streams;
  const g=Game({}, {}, input, {...runtime,streams,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.slots={writeSlot(){return true}};g.mode='play';g.activeSlot=0;
  g.quests.restore({...g.quest,stage:ST.ANCHORS});g.gear.grantWeapon();
  if(both)g.gear.grantWeapon('iron_sword',false);
  g.gear.grantWeapon('gale_dualblade');
  g.inventory.grant({coin:100,herb:2,gel:12,ear:11});g.openForge();
  return g;
}

// Simulate pre-retirement save data. This deliberately grants no ownership or currency.
// Restore through the equipment owner so copy validation, selection and rank projection run.
export function restoreLegacyCopies(game, id, count, traits, selected=7+count) {
  const snapshot=game.gear.read();
  const {iron_sword,gale_dualblade}=snapshot.levels;
  const items=Array.from({length:count},(_,i)=>({id,serial:7+count-i,rank:0,traits}));
  const copies={base:{iron_sword,gale_dualblade},items,selected};
  game.gear.restore({...snapshot,equipment:{...snapshot.equipment,weapon:id,copies}});
}
