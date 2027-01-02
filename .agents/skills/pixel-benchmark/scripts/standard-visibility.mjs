import { createCanvas } from '@napi-rs/canvas';

// Iris centres measured on the uncovered heads, relative to the neck pivot.
// Each ellipse is [x, y, radiusX, radiusY]. Profiles show only one eye.
const eyes = {
  T0: {
    down: [
      [-39, -90, 8, 10],
      [43, -90, 8, 10],
    ],
    se: [
      [21, -89, 9, 10],
      [88, -90, 5, 10],
    ],
    right: [[74, -90, 4, 10]],
  },
  S0: {
    down: [
      [-41, -97, 9, 10],
      [44, -97, 9, 10],
    ],
    se: [
      [18, -98, 9, 10],
      [91, -98, 6, 10],
    ],
    right: [[83, -98, 5, 10]],
  },
  C0: {
    down: [
      [-39, -70, 9, 11],
      [42, -70, 9, 11],
    ],
    se: [
      [7, -70, 9, 11],
      [79, -74, 5, 11],
    ],
    right: [[72, -72, 4, 11]],
  },
};
export const camera = { unit: 0.3, ground: 412, margin: 8 };
export function previewClear(data, width, rows) {
  for (let i = 3; i < width * rows * 4; i += 4) if (data[i] >= 128) return false;
  return true;
}

export function visibilityProbe(ref, pack, atlas, dir, action) {
  const view = { sw: 'se', left: 'right', nw: 'ne' }[dir] ?? dir;
  const frames = pack.clips[view + '-' + action];
  const regions = eyes[ref]?.[view];
  if (!eyes[ref] || (!regions && !['ne', 'up'].includes(view)))
    throw Error('Missing face calibration ' + ref + '/' + view);
  const key = view + '-head',
    hairKey = view + '-hair';
  const [x, y, w, h] = pack.parts[key].variants[0];
  const g = createCanvas(w, h).getContext('2d');
  g.drawImage(atlas, x, y, w, h, 0, 0, w, h);
  const face = g.getImageData(0, 0, w, h).data;
  const base = frames[0].find((r) => r[0] === key);
  const zones = (regions ?? []).map(([cx, cy, rx, ry], i) => ({
    name: 'iris' + (i + 1),
    covered: false,
    inside: (u, v) => ((u - base[6] - cx) / rx) ** 2 + ((v - base[7] - cy) / ry) ** 2 <= 1,
  }));
  // Top of skull and posterior band. Exclude ears, face and nape.
  zones.push({
    name: 'scalp',
    covered: true,
    inside: (u, v) =>
      v < h * 0.04 ||
      (['right', 'ne'].includes(view) && u < w * 0.2 && v < h * 0.72) ||
      (view === 'up' && v < h * 0.58),
  });
  for (const zone of zones) {
    zone.indices = [];
    for (let i = 0; i < w * h; i++)
      if (face[i * 4 + 3] >= 192 && zone.inside(i % w, Math.floor(i / w))) zone.indices.push(i * 4 + 3);
    if (!zone.indices.length) throw Error('Empty ' + ref + '/' + view + '/' + zone.name);
  }
  const uv = pack.parts[hairKey].variants[0];
  // Undo the common head transform. Mirroring flips both masks together.
  return (i) => {
    const frame = frames[Math.floor(i / 2)],
      next = frames[(Math.floor(i / 2) + 1) % frames.length];
    function at(id) {
      const a = frame.find((r) => r[0] === id),
        b = next.find((r) => r[0] === id);
      return a.map((v, k) => (!k || i % 2 === 0 ? v : (v + b[k]) / 2));
    }
    const head = at(key),
      hair = at(hairKey);
    g.resetTransform();
    g.clearRect(0, 0, w, h);
    g.translate(head[6], head[7]);
    g.scale(1 / head[4], 1 / head[5]);
    g.rotate((-head[3] * Math.PI) / 180);
    g.translate((hair[1] - head[1]) / 2, (hair[2] - head[2]) / 2);
    g.rotate((hair[3] * Math.PI) / 180);
    g.scale(hair[4], hair[5]);
    g.globalAlpha = hair[8];
    g.drawImage(atlas, ...uv, -hair[6], -hair[7], uv[2], uv[3]);
    const data = g.getImageData(0, 0, w, h).data;
    return zones.map(({ name, indices, covered }) => {
      let bad = 0;
      for (const j of indices) if (data[j] >= 128 !== covered) bad++;
      return { name, bad, total: indices.length, i, pass: bad === 0 };
    });
  };
}
