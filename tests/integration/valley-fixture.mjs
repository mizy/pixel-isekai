

import { resolve } from 'node:path';
import { runnerImport } from 'vite';
import { load } from './load.mjs';
const { createSession } = await load('application');
const { ST, WORLD, VALLEY } = await load('data');
const { normalizeSave, summarizeSave } = await load('saves');
const { valleyGateIntent } = await load('ui');
const { Game } = (await runnerImport(resolve('src/application/sessions/game.ts'), { configFile: false })).module;
const { createActiveArea } = (await runnerImport(resolve('src/application/sessions/activeArea.ts'), { configFile: false })).module;
const noop = () => {};
export function setup(t) {
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ width:0,height:0,getContext:()=>({drawImage:noop,fillRect:noop}) }) };
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old});
  const runtime=createSession(42,1024*1024);
  const world={
    playerSpawn:{x:80,y:100}, portal:{x:80,y:100}, miniCanvas:{}, npcSpawns:[],monsterSpawns:[],objectInteractables:[],
    tileKindAt:()=> 'grass',circleBlocked:()=>false,isSolidAt:()=>false,moveWithCollision:noop,
    navigation:{start:noop,dispose:noop},
  };
  const input={ takeClick:()=>null,axis:()=>({x:0,y:0,mag:0}), isSprinting:()=>false,isDown:()=>false,wasPressed:()=>false };
  const g=Game({tileset:{naturalWidth:128}}, {}, input, {...runtime,region:{create:()=>world}});
  t.after(()=>{g.dispose();runtime.dispose()});
  g.mode='play';g.activeSlot=0;g.prologueSeen=true;
  g.quests.restore({...g.quest,stage:ST.EPILOGUE},'idle');
  g.story.restore({...g.flags,epilogue:true,endingSeen:true,bossDefeated:true});
  g.motion.relocate(world.portal);
  g.pages.restore(['learn_lamp','ring']);
  g.pages.advance(.1,g.player);g.pages.advance(3,g.player);g.pages.hurt();
  const writes=[];let success=true;
  g.slots={writeSlot(slot,data){if(!success)return false;writes.push(structuredClone(data));return true;}};
  return {g,writes,allowWrite:yes=>{success=yes},runtime};
}

export {ST,WORLD,VALLEY,normalizeSave,summarizeSave,valleyGateIntent,Game,createActiveArea,createSession,load,runnerImport,resolve,noop};
