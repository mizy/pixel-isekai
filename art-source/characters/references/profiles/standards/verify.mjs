import { miraSkeleton, miraBindings, frontFiles } from './mira.mjs';
import { contacts } from './contact.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  proportionStatus,
  registry,
  directory,
  directions,
  ground,
  axis,
  skeleton,
  validate,
} from './registry.mjs';
const read = (f) => JSON.parse(readFileSync(f));
const bindings = {
  shirt: ['waist', 'chest'],
  head: ['neck', 'crown'],
  neck: ['chest', 'neck'],
  body: ['waist', 'chest'],
  pelvis: ['root', 'waist'],
};
for (const side of ['near', 'far']) {
  for (const [part, start, end] of [
    ['Sleeve', 'Shoulder', 'Elbow'],
    ['Arm', 'Shoulder', 'Elbow'],
    ['Forearm', 'Elbow', 'Wrist'],
    ['Hand', 'Wrist', 'Grip'],
    ['Shorts', 'Hip', 'Knee'],
    ['Thigh', 'Hip', 'Knee'],
    ['Shin', 'Knee', 'Ankle'],
    ['Foot', 'Ankle', 'Sole'],
  ])
    bindings[side + part] = [side + start, side + end];
}
function bounds(g, x, y, w, h, threshold = 128) {
  const data = g.getImageData(x, y, w, h).data;
  let top = h,
    bottom = -1,
    left = w,
    right = -1;
  for (let i = 0; i < w * h; i++)
    if (data[i * 4 + 3] >= threshold) {
      const a = i % w,
        b = Math.floor(i / w);
      left = Math.min(left, a);
      right = Math.max(right, a);
      top = Math.min(top, b);
      bottom = Math.max(bottom, b);
    }
  assert(bottom >= 0, 'empty layer');
  return [left, top, right - left + 1, bottom - top + 1];
}
async function raster(file, w, h) {
  const img = await loadImage(file);
  assert.equal(img.width, w);
  assert.equal(img.height, h);
  const g = createCanvas(w, h).getContext('2d');
  g.drawImage(img, 0, 0);
  return g;
}
const pixels = (g) => Buffer.from(g.getImageData(0, 0, 600, 1024).data.buffer);
async function replay(root, p, dir, view) {
  const label = p.reference + '/' + dir;
  const { layers, bones } = view;
  const mira = p.reference === 'F0';
  const schema = mira ? miraBindings : bindings;
  assert.deepEqual(bones, (mira ? miraSkeleton : skeleton)(p, dir).bones, label + ' skeleton');
  assert.deepEqual(layers.map((l) => l.name).sort(), Object.keys(schema).sort(), label);
  if (mira && dir === 'down')
    assert.deepEqual(
      layers.map((l) => l.name),
      Object.keys(frontFiles),
      'Mira front order',
    );
  const atlas = await raster(join(root, dir + '.png'), 1200, 1536);
  const g = createCanvas(600, 1024).getContext('2d');
  const base = createCanvas(600, 1024).getContext('2d');
  const boxes = {};
  for (const { name, overlay, pivot, tip, uv, localPivot, origin, bounds: expected } of layers) {
    const key = label + '/' + name;
    assert.deepEqual([pivot, tip], schema[name], key);
    const [x, y, w, h] = uv;
    assert(
      uv.every(Number.isInteger) && x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1200 && y + h <= 1536,
      key,
    );
    const xy = bones[pivot].xy.map((v, i) => v - localPivot[i]);
    assert(
      xy.every((v, i) => Math.abs(v - origin[i]) < 0.001 && Number.isInteger(origin[i])),
      key + ' pivot',
    );
    const [left, top, width, height] = bounds(atlas, ...uv);
    const box = [origin[0] + left, origin[1] + top, width, height];
    assert.deepEqual(box, expected, key + ' bounds');
    if (mira && dir === 'down') {
      const layer = createCanvas(600, 1024).getContext('2d');
      layer.drawImage(atlas.canvas, ...uv, ...origin, w, h);
      assert(
        pixels(layer).equals(pixels(await raster(frontFiles[name], 600, 1024))),
        key + ' frozen layer changed',
      );
    }
    assert.deepEqual(
      mira ? bounds(atlas, ...uv, 1) : [left, top, width, height],
      [1, 1, w - 2, h - 2],
      key + ' crop',
    );
    boxes[name] = box;
    assert.equal(overlay, name === 'shirt' || name.endsWith('Sleeve'), key);
    if (!overlay) base.drawImage(atlas.canvas, ...uv, ...xy.map(Math.round), w, h);
    g.drawImage(atlas.canvas, ...uv, ...xy.map(Math.round), w, h);
  }
  assert(
    pixels(base).equals(pixels(await raster(join(root, dir + '-base.png'), 600, 1024))),
    label + ' base mismatch',
  );
  const target = await raster(join(root, dir + '-assembled.png'), 600, 1024);
  assert(pixels(g).equals(pixels(target)), label + ' replay mismatch');
  const full = bounds(g, 0, 0, 600, 1024);
  assert.deepEqual(full, view.bounds, label);
  const head = boxes.head[3],
    height = full[3],
    ratio = height / head;
  assert.deepEqual(
    [full[1], boxes.head[1], head, height, ratio],
    [ground - p.height, ground - p.height, p.head, p.height, view.ratio],
    label,
  );
  for (const side of ['far', 'near']) {
    const foot = boxes[mira ? side : side + 'Foot'];
    assert.equal(foot[1] + foot[3], ground, label + ' ' + side + ' sole');
  }
  const shoulderSpan = +Math.abs(bones.nearShoulder.xy[0] - bones.farShoulder.xy[0]).toFixed(2);
  if (mira && dir === 'down') {
    assert.deepEqual(boxes.head, [167, 161, 272, 234]);
    assert.equal(shoulderSpan, p.widths.shoulders);
    assert.equal(+(bones.nearHip.xy[0] - bones.farHip.xy[0]).toFixed(2), p.widths.hipSpan);
  }
  return {
    reference: p.reference,
    profile: p.id,
    proportions: proportionStatus(p),
    direction: dir,
    height,
    head,
    ratio,
    shoulderSpan,
    minOverlapPx: contacts(atlas, view, label, mira),
    layers: layers.length,
    joints: Object.keys(bones).length,
    replay: 'exact',
  };
}
export async function verify(types = registry(), out = join(directory, 'candidate'), rows = []) {
  validate(types);
  const index = read(join(out, 'index.json'));
  assert.deepEqual(
    index.map((t) => t.reference),
    types.map((t) => t.reference),
    'Rebuild standards',
  );
  const results = [];
  for (const [i, p] of types.entries()) {
    const root = join(out, p.reference);
    const rig = read(join(root, 'rig.json'));
    assert.deepEqual(rig.spec, p, 'Stale standard ' + p.reference);
    assert.deepEqual([rig.canvas, rig.axis, rig.ground], [[600, 1024], axis, ground]);
    assert.deepEqual(Object.keys(rig.views), directions);
    for (const dir of directions) {
      const result = await replay(root, p, dir, rig.views[dir]);
      const actual = rows.find((r) => r.body === p.id)?.views.find((v) => v.direction === dir);
      if (actual)
        result.runtimeMinusCandidate = {
          heads: actual.ratio - result.ratio,
          shoulderSpanOverHeight: actual.shoulderSpan / actual.height - result.shoulderSpan / result.height,
        };
      results.push(result);
    }
    assert.deepEqual(index[i], {
      id: p.id,
      reference: p.reference,
      head: p.head,
      height: p.height,
      ratio: p.height / p.head,
      views: directions.length,
      layers: Object.keys(p.reference === 'F0' ? miraBindings : bindings).length,
      proportions: proportionStatus(p),
      status: 'review',
    });
  }
  return results;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = await verify(registry(process.argv[3]), process.argv[2]);
  console.log(JSON.stringify(results, null, 2));
}
