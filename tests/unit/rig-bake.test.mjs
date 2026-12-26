import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakeRig } from '../../scripts/ai-art/actor-bake.mjs';
import { exampleRig, writeExample } from '../../tools/art/rig-example.mjs';
import { readRigPng } from '../../tools/assets/rig-png.mjs';

const bake = ({ rig, clip, images }) => bakeRig(rig, clip, images);
function pixel(image, x, y) {
  const start = (image.w * y + x) * 4;
  return Array.from(image.data.subarray(start, start + 4));
}

test('eight distinct steps share phase across views and move annotated grips with their own layers', () => {
  const source = exampleRig();
  const { sheet, manifest } = bake(source);
  assert.deepEqual([sheet.w, sheet.h, manifest.length], [768, 288, 24]);
  for (const [i, frame] of manifest.entries()) {
    const row = Math.floor(i / 8);
    assert.equal(frame.frameId, 'scout/' + ['down', 'right', 'up'][row] + '/walk/' + i % 8);
    assert.equal(frame.view, ['front', 'side', 'back'][row]);
    assert.deepEqual([frame.x, frame.y, frame.width, frame.height], [i % 8 * 96, row * 96, 96, 96]);
    assert.equal(frame.pose.stride, (i + 2) % 8 / 8);
    assert.deepEqual(frame.foot, { x: 48, y: 94 });
    for (const point of [frame.nearHand, frame.farHand, frame.cast])
      assert.ok([point.x, point.y].every(v => Number.isInteger(v) && v >= 0 && v < 96));
    for (const hand of ['nearHand', 'farHand']) {
      const mark = source.rig.views[frame.dir].anchors[hand];
      const layer = frame.placements.find(p => p.id === mark.layer);
      assert.deepEqual(frame[hand], { x: layer.x + mark.x, y: layer.y + mark.y });
    }
  }
  assert.deepEqual(manifest[8].nearHand, { x: 41, y: 80 });
  assert.deepEqual(manifest[12].nearHand, { x: 57, y: 80 });
  assert.deepEqual(manifest[8].cast, { x: 62, y: 66 });
  assert.deepEqual(pixel(sheet, 48, 60), pixel(source.images.get('coat'), 12, 18));
  assert.deepEqual(pixel(sheet, 48, 192 + 60), pixel(source.images.get('cape'), 14, 10));
});

test('source head follows the body unchanged and candidates can only replace approved pixels', () => {
  const source = exampleRig();
  const edit = source.rig.views.right.edits.walk[0];
  const patch = edit.patches[0];
  edit.masks.nearArm = { ...patch.region, y: 20 };
  edit.patches.push(
    { ...patch, part: 'nearArm', region: edit.masks.nearArm },
    { ...patch, frameId: 'scout/right/walk/1' },
    { ...patch, region: { ...patch.region, x: 36 } },
    { ...patch, sourceId: 'missing' },
  );
  const { sheet, editable, masks, manifest } = bake(source);
  assert.deepEqual(manifest[8].applied, ['trim']);
  assert.deepEqual(manifest[8].rejected, ['trim', 'trim', 'trim', 'missing']);
  assert.notEqual(manifest[8].protectedHead.y, manifest[10].protectedHead.y);
  for (const frame of manifest) {
    const face = frame.placements.find(p => p.id === 'face');
    const cap = frame.placements.find(p => p.id === 'cap');
    for (const [layer, part, start] of [[face, frame.dir, 20], [cap, 'cap', 0]]) {
      const original = source.images.get(part);
      for (let y = start; y < original.h; y++) for (let x = 0; x < original.w; x++) {
        const rgba = pixel(original, x, y);
        if (rgba[3]) assert.deepEqual(pixel(sheet, frame.x + layer.x + x, frame.y + layer.y + y), rgba);
      }
    }
  }
  edit.patches = [];
  const original = bake(source).sheet;
  assert.equal(pixel(original, 41, 96 + 89)[3], 255);
  assert.equal(pixel(sheet, 41, 96 + 89)[3], 0);
  for (const mask of [editable, masks]) {
    assert.equal(mask.data.filter(v => v).length, 5 * 2 * 4);
    assert.equal(pixel(mask, 37, 96 + 89)[3], 255);
  }
  for (let i = 0; i < sheet.data.length; i++)
    if (!masks.data[i]) assert.equal(sheet.data[i], original.data[i]);
});

test('per-frame order is independent of binding, and invalid inputs fail before packing', () => {
  const source = exampleRig();
  const view = source.rig.views.down;
  const order = view.layers.map(layer => layer.id);
  [order[3], order[4]] = [order[4], order[3]];
  view.edits = { walk: [{ order }] };
  const { sheet } = bake(source);
  assert.deepEqual(pixel(sheet, 48, 60), pixel(source.images.get('cape'), 14, 10));
  assert.deepEqual(pixel(sheet, 144, 60), pixel(source.images.get('coat'), 12, 19));
  for (const [change, error] of [
    [v => delete v.anchors.nearHand, /nearHand/],
    [v => v.anchors.farHand.x = 1.5, /farHand/],
    [v => v.layers[0].source = 'absent', /Missing/],
    [v => v.layers[0].bone = 'unknown', /binding/],
    [v => v.layers[2].bone = 'unknown', /bone/],
    [v => v.layers[2].pivot.y = 0, /outside/],
    [v => v.layers.splice(-2), /head/],
    [v => v.edits = { walk: [{ order: ['near'] }] }, /order/],
    [(_, s) => delete s.rig.views.up, /view/],
    [(_, s) => s.clip.frames.pop(), /count/],
    [(_, s) => s.clip.frames[1].pose = { stride: 0.25 }, /stride/],
    [(_, s) => s.clip.frames[1].durationMs = 0, /duration/],
  ]) {
    const fixture = exampleRig();
    change(fixture.rig.views.down, fixture);
    assert.throws(() => bake(fixture), error);
  }
});

test('CLI decodes separate local parts and clip, writes both scales and refuses an existing directory', t => {
  const root = mkdtempSync(join(tmpdir(), 'rig-bake-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'in'), out = join(root, 'out');
  writeExample(dir);
  const command = fileURLToPath(new URL('../../scripts/ai-art/bake-rig.mjs', import.meta.url));
  const args = [command, join(dir, 'rig.json'), join(dir, 'walk.json'), out];
  const run = () => execFileSync(process.execPath, args, { encoding: 'utf8', stdio: 'pipe' });
  assert.deepEqual(JSON.parse(run()), { output: out, frames: 24, rejected: 0 });
  const original = readRigPng(join(out, 'atlas.png'), 768);
  const preview = readRigPng(join(out, 'preview.png'), 2304);
  assert.deepEqual([preview.w, preview.h], [2304, 864]);
  assert.deepEqual(original.data, bake(exampleRig()).sheet.data);
  for (const [x, y] of [[37, 185], [41, 185], [722, 220]])
    for (let i = 0; i < 9; i++)
      assert.deepEqual(pixel(preview, x * 3 + i % 3, y * 3 + Math.floor(i / 3)), pixel(original, x, y));
  const manifest = join(out, 'attachments.json');
  assert.deepEqual(JSON.parse(readFileSync(manifest)), bake(exampleRig()).manifest);
  writeFileSync(manifest, 'manual');
  assert.throws(run, /EEXIST/);
  assert.equal(readFileSync(manifest, 'utf8'), 'manual');
  const png = join(dir, 'coat.png');
  const bytes = readFileSync(png);
  bytes[45] ^= 1;
  writeFileSync(png, bytes);
  assert.throws(() => readRigPng(png), /PNG/);
});

test('a sleeve crossing the head only exposes the unprotected portion to a candidate', () => {
  const source = exampleRig();
  const edit = source.rig.views.right.edits.walk[0];
  const arm = { ...edit.patches[0], part: 'nearArm' };
  edit.masks = { nearArm: { x: 25, y: 45, width: 10, height: 5 } };
  edit.patches = [46, 47].map(y => ({ ...arm, region: { x: 29, y, width: 5, height: 2 } }));
  const { manifest, editable, masks } = bake(source);
  assert.deepEqual(manifest[8].applied, ['trim']);
  assert.deepEqual(manifest[8].rejected, ['trim']);
  assert.equal(editable.data.filter(v => v).length, (50 - 8 * 2) * 4);
  assert.equal(pixel(editable, 29, 96 + 46)[3], 0);
  assert.equal(pixel(editable, 26, 96 + 46)[3], 255);
  assert.equal(pixel(masks, 29, 96 + 47)[3], 255);
});

test('a non-looping spell reuses bindings with explicit pose samples and timing', () => {
  const source = exampleRig();
  source.clip = { action: 'cast', loop: false, frames: [
    { durationMs: 150, pose: { cast: 0.3 } },
    { durationMs: 60, pose: { cast: 0.8 } },
  ] };
  const { manifest, sheet } = bake(source);
  assert.deepEqual([sheet.w, sheet.h], [192, 288]);
  assert.equal(manifest[3].frameId, 'scout/right/cast/1');
  assert.equal(manifest[3].pose.time, 0.15);
  assert.equal(manifest[3].loop, false);
  assert.equal(manifest[3].durationMs, 60);
  assert.deepEqual(manifest[3].applied, []);
  source.clip.frames[0].pose = {};
  assert.throws(() => bake(source), /does not match/);
});
