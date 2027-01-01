// One failed cut. Late footwork, a second catch step, then a deliberate recovery.
import { sceneMotion } from './scene-motion.mjs';
import assert from 'node:assert/strict';
const scene = await sceneMotion('sword-lesson');
const frames = scene.frames('stumble', 40, 4);
const original = scene.base.clips['right-cut0'];
assert.equal(frames.length, original.length);
assert.deepEqual(frames[0], original[0]);
assert.deepEqual(frames.at(-1), original.at(-1));
scene.save(frames, process.argv[2]);
console.log(scene.root);
