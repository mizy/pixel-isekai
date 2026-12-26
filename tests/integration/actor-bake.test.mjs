import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { bakeAtlas, bakeFrame, writeAtlas } from '../../scripts/ai-art/actor-bake.mjs';
import { makeBuf } from '../../scripts/pixel-buffer.mjs';

function input(dir) {
  const image = makeBuf(96, 96);
  image.data.fill(129);
  const frameId = 'uniform/' + dir + '/walk/0';
  const protectedHead = { x: 10, y: 4, width: 76, height: 40 };
  const region = { x: 40, y: 80, width: 3, height: 2 };
  return {
    image,
    definition: { frameId, protectedHead, masks: { legs: region, nearArm: protectedHead } },
    pose: { dir, time: 0.13, phase: 0.26, moving: true, stride: 0.5 },
    patches: [
      { frameId, part: 'legs', region, sourceId: 'boots' },
      { frameId, part: 'nearArm', region: protectedHead, sourceId: 'hat' },
      { frameId: 'other', part: 'legs', region, sourceId: 'wrong' },
    ],
  };
}

test('baking copies transparent pixels exactly while preserving protected and unmarked pixels', () => {
  const raw = input('down');
  const sources = new Map([
    ['boots', makeBuf(3, 2)],
    ['hat', makeBuf(76, 40)],
    ['wrong', makeBuf(3, 2)],
  ]);
  const { output, frame } = bakeFrame(raw, sources);
  assert.deepEqual(frame.applied, ['boots']);
  assert.deepEqual(frame.rejected, ['hat', 'wrong']);
  const expected = raw.image.data.slice();
  for (const y of [80, 81]) expected.fill(0, (96 * y + 40) * 4, (96 * y + 43) * 4);
  assert.deepEqual(output.data, expected);
  assert.ok(raw.image.data.every((x) => x === 129));
  assert.throws(() => bakeFrame(raw, new Map([['boots', makeBuf(4, 2)]])), /RGBA/);
});

test('three-view mask and attachment export never overwrites an existing bake', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'actor-bake-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'out');
  const frames = ['down', 'right', 'up'].map(input);
  const atlas = bakeAtlas(frames);
  assert.equal(atlas.editable.data.filter((x) => x).length, 3 * 6 * 4);
  assert.equal(
    atlas.masks.data.some((x) => x),
    false,
  );
  writeAtlas(dir, atlas);
  const data = JSON.parse(readFileSync(join(dir, 'attachments.json'), 'utf8'));
  assert.deepEqual(
    data.map((x) => x.view),
    ['front', 'side', 'back'],
  );
  assert.deepEqual(
    data.map((x) => x.x),
    [0, 96, 192],
  );
  assert.equal(readFileSync(join(dir, 'preview.png')).readUInt32BE(16), 1152);
  assert.throws(() => writeAtlas(dir, atlas), /EEXIST/);
  assert.throws(() => bakeAtlas([frames[0], frames[0]]), /duplicate/);
  frames[0].anchors = { nearHand: { x: -1, y: 0 } };
  assert.throws(() => bakeAtlas(frames), /attachment/);
});

test('a second atlas row keeps its patch and both masks aligned with frame-local anchors', () => {
  const frames = Array.from({ length: 5 }, (_, i) => {
    const raw = input('right');
    raw.definition.frameId = 'uniform/right/walk/' + i;
    raw.patches = i === 4 ? [{ ...raw.patches[0], frameId: raw.definition.frameId }] : [];
    return raw;
  });
  frames[4].anchors = { farHand: { x: 95, y: 0 } };
  const { sheet, masks, editable, manifest } = bakeAtlas(frames, new Map([['boots', makeBuf(3, 2)]]));
  assert.deepEqual([sheet.w, sheet.h], [384, 192]);
  assert.deepEqual([manifest[4].x, manifest[4].y], [0, 96]);
  assert.deepEqual(manifest[4].farHand, { x: 95, y: 0 });
  const alpha = (buf, x, y) => buf.data[(y * buf.w + x) * 4 + 3];
  for (const [x, y, expected] of [
    [40, 80, [129, 0, 255]],
    [40, 176, [0, 255, 255]],
    [43, 176, [129, 0, 0]],
    [136, 176, [0, 0, 0]],
  ]) {
    assert.deepEqual([sheet, masks, editable].map((buf) => alpha(buf, x, y)), expected);
  }
});
