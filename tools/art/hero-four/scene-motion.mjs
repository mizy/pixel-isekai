import { sample } from 'mz-animate';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import rigs from '../../../art-source/animation/rigs/sword-rigs.json' with { type: 'json' };

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));

// Side-view cinematics reuse the production atlas and its ordered rigid part indices.
export async function sceneMotion(name) {
  mkdirSync('.verify', { recursive: true });
  const root = mkdtempSync('.verify/' + name + '-') + '/right';
  const clips = read('art-source/animation/story/' + name + '.json');
  mkdirSync(root);
  const rig = { ...rigs.right, clips };
  const base = read('src/assets/atlases/production.json');
  const parts = new Map(base.clips['right-cut0'][0].map(([i]) => [base.parts[i].id, i]));
  function frames(id, step = 40, digits = 3) {
    // The authored clips hold the final key for one 25 fps frame.
    const last = rig.clips[id].duration - 40;
    assert(
      Number.isSafeInteger(step) && step > 0 && last >= 0 && last % step === 0,
      id + ': missing final key',
    );
    return Array.from({ length: last / step + 1 }, (_, i) => {
      const pose = sample(rig, id, i * step);
      assert.deepEqual(pose.errors, [], id + ' @ ' + i * step);
      return pose.layers.map((l) => {
        assert(parts.has(l.id) && !l.xy, id + ': unsupported layer ' + l.id);
        const row = [parts.get(l.id), ...l.m, l.matrix[0], l.matrix[3], l.px / 2, l.py / 2, l.color[3]];
        assert(row.every(Number.isFinite), id + ': invalid transform ' + l.id);
        return row.map((n) => +n.toFixed(digits));
      });
    });
  }
  function save(data, directory = 'src/assets/atlases') {
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, name + '.json'), JSON.stringify(data));
  }
  return { root, frames, save, base, clips };
}
