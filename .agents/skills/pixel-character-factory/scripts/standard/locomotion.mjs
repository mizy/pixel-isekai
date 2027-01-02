import { chestTracks } from '../../../../../art-source/animation/locomotion/chest.mjs';
import assert from 'node:assert/strict';

// Local indices address directional joints. Only the skin knows atlas indices.
export function compileLocomotion(parts, tracks, fits) {
  const result = {};
  for (const [body, clips] of Object.entries(tracks)) {
    if (body === 'civil') continue;
    const bones = [],
      motions = {},
      indices = new Map();
    const skins = (body === 'male' ? [tracks.civil, clips] : [clips]).map(() => ({ tiles: [] }));
    for (const [key, frames] of Object.entries(clips)) {
      const dir = key.split('-')[0];
      motions[key] = frames.map((frame, i) => {
        const civil = body === 'male' ? tracks.civil[key][i] : [];
        let cursor = 0;
        const rows = frame.map(([part, x, y, r, sx, sy, px, py, alpha]) => {
          const name = parts[part].id;
          const key = dir + '/' + name;
          if (!indices.has(key)) indices.set(key, bones.push(name) - 1);
          const bone = indices.get(key);
          function bind(skin, tile) {
            const tiles = skin.tiles;
            if (tiles[bone]) assert.deepEqual(tiles[bone], tile, key);
            tiles[bone] = tile;
          }
          bind(skins.at(-1), [part, px, py]);
          const other = civil.find((row) => parts[row[0]].id === name);
          if (other) {
            assert.equal(other, civil[cursor++], 'Inconsistent depth ' + key);
            assert.deepEqual([...other.slice(1, 6), other[8]], [x, y, r, sx, sy, alpha], key);
            bind(skins[0], [other[0], other[6], other[7]]);
          }
          return [bone, x, y, r, sx, sy, alpha];
        });
        assert.equal(cursor, civil.length);
        assert.equal(new Set(rows.map((row) => row[0])).size, rows.length);
        return rows;
      });
    }
    result[body] = { bones, motions, skins, slots: fits[body], chest: chestTracks(body, bones, motions) };
  }
  return result;
}
