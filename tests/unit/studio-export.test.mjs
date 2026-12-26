import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { buildPoseGuide } from '../../tools/art/pose-guide.mjs';
import { exportClip } from '../../tools/skeleton/studio/export.mjs';
import { zipFiles } from '../../tools/skeleton/studio/pack.mjs';
import { createProject } from '../../tools/skeleton/studio/project.mjs';

function layer(alpha) {
  const data = new Uint8Array(128 * 128 * 4);
  alpha.forEach((v, i) => { data[3 + i * 4] = v; });
  return {
    width: 128, height: 128, data,
    getContext: () => ({ getImageData: () => ({ data: new Uint8ClampedArray(data) }) }),
  };
}

function sample() {
  const joints = { head: { x: 61.6, y: 20 }, chest: { x: 64, y: 38 }, hips: { x: 66, y: 64 } };
  for (const side of ['near', 'far']) {
    const sign = side === 'near' ? 1 : -1;
    for (const [name, x, y] of [
      ['Shoulder', 11, 37], ['Elbow', 21, 51], ['Hand', 30, 43],
      ['Hip', 8, 67], ['Knee', 15, 82], ['Foot', 13, 103],
    ]) joints[side + name] = { x: 64 + sign * x, y };
  }
  return {
    canvas: layer([255, 255, 0, 10]), protectedHead: layer([1, 0, 0, 0]),
    editable: layer([255, 0, 255, 1]), joints,
    bones: [{ id: 'root', x: 64, y: 103, angle: 0 }],
  };
}

// Capture the ImageData sent to each sheet. PNG encoding belongs to the browser.
function capture(t) {
  const sheets = [];
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete globalThis.document;
  });
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      const tiles = [];
      const canvas = {
        tiles,
        getContext: () => ({
          canvas,
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (image, x, y) => tiles.push({ data: Buffer.from(image.data), x, y }),
        }),
        toDataURL: () => 'data:image/png;base64,' + btoa(String(sheets.indexOf(canvas))),
      };
      sheets.push(canvas);
      return canvas;
    },
  };
  return sheets;
}

test('studio master tracks each view, preserves the project and matches offline guide pixels', async t => {
  const sheets = capture(t);
  const project = createProject();
  project.clips[0].frames = 2;
  const input = sample();
  const calls = [];
  const { files } = await exportClip({
    async sample(_project, id, index, dir) {
      calls.push([id, index, dir]);
      input.bones[0].angle = index * 45;
      if (index) input.joints.tip = { x: 130, y: 12 };
      else delete input.joints.tip;
      return input;
    },
  }, project, 'strike1');
  assert.deepEqual(files.map(f => f.name), [
    'atlas.png', 'attachments.json', 'poses.png', 'editable.png', 'protected.png', 'project.json',
  ]);
  const json = index => JSON.parse(Buffer.from(files[index].base64, 'base64'));
  assert.deepEqual(json(5), project);
  const frames = json(1);
  assert.equal(frames.length, 6);
  assert.equal(new Set(frames.map(f => f.frameId)).size, 6);
  assert.equal(calls.length, 6);
  for (const sheet of sheets) assert.deepEqual([sheet.width, sheet.height, sheet.tiles.length], [256, 384, 6]);
  const rgba = layer => ({ w: 128, h: 128, data: layer.data });
  for (const [i, f] of frames.entries()) {
    const row = Math.floor(i / 2), dir = ['down', 'right', 'up'][row];
    assert.deepEqual(calls[i], ['strike1', i % 2, dir]);
    assert.deepEqual([f.action, f.index, f.dir], calls[i]);
    assert.deepEqual([f.x, f.y, f.width, f.height], [(i % 2) * 128, row * 128, 128, 128]);
    assert.equal(f.durationMs, 1000 / 12);
    assert.equal(f.runtimeReady, false);
    assert.equal(f.gameCellSize, 96);
    assert.deepEqual(f.foot, { x: 64, y: 103 });
    assert.deepEqual(f.nearHand, input.joints.nearHand);
    assert.deepEqual(f.farHand, input.joints.farHand);
    assert.deepEqual(f.cast, { x: dir === 'right' ? 98 : 94, y: 40 });
    assert.equal(f.bones[0].angle, (i % 2) * 45);
    assert.equal(f.warnings.some(w => w.includes('tip')), Boolean(i % 2));
    assert.ok(f.warnings.some(w => w.includes('裁剪')));
    const expected = sample();
    if (i % 2) expected.joints.tip = { x: 130, y: 12 };
    const guide = buildPoseGuide({
      frameId: f.frameId, joints: expected.joints, image: rgba(expected.canvas),
      protectedHead: rgba(expected.protectedHead), editable: rgba(expected.editable),
    });
    [expected.canvas, guide.pose, guide.mask, guide.protectedMask].forEach((layer, s) => {
      const tile = sheets[s].tiles[i];
      assert.deepEqual([tile.x, tile.y], [f.x, f.y]);
      assert.ok(tile.data.equals(layer.data), 'sheet ' + s + ' frame ' + i);
    });
  }
});

test('rejects an unknown clip, invalid layer and nonfinite joint', async t => {
  capture(t);
  const project = createProject();
  const value = sample();
  const renderer = { sample: () => value };
  await assert.rejects(exportClip(renderer, project, 'missing'), /Unknown clip/);
  value.canvas.width = 96;
  await assert.rejects(exportClip(renderer, project, 'idle'), /128×128/);
  value.canvas.width = 128;
  value.joints.head.x = NaN;
  await assert.rejects(exportClip(renderer, project, 'idle'), /head/);
});

test('ZIP directory points at stored payloads with matching names, lengths and CRCs', async () => {
  const entries = [['atlas.png', Buffer.from([0, 255, 65])], ['project.json', Buffer.from('"晨星剑士"')]];
  const zip = zipFiles(entries.map(([name, data]) => ({ name, base64: data.toString('base64') })));
  const bytes = Buffer.from(await zip.arrayBuffer());
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  assert.equal(bytes.readUInt16LE(end + 10), entries.length);
  let pos = bytes.readUInt32LE(end + 16);
  assert.equal(pos + bytes.readUInt32LE(end + 12), end);
  for (const [name, data] of entries) {
    assert.equal(bytes.readUInt32LE(pos), 0x02014b50);
    const local = bytes.readUInt32LE(pos + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    for (const base of [local + 4, pos + 6]) {
      assert.equal(bytes.readUInt16LE(base + 4), 0);
      assert.equal(bytes.readUInt32LE(base + 10), crc32(data));
      assert.equal(bytes.readUInt32LE(base + 14), data.length);
      assert.equal(bytes.readUInt32LE(base + 18), data.length);
      assert.equal(bytes.readUInt16LE(base + 22), name.length);
    }
    assert.equal(bytes.toString('utf8', pos + 46, pos + 46 + name.length), name);
    const start = local + 30 + name.length;
    assert.equal(bytes.toString('utf8', local + 30, start), name);
    assert.deepEqual(bytes.subarray(start, start + data.length), data);
    pos += 46 + name.length;
  }
  assert.equal(pos, end);
});
