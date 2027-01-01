import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { readResidentSources } from '../../scripts/ai-art/bake-residents.mjs';
import {createHash} from 'node:crypto';
import { bakeResident } from '../../tools/skeleton/resident-walk.mjs';
import { load } from './load.mjs';

const { CAST_CELL, loadActorClips } = await load('assets');
const sources = readResidentSources();
const signatures=JSON.parse(readFileSync('tests/integration/resident-source-hashes.json'));
const asset = { naturalWidth: 768, naturalHeight: 288 };
const read = async () => asset;
const pixel = (image, x, y) => {
  const i = (y * image.w + x) * 4;
  return image.data.subarray(i, i + 4);
};

for (const [portrait, cell, actorId] of [
  [8, 2, 'mira'],
  [2, 3, 'roland'],
  [1, 4, 'geln'],
  [4, 5, 'luna'],
  [5, 6, 'rosa'],
  [6, 7, 'aila'],
  [9, 8, 'balo'],
  [10, 9, 'lily'],
  [17, 10, 'vera'],
  [18, 11, 'ranger'],
  [19, 12, 'tom'],
  [20, 13, 'pip'],
  [21, 14, 'nico'],
  [22, 15, 'bain'],
]) {
  const {sheet,manifest}=bakeResident(cell,sources);
  const src={cell,actorId,image:'fixture/'+cell+'.png',manifest};
  test('resident ' + cell + ' reproduces editor pixels and loads through assets', async () => {
    assert.equal(CAST_CELL[portrait], cell);
    assert.deepEqual([sheet.w, sheet.h, manifest.length], [768, 288, 24]);
    assert.equal(createHash('sha256').update(sheet.data).update(JSON.stringify(manifest)).digest('hex'),signatures[cell]);
    const baked = bakeResident(cell, sources);
    assert.deepEqual(baked.manifest, manifest);
    assert.deepEqual(baked.sheet.data, sheet.data);
    const clips = await loadActorClips([src], read);
    assert.ok(clips.find(cell, 'walk'));
    assert.equal(clips.find(cell, 'attack'), undefined);
    await assert.rejects(loadActorClips([{ ...src, actorId: 'resident-99' }], read));
    const invalid = structuredClone(manifest);
    invalid[23].nearHand.x = 96;
    await assert.rejects(loadActorClips([{ ...src, manifest: invalid }], read));
  });

  test('resident ' + cell + ' preserves head samples and articulates each view', () => {
    for (const [row, dir] of ['down', 'right', 'up'].entries()) {
      const steps = manifest.slice(row * 8, row * 8 + 8);
      const bodies = new Set();
      for (const [i, frame] of steps.entries()) {
        const { x, y, protectedHead: head } = frame;
        assert.deepEqual([frame.dir, frame.index, x, y], [dir, i, i * 96, row * 96]);
        assert.deepEqual(frame.foot, { x: 48, y: 94 });
        const source = row === 2 ? sources.back : sources.front;
        const dx = head.x - 20, dy = head.y - 15;
        const body = [];
        for (let v = 15; v < 94; v++) {
          for (let u = 20; u < 76; u++) {
            const rgba = pixel(sheet, x + u + dx, y + v + dy);
            if (v >= 54) body.push(...rgba);
            else if (row === 1) {
              const first = steps[0].protectedHead;
              assert.deepEqual(rgba, pixel(sheet, u + first.x - 20, y + v + first.y - 15));
            } else {
              const original = pixel(source, (cell % 4) * 96 + u, Math.floor(cell / 4) * 96 + v);
              if (original[3]) assert.ok(original.equals(rgba), dir + ' head shifted at ' + u + ',' + v);
            }
          }
        }
        bodies.add(Buffer.from(body).toString('base64'));
        assert.ok(pixel(sheet, x + frame.nearHand.x, y + frame.nearHand.y)[3] > 100);
      }
      assert.equal(bodies.size, 8);
      assert.notDeepEqual(steps[0].nearHand, steps[4].nearHand);
      if (row === 1) {
        assert.ok(steps[0].nearHand.x < steps[0].farHand.x);
        assert.ok(steps[4].nearHand.x > steps[4].farHand.x);
      }
    }
  });
}

test('reject unbound cells and malformed cast sheets before rendering', () => {
  assert.throws(() => bakeResident(16, sources), /Unknown resident/);
  assert.throws(() => bakeResident(2, { ...sources, back: { w: 96 } }), /Invalid RGBA/);
});

test('side pose moves the leading boot opposite the sleeve and lets the hem lag', () => {
  for (const cell of [2, 6]) {
    const front = { ...sources.front, data: Buffer.from(sources.front.data) };
    const top = Math.floor(cell / 4) * 96;
    const hemY = cell === 2 ? 76 : 86;
    // Tag two real source pixels so the assertion follows rendered parts,
    // independently of the joint coordinates published in the manifest.
    pixel(front, 192 + 54, top + 92).set([1, 255, 2, 255]);
    pixel(front, 192 + 49, top + hemY).set([2, 255, 1, 255]);
    const { sheet, manifest } = bakeResident(cell, { ...sources, front });
    function locate(step, tag) {
      for (let y = 70; y < 95; y++) {
        for (let x = 20; x < 76; x++) {
          const p = pixel(sheet, 96 * step + x, 96 + y);
          if (p[0] === tag && p[1] === 255 && p[2] === 3 - tag) return x;
        }
      }
      assert.fail('Missing part ' + tag + ' at step ' + step);
    }
    assert.ok(locate(0, 1) > locate(4, 1));
    assert.ok(manifest[8].nearHand.x < manifest[12].nearHand.x);
    assert.ok(locate(2, 2) > locate(6, 2));
  }
});
