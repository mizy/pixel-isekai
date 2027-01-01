import { rasterMesh } from 'mz-animate/raster';

// Material response in the torso's local coordinates. Sampling the previous poses
// makes the response seekable and independent of refresh rate and actor count.
export function torsoMotion(frames, index, time, loop, support, facing) {
  const n = frames.length;
  const at = (t) => {
    const i = Math.floor(t);
    const frame = (k) =>
      frames[loop ? ((k % n) + n) % n : Math.max(0, Math.min(n - 1, k))].find((row) => row[0] === index);
    const a = frame(i),
      b = frame(i + 1);
    return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * (t - i));
  };
  const now = at(time);
  let x = 0,
    y = 0;
  // Damped response to changes in velocity, including foot contact and recovery.
  for (let i = 0; i < 10; i++) {
    const prev = at(time - i - 1),
      before = at(time - i - 2),
      cur = i ? at(time - i) : now;
    const gain = Math.sin((i + 1) * 0.78) * Math.exp(-0.39 * i);
    x += gain * (2 * prev[0] - cur[0] - before[0] + (prev[2] - cur[2]) * 0.6);
    y += gain * (2 * prev[1] - cur[1] - before[1]);
  }
  const a = (now[2] * Math.PI) / 180;
  return {
    x: 2.4 * Math.tanh((Math.cos(a) * x + Math.sin(a) * y) / 24) * support * facing,
    y: 3.8 * Math.tanh((Math.cos(a) * y - Math.sin(a) * x) / 29) * support * facing,
  };
}

// Nine vertical and seven horizontal control lines. Pin shoulders, collar and belt.
export function torsoGrid(w, h, profile) {
  const vertices = [],
    faces = [];
  for (let j = 0; j <= 6; j++)
    for (let i = 0; i <= 8; i++) {
      const u = i / 8,
        v = j / 6,
        k = vertices.length;
      const center = profile ? 0.72 : 0.5;
      const weight = Math.sin(v * Math.PI) ** 3 * Math.exp(-((u - center) ** 2) / 0.115);
      vertices.push([u * w, v * h, weight]);
      if (i && j) faces.push([k - 10, k - 9, k], [k - 10, k, k - 1]);
    }
  return { vertices, faces };
}
export function deform(grid, { x, y }, breath) {
  return grid.vertices.map(([u, v, k], i) => {
    const width = ((i % 9) - 4) / 4;
    return [u + k * (x + width * breath * 2.6), v + k * (y - breath * 1.65)];
  });
}

export function torsoSurface(image, uv, profile) {
  const [sx, sy, w, h] = uv;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, sx, sy, w, h, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h).data,
    dst = ctx.createImageData(w, h);
  const mesh = torsoGrid(w, h, profile);
  return (motion, breath) => {
    dst.data.fill(0);
    rasterMesh(dst.data, { left: 0, top: 0, w, h }, src, w, h, mesh, deform(mesh, motion, breath), [1, 1, 1, 1]);
    ctx.putImageData(dst, 0, 0);
    return canvas;
  };
}
