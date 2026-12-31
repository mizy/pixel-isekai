// One failed cut. Late footwork, a second catch step, then a deliberate recovery.
import { sceneMotion } from './scene-motion.mjs';
import { varyMotion } from 'mz-animate';
import {swordClip} from './sword.mjs';
import {swordBody} from '../one-hand/body.mjs';
import assert from 'node:assert/strict';

const body = varyMotion(swordBody[0], {
  delay: { stride: 2, lift: 2 },
  accents: [
    { at: 7, radius: 4, add: { elbow: .25 } },
    { at: 8, radius: 3, add: { arm: .21 } },
    { at: 12, radius: 4, add: { x: .38, y: .23, pitch: .49, off: .88, drag: -.5 } },
    { at: 13, radius: 2, add: { lift: .15 } },
    { at: 14, radius: 4, add: { x: .28, y: .16, arm: -.19, stride: .33 } },
    { at: 16, radius: 3, add: { pitch: -.17, off: -.6, drag: .45 } },
  ],
});
const scene = await sceneMotion('sword-lesson', { stumble: swordClip('right', 0, body) });
const frames = scene.frames('stumble', 40, 4);
const original = scene.base.clips['right-cut0'];
assert.equal(frames.length, original.length);
assert.deepEqual(frames[0], original[0]);
assert.deepEqual(frames.at(-1), original.at(-1));
scene.save(frames, process.argv[2]);
console.log(scene.root);
