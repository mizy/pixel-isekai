// Pixel differences are evaluated offscreen before the common stage background.
export function reviewSurface() {
  const make = () => {
    const c = document.createElement('canvas');
    c.width = 288;
    c.height = 330;
    return c.getContext('2d', { willReadFrequently: true });
  };
  const a = make(),
    b = make();
  return (ctx, mode, size, draw) => {
    for (const [c, key] of [
      [a, mode === 'artDiff' ? 'artwork' : 'original'],
      [b, 'look'],
    ]) {
      c.clearRect(0, 0, 288, 330);
      c.save();
      c.translate(144, 306);
      draw(c, key, 0.25);
      c.restore();
    }
    const x = a.getImageData(0, 0, 288, 330),
      y = b.getImageData(0, 0, 288, 330);
    let both = 0,
      total = 0;
    for (let i = 0; i < x.data.length; i += 4) {
      const u = x.data[i + 3] >= 128,
        v = y.data[i + 3] >= 128;
      if (u || v) total++;
      if (u && v) both++;
      if (mode === 'overlay') continue;
      if (u !== v) y.data.set(v ? [255, 100, 106, 255] : [59, 184, 255, 255], i);
      else if (u) {
        const d = Math.max(
          Math.abs(x.data[i] - y.data[i]),
          Math.abs(x.data[i + 1] - y.data[i + 1]),
          Math.abs(x.data[i + 2] - y.data[i + 2]),
        );
        y.data.set(d > 32 ? [255, 193, 79, 255] : [73, 97, 121, 255], i);
      }
    }
    if (mode !== 'overlay') b.putImageData(y, 0, 0);
    ctx.save();
    ctx.scale(size * 4, size * 4);
    if (mode === 'overlay') {
      ctx.drawImage(a.canvas, -144, -306);
      ctx.globalAlpha = 0.5;
    }
    ctx.drawImage(b.canvas, -144, -306);
    ctx.restore();
    return total ? ((100 * both) / total).toFixed(1) + '%' : '—';
  };
}
