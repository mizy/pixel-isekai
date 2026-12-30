// Coordinates in game pixels. Z is height, Y recedes from the camera.
// Each band is [elevation, half-width, half-depth, material of the band below].
import { C, makeBuf, px, hash } from '../../../../../scripts/pixel-buffer.mjs';

export const materials = {
  iron: ['202337', '37435b', '657a93', 'b1d5db', 'effcff'],
  gold: ['432438', '875036', 'ca8146', 'ffcb68', 'fff3b5'],
  hide: ['211a2c', '3b2030', '643541', '985848', 'e7ae6e'],
  rune: ['162554', '14517a', '158fba', '36e6ed', 'e2ffff'],
  glass: ['ea6524', 'ff9e31', 'ffcb44', 'ffe58a', 'fff7d2'],
  jade: ['18233f', '243c4c', '335d63', '58a498', 'ade6cd'],
};
const colors = Object.fromEntries(Object.entries(materials).map(([k, r]) => [k, r.map((c) => C(c))]));
export function model(kind) {
  const parts = [];
  function band(name, bands, x = 0, y = 0, n = 8, twist = 0) {
    const vertices = [],
      faces = [];
    for (const [i, [z, w, d, mat]] of bands.entries()) {
      for (let k = 0; k < n; k++) {
        const t = ((k + twist) * Math.PI * 2) / n;
        vertices.push([x + w * Math.cos(t), y + d * Math.sin(t), z]);
        if (i) {
          const a = (i - 1) * n + k,
            b = (i - 1) * n + ((k + 1) % n);
          faces.push({ indices: [a, b, b + n, a + n], mat });
        }
      }
    }
    for (const end of [false, true])
      faces.push({
        indices: Array.from({ length: n }, (_, i) => (end ? vertices.length - n + i : n - 1 - i)),
        mat: bands[end ? bands.length - 1 : 1][3],
      });
    parts.push({ name, vertices, faces });
  }
  if (kind === 'lantern') {
    band('plinth', [
      [0, 8, 6],
      [2, 8, 6, 'iron'],
      [3, 6, 5, 'gold'],
      [5, 5, 4, 'jade'],
      [6, 6, 5, 'gold'],
      [7, 4, 4, 'iron'],
      [20, 4, 4, 'hide'],
      [21, 7, 6, 'gold'],
      [23, 7, 6, 'iron'],
      [24, 6, 5, 'gold'],
      [35, 6, 5, 'glass'],
      [36, 8, 7, 'hide'],
      [38, 10, 8, 'jade'],
      [43, 4, 4, 'jade'],
      [44, 3, 3, 'gold'],
      [47, 0.6, 0.6, 'gold'],
    ]);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        band(
          'brace',
          [
            [23, 1, 1],
            [36, 1, 1, 'hide'],
          ],
          a * 4.5,
          b * 3.5,
        );
    band('roof', [
      [37, 11, 9],
      [38, 11, 9, 'gold'],
      [39, 9, 8, 'jade'],
      [43, 3, 3, 'jade'],
    ]);
  } else {
    band('hilt', [
      [-8, 1, 1],
      [-6, 2.5, 2.5, 'gold'],
      [-4, 1.5, 1.5, 'gold'],
      [6, 1.5, 1.5, 'hide'],
      [7, 2, 2, 'gold'],
    ]);
    for (let z = -3; z < 6; z += 2)
      band('wrap', [
        [z, 1.7, 1.7],
        [z + 0.65, 1.7, 1.7, 'gold'],
      ]);
    if (kind === 'hammer') {
      band('shaft', [
        [6, 2, 2],
        [24, 1.7, 1.7, 'hide'],
        [26, 3, 3, 'gold'],
        [29, 3, 3, 'iron'],
      ]);
      band(
        'maul',
        [
          [28, 9, 4],
          [30, 12, 6, 'gold'],
          [40, 12, 6, 'iron'],
          [42, 9, 4, 'gold'],
        ],
        0,
        0,
        8,
        0.5,
      );
      for (const x of [-8, 8])
        band(
          'rim',
          [
            [28, 2, 4],
            [30, 2, 6, 'gold'],
            [40, 2, 6, 'gold'],
            [42, 2, 4, 'gold'],
          ],
          x,
        );
      band(
        'crystal',
        [
          [29, 0.3, 0.3],
          [35, 4, 7, 'rune'],
          [41, 0.3, 0.3, 'rune'],
        ],
        0,
        0,
        4,
      );
    } else {
      band(
        'edge',
        [
          [8, 3, 1],
          [14, 4, 1.5, 'iron'],
          [37, 2.8, 1.2, 'iron'],
          [46, 0.05, 0.05, 'iron'],
        ],
        0,
        0,
        4,
      );
      band(
        'fuller',
        [
          [10, 1, 1.7],
          [33, 0.6, 1.4, 'rune'],
          [37, 0.1, 1.3, 'rune'],
        ],
        0,
        0,
        4,
      );
      band('guard', [
        [5, 2, 2],
        [8, 9, 2.5, 'gold'],
        [10, 8, 1.5, 'gold'],
      ]);
      for (const x of [-7, 7])
        band(
          'fin',
          [
            [8, 2, 2],
            [12, 1.5, 1, 'gold'],
            [14, 0.1, 0.1, 'gold'],
          ],
          x,
        );
      band(
        'jewel',
        [
          [6, 0.4, 0.4],
          [10, 3, 3, 'rune'],
          [14, 0.3, 0.3, 'rune'],
        ],
        0,
        0,
        4,
      );
    }
  }
  return parts;
}

function triangle([a, b, c], mat, buf, zbuf, seed) {
  const [u, v] = [b, c].map((p) => p.map((s, i) => s - a[i]));
  const d = u[0] * v[1] - v[0] * u[1];
  if (Math.abs(d) < 1e-7) return;
  const nx = (u[1] * v[2] - v[1] * u[2]) / d,
    ny = (v[0] * u[2] - u[0] * v[2]) / d;
  const light = (0.46 - 0.48 * nx - 0.74 * ny) / Math.hypot(nx, ny, 1);
  const ramp = colors[mat];
  const [left, top] = [0, 1].map((i) => Math.floor(Math.min(a[i], b[i], c[i])));
  const [right, bottom] = [0, 1].map((i) => Math.ceil(Math.max(a[i], b[i], c[i])));
  for (let y = top; y < bottom; y++)
    for (let x = left; x < right; x++) {
      const dx = x + 0.5 - a[0],
        dy = y + 0.5 - a[1];
      const s = (dx * v[1] - dy * v[0]) / d,
        t = (dy * u[0] - dx * u[1]) / d;
      if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
      const i = y * buf.w + x,
        z = a[2] + s * u[2] + t * v[2];
      if (z <= zbuf[i]) continue;
      zbuf[i] = z;
      // Measure a continuous tonal ramp on each facet, plus a tight specular band.
      const grain = hash(x + seed, y) - 0.5;
      const glint = Math.pow(Math.max(0, Math.cos(0.034 * y + 0.018 * x)), 14);
      const k = Math.min(
        4,
        Math.max(
          0,
          1.82 + light * 2.4 + grain * 0.14 + (mat === 'rune' ? 0.95 : mat === 'hide' ? -0.38 : glint * 0.84),
        ),
      );
      const low = Math.floor(k),
        high = Math.min(4, low + 1);
      const value = ramp[low].map((v, i) => Math.round(v + (ramp[high][i] - v) * (k - low)));
      px(buf, x, y, value);
    }
}

// Orthographic turntable, fixed grip or prop base. No per-frame crop or rescale.
export function turntable(parts, prop, seed, scale = 4) {
  const out = makeBuf(8 * 64 * scale, 72 * scale);
  const zbuf = new Float64Array(out.w * out.h).fill(-Infinity);
  for (let frame = 0; frame < 8; frame++) {
    const angle = (frame * Math.PI) / 4,
      yaw = Math.cos(angle),
      side = Math.sin(angle);
    const tilt = prop ? 0.53 : 0.24;
    for (const { vertices, faces } of parts) {
      const points = vertices.map(([x, y, z]) => {
        const depth = side * x + yaw * y;
        return [
          64 * frame + 32 + yaw * x - side * y,
          (prop ? 60 : 56) - z * Math.cos(tilt) - depth * Math.sin(tilt),
          z * Math.sin(tilt) - depth * Math.cos(tilt),
        ].map((v) => v * scale);
      });
      for (const { indices, mat } of faces)
        for (let i = 1; i < indices.length - 1; i++) {
          triangle([points[indices[0]], points[indices[i]], points[indices[i + 1]]], mat, out, zbuf, seed);
        }
    }
  }
  for (let i = 0; i < zbuf.length; i++) {
    if (zbuf[i] === -Infinity && [1, -1, out.w, -out.w].some((o) => zbuf[i + o] > -Infinity))
      px(out, i % out.w, Math.floor(i / out.w), C('17182c'));
  }
  return out;
}
