// 25 fps. Angles relative to parents except shoulders, expressed in world space.
import { sceneMotion } from './scene-motion.mjs';
import { writeFileSync } from 'node:fs';
import { load } from '../../workbench/frames.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const { root, frames, save, clips } = await sceneMotion('arrival');
const keys = Array.from({ length: 25 }, (_, i) => [Math.round((i * (clips.arrival.duration / 40 - 1)) / 24)]);
save(frames('arrival'), process.argv[2]);
const { bindHero } = await load('assets');
const { sampleActorRig, drawSkin } = await load('animation');
const hero = await loadImage('public/assets/web/dawn-hero.webp');
const production = await loadImage((process.env.ACTOR_OUTPUT ?? 'public/assets/actors') + '/production.webp');
const previous = globalThis.document;
let skin;
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skin = bindHero(hero);
} finally {
  if (previous === undefined) delete globalThis.document;
  else globalThis.document = previous;
}
const sheet = createCanvas(1000, 800),
  c = sheet.getContext('2d');
c.fillStyle = '#8b8592';
c.fillRect(0, 0, 1000, 800);
keys.forEach(([i], j) => {
  const x = (j % 5) * 200,
    y = Math.floor(j / 5) * 160;
  c.fillStyle = '#ffd19a';
  c.fillRect(x, y + 148, 200, 1);
  c.fillText(String(i), x + 4, y + 16);
  const pose = {
    dir: 'right',
    phase: 0,
    stride: 0,
    moving: false,
    time: 0,
    customClip: { id: 'arrival', seconds: i / 25 },
  };
  const rig = sampleActorRig(
    { hero, skill: hero, skins: [skin], production },
    0,
    pose,
    { x: x + 100, y: y + 148 },
    3.3,
  );
  drawSkin(c, rig.live);
});
writeFileSync(root + '/review.png', sheet.toBuffer('image/png'));
console.log(root);
