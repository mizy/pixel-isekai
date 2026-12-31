import assert from 'node:assert/strict';
export function inspectTracks(dir, clips) {
  for (const [id, { tracks, duration }] of Object.entries(clips)) {
    for (const [key, frames] of Object.entries(tracks)) {
      const where = dir + '/' + id + '/' + key;
      assert(
        frames.length === duration / 40 + 1 &&
          frames.every(([t, v], i) => t === 40 * i && Number.isFinite(v)),
        where + ' missing sample',
      );
      assert(Math.abs(frames[0][1] - frames.at(-1)[1]) < 0.001, where + ' open loop');
      if (/\.scale[XY]$/.test(key))
        assert(
          frames.every(([, v]) => Math.abs(v - 1) <= 0.06),
          where + ' rigid part stretched',
        );
    }
    if (dir === 'down') {
      for (const [pose, original, action] of [
        ['fist', 'nearHand', 'attack'],
        ['nod', 'head', 'bow'],
        ['bent', 'far', 'recover'],
        ['sole', 'near', 'kick'],
      ]) {
        const toggle = tracks[pose + '.visible'];
        assert(
          toggle?.every(([, v], i) => v + tracks[original + '.visible'][i][1] === 1),
          id + ' ' + pose + ' overlap or gap',
        );
        assert.equal(
          toggle.some(([, v]) => v === 1),
          id === action,
          id + ' ' + pose,
        );
      }
    }
  }
}
