// Single module graph so the diagnostic can vary the actual expression data
// used by paintActorPortrait in memory, without changing production assets.
export { loadAssembly, bindHero, bindResidentLibrary, withRecipe, faceExpressions } from '../../../src/assets';
export { paintActorPortrait, sampleActorRig, facePose } from '../../../src/animation';
