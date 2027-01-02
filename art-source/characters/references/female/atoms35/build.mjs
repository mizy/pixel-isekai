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
const [key, r] = Object.entries(lib.cells).find(([k, v]) => v.id === 'rosa');
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const save = (file, data) => writeFileSync(fileURLToPath(new URL(file, import.meta.url)), data);
const outfit = {
  face: 'dot-rosa-face',
  hair: 'dot-lily-hair',
  coat: 'dot-rosa-coat',
  skirt: 'dot-rosa-skirt',
  socks: 'navy',
  shoes: 'guild',
};
const entries = Object.entries(lib.catalog).flatMap(([slot, ids]) =>
  Object.keys(ids).map((id) => [slot, id]),
);
await Promise.all(entries.map(([slot, id]) => lib.prepare({ [slot]: id })));
assert.deepEqual(lib.missing, []);
const zoom = 12;
function bounds(rig, include) {
  const c = createCanvas(600, 1320),
    g = c.getContext('2d');
  g.scale(zoom, zoom);
  g.translate(-71, -60);
  drawSkin(g, { ...rig, layers: rig.layers.filter((l) => include(l.name)) });
  const a = g.getImageData(0, 0, 600, 1320).data;
  let start = 3,
    end = a.length - 1;
  while (start < a.length && a[start] < 128) start += 4;
  while (end > 0 && a[end] < 128) end -= 4;
  assert(start <= end && start >= 2400 && end < a.length - 2400);
  const top = 60 + Math.floor(start / 2400) / zoom,
    bottom = 60 + (1 + Math.floor(end / 2400)) / zoom;
  return { top, bottom, height: bottom - top };
}
const measure = (rig) => bounds(rig, (n) => n === 'head');
const sole = (rig) => bounds(rig, (n) => /^(near|far)(Shoe|Foot)?$/.test(n)).bottom;
const front = sample(outfit);
const foot = sole(front),
  neck = front.layers.find((l) => l.name === 'head');
const chin = neck.y + 1;
const target = (foot - chin) / 2.5;
const fits = {};
for (const face of Object.keys(lib.catalog.face)) {
  const rig = sample({ face });
  const h = measure(rig);
  const scale = target / h.height;
  const shift =
    (chin - neck.y - scale * (h.bottom - neck.y)) /
    ((neck.scaleY * neck.part.height) / lib.items.down.face[outfit.face].head.box[3]);
  fits[face] = { scale, shift };
}
const bindings = {};
for (const [slot, id] of entries) {
  const pair = id.replace(/-hair$/, '-face');
  const fit = slot === 'face' ? id : slot === 'hair' && fits[pair] ? pair : outfit.face;
  const head = ['face', 'hair', 'hat'].includes(slot);
  const { scale, shift } = fits[fit];
  bindings[slot + '/' + id] = head ? { scale, shift, fit } : { scale: 1, shift: 0 };
}
const offsets = { se: 9, right: 7 };
const items = {};
for (const [dir, slots] of Object.entries(lib.items)) {
  items[dir] = {};
  for (const [slot, id] of entries) {
    const parts = slots[slot][id];
    const row = { ...parts };
    if (parts.head) {
      const { scale: k, shift } = bindings[slot + '/' + id];
      const { native, fitted, ...piece } = parts.head;
      const [x, y, w, h] = piece.box;
      row.head = { ...piece, box: [x * k, y * k + shift + (offsets[dir] ?? 0), w * k, h * k] };
    }
    (items[dir][slot] ??= {})[id] = row;
  }
}
const kit = { ...lib, items };
const render = (slots, i = 0) => sample(slots, i, kit);
const ratios = {};
for (const face of Object.keys(fits)) {
  const rig = render({ ...outfit, face });
  const head = measure(rig);
  ratios[face] = +((sole(rig) - head.top) / head.height).toFixed(4);
  assert(Math.abs(ratios[face] - 3.5) < 0.02, face);
}

save('kit.json', JSON.stringify({ body: r.body, outfit, bindings, offsets, ratios }, null, 2) + '\n');
const c = createCanvas(1400, 550),
  g = c.getContext('2d');
g.fillStyle = '#203049';
g.fillRect(0, 0, 1400, 550);
function paint(ctx, rig, x, y, z) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(z, z);
  ctx.translate(-96, -foot);
  drawSkin(ctx, rig);
  ctx.restore();
}
for (let i = 0; i < 5; i++) paint(g, render(outfit, i), 140 + i * 280, 514, 5.45);
save('views.png', c.toBuffer('image/png'));
const board = createCanvas(920, 650),
  ctx = board.getContext('2d');
ctx.fillStyle = '#203049';
ctx.fillRect(0, 0, 920, 650);
const bald = render({ ...outfit, hair: 'none' }),
  full = render(outfit);
const skull = measure(bald),
  z = 6,
  base = 590;
assert.deepEqual(skull, measure(full));
assert(!bald.layers.some((l) => ['hat', 'hair'].includes(l.name)));
ctx.font = 'bold 18px sans-serif';
ctx.textAlign = 'center';
for (const [x, label] of [
  [230, '01   /   HEAD + OUTFIT'],
  [670, '02   /   FULL ASSEMBLY'],
]) {
  ctx.fillStyle = '#d6e1ef';
  ctx.fillText(label, x, 40);
}
for (const t of [0, 1, 2, 3, 3.5]) {
  const y = base - z * (foot - skull.top - t * skull.height);
  ctx.fillStyle = t === 1 || t === 0 ? '#f7c67b' : '#aac0da';
  ctx.fillText(t.toFixed(1), 450, y + 6);
  for (const x of [38, 492]) {
    ctx.globalAlpha = 0.55;
    ctx.fillRect(x, Math.round(y), 370, 1);
    ctx.globalAlpha = 1;
    ctx.fillRect(x, Math.round(y) - 1, 12, 3);
  }
}
paint(ctx, bald, 230, base, z);
paint(ctx, full, 670, base, z);
ctx.fillStyle = '#f7c67b';
ctx.fillText(
  'CROWN TO SOLE     /     ' +
    Math.round((foot - skull.top) * zoom) +
    ' px    ÷    ' +
    Math.round(skull.height * zoom) +
    ' px    =    ' +
    ratios[outfit.face].toFixed(3) +
    ' H',
  460,
  630,
);
save('ruler.png', board.toBuffer('image/png'));
for (const [slot, id] of entries) {
  for (let i = 0; i < 5; i++) {
    const slots = { ...outfit, [slot]: id };
    if (slot === 'socks') delete slots.shoes;
    const rig = render(slots, i);
    const pieces = items[['down', 'se', 'right', 'ne', 'up'][i]][slot][id];
    assert(
      rig.layers.some((l) =>
        Object.values(pieces).some(
          (p) => l.source === p.source && l.part.x === p.uv[0] && l.part.y === p.uv[1],
        ),
      ),
      slot + '/' + id + '/' + i,
    );
  }
}
console.log(entries.length, 'x 5');
