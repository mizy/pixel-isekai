import { readFileSync, writeFileSync } from 'node:fs';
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
function sample(slots, i = 0, library = lib) {
  const assembly = withRecipe(library, +key, { ...r, slots });
  const pose = {
    ...idle,
    dir: directions[i],
    aimAngle: ((2 - i) * Math.PI) / 4,
  };
  return sampleActorRig({ ...sheets, assembly }, +key, pose, { x: 96, y: 164 }, 3).live;
}
const [key, r] = Object.entries(lib.cells).find(([k, v]) => v.id === 'mira');
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const save = (file, data) => writeFileSync(fileURLToPath(new URL(file, import.meta.url)), data);
const outfit = r.slots;
await lib.prepare(outfit);
const headOnly = { ...lib.items.down };
for (const slot of ['face', 'hair', 'hat']) {
  const { native, fitted, ...head } = headOnly[slot].mira.head;
  headOnly[slot] = { mira: { head } };
}
const library = { ...lib, items: { ...lib.items, down: headOnly } };
const rig = sample(outfit, 0, library);
const original = await loadImage('art-source/characters/front-01/front.png');
const name = (l) =>
  l.name === 'body' && l.part.height < 50 ? 'neck' : l.name.replace(/^skirt\d$/, 'skirt0');
function assemble(params, source = params.back ? extra : rig) {
  return {
    ...source,
    layers: source.layers.map((l) => {
      const [x, y, w, h, rotation] = params[name(l)];
      const skirt = l.name.startsWith('skirt');
      return { ...l, x, y, scaleX: w / l.part.width, scaleY: h / l.part.height / (skirt ? 6 : 1), rotation };
    }),
  };
}
function draw(params, scale = 1) {
  if (params?.back) return shaped(assemble(params));
  const c = createCanvas(600 * scale, 1024 * scale),
    g = c.getContext('2d');
  g.scale(scale, scale);
  if (params) drawSkin(g, assemble(params));
  else g.drawImage(original, -775, 0);
  return c;
}
const before = JSON.parse(readFileSync(new URL('initial.json', import.meta.url)));
function partLayer(name, p, uv) {
  const [x, y, width, height] = uv;
  return {
    name,
    x: 0,
    y: 0,
    rotation: 0,
    alpha: 1,
    source: p.source,
    part: { x, y, width, height, pivotX: width / 2, pivotY: 0 },
  };
}
const back = lib.items.up.hair.mira.head;
const extra = {
  ...rig,
  layers: [
    partLayer('back', back, back.uv),
    ...rig.layers.map((l) => {
      if (!['far', 'near'].includes(l.name)) return l;
      const sh = lib.items.down.shoes.mira[l.name];
      return partLayer(l.name, sh, sh.lower.uv);
    }),
  ],
};
function shaped(assembly) {
  const c = createCanvas(600, 1024),
    ctx = c.getContext('2d');
  const order = (l) =>
    l.name.endsWith('Arm')
      ? 4
      : l.name.endsWith('Hand')
        ? 5
        : l.name === 'body'
          ? 6
          : ['head', 'hat', 'hair'].includes(l.name)
            ? 7
            : 1;
  for (const l of [...assembly.layers].sort((a, b) => order(a) - order(b))) {
    const layer = createCanvas(600, 1024),
      g = layer.getContext('2d');
    drawSkin(g, { ...assembly, layers: [l] });
    if (['hair', 'head'].includes(l.name)) {
      const a = g.getImageData(0, 0, 600, 1024),
        out = g.createImageData(600, 1024);
      for (let y = 0; y < 1024; y++)
        for (let x = 0; x < 600; x++) {
          const u = x - 303,
            r = Math.abs(u);
          const bump = (a, b, c, d) => Math.max(0, 1 - ((u - a) / c) ** 2 - ((y - b) / d) ** 2) ** 2;
          let sx = x,
            sy = y;
          if (l.name === 'head') {
            sy += 8 * bump(0, 303, 245, 57) + 7 * Math.min(1, (r / 57) ** 1.5) * bump(0, 390, 170, 53);
            sx -= u * 0.024 * bump(0, 307, 200, 65);
          } else {
            sx += 10 * bump(25, 264, 99, 87) - 10 * bump(-83, 245, 52, 80);
            sy += 6 * bump(42, 295, 72, 70) + 4 * bump(0, 339, 170, 71);
          }
          const index = (Math.round(sy) * 600 + Math.round(sx)) * 4;
          out.data.set(a.data.subarray(index, index + 4), (y * 600 + x) * 4);
        }
      g.putImageData(out, 0, 0);
    }
    ctx.drawImage(layer, 0, 0);
  }
  return c;
}
const recipe = JSON.parse(readFileSync(new URL('recipe.json', import.meta.url)));
const model = assemble(recipe);
const only = (keep) => shaped({ ...model, layers: model.layers.filter((l) => keep(l.name)) });
const pixels = (c) => c.getContext('2d').getImageData(0, 0, 600, 1024).data;
const initial = draw(before),
  current = shaped(model),
  reference = draw(null);
const target = pixels(reference);
function bounds(c) {
  const data = pixels(c);
  let top = 1024,
    bottom = 0;
  for (let k = 3; k < data.length; k += 4)
    if (data[k] >= 128) {
      const y = Math.floor(k / 2400);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  assert(top < bottom);
  return { top, bottom };
}
const head = bounds(only((n) => n === 'head')),
  feet = bounds(only((n) => n.endsWith('Shoe')));
const ratio = (feet.bottom - head.top) / (head.bottom - head.top);
function metrics(c, start, end) {
  const data = pixels(c);
  let union = 0,
    intersection = 0,
    error = 0;
  for (let i = start * 2400; i < end * 2400; i += 4) {
    const a = target[i + 3] >= 128,
      b = data[i + 3] >= 128;
    if (!a && !b) continue;
    union++;
    if (a && b) intersection++;
    for (let j = i; j < i + 3; j++) error += Math.abs((a ? target[j] : 0) - (b ? data[j] : 0));
  }
  return { iou: intersection / union, meanRGBError: error / (3 * union) };
}
const report = { head, feet, ratio };
for (const [region, start, end] of [
  ['full', 0, 1024],
  ['headBand', 0, 400],
  ['shoulderBand', 410, 518],
]) {
  const old = metrics(initial, start, end),
    fit = metrics(current, start, end);
  report[region] = { old, fit };
  assert(fit.iou > old.iou && fit.meanRGBError < old.meanRGBError);
}
console.log(report);
assert(Math.abs(ratio - 3.5) < 0.02);
const noHat = only((n) => n !== 'hat');
const hat = only((n) => n === 'hat');
const check = createCanvas(600, 1024),
  ctx = check.getContext('2d');
ctx.drawImage(noHat, 0, 0);
ctx.drawImage(hat, 0, 0);
const restored = pixels(check);
assert(pixels(current).every((v, i) => v === restored[i]));
assert(metrics(noHat, 0, 400).iou < report.headBand.fit.iou);
function board(file, images, w, h, scale) {
  const c = createCanvas(w * scale * images.length, h * scale + 62),
    g = c.getContext('2d');
  g.fillStyle = '#203049';
  g.fillRect(0, 0, c.width, c.height);
  g.font = 'bold 17px sans-serif';
  g.textAlign = 'center';
  for (const [i, [label, img]] of images.entries()) {
    g.fillStyle = i === images.length - 1 ? '#ffda99' : '#d1deef';
    g.fillText(label, (i + 0.5) * w * scale, 32);
    g.drawImage(img, (600 - w) / 2, 0, w, h, i * w * scale, 48, w * scale, h * scale);
  }
  save(file, c.toBuffer('image/png'));
}
board(
  'compare.png',
  [
    ['01    ORIGINAL', reference],
    ['02    PREVIOUS', initial],
    ['03    REFIT', current],
  ],
  600,
  1024,
  0.625,
);
board(
  'shoulders.png',
  [
    ['01    ORIGINAL', reference],
    ['02    REFIT', current],
  ],
  560,
  550,
  1,
);
board(
  'layers.png',
  [
    ['01    BASE', only((n) => !['hat', 'hair', 'back'].includes(n))],
    ['02    HAIR', noHat],
    ['03    HAT', current],
  ],
  600,
  1024,
  0.625,
);
save('measurements.json', JSON.stringify(report, null, 2) + '\n');
