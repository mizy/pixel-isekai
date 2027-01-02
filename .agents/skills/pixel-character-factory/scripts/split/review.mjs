import { writeFileSync } from 'node:fs';
export async function review({ root, manifest, src, canvas, visual, fg }) {
  const { w, h, parts, views } = manifest;
  const board = canvas(),
    used = new Uint8Array(w * h);
  const names = [
    'hat',
    'hair',
    'face',
    'neck',
    'cape',
    'coat',
    'sleeve0',
    'sleeve1',
    'hand0',
    'hand1',
    'skirt',
    'leg0',
    'leg1',
    'boot0',
    'boot1',
  ];
  const height = [215, 285, 140, 61, 110, 133, 166, 166, 73, 73, 206, 181, 181, 108, 108];
  const grid = canvas(
    1510,
    height.reduce((s, v) => s + v, 0),
  );
  let overlap = 0,
    mismatch = 0,
    unexpected = 0,
    covered = 0,
    total = 0;
  const warnings = [];
  for (const [j, id] of names.entries()) {
    const y = height.slice(0, j).reduce((s, v) => s + v, 0);
    grid.fillStyle = j % 2 ? '#b8c6db' : '#d0dcef';
    grid.fillRect(0, y, 1510, height[j]);
    grid.fillStyle = '#1e334c';
    grid.font = 'bold 18px sans-serif';
    grid.fillText(id, 12, y + height[j] / 2);
  }
  for (const [i, [dir, items]] of Object.entries(parts).entries()) {
    for (const p of items) {
      const tile = await visual(root + '/' + dir + '/' + p.id + '.png');
      const { width, height: th } = tile;
      if (
        width !== p.width ||
        th !== p.height ||
        p.x < views[i].start ||
        p.x + width > views[i].end ||
        p.y < 0 ||
        p.y + th > h
      )
        throw Error('图层越界 ' + dir + '/' + p.id);
      const c = canvas(width, th);
      c.drawImage(tile, 0, 0);
      const a = c.getImageData(0, 0, width, th).data;
      board.drawImage(tile, p.x, p.y);
      const j = names.indexOf(p.id),
        s = Math.min(265 / width, (height[j] - 8) / th, 1);
      const y = height.slice(0, j).reduce((v, q) => v + q, 0);
      grid.drawImage(
        tile,
        110 + 280 * i + (280 - width * s) / 2,
        y + (height[j] - th * s) / 2,
        width * s,
        th * s,
      );
      let size = 0;
      for (let k = 0; k < a.length; k += 4)
        if (a[k + 3]) {
          const pos = (p.y + Math.floor(k / 4 / width)) * w + p.x + ((k / 4) % width);
          if (used[pos]) overlap++;
          else if (fg[pos]) covered++;
          else unexpected++;
          used[pos] = 1;
          size++;
          if (
            a[k] !== src[pos * 4] ||
            a[k + 1] !== src[pos * 4 + 1] ||
            a[k + 2] !== src[pos * 4 + 2] ||
            a[k + 3] !== src[pos * 4 + 3]
          )
            mismatch++;
        }
      if (!size || size !== p.area) throw Error('部件面积变化 ' + dir + '/' + p.id);
      if (size / (width * th) < 0.08 || size < 0.00005 * w * h) warnings.push(dir + '/' + p.id);
      total++;
    }
  }
  writeFileSync(root + '/atlas.png', grid.canvas.toBuffer('image/png'));
  writeFileSync(root + '/rebuilt.png', board.canvas.toBuffer('image/png'));
  return { total, coverage: covered / manifest.count, overlap, mismatch, unexpected, warnings };
}
