import { published, publish, read, root } from '../scenes/store.mjs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { stageDistrict } from './district.mjs';
import { layout } from './layout.mjs';
try {
  const [batch, file = 'tools/maps/street.json'] = process.argv.slice(2);
  const { assets, pieces } = published('assets', batch);
  const request = read(file),
    spaces = layout(request, assets);
  const ground=new Map();
  const images = new Map(),
    cache = new Map();
  let n = request.seed >>> 0;
  const random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tiles = await loadImage('public/assets/ai/env/tileset.png');
  const inside = 'public/assets/ai/interiors/moon-deer/';
  const floor = await loadImage(inside + 'floor_honey_wood.webp');
  const wall = await loadImage(inside + 'wall_north_panel.webp');
  for (const s of spaces) {
    const size = s.id === 'street' ? 24 : 48;
    const canvas = createCanvas(s.w * size, s.h * size),
      c = canvas.getContext('2d');
    c.scale(size, size);
    const indoor = s.id !== 'street';
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) {
        const ch = s.rows[y][x];
        if (!indoor) {
          const road = ch === '=' || ch === 'D';
          const source = road ? 192 : 48;
          const shift = Math.floor(random() * 18);
          c.drawImage(tiles, source + shift, Math.floor(random() * 16), 30, 30, x, y, 1, 1);
          if (!road && random() < 0.12) {
            c.fillStyle = random() < 0.5 ? '#efc984' : '#f8edd1';
            for (let i = 0; i < 3; i++) c.fillRect(x + random() * 0.8, y + random() * 0.8, 0.09, 0.08);
          }
        } else {
          c.drawImage(floor, (x % 3) * 48, (y % 2) * 48, 48, 48, x, y, 1, 1);
          if (ch === '#' && (x === 0 || x === s.w - 1 || y === s.h - 1 || y === 0)) {
            c.fillStyle = '#332436';
            c.fillRect(x, y, 1, 1);
            if (y === 0) c.drawImage(wall, x, y, 1, 1);
            else {
              c.fillStyle = '#694132';
              c.fillRect(x + 0.09, y + 0.06, 0.82, 0.88);
              c.fillStyle = '#aa6844';
              c.fillRect(x + 0.12, y + 0.06, 0.7, 0.1);
            }
          }
        }
      }
    if (s.stream) {
      async function piece(key) {
        const id = pieces?.find((p) => p.key === key)?.id;
        if (!id) throw Error('缺少河道构件 ' + key);
        if (!cache.has(id)) cache.set(id, await loadImage(root + '/assets/' + batch + '/' + id + '.png'));
        return cache.get(id);
      }
      for (const { x, y, mask, bridge } of s.stream) {
        if (bridge) {
          if (y === request.road) c.drawImage(await piece('deck'), x - 0.4, y, 1.8, 2);
        } else c.drawImage(await piece('stream-' + mask), x, y, 1, 1);
      }
    }
    ground.set(s.id,canvas.toBuffer('image/png'));
    for (const { asset, x, y, w, h } of [...s.placed].sort((a,b)=>a.y+a.h-b.y-b.h)) {
      if (!cache.has(asset)) cache.set(asset, await loadImage(root + '/assets/' + batch + '/' + asset + '.png'));
      if (!indoor) {
        c.fillStyle = 'rgba(25,22,29,.28)';
        c.beginPath();
        c.ellipse(x + w * 0.53, y + h - 0.1, w * 0.48, 0.23, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.drawImage(cache.get(asset), x, y, w, h);
    }
    images.set(s.id, canvas.toBuffer('image/png'));
  }
  const id = publish('layouts', { request, batch, spaces, layers:1 }, images);
  const district=await stageDistrict(id,ground);
  console.log(
    JSON.stringify({ layout: id, batch, district, spaces: spaces.map((s) => [s.id, s.placed.length, s.walkable]) }),
  );
} catch (e) {
  console.error(JSON.stringify({ error: e.message }));
  process.exitCode = 1;
}
