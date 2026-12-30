// One Vite module graph, as in the game. Private asset symbols do not cross runtimes.
export { loadAssets, creatureSkin } from '../../src/assets';
export { paintMonsterAction, creaturePose, creatureLayers } from '../../src/animation';
export { buildWorldSceneInput, createSnapshotReader } from '../../src/scenes';
export { paintDeparture, sampleDeparture, departure } from '../../src/animation';
