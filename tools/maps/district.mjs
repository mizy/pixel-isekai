import { commute } from './commute.mjs';
import { compileDistrict, createSpaceStream } from './runtime.mjs';
import { published, read, root } from '../scenes/store.mjs';
import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync, renameSync, existsSync, rmSync } from 'node:fs';
import { layout } from './layout.mjs';
import assert from 'node:assert/strict';

// Rebuild the approved geometry against its exact asset batch before staging files.
export async function stageDistrict(id, ground) {
  const record = published('layouts', id);
  const { assets } = published('assets', record.batch);
  const plans = layout(record.request, assets);
  assert.deepEqual(JSON.parse(JSON.stringify(plans)), record.spaces);
  const sources = compileDistrict(plans);
  const base = root + '/spaces';
  mkdirSync(base, { recursive: true });
  const dir = mkdtempSync(base + '/.stage-');
  const used = new Set();
  const manifest = { schema: 1, id, batch: record.batch, start: 'street', spaces: [], labels: {} };
  try {
    mkdirSync(dir + '/assets');
    mkdirSync(dir + '/ground');
    for (const source of sources) {
      const { plan } = source;
      writeFileSync(dir + '/ground/' + plan.id + '.png', ground.get(plan.id));
      manifest.spaces.push(plan.id);
      if (plan.label) manifest.labels[plan.id] = plan.label;
      for (const { asset } of plan.placed) {
        if (!/^[a-z][a-z0-9-]{0,48}$/.test(asset)) throw Error('无效资产');
        if (!used.has(asset))
          copyFileSync(root + '/assets/' + record.batch + '/' + asset + '.png', dir + '/assets/' + asset + '.png');
        used.add(asset);
      }
      copyFileSync(root + '/layouts/' + id + '/' + plan.id + '.png', dir + '/' + plan.id + '.png');
      writeFileSync(dir + '/space-' + plan.id + '.json', JSON.stringify(source));
    }
    const stream = createSpaceStream(async (key) => read(dir + '/space-' + key + '.json'), 1);
    try {
      let at = await stream.open('street');
      manifest.commute = await commute(at.space);
      for (const gate of sources[0].gates) {
        const point = {
          x: ((gate.at[0] + 0.5) * at.space.width) / plans[0].w,
          y: ((gate.at[1] + 0.5) * at.space.height) / plans[0].h,
        };
        at = await stream.cross(at.space, point);
        assert.equal(at.space.id, gate.to);
        at = await stream.cross(at.space, at.point);
        assert.deepEqual(at.point, point);
        assert.equal(at.space.id, 'street');
      }
    } finally {
      stream.dispose();
    }
    writeFileSync(dir + '/manifest.json', JSON.stringify(manifest));
    if (!existsSync(base + '/' + id)) renameSync(dir, base + '/' + id);
    return { path: base + '/' + id, assets: used.size, spaces: manifest.spaces, commute: manifest.commute };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
