// Read-only verification of the reviewed front-facing reference. Never regenerate it here.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
const read = (file) => readFileSync(new URL('./v1/' + file, import.meta.url));
const spec = JSON.parse(read('manifest.json'));
const [w, h] = spec.canvas;
const canvas = () => createCanvas(w, h).getContext('2d');
const pixels = (g) => g.getImageData(0, 0, w, h).data;
const hash = (g) => createHash('sha256').update(pixels(g)).digest('hex');
async function decode(file) {
  const img = await loadImage(read(file));
  assert.deepEqual([img.width, img.height], [w, h], file);
  const g = canvas();
  g.drawImage(img, 0, 0);
  return g;
}
function measure(g) {
  let left = w,
    top = h,
    right = 0,
    bottom = 0,
    area = 0;
  const a = pixels(g);
  for (let k = 3; k < a.length; k += 4)
    if (a[k] >= spec.threshold) {
      const x = (k >> 2) % w,
        y = Math.floor(k / (4 * w));
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
      area++;
    }
  assert(area > 0, 'Empty layer');
  return { bounds: [left, top, right - left, bottom - top], area };
}
const result = canvas(),
  noHat = canvas(),
  ids = new Set();
for (const layer of spec.layers) {
  const g = await decode(layer.file);
  assert(!ids.has(layer.id));
  ids.add(layer.id);
  assert.equal(hash(g), layer.rgbaSha256, layer.file);
  assert.deepEqual(measure(g), { bounds: layer.bounds, area: layer.area }, layer.file);
  result.drawImage(g.canvas, 0, 0);
  if (layer.id !== 'hat') noHat.drawImage(g.canvas, 0, 0);
  if (layer.id === 'head') {
    const [, y, , height] = layer.bounds;
    assert.equal(y, spec.crown);
    assert.equal(y + height, spec.chin);
    assert.equal(height, spec.headHeight);
    const shifted = canvas();
    shifted.drawImage(g.canvas, 0, 8);
    assert.equal(measure(shifted).bounds[1] - y, 8);
    assert.notEqual(hash(shifted), layer.rgbaSha256);
  }
}
assert.equal(ids.size, 15);
assert.equal(hash(await decode('assembled.png')), spec.assembledSha256);
assert.equal(hash(result), spec.assembledSha256);
assert.notEqual(hash(noHat), spec.assembledSha256);
const [, y, , height] = measure(result).bounds;
assert.equal(y + height, spec.sole);
assert.equal((spec.sole - spec.crown) / spec.headHeight, spec.ratio);
console.log(spec.id, ids.size, 'layers, exact RGBA match,', spec.ratio, 'heads');
