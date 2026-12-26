export * from './frames/actors';
export { sampleActorFrame, sampleActorRig, type FramePose } from './frames/directions';
export {
  createMonsterFrameCache,
  monsterFrameBake,
  sampleMonsterFrame,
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
