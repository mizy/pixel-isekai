import { C, hash, makeBuf, px, rect, blit, scaleNearest } from '../../../../../scripts/pixel-buffer.mjs';

// 4 bits N,E,S,W. Strokes reset on cell boundaries so connected tiles meet.
export function paths(seed, wet) {
  const sheet = makeBuf(64, 64);
  const meadow = ['223c41', '2e514b', '386652', '487655', '64915d', '88aa67'];
  const road = wet
    ? ['323044', '494555', '605968', '756c74', '8e858a', 'bbc3b8']
    : ['513844', '70504b', '916653', 'b18363', 'd1a475', 'efd09a'];
  for (let mask = 0; mask < 16; mask++) {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const u = x - 7.5,
          v = y - 7.5;
        const dx = (u < 0 ? mask & 8 : mask & 2) ? 0 : Math.abs(u);
        const dy = (v < 0 ? mask & 1 : mask & 4) ? 0 : Math.abs(v);
        const edge = Math.hypot(dx, dy);
        const n = hash(seed + (x % 15), y % 15),
          clump = hash(seed + ((x % 15) >> 1), (y % 15) >> 1);
        const dirt = edge < 4.6 + clump;
        const k = edge > 4.2 && edge < 5.6 ? 1 : Math.floor(1 + clump * 2 + n * 2 + (n > 0.93 ? 0.9 : 0));
        px(sheet, (mask % 4) * 16 + x, (mask >> 2) * 16 + y, C((dirt ? road : meadow)[k]));
      }
  }
  return sheet;
}
export function village(rows, tiles, prop) {
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 48 ||
    !rows.every(
      (row) =>
        typeof row === 'string' && /^[.#+]+$/.test(row) && row.length === rows[0].length && row.length <= 64,
    )
  )
    throw Error('Invalid district');
  const out = makeBuf(rows[0].length * 16, rows.length * 16);
  const one = (x, y) => rows[y]?.[x] === '#';
  const lamps = [];
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows[y].length; x++) {
      const ox = x * 16,
        oy = y * 16;
      if (rows[y][x] === '+') lamps.push([ox + 8, oy + 8]);
      if (!one(x, y)) {
        for (let v = 0; v < 16; v++)
          for (let u = 0; u < 16; u++) {
            const n = hash(ox + u, oy + v);
            px(
              out,
              ox + u,
              oy + v,
              C(n > 0.94 ? '64915d' : n > 0.8 ? '487655' : n < 0.12 ? '2e514b' : '386652'),
            );
          }
        continue;
      }
      const mask = +one(x, y - 1) + 2 * one(x + 1, y) + 4 * one(x, y + 1) + 8 * one(x - 1, y);
      for (let j = 0; j < 16; j++) {
        const start = ((mask >> 2) * 16 * 64 + (mask % 4) * 16 + j * 64) * 4;
        out.data.set(tiles.data.subarray(start, start + 64), ((oy + j) * out.w + ox) * 4);
      }
    }
  // 4 physical pixels per world pixel, with high-frequency detail added after layout.
  const ground = scaleNearest(out, 4);
  for (let y = 0; y < ground.h; y++)
    for (let x = 0; x < ground.w; x++) {
      const i = (y * ground.w + x) * 4;
      const grass = ground.data[i] < ground.data[i + 1];
      const streak = hash(x + (y >> 1), y >> 3);
      const detail =
        (hash(x, y) - 0.5) * 12 + Math.sin(x * 0.03 + y * 0.047) * 6 + (grass && streak > 0.89 ? 19 : 0);
      for (let c = 0; c < 3; c++)
        ground.data[i + c] = Math.max(0, Math.min(255, ground.data[i + c] + detail));
    }
  for (const [x, y] of lamps) {
    if (x < 16 || y < 30 || x + 16 > out.w || y + 6 > out.h) throw Error('Lamp clipped');
    for (let i = 0; i < 4; i++)
      rect(ground, 4 * (x - 6 + i * 3), 4 * (y + i), 4 * (13 - i * 2), 8, C('192641', 0.48));
    const lamp = makeBuf(128, 144);
    for (let v = 0; v < 144; v++)
      for (let u = 0; u < 128; u++) {
        const i = (v * 2 * prop.w + u * 2) * 4;
        lamp.data.set(prop.data.subarray(i, i + 4), (v * 128 + u) * 4);
      }
    blit(ground, lamp, (x - 16) * 4, (y - 30) * 4);
    for (let v = -60; v < 60; v++)
      for (let u = -60; u < 60; u++) {
        const f = Math.max(0, 1 - Math.hypot(u, v) / 60);
        if (f > 0) px(ground, x * 4 + u, y * 4 - 51 + v, C('ffca56', f * f * 0.36));
      }
  }
  return ground;
}
