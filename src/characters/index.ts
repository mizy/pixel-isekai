export { createCharacters } from './health/roster';
export { spawnMonster } from './monsters/spawn';
export { createMonsterRoster, MONSTER_NUMERIC_FIELDS } from './monsters/roster';
export type {
  MonsterDamageReceipt,
  MonsterImpactReceipt,
  MonsterLifeOutcome,
  MonsterLifeResult,
  MonsterNumericField,
  MonsterRoster,
} from './monsters/roster';
export { createPlayerVitals, type PlayerVitals } from './player/vitals';
export {
  BASE_HP, CLOAK_HP_BONUS, BASE_MP_REGEN, AMULET_MP_REGEN, playerManaRate, playerMaxHp, type PlayerProtection,
} from './health/vitals';
export { createActivitySchedule } from './behavior/scheduling/attention';
export { createDecisionBatch } from './behavior/decisions/batch';
export { monsterTurn } from './behavior/states/monster';
export { monsterStride, type MonsterStep } from './behavior/actions/travel';
export { onDuty, npcDestination, npcTurn, npcStride, type NpcRoute } from './npcs/routine';
export { playerStep, playerStride } from './movement/step';
export { remaining, playerTimers, type PlayerTimers } from './status/timers';
export type { WalkingModifiers } from './attributes/speed';
export type { PlayerSight } from './behavior/perception/range';

export { createPlayerMotion, PLAYER_MOTION_FIELDS, type PlayerMotion } from './player/motion';
export type { MonsterActions } from './monsters/actions';
export { createGarden, isGardener } from './npcs/garden';
export { createResidents } from './npcs/residents';
export { residentIntent, visible as residentVisible, type ResidentMemory, type ResidentProfile } from './npcs/intent';
export { stoneRetreat } from './npcs/tactics';
export { companionKit,type CompanionProfile } from './npcs/kit';
export {createLife,lifeProfile,lifeVariant,scoreLife,type LifeFact} from './npcs/life';
