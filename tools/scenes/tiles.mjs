// Edge order follows the district renderer: north, east, south, west.
export function surfaces() {
  const tiles = [];
  for (const kind of ['stream', 'path']) {
    for (let mask = 0; mask < 16; mask++) {
      const edges = [1, 2, 4, 8]
        .filter((n) => mask & n)
        .map((n) => ({ 1: '北', 2: '东', 4: '南', 8: '西' })[n])
        .join('');
      tiles.push({
        id: kind + '-' + mask,
        label: (kind === 'stream' ? '河道' : '土路') + ' · ' + (edges || '孤立'),
        group: '水体与道路',
        slot: kind,
        material: kind === 'stream' ? '水' : '泥土',
        mask,
      });
    }
  }
  return tiles;
}
export function paintSurface(ctx, { slot, mask }, source) {
  const water = slot === 'stream';
  ctx.drawImage(source('grass'), 0, 0);
  const stencil = (width, color) => {
    ctx.fillStyle = color;
    const gap = (48 - width) / 2;
    ctx.fillRect(gap, gap, width, width);
    if (mask & 1) ctx.fillRect(gap, 0, width, gap);
    if (mask & 2) ctx.fillRect(48 - gap, gap, gap, width);
    if (mask & 4) ctx.fillRect(gap, 48 - gap, width, gap);
    if (mask & 8) ctx.fillRect(0, gap, gap, width);
  };
  stencil(36, water ? '#7c663c' : '#715035');
  stencil(32, ctx.createPattern(source(water ? 'pool' : 'dirt'), 'repeat'));
  if (water) stencil(22, ctx.createPattern(source('water'), 'repeat'));
}
