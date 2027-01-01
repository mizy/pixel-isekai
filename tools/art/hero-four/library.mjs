import { readFileSync } from 'node:fs';
import { definition } from './definition.mjs';
import { actions } from './motion.mjs';
const frozen = (name) =>
  JSON.parse(
    readFileSync(
      new URL('../../../art-source/characters/front-walk-v5/hero/' + name + '.json', import.meta.url),
    ),
  );
export function library() {
  const source = Object.fromEntries(
    Object.entries(frozen('layout')).map(([key, [, , width, height]]) => [key, { width, height }]),
  );
  const rigs = { frontWalk: frozen('input') };
  for (const dir of ['down', 'up', 'right', 'se', 'ne']) {
    rigs[dir] = definition(dir, {
      source,
      crop: (_, x, y, w, h, width = w, height = h) => ({ width, height }),
      emit() {},
    });
  }
  const motions = Object.entries(actions).map(([id, [name]]) => ({
    id,
    name,
    review: id === 'walk' ? ['down'] : [],
    directions: {
      down: id === 'walk' ? { rig: 'frontWalk', offset: [224, 279] } : { rig: 'down' },
      up: { rig: 'up' },
      right: { rig: 'right' },
      se: { rig: 'se' },
      ne: { rig: 'ne' },
      sw: { rig: 'se', mirrorX: true },
      nw: { rig: 'ne', mirrorX: true },
      left: { rig: 'right', mirrorX: true },
    },
  }));
  return {
    schema: 1,
    actor: 'hero',
    unit: 'px',
    time: 'ms',
    rotation: 'degrees',
    anchor: [576, 1320],
    size: [1152, 1408],
    motions,
    rigs,
  };
}
