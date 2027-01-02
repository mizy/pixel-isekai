import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { cross } from '../../../../art-source/characters/references/profiles/standards/hero/cross.mjs';
import { bindPart } from '../../../../art-source/characters/references/profiles/standards/adapt.mjs';
import {
  directory,
  registry,
} from '../../../../art-source/characters/references/profiles/standards/registry.mjs';
import {
  meter,
  padding,
} from '../../../../art-source/characters/references/profiles/standards/hero/metrics.mjs';
import { replay } from '../../../../art-source/characters/references/profiles/standards/hero/replay.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
const rig = (ref) => JSON.parse(readFileSync(join(directory, 'candidate', ref, 'rig.json')));
test('both wardrobes on every registered reference, with host-native hair and hat probes', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'cross-'));
  t.after(() => rmSync(tmp, { force: true, recursive: true }));
  const { stats, rows, failures } = await cross(tmp);
  assert.deepEqual(failures, []);
  assert.equal(stats.adapted.total, registry().length * 10);
  assert.equal(stats.headwear.total, registry().length * 5);
  assert(rows.some((r) => r.mode === 'direct' && r.host === 'C0' && r.issues.includes('face.size')));
  const front = rows.filter((r) => r.mode === 'adapted' && r.host === 'M0' && r.dir === 'down');
  assert.deepEqual(front[0].head, front[1].head);
  assert.equal(front[0].head.height, (383 + 325) / 2);
  assert.equal(front[0].head.width, Math.round((436 + 367) / 2));
  assert(Math.abs(front[0].head.eyeGap - (111 + 94) / 2) < 1);
});
test('host fitting preserves bone ownership and resolves side reversal, direction corrections and invalid scales', () => {
  const src = rig('M0'),
    host = rig('F0'),
    original = structuredClone(host.views);
  const sleeve = { pivot: 'nearShoulder', slot: 'coat', angle: 0, localPivot: [40, 20] };
  const fit = () => bindPart('sleeve', sleeve, src, host, 'down');
  assert.equal(fit().pivot, 'farShoulder');
  const x = fit().scaleX;
  host.spec.fittings = { sleeve: { scaleX: 1.1, views: { down: { offsetX: 4 } } } };
  assert.equal(fit().scaleX, x * 1.1);
  assert.equal(fit().offsetX, 4);
  assert.equal(bindPart('sleeve', sleeve, src, host, 'se').offsetX, 0);
  host.spec.fittings.sleeve.scaleX = -1;
  assert.throws(fit, /Invalid fit/);
  assert.deepEqual(host.views, original);
});
test('real layers reject reduced hair volume, covered eyes, drifting waist and lifted shoes', async () => {
  const host = rig('M0');
  const faults = ['volume', 'eye', 'waist', 'shoe'];
  const samples = faults.map(() => ({ g: createCanvas(600, 1024 + padding).getContext('2d'), m: meter() }));
  let issues;
  await replay(
    join(directory, 'hero/kit'),
    (dir, look) => {
      if (dir === 'down' && look === 'modern')
        issues = samples.map(({ m, g }) => m.read(host, dir, look, g).issues);
    },
    (dir, look, id, paint) => {
      if (dir !== 'down' || look !== 'modern') return;
      samples.forEach(({ g, m }, index) => {
        const draw = (ctx) => {
          ctx.save();
          if (index === 0 && id === 'hair') {
            ctx.translate(303, 380);
            ctx.scale(0.75, 0.75);
            ctx.translate(-303, -380);
          }
          if (index === 1 && id === 'hair') ctx.translate(0, 65);
          if (index === 2 && id === 'modern-pants') ctx.translate(0, 65);
          if (index === 3 && id === 'modern-nearShoe') ctx.translate(0, -16);
          paint(ctx);
          ctx.restore();
        };
        g.setTransform(1, 0, 0, 1, 0, padding);
        draw(g);
        m.observe(id, draw);
      });
    },
  );
  for (const [i, key] of ['hair.volume', 'hair.eye', 'waist', 'near.shoe'].entries())
    assert(issues[i].includes(key), key);
});

test('right coat needs a filled lining and rear gloves must meet their own cuffs', async () => {
  const host = rig('M0');
  const g = createCanvas(600, 1024 + padding).getContext('2d'),
    m = meter();
  const checked = [];
  await replay(
    join(directory, 'hero/kit'),
    (dir, look) => {
      if (look !== 'guild' || !['right', 'up'].includes(dir)) return;
      const issues = m.read(host, dir, look, g).issues;
      assert(issues.includes(dir === 'right' ? 'coat.lining' : 'near.wrist'));
      checked.push(dir);
      g.clearRect(0, -padding, 600, 1024 + padding);
    },
    (dir, look, id, paint) => {
      if (look !== 'guild' || !['right', 'up'].includes(dir)) return;
      const draw = (ctx) => {
        ctx.save();
        if (id === 'guild-lining') ctx.translate(-180, 0);
        if (dir === 'up' && id === 'guild-nearGlove') ctx.translate(80, 0);
        paint(ctx);
        ctx.restore();
      };
      g.setTransform(1, 0, 0, 1, 0, padding);
      draw(g);
      m.observe(id, draw);
    },
  );
  assert.deepEqual(checked, ['right', 'up']);
});

test('rear arm assets have distinct elbow detail and narrower side-on hands', async () => {
  const folder = join(directory, 'hero/kit');
  const span = async (dir, id) => {
    const im = await loadImage(join(folder, dir, id + '.png'));
    const g = createCanvas(im.width, im.height).getContext('2d');
    g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, im.width, im.height).data;
    let max = 0;
    for (let y = 0; y < im.height; y++) {
      let width = 0;
      for (let x = 0; x < im.width; x++) if (data[4 * (y * im.width + x) + 3] >= 128) width++;
      max = Math.max(max, width);
    }
    return max;
  };
  for (const side of ['near', 'far']) {
    for (const id of [side + 'Hand', 'guild-' + side + 'Glove']) {
      assert((await span('up', id)) < 0.85 * (await span('down', id)), id);
    }
    for (const id of [side + 'Forearm', 'modern-' + side + 'Sleeve', 'guild-' + side + 'Sleeve']) {
      const read = (dir) => readFileSync(join(folder, dir, id + '.png'));
      assert(!read('up').equals(read('down')), id);
    }
  }
});
