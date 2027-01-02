import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

export function maskDelta(ref, actual, w, h) {
  assert(ref.length === w * h * 4 && actual.length === ref.length);
  let intersection = 0,
    union = 0,
    area = 0,
    x = w,
    y = h,
    r = 0,
    b = 0,
    clipped = false;
  for (let i = 0; i < w * h; i++) {
    const a = ref[i * 4 + 3] >= 128,
      alpha = actual[i * 4 + 3],
      u = i % w,
      v = Math.floor(i / w);
    if (alpha > 0 && (u === 0 || u === w - 1 || v === 0 || v === h - 1)) clipped = true;
    if (a || alpha >= 128) union++;
    if (alpha < 128) continue;
    if (a) intersection++;
    area++;
    x = Math.min(x, u);
    y = Math.min(y, v);
    r = Math.max(r, u + 1);
    b = Math.max(b, v + 1);
  }
  assert(area, 'Empty candidate mask');
  return { bounds: [x, y, r - x, b - y], area, edgeContact: clipped, iou: intersection / union };
}

export function briefs(spec, root) {
  return spec.layers.map(({ id, slot, file, bounds, transform }, index) => ({
    reference: spec.id,
    id,
    slot,
    canvas: spec.canvas,
    bounds,
    transform,
    order: index,
    source: join(root, file),
    composite: join(root, 'assembled.png'),
    context: spec.layers
      .filter(
        (l) =>
          l.id !== id &&
          (['hair', 'face', 'hat'].includes(slot)
            ? ['hair', 'face', 'hat'].includes(l.slot) || l.id === 'neck'
            : ['coat', 'base', 'skirt'].includes(slot)
              ? ['coat', 'base', 'skirt'].includes(l.slot)
              : ['skirt', 'shoes'].includes(l.slot)),
      )
      .map((l) => join(root, l.file)),
    prompt:
      '成年女性米拉正面待机，同版型试作。仅输出 ' +
      id +
      ' 独立透明层。画布 ' +
      spec.canvas.join(' × ') +
      '，目标可见框 [左,上,宽,高] 为 [' +
      bounds.join(', ') +
      ']。保持接口、留白和像素密度，禁止裁切整人原画或整体居中。',
  }));
}

export async function replaceLayer(root, spec, arg, out) {
  const split = arg.indexOf('='),
    id = arg.slice(0, split),
    path = arg.slice(split + 1);
  const entry = spec.layers.find((l) => l.id === id);
  assert(entry, 'Unknown layer ' + id);
  const [w, h] = spec.canvas;
  const ctx = () => createCanvas(w, h).getContext('2d');
  const read = async (file) => {
    const im = await loadImage(readFileSync(file));
    assert.deepEqual([im.width, im.height], [w, h], 'Wrong canvas');
    return im;
  };
  const pixels = (im) => {
    const g = ctx();
    g.drawImage(im, 0, 0);
    return g.getImageData(0, 0, w, h).data;
  };
  const input = await read(path),
    ref = await read(join(root, entry.file));
  const measured = maskDelta(pixels(ref), pixels(input), w, h);
  const delta = measured.bounds.map((v, i) => v - entry.bounds[i]);
  const board = ctx();
  for (const l of spec.layers) board.drawImage(l.id === id ? input : await read(join(root, l.file)), 0, 0);
  const target = pixels(await read(join(root, 'assembled.png'))),
    result = pixels(board.canvas);
  const diff = ctx(),
    heat = diff.createImageData(w, h);
  let changed = 0;
  for (let k = 0; k < result.length; k += 4) {
    if (
      result[k] === target[k] &&
      result[k + 1] === target[k + 1] &&
      result[k + 2] === target[k + 2] &&
      result[k + 3] === target[k + 3]
    )
      continue;
    changed++;
    heat.data.set([255, 111, 68, 255], k);
  }
  diff.putImageData(heat, 0, 0);
  for (const [file, g] of [
    ['replacement', board],
    ['difference', diff],
  ])
    writeFileSync(join(out, file + '.png'), g.canvas.toBuffer('image/png'));
  return {
    id,
    path,
    referenceBounds: entry.bounds,
    ...measured,
    delta,
    changed,
    action: measured.edgeContact
      ? '检查画布边缘是否裁断'
      : delta[2] || delta[3]
        ? '检查同版型可见尺寸和设计变化区'
        : delta[0] || delta[1]
          ? '检查导出原点及挂载偏移'
          : changed
            ? '复查局部变化和接口'
            : '整人像素一致，仍需检查被遮区域',
  };
}
