import { fileURLToPath } from 'node:url';
import { motionAssets } from '../../../.agents/skills/pixel-character-factory/scripts/motion-assets.mjs';
const clips = motionAssets(
  fileURLToPath(new URL('../../../art-source/animation', import.meta.url)),
  ['down', 'se', 'right', 'ne', 'up'],
  'hero',
);
export const actions = {
  idle: ['待机', 40],
  walk: ['行走', 20],
  run: ['奔跑', 14],
  jump: ['跳跃', 24],
  dash: ['冲刺', 16],
  guard: ['格挡', 22],
  attack: ['直拳', 16],
  kick: ['踢击', 20],
  cast: ['施法', 26],
  hurt: ['受击', 16],
  recover: ['跪地起身', 36],
  bow: ['鞠躬', 30],
  cheer: ['欢呼', 32],
};
export function clip(id, dir) {
  if (!Object.hasOwn(actions, id)) throw Error('未知动作 ' + id);
  return structuredClone(clips[dir][id]);
}
