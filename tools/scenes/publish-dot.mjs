// Rebuild a single game atlas from the DOT sources. Nothing in src imports this tool.
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { sample, draw } from 'mz-animate';
import assert from 'node:assert/strict';
const read = (p) => JSON.parse(readFileSync(p));
const scene = 'art-source/scene-kit-v1/';
const root = scene + 'dot-shared-static-atlas-v1/';
const source = read(root + 'manifest.json').sets.find((v) => v.density === 4);
const canvas = createCanvas(2048, 3072),
  g = canvas.getContext('2d');
g.drawImage(await loadImage(root + source.atlas), 0, 0);
const frames = Object.fromEntries(
  source.frames.map(({ id, frame, logicalAnchor }) => [id.slice(4), { frame, anchor: logicalAnchor }]),
);
assert.equal(Object.keys(frames).length, 48);
// The orthographic shelter replaces the draft in the game atlas.
g.clearRect(...frames['ts-wayfarer-shelter'].frame);
delete frames['ts-wayfarer-shelter'];
let x = 0,
  y = 1824,
  row = 0;
function insert(id, image, anchor) {
  const { width: w, height: h } = image;
  if (x + w + 4 > canvas.width) {
    y += row + 4;
    x = row = 0;
  }
  assert(y + h + 4 <= canvas.height, id + ' overflow');
  assert(!frames[id], id);
  g.drawImage(image, x + 2, y + 2);
  frames[id] = { frame: [x + 2, y + 2, w, h], anchor };
  x += w + 4;
  row = Math.max(row, h);
}
// Preserve pivots and duration; downsample animation frames to 2x for small world decorations.
for (const [batch, name, key] of [
  ['garden-fountain', 'fountain', 'tg-carved-fountain'],
  ['mining-trough', 'trough-4x', 'mw-ore-washing-trough'],
  ['dungeon-brazier', 'brazier', 'df-ritual-brazier'],
  ['wild-ecology', 'moonbell-flowers-4x', 'we-moonbell-flowers'],
  ['wild-ecology', 'cattail-reeds-4x', 'we-cattail-reeds'],
]) {
  const folder = 'art-source/chapter-one/A-' + batch + '-motion-v2/projects/' + name + '/';
  const project = read(folder + 'project.json'),
    textures = {};
  for (const part of project.parts) textures[part.id] = await loadImage(folder + part.texture);
  const c = createCanvas(project.width / 2, project.height / 2),
    p = c.getContext('2d');
  p.scale(0.5, 0.5);
  for (let i = 0; i < 12; i++) {
    const pose = sample(project, 'dynamic', (i * project.clips.dynamic.duration) / 12);
    assert(!pose.errors?.length);
    p.clearRect(0, 0, project.width, project.height);
    draw(p, project, textures, pose);
    insert(
      key + '-' + i,
      c,
      pose.bones.root.slice(0, 2).map((v) => v / 4),
    );
  }
}
async function composite(name, folder, parts) {
  const c = createCanvas(128, 128),
    p = c.getContext('2d');
  for (const [id, x = 0, y = 0, w = 64, h = 64] of parts)
    p.drawImage(await loadImage(scene + folder + '/parts/' + id + '-4x.png'), x * 2, y * 2, w * 2, h * 2);
  insert(name, c, [32, 58]);
}
const pilot = 'dot-assembly-pilot-v1';
const spec = read(scene + pilot + '/recipe.json');
for (const state of read(scene + pilot + '/preview/resolved.json')) {
  await composite(
    'cart-' + state.state,
    pilot,
    state.nodes.map((n) => [spec.parts.find((p) => p.id === n.ref).art, ...n.box]),
  );
}
for (const layer of ['back', 'front'])
  await composite('shelter-' + layer, 'dot-shelter-orthographic-v2', [['shelter-' + layer]]);
for (const state of ['open', 'closed'])
  await composite(
    'gate-' + state,
    'dot-gate-assembly-v1',
    ['gate-frame', 'gate-left', 'gate-right'].map((id) => [
      id + (state === 'closed' && id !== 'gate-frame' ? '-closed' : ''),
    ]),
  );
// Match M0 (3.5 bare heads). Keep the scalp-to-chin scale uniform and register the body at the chin.
const norin = 'art-source/characters/norin-dot-pilot/';
for (const [dir, items] of Object.entries(read(norin + 'assembly.json'))) {
  const c = createCanvas(160, 256),
    p = c.getContext('2d');
  const face = items.find((a) => a.id === 'face'),
    chin = face.y + face.h;
  const floor = Math.max(...items.filter((a) => a.id.startsWith('boot')).map((a) => a.y + a.h));
  const scale = 60 / face.h,
    body = 150 / (floor - chin);
  for (const a of items) {
    const head = ['hat', 'hair', 'face'].includes(a.id);
    const sx = head ? scale : body * 1.42,
      sy = head ? scale : body;
    const img = await loadImage(norin + 'parts/' + dir + '/' + a.id + '.png');
    p.drawImage(img, 80 + (a.x - 160) * sx, 88 + (a.y - chin) * sy, a.w * sx, a.h * sy);
  }
  insert('norin-' + dir, c, [40, 119]);
}
writeFileSync('public/assets/environments/dot.webp', canvas.toBuffer('image/webp', 98));
writeFileSync('src/assets/atlases/dot.json', JSON.stringify(frames) + '\n');
console.log(Object.keys(frames).length, 'frames', y + row);
