// Compare actual RGBA, not compressed bytes or canvas metadata.
export function delta(a, b) {
  if (a.length !== b.length || !a.length) throw Error('无效采样');
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] < 20 && b[i + 3] < 20) continue;
    if (
      Math.abs(a[i] - b[i]) +
        Math.abs(a[i + 1] - b[i + 1]) +
        Math.abs(a[i + 2] - b[i + 2]) +
        Math.abs(a[i + 3] - b[i + 3]) >
      24
    )
      count++;
  }
  return count;
}
export function eyelid(data, width, x, y, rx, ry) {
  // A shut lid passes close to the eye centre. A line at the bottom or stray iris is a failure.
  let ink = 0,
    low = 0,
    sum = 0;
  for (let j = Math.round(y - ry * 0.55); j <= y + ry * 1.12; j++)
    for (let i = Math.round(x - rx * 0.78); i <= x + rx * 0.78; i++) {
      const k = (j * width + i) * 4;
      if (data[k + 3] > 100 && data[k] + data[k + 1] + data[k + 2] < 365) {
        ink++;
        sum += (j - y) / ry;
        if (j > y + 0.65 * ry) low++;
      }
    }
  return {
    ink,
    center: ink ? +(sum / ink).toFixed(3) : null,
    low,
    pass: ink > rx * 0.6 && Math.abs(sum / ink) < 0.45 && low < ink * 0.16,
  };
}

export function visible(counts) {
  return counts.length === 8 && counts.every((n) => Number.isFinite(n) && n >= 12);
}
export function validPiece(part) {
  if (
    !part?.source ||
    ![part.box, part.uv].every(
      (rect) => rect?.length === 4 && rect.every(Number.isFinite) && rect[2] > 0 && rect[3] > 0,
    )
  )
    return false;
  const [x, y, w, h] = part.uv;
  return x >= 0 && y >= 0 && x + w <= part.source.width && y + h <= part.source.height;
}

// Eight-connected alpha islands. Ignore anti-aliasing, tiny buttons and stray hair tips.
export function silhouette(pixels, width) {
  const n = pixels.length / 4,
    seen = new Uint8Array(n),
    queue = new Int32Array(n);
  const solid = (i) => pixels[4 * i + 3] >= 128;
  let largest = 0,
    area = 0,
    border = 0;
  for (let i = 0; i < n; i++) {
    if (seen[i] || !solid(i)) continue;
    let end = 1;
    queue[0] = i;
    seen[i] = 1;
    for (let j = 0; j < end; j++) {
      const pos = queue[j],
        x = pos % width;
      if (!x || x === width - 1 || pos < width || pos >= n - width) border++;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const q = pos + dy * width + dx;
          if (x + dx < 0 || x + dx >= width || q < 0 || q >= n || seen[q] || !solid(q)) continue;
          queue[end++] = q;
          seen[q] = 1;
        }
    }
    area += end;
    largest = Math.max(largest, end);
  }
  const detached = area ? 1 - largest / area : 1;
  return { area, border, detached, pass: area > 0 && !border && detached <= 0.04 };
}
