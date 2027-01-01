import { readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

export function motionAssets(root, directions, body) {
  if (body) {
    const merged = Object.fromEntries(directions.map((d) => [d, {}]));
    for (const category of ['locomotion', 'life', 'combat']) {
      const tracks = motionAssets(root + '/' + category + '/' + body, directions);
      for (const d of directions)
        for (const [id, clip] of Object.entries(tracks[d])) {
          assert(!Object.hasOwn(merged[d], id), '重复动作 ' + id);
          merged[d][id] = clip;
        }
    }
    return merged;
  }
  const result = Object.fromEntries(directions.map((d) => [d, {}]));
  for (const file of readdirSync(root)
    .filter((f) => f.endsWith('.json'))
    .sort()) {
    const id = file.slice(0, -5);
    assert(/^[a-z][a-z0-9_-]*$/.test(id), '动作 ID ' + file);
    const views = JSON.parse(readFileSync(root + '/' + file));
    assert.deepEqual(Object.keys(views).sort(), [...directions].sort(), file + ' 方向不完整');
    for (const dir of directions) {
      const clip = views[dir];
      const label = file + '/' + dir;
      assert(
        Number.isSafeInteger(clip.duration) && clip.duration > 0 && Object.keys(clip.tracks).length,
        label,
      );
      for (const keys of Object.values(clip.tracks)) {
        assert(Array.isArray(keys) && keys.length, label);
        for (const [i, key] of keys.entries())
          assert(
            key.flat(Infinity).every(Number.isFinite) &&
              key[0] >= 0 &&
              key[0] <= clip.duration &&
              (!i || key[0] >= keys[i - 1][0]),
            label,
          );
      }
      result[dir][id] = clip;
    }
  }
  return result;
}
