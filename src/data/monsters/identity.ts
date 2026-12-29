import type { Monster } from '../characters/actors';
import { FIELD_BOSSES } from './base';
import { wildKind, type WildKind } from './wild';

const variants = Object.freeze({
  rift_claw_wolf: ['forest_wolf','裂爪灰狼','claw_wolf'],
  bandit_leader: ['goblin','山贼头目','bandit'],
  forest_giant_goblin: ['goblin','森林巨哥布林','forest_giant'],
  valley_guard: ['goblin','残线守卫','valley_guard'],
} as const);
const basic = ['forest_wolf','goblin','slime','goblin_king','eraser'] as const;
export type CreatureId = WildKind | typeof basic[number] | keyof typeof variants | keyof typeof FIELD_BOSSES | 'wolf_king';
export function isCreatureId(id:string):id is CreatureId {
  return wildKind(id)||basic.some(k=>k===id)||Object.hasOwn(variants,id)||Object.hasOwn(FIELD_BOSSES,id)||id==='wolf_king';
}
export function simulationCreature(id:CreatureId){
  return Object.hasOwn(variants,id)?variants[id as keyof typeof variants][2]:id;
}
// Resolve before base species. Unknown elites must retain their legacy art.
export function creatureId(m:Readonly<Pick<Monster,'kind'> & Partial<Pick<Monster,'fieldBoss'|'wolfKing'|'elite'|'name'|'echo'>>>):CreatureId|undefined{
  if(m.fieldBoss)return FIELD_BOSSES[m.fieldBoss]?.kind===m.kind?m.fieldBoss:undefined;
  if(m.echo)return m.kind==='goblin'&&!m.elite?'faceless_puppet':undefined;
  if(m.wolfKing)return m.kind==='forest_wolf'?'wolf_king':undefined;
  if(m.kind==='goblin_king'||m.kind==='eraser')return m.kind;
  if(m.elite){
    for(const id of Object.keys(variants) as (keyof typeof variants)[]){
      const [kind,name]=variants[id];
      if(m.kind===kind&&m.name===name)return id;
    }
    return;
  }
  if(wildKind(m.kind))return m.kind;
  return basic.find(id=>m.kind===id);
}
