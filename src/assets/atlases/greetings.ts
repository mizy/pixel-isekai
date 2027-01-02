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
    [0, 0, 0], [3, -26, -62], [5, -37, -89],
    [7, -31, -62], [9, -35, -83], [11, 0, 0],
  ].flatMap(([frame, shoulder, elbow]) => [
    Object.freeze({ bone: 'near-sleeve', frame, x: 0, y: 0, angle: shoulder }),
    Object.freeze({ bone: 'near-glove', frame, x: 0, y: 0, angle: elbow }),
  ])),
});

export const townRigs: readonly ActorRigSource[] = Object.freeze(
  residentLooks.map(({ actorId, cell, baseCell }) => Object.freeze({
    version: 1 as const, actorId, cell, baseCell, weapon: 'none' as const,
    resident: false, bones, clips: Object.freeze([greet]),
  })),
);
