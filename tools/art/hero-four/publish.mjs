import { compileLocomotion } from '../../../.agents/skills/pixel-character-factory/scripts/standard/locomotion.mjs';
import {
  bindActions,
  publishStandards,
} from '../../../.agents/skills/pixel-character-factory/scripts/standard/publish.mjs';
import { page } from '../../../.agents/skills/pixel-character-factory/scripts/actor-page.mjs';
import { sample } from 'mz-animate';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { swordBody } from '../../../art-source/animation/combat/sword/body.mjs';
import { motionAssets } from '../../../.agents/skills/pixel-character-factory/scripts/motion-assets.mjs';
import rigs from '../../../art-source/animation/rigs/sword-rigs.json' with { type: 'json' };

const atlas = page();
const anchors = [],
  parts = [],
  clips = {};
const directions = ['down', 'up', 'right', 'se', 'ne'];
const inputs = motionAssets('art-source/animation', directions, 'hero');
for (const dir of directions) {
  const rig = { ...rigs[dir], clips: inputs[dir] };
  const ids = {};
  for (const { id, height } of rig.parts) {
    const slot = /^(near|far)(Boot)?$/.test(id) ? 'trousers' : /body|Arm|Coat|scarf/.test(id) ? 'coat' : '';
    anchors.push(dir);
    const grip = Math.ceil(height / 2) * (id === 'fist' ? 0.53 : 0.8) * 2;
    ids[id] = parts.push({ id, slot, grip }) - 1;
  }
  for (const [action, track] of Object.entries(rig.clips)) {
    if (['idle', 'walk', 'run'].includes(action)) continue;
    const n = Math.ceil(track.duration / 40);
    clips[dir + '-' + action] = Array.from({ length: n }, (_, i) => {
      const pose = sample(rig, action, i * 40);
      assert(!pose.errors.length);
      return pose.layers
        .filter((l) => l.color[3] > 0)
        .map((l) => {
          const [a, b, c, d] = l.matrix;
          assert(!l.xy && !b && !c && a > 0 && d > 0);
          return [ids[l.id], ...l.m, a, d, l.px / 2, l.py / 2, l.color[3]].map(
            (n) => Math.round(n * 10000) / 10000,
          );
        });
    });
  }
}
const { tracks, fits } = await publishStandards(parts, atlas.pack);
const bindings = bindActions(parts, anchors, [tracks.civil, tracks.male]);
const locomotion = compileLocomotion(parts, tracks, fits);
writeFileSync(
  'src/assets/atlases/production.json',
  JSON.stringify({ parts, clips, swordBody, locomotion, bindings }),
);
writeFileSync(
  (process.env.ACTOR_OUTPUT || 'public/assets/actors') + '/production.webp',
  atlas.finish().toBuffer('image/webp', 96),
);
console.log(parts.length, Object.keys(clips).length);
