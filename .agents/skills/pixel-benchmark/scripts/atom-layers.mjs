import { createCanvas } from '@napi-rs/canvas';
import { writeFileSync } from 'node:fs';
export const size = 192;
export function bounds(set, resolution=size) {
  if (!set?.size) return null;
  let x0 = resolution,
    y0 = resolution,
    x1 = -1,
    y1 = -1;
  for (const p of set) {
    const x = p % resolution,
      y = Math.floor(p / resolution);
    x0 = Math.min(x, x0);
    y0 = Math.min(y, y0);
    x1 = Math.max(x, x1);
    y1 = Math.max(y, y1);
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, bottom: y1 + 1 };
}
export function union(frame, ...names) {
  const all = new Set();
  for (const name of names) for (const p of frame.groups[name] ?? []) all.add(p);
  return all;
}
export function coverage(a, b) {
  if (!a || !b) return 0;
  let n = 0;
  for (const p of a) if (b.has(p)) n++;
  return n;
}
export function distance(mask, x, y, resolution=size) {
  let d = Infinity;
  for (const p of mask ?? [])
    d = Math.min(d, ((p % resolution) + 0.5 - x) ** 2 + (Math.floor(p / resolution) + 0.5 - y) ** 2);
  return Math.sqrt(d);
}
export function rasterizer(drawSkin, resolution=size) {
  const canvas = createCanvas(resolution, resolution),
    ctx = canvas.getContext('2d');
  return (rig) => {
    const groups = {},
      layers = [],
      owner = new Uint16Array(resolution * resolution),
      depth = new Uint8Array(resolution * resolution);
    for (const layer of rig.layers) {
      const { name, x, y, scaleX, scaleY, part } = layer;
      const group = name.replace(/^skirt\d+$/, 'skirt');
      const radius =
        Math.ceil(
          Math.hypot(
            Math.max(Math.abs(part.pivotX), Math.abs(part.width - part.pivotX)) * scaleX,
            Math.max(Math.abs(part.pivotY), Math.abs(part.height - part.pivotY)) * scaleY,
          ),
        ) + 1;
      const x0 = Math.max(0, Math.floor(x) - radius),
        y0 = Math.max(0, Math.floor(y) - radius);
      const w = Math.min(resolution, Math.ceil(x) + radius) - x0,
        h = Math.min(resolution, Math.ceil(y) + radius) - y0;
      const mask = new Set(),
        id = layers.length + 1;
      layers.push({ id, group, layer, mask, visible: 0 });
      const all = (groups[group] ??= new Set());
      if (w <= 0 || h <= 0) continue;
      ctx.clearRect(0, 0, resolution, resolution);
      drawSkin(ctx, { ...rig, layers: [layer], trail: 0, flash: 0, echoes: [] });
      const data = ctx.getImageData(x0, y0, w, h).data;
      for (let i = 3; i < data.length; i += 4)
        if (data[i] >= 128) {
          const j = i >> 2,
            p = (y0 + Math.floor(j / w)) * resolution + x0 + (j % w);
          mask.add(p);
          all.add(p);
          owner[p] = id;
          depth[p]++;
        }
    }
    for (const id of owner) if (id) layers[id - 1].visible++;
    return { rig, groups, layers, owner, depth };
  };
}
export function diagnostic(drawSkin, frame, base, marks, path) {
  const sheet = createCanvas(size * 5, size),
    c = sheet.getContext('2d');
  c.fillStyle = '#20304a';
  c.fillRect(0, 0, sheet.width, size);
  drawSkin(c, frame.rig);
  const data = c.getImageData(0, 0, sheet.width, size);
  const put = (p, i, r, g, b) =>
    data.data.set([r, g, b, 255], 4 * (Math.floor(p / size) * sheet.width + (p % size) + size * i));
  const raw = createCanvas(size, size),
    ctx = raw.getContext('2d'),
    pixels = ctx.createImageData(size, size);
  const palette = frame.layers.map(({ group }) =>
    [...group].reduce((v, ch) => Math.imul(v ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261),
  );
  for (let p = 0; p < frame.owner.length; p++) {
    const id = frame.owner[p],
      n = frame.depth[p];
    pixels.data.set([id & 255, id >>> 8, n, 255], p * 4);
    if (id) {
      const color = palette[id - 1];
      put(p, 1, (color & 191) + 54, ((color >>> 8) & 191) + 54, ((color >>> 16) & 191) + 54);
      put(p, 3, ...(n === 1 ? [45, 87, 105] : n === 2 ? [255, 190, 55] : [241, 65, 70]));
    }
    if (id || base.owner[p])
      put(p, 4, ...(!id ? [75, 162, 255] : !base.owner[p] ? [248, 80, 100] : [87, 124, 142]));
  }
  c.putImageData(data, 0, 0);
  c.translate(2 * size, 0);
  drawSkin(c, frame.rig);
  c.lineWidth = 1.4;
  for (const side of ['near', 'far']) {
    const positions = ['body', side + 'Arm', side + 'Hand'].map(
      (n) => frame.layers.find((l) => l.group === n)?.layer,
    );
    c.strokeStyle = side === 'near' ? '#36ffc3' : '#ffbd3e';
    c.beginPath();
    for (const p of positions) if (p) c.lineTo(p.x, p.y);
    c.stroke();
  }
  for (const { layer: l } of frame.layers) {
    c.fillStyle = marks.includes(l.name) ? '#ff1938' : 'white';
    c.beginPath();
    c.arc(l.x, l.y, marks.includes(l.name) ? 3 : 1.3, 0, 7);
    c.fill();
  }
  ctx.putImageData(pixels, 0, 0);
  writeFileSync(path.slice(0, -4) + '.ids.png', raw.toBuffer('image/png'));
  writeFileSync(path, sheet.toBuffer('image/png'));
}
