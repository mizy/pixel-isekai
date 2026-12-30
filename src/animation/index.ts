export * from './frames/actors';
export { sampleActorFrame, sampleActorRig, sampleActorAttachment, type FramePose } from './frames/directions';
export {
  createMonsterFrameCache,
  monsterFrameBake,
  sampleMonsterFrame,
  sampleMonsterAtlas,
  type MonsterFrameBake,
  type MonsterFrameCache,
  type MonsterFrameCacheOptions,
  type MonsterFrameResolver,
  type MonsterFrameSelection,
  type MonsterFrameState,
  type MonsterFrameVariant,
  type ProceduralMonsterKind,
} from './frames/monsters';
export { sampleAction, sampleHeroAttack, sampleHeroCast } from './transitions/action';
export { sampleSkeleton } from './skeletal/pose';
export { createCastFrames } from './attachments/cast';
export { frameAttachment } from './attachments/placement';
export { resolveReplacement, type RedrawDefinition, type LocalReplacement } from './attachments/redraw';
export { visitSkin, drawSkin } from './skeletal/layers';
export { rigView, rigBinding, rigDrawOrder, sampleRigKey } from './skeletal/tracks';
export { solveRigMotion, RIG_REFERENCE_SIZE } from './skeletal/motion';
export { articulateHumanoid } from './skeletal/humanoid';
export { kingAction } from './transitions/kingAction';
export { paintKnightThrust, monsterMotion, paintMonsterAction } from './transitions/monsterMotion';
export { battlePose, sampleStrike, bladePath, paintBladeTrail, wolfMotion, paintPounce } from './transitions/battle';
export { CREATURE_FLASH, creatureLayers, sampleCreature, paintCreature, creaturePose, type CreaturePose } from './skeletal/creature';
export { departure, sampleDeparture, paintDeparture, type Departure, type ExitFrame } from './transitions/departure';
