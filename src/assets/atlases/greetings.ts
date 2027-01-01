import { parents } from './rig-validation';
import { residentLooks } from './resident-looks';
import type { ActorRigSource, RigMotion } from './rig-model';

const bones = Object.freeze(Object.entries(parents).map(([id, parent]) =>
  Object.freeze({ id, parent, x: 0, y: 0, angle: 0, pivotX: 0, pivotY: 0 }),
));

// Shared hand gesture on the same joints used by workshop projects.
// Coordinates are relative to the sleeve, preserving each skin's proportions.
const greet: RigMotion = Object.freeze({
  id: 'greet', base: 'idle', frames: 12, fps: 15, loop: false,
  keys: Object.freeze([
    [0, 0, 0, 0], [3, 3, -5, -45], [5, 4, -6, -62],
    [7, 3, -5, -40], [9, 3, -5, -55], [11, 0, 0, 0],
  ].map(([frame, x, y, angle]) => Object.freeze({ bone: 'near-sleeve', frame, x, y, angle }))),
});

export const townRigs: readonly ActorRigSource[] = Object.freeze(
  residentLooks.map(({ actorId, cell, baseCell }) => Object.freeze({
    version: 1 as const, actorId, cell, baseCell, weapon: 'none' as const,
    resident: false, bones, clips: Object.freeze([greet]),
  })),
);
