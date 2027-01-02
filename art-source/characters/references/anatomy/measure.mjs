// Front-view measurements. Points are supplied by the annotator, never inferred from clothing.
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const file = (name) => fileURLToPath(new URL(name, import.meta.url));
const read = (path) => JSON.parse(readFileSync(path));
const W = 600,
  H = 1024;
export async function raster(path) {
  const img = await loadImage(readFileSync(path));
  assert.equal(img.width, W, 'Expected 600 × 1024');
  assert.equal(img.height, H, 'Expected 600 × 1024');
  const g = createCanvas(W, H).getContext('2d');
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, W, H).data;
}
function span(a, y0 = 0, y1 = H) {
  let left = W,
    top = H,
    right = 0,
    bottom = 0;
  for (let y = y0; y < y1; y++)
    for (let x = 0; x < W; x++) {
      if (a[(y * W + x) * 4 + 3] < 128) continue;
      left = Math.min(x, left);
      right = Math.max(x + 1, right);
      top = Math.min(y, top);
      bottom = Math.max(bottom, y + 1);
    }
  assert(right > left, 'Empty mask or missing section at y=' + y0);
  return { left, top, width: right - left, height: bottom - top };
}
const round = (n) => Math.round(n * 10000) / 10000;
export function measure(kind, layers, points) {
  const face = kind === 'face';
  assert(face || kind === 'body');
  const items = Object.fromEntries(Object.entries(layers).map(([id, a]) => [id, span(a)]));
  const required = read(file(face ? 'face-points.json' : 'pivots.json'));
  for (const key of Object.keys(required)) {
    const p = points[key];
    assert(
      Array.isArray(p) &&
        p.length === 2 &&
        p.every(Number.isFinite) &&
        p[0] >= 0 &&
        p[0] < W &&
        p[1] >= 0 &&
        p[1] < H,
      'Invalid point ' + key,
    );
  }
  const dist = (a, b) => round(Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]));
  const width = (id, y) => span(layers[id], y, y + 1).width;
  if (face) {
    const { width: w, height: h, top, left } = items.head;
    const mid = (points.eyeL[0] + points.eyeR[0]) / 2;
    const eyeY = (points.eyeL[1] + points.eyeR[1]) / 2;
    return {
      items,
      metrics: {
        eyeSpan: dist('eyeL', 'eyeR'),
        eyeSpanOverWidth: round(dist('eyeL', 'eyeR') / w),
        eyeLine: round((eyeY - top) / h),
        eyeTiltPx: points.eyeR[1] - points.eyeL[1],
        eyeMidOffset: mid - (left + w / 2),
        eyeWidthL: dist('outerL', 'innerL'),
        eyeWidthR: dist('innerR', 'outerR'),
        browEyeL: dist('browL', 'eyeL'),
        browEyeR: dist('browR', 'eyeR'),
        eyeToMouth: points.mouth[1] - eyeY,
        mouthToChin: top + h - points.mouth[1],
        mouthOffset: points.mouth[0] - mid,
        earSpan: dist('earL', 'earR'),
        skullWidth: width('head', top + Math.floor(h * 0.42)),
        jawWidth: width('head', top + Math.floor(h * 0.9)),
      },
    };
  }
  const sole = (id) => items[id].top + items[id].height;
  const foot = Math.max(sole('far'), sole('near'));
  const hip = Math.max(width('pelvis', 610), width('pelvis', 620));
  const waist = Math.min(...Array.from({ length: 35 }, (_, i) => width('body', 515 + i)));
  return {
    items,
    metrics: {
      sole: foot,
      soleDelta: sole('near') - sole('far'),
      heightWithFixedHead: foot - 161,
      ratioWithFixedHead: round((foot - 161) / 234),
      shoulderSpan: dist('farArm', 'nearArm'),
      hipSpan: dist('far', 'near'),
      upperArmL: dist('farArm', 'farHand'),
      upperArmR: dist('nearArm', 'nearHand'),
      neckWidth: width('body', 400),
      waistWidth: waist,
      hipWidthSample: hip,
      waistHip: round(waist / hip),
      fingertipDelta: sole('nearHand') - sole('farHand'),
      elbowHeightDelta: round(points.nearHand[1] - points.farHand[1]),
    },
  };
}
export async function load(kind, dir) {
  const face = kind === 'face';
  const points = read(
    dir
      ? resolve(dir, face ? 'face-points.json' : 'pivots.json')
      : file(face ? 'face-points.json' : 'pivots.json'),
  );
  const layers = {};
  for (const id of face ? ['head'] : Object.keys(read(file('pivots.json')))) {
    layers[id] = await raster(
      dir ? resolve(dir, id + '.png') : file(face ? '../mira/v1/head.png' : id + '.png'),
    );
  }
  return { layers, points };
}
export function difference(a, b) {
  if (typeof a === 'number') return round(b - a);
  return Object.fromEntries(Object.keys(a).map((k) => [k, difference(a[k], b[k])]));
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [, , kind, dir] = process.argv;
  assert(['face', 'body'].includes(kind), 'measure.mjs face|body [candidate-dir]');
  const run = async (path) => {
    const { layers, points } = await load(kind, path);
    return { ...measure(kind, layers, points), points };
  };
  const reference = await run();
  const result = { kind, reference };
  if (dir) {
    result.candidate = await run(dir);
    result.delta = difference(reference, result.candidate);
  }
  console.log(JSON.stringify(result, null, 2));
}
