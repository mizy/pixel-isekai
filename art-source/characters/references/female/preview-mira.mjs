import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { runnerImport } from 'vite';
import { resolve } from 'node:path';
const api = async (file) => (await runnerImport(resolve(file), { configFile: false })).module;
const { loadAssembly, bindHero, bindResidentLibrary, withRecipe } = await api('src/assets/index.ts');
const { sampleActorRig, drawSkin } = await api('src/animation/index.ts');

const image = (p) => loadImage('public/assets/' + p),
  json = (p) => JSON.parse(readFileSync('public/assets/' + p));
const hero = await image('web/dawn-hero.webp'),
  lib = await loadAssembly(image, json);
const prev = globalThis.document;
let skin;
try {
  globalThis.document = { createElement: () => createCanvas(1, 1) };
  skin = bindHero(hero);
} finally {
  if (prev === undefined) delete globalThis.document;
  else globalThis.document = prev;
}
const skins = bindResidentLibrary(skin);
skins[0] = skin;
const sheets = {
  hero,
  skill: hero,
  production: await image('actors/production.webp'),
  assembly: lib,
  skins,
};
const idle = { dir: 'down', moving: false, phase: 0, stride: 0, time: 0 };
const directions = ['down', 'right', 'right', 'right', 'up', 'left', 'left', 'left'];
function sample(cell, slots, i, stride) {
  const assembly = withRecipe(lib, cell, { ...lib.cells[cell], slots });
  const pose = {
    ...idle,
    dir: directions[i],
    aimAngle: ((2 - i) * Math.PI) / 4,
    moving: stride !== null,
    sprint: stride !== null,
    stride: stride ?? 0,
  };
  return sampleActorRig({ ...sheets, assembly }, cell, pose, { x: 96, y: 164 }, 3).live;
}
const [key, r] = Object.entries(lib.cells).find(([k, c]) => c.id === 'mira');
await lib.prepare(r.slots);
const basePath = '.verify/atoms/fit-preview/';
mkdirSync(basePath, { recursive: true });
for (let i = 0; i < 5; i++) {
  const rig = sample(+key, r.slots, i, null);
  let info = {};
  for (const which of [
    'hair',
    'hat',
    'body',
    'skirt',
    'nearArm',
    'farArm',
    'nearHand',
    'farHand',
    'nearShoe',
    'farShoe',
  ]) {
    const layers = rig.layers.filter(
      (l) =>
        (l.name.startsWith(which) || l.name.replace('Boot', '') === which) &&
        (which !== 'body' || l.source === lib.items[['down', 'se', 'right', 'ne', 'up'][i]].coat.mira.body.source),
    );
    const c = createCanvas(800, 1100),
      g = c.getContext('2d');
    g.translate(400, 1020);
    g.scale(10, 10);
    g.translate(-96, -164);
    drawSkin(g, { ...rig, layers });
    let a = 800,
      b = 1100,
      d = 0,
      e = 0,
      px = g.getImageData(0, 0, 800, 1100).data;
    for (let n = 3; n < px.length; n += 4)
      if (px[n] > 127) {
        let x = (n >> 2) % 800,
          y = Math.floor((n >> 2) / 800);
        a = Math.min(a, x);
        b = Math.min(b, y);
        d = Math.max(d, x);
        e = Math.max(e, y);
      }
    if (d > a) {
      info[which] = [a, b, d + 1, e + 1];
      const cut = createCanvas(d - a + 1, e - b + 1);
      cut.getContext('2d').drawImage(c, -a, -b);
      writeFileSync(basePath + 'gear-' + i + '-' + which + '.png', cut.toBuffer('image/png'));
    }
  }
  writeFileSync(basePath + 'gear-' + i + '.json', JSON.stringify(info));
}

const frame = createCanvas(104, 128);
const g = frame.getContext('2d');
g.imageSmoothingEnabled = false;
g.translate(52, 117);
g.translate(-96, -164);
drawSkin(g, sample(+key, r.slots, 0, null));
writeFileSync(basePath + 'mira.png', frame.toBuffer('image/png'));
