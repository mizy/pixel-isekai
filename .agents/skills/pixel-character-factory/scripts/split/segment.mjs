// Input palette order must match the semantic mask prompt. 0 is unassigned.
export const slots = [
  '',
  'hat',
  'hair',
  'face',
  'neck',
  'cape',
  'coat',
  'sleeve',
  'hand',
  'skirt',
  'leg',
  'boot',
];
const colors = [
  [0, 0, 0],
  [255, 0, 0],
  [255, 128, 0],
  [255, 255, 0],
  [255, 171, 144],
  [0, 255, 255],
  [0, 0, 255],
  [0, 255, 0],
  [255, 255, 255],
  [128, 0, 255],
  [255, 0, 255],
  [128, 64, 0],
];
export function palette(r, g, b) {
  let best = Infinity,
    id = 0;
  for (let i = 0; i < colors.length; i++) {
    const [x, y, z] = colors[i],
      cost = (x - r) ** 2 + (y - g) ** 2 + (z - b) ** 2;
    if (cost < best) {
      best = cost;
      id = i;
    }
  }
  return id;
}
export function regions(mask, w, h) {
  const columns = new Uint32Array(w);
  for (let k = 0; k < mask.length; k++) if (mask[k]) columns[k % w]++;
  const runs = [];
  for (let x = 0; x < w; x++)
    if (columns[x] > h * 0.005) {
      if (!runs.length || x - runs.at(-1).right > Math.max(3, w * 0.006)) runs.push({ left: x });
      runs.at(-1).right = x;
    }
  const views = runs.filter((r) => r.right - r.left > w * 0.06);
  if (views.length !== 5) throw Error('语义图需要五个分离的方向，检测到 ' + views.length);
  for (const [i, v] of views.entries()) {
    v.start = i ? Math.floor((views[i - 1].right + v.left) / 2) : 0;
    v.end = i < 4 ? Math.floor((views[i + 1].left + v.right) / 2) : w;
    v.top = h;
    v.bottom = 0;
    for (let y = 0; y < h; y++)
      for (let x = v.left; x <= v.right; x++)
        if (mask[y * w + x]) {
          v.top = Math.min(v.top, y);
          v.bottom = Math.max(v.bottom, y);
          break;
        }
    if (v.bottom - v.top < h * 0.55) throw Error('方向高度异常 ' + i);
  }
  return views;
}
export function classify(data, w, h) {
  const mask = new Uint8Array(w * h);
  for (let k = 0; k < mask.length; k++)
    if (data[4 * k + 3] > 127) mask[k] = palette(data[k * 4], data[k * 4 + 1], data[k * 4 + 2]);
  const views = regions(mask, w, h);
  for (const v of views)
    for (let y = v.top; y <= v.bottom; y++) {
      const t = (y - v.top) / (v.bottom - v.top);
      for (let x = v.start; x < v.end; x++) {
        const k = y * w + x,
          id = mask[k];
        if (!id) continue;
        // The model often repeats the hat colour on the brooch and cape colour on cuffs.
        if (id === 11 && t < 0.83) mask[k] = 0;
        else if (id === 4 && t > 0.41) mask[k] = 8;
        else if (t > 0.43 && t < 0.53 && id === 5) mask[k] = 7;
        else if (t > 0.283 && t < 0.405 && id === 1) mask[k] = 5;
        else if (t < 0.34 && id === 8) mask[k] = 4;
        else if (t > 0.85 && id === 1) mask[k] = 11;
        else if (t < 0.27 && id === 9) mask[k] = 6;
      }
    }
  return { mask, views };
}
// Multi-source propagation out to the original contour. Never take RGB from the generated map.
export function segment(src, labels, w, h) {
  const ids = labels.slice(),
    queue = new Uint32Array(w * h),
    dist = new Uint16Array(w * h);
  const radius = Math.max(3, Math.round(h * 0.012));
  let end = 0,
    miss = 0,
    count = 0;
  const bg = [0, 1, 2].map((c) => src[c]);
  const fg = new Uint8Array(w * h);
  for (let k = 0; k < ids.length; k++) {
    const [r, g, b, a] = src.subarray(k * 4, k * 4 + 4);
    const color = Math.max(r, g, b) - Math.min(r, g, b);
    const diff = Math.max(Math.abs(r - bg[0]), Math.abs(g - bg[1]), Math.abs(b - bg[2]));
    if (
      a > 127 &&
      (src[3] < 128 ||
        color > 21 ||
        (diff > 23 &&
          (Math.max(r, g, b) < 133 || (ids[k] && Math.max(r, g, b) > 229 && ids[k - 1] && ids[k + 1]))) ||
        (ids[k] && color > 12))
    )
      fg[k] = 1;
    if (ids[k] && fg[k]) queue[end++] = k;
    else ids[k] = 0;
  }
  for (let i = 0; i < end; i++) {
    const k = queue[i];
    if (dist[k] >= radius) continue;
    for (const n of [k - 1, k + 1, k - w, k + w]) {
      if (!fg[n] || ids[n] || Math.abs((n % w) - (k % w)) > 1) continue;
      dist[n] = dist[k] + 1;
      ids[n] = ids[k];
      queue[end++] = n;
    }
  }
  for (let k = 0; k < fg.length; k++)
    if (fg[k]) {
      count++;
      if (!ids[k]) miss++;
    }
  if (!count || miss / count > 0.04) throw Error('语义图和原画错位，未覆盖前景 ' + miss + '/' + count);
  // Remove isolated labels from antialiased transitions. Constrain refinement to boundaries.
  for (let pass = 0; pass < 3; pass++) {
    const old = ids.slice();
    for (let k = w; k < ids.length - w; k++) {
      const z = old[k];
      if (!z || [k - 1, k + 1, k - w, k + w].every((n) => old[n] === z)) continue;
      const hits = new Map();
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const n = k + dy * w + dx,
            q = old[n];
          if (!q || n === k) continue;
          const delta =
            Math.abs(src[4 * k] - src[4 * n]) +
            Math.abs(src[4 * k + 1] - src[4 * n + 1]) +
            Math.abs(src[4 * k + 2] - src[4 * n + 2]);
          hits.set(q, (hits.get(q) || 0) + 1 + 5 * Math.exp(-delta / 75));
        }
      let best = (hits.get(z) || 0) + 3;
      for (const [q, value] of hits)
        if (value > best) {
          best = value;
          ids[k] = q;
        }
    }
  }
  consolidate(ids, w, h);
  // A one-pixel fringe running down the inside of a stocking belongs to the leg.
  for (let k = w; k < ids.length - w; k++) {
    if (ids[k] === 9 && ((ids[k - 1] === 10 && !ids[k + 1]) || (ids[k + 1] === 10 && !ids[k - 1])))
      ids[k] = 10;
  }
  return { ids, fg, miss, count };
}
// Follow the gap or dark inner seam even where the stockings touch in oblique views.
export function seam(ids, src, w, v) {
  const out = new Int32Array(ids.length / w),
    h = out.length;
  const heights = [],
    widths = [];
  for (let y = v.top; y <= v.bottom; y++) {
    const xs = [];
    for (let x = v.start; x < v.end; x++) if (ids[y * w + x] >= 10) xs.push(x);
    if (xs.length < 4) continue;
    const a = xs[0],
      b = xs.at(-1);
    heights.push({ y, a, b });
    widths.push(b - a);
  }
  if (!heights.length) return out;
  const median = widths.sort((a, b) => a - b)[Math.floor(widths.length / 2)];
  let costs, previous;
  const paths = [];
  for (const { y, a, b } of heights) {
    if (b - a < median * 0.6) continue;
    const row = new Map(),
      link = new Map();
    for (let x = Math.floor(a + (b - a) * 0.23); x <= b - (b - a) * 0.23; x++) {
      const k = y * w + x;
      const dark = ids[k] ? src[4 * k] + src[4 * k + 1] : -30;
      const weight = dark + Math.abs(x - (a + b) / 2) * 0.7;
      let best = Infinity,
        pick = x;
      if (costs)
        for (const [p, c] of costs) {
          const cost = c + 12 * ((x - p) / (y - previous)) ** 2;
          if (cost < best) {
            best = cost;
            pick = p;
          }
        }
      row.set(x, weight + (costs ? best : 0));
      link.set(x, pick);
    }
    paths.push({ y, link });
    previous = y;
    costs = row;
  }
  if (!costs) return out;
  let x = [...costs].sort((a, b) => a[1] - b[1])[0][0],
    last = h;
  for (const { y, link } of paths.reverse()) {
    out.fill(x, y, last);
    last = y;
    x = link.get(x);
  }
  out.fill(x, 0, last);
  return out;
}
// Reassign small disconnected islands to an adjacent large region, never discard source pixels.
function consolidate(ids, w, h) {
  const seen = new Uint8Array(ids.length),
    small = [],
    limit = Math.round(h * h * 0.0004);
  for (let k = 0; k < ids.length; k++) {
    if (seen[k] || !ids[k]) continue;
    const q = [k],
      z = ids[k];
    seen[k] = 1;
    for (let p = 0; p < q.length; p++) {
      const j = q[p];
      for (const n of [j - 1, j + 1, j - w, j + w]) {
        if (ids[n] !== z || seen[n] || Math.abs((n % w) - (j % w)) > 1) continue;
        seen[n] = 1;
        q.push(n);
      }
    }
    if (q.length < limit) small.push(q);
  }
  for (const q of small) for (const k of q) seen[k] = 0;
  for (const q of small.sort((a, b) => b.length - a.length)) {
    const hist = new Map();
    for (const j of q)
      for (const n of [j - 1, j + 1, j - w, j + w])
        if (seen[n] && ids[n]) hist.set(ids[n], (hist.get(ids[n]) ?? 0) + 1);
    const best = [...hist].sort((a, b) => b[1] - a[1])[0];
    if (best)
      for (const j of q) {
        ids[j] = best[0];
        seen[j] = 1;
      }
  }
}
