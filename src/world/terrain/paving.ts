// 地面按世界坐标取样。所有纹理和边缘只在地形块首次绘制时生成。
import { TILE } from '../../data';
type Ctx = CanvasRenderingContext2D;
type Material = 'setts' | 'soil' | 'grass' | 'slabs' | 'water' | 'bridge' | 'other';
type Entrance = { x: number; y: number; width: number; door: number; guild: boolean };
type Hash = (x: number, y: number) => number;

function texture(source: HTMLImageElement, cell: number, span: number, wash: string) {
  const sheet = document.createElement('canvas');
  const d = span * 3;
  sheet.width = sheet.height = d * 2;
  const c = sheet.getContext('2d')!;
  const half = source.naturalWidth / 2;
  c.imageSmoothingQuality = 'high';
  for (const a of [1, -1])
    for (const b of [1, -1]) {
      c.setTransform(a, 0, 0, b, a < 0 ? 2 * d : 0, b < 0 ? 2 * d : 0);
      c.drawImage(
        source,
        (cell % 2) * half + 3,
        Math.floor(cell / 2) * half + 3,
        half - 6,
        half - 6,
        0,
        0,
        d,
        d,
      );
    }
  c.resetTransform();
  c.fillStyle = wash;
  c.fillRect(0, 0, d * 2, d * 2);
  const p = c.createPattern(sheet, 'repeat')!;
  p.setTransform(new DOMMatrix().scale(1 / 3));
  return p;
}
export function createPaving(
  source: HTMLImageElement,
  kind: (x: number, z: number) => Material,
  hash: Hash,
  entrances: Entrance[],
  trees: { x: number; y: number; size: number }[],
) {
  const patterns = {
    setts: texture(source, 0, 112, '#27345055'),
    soil: texture(source, 1, 144, '#4a271f35'),
    grass: texture(source, 2, 160, '#0a342e66'),
    slabs: texture(source, 3, 96, '#51414965'),
  };
  function tile(c: Ctx, tx: number, tz: number) {
    const m = kind(tx, tz);
    if (m === 'other' || m === 'water' || m === 'bridge') return false;
    const x = tx * TILE,
      y = tz * TILE;
    c.fillStyle = patterns[m];
    c.fillRect(x, y, TILE, TILE);
    // 大片色差跨格延续，避免每一格随机明暗产生棋盘纹。
    const tone = (Math.sin(tx * 0.32 + tz * 0.29) + Math.cos(tz * 0.45 - tx * 0.14)) * 0.038;
    c.fillStyle = tone > 0 ? '#ffe099' : '#10102b';
    c.globalAlpha = Math.abs(tone);
    c.fillRect(x, y, TILE, TILE);
    c.globalAlpha = 1;
    if (m === 'grass') return true;
    for (const [dx, dz] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const adj = kind(tx + dx, tz + dz);
      if (adj === m || adj === 'other') continue;
      const vertical = dx !== 0;
      function band(u: number, inset: number, len: number, depth: number, fill: string | CanvasPattern) {
        const a = vertical ? (dx < 0 ? inset : TILE - inset - depth) : u;
        const b = vertical ? u : dz < 0 ? inset : TILE - inset - depth;
        c.fillStyle = fill;
        c.fillRect(x + a, y + b, vertical ? depth : len, vertical ? len : depth);
      }
      if (adj === 'bridge') {
        band(0, 0, TILE, 4, '#413439');
        band(0, 1, TILE, 2, '#ae9070');
        continue;
      }
      if (m === 'soil' && (adj === 'grass' || adj === 'setts' || adj === 'slabs')) {
        for (let j = 0; j < 16; j += 2) {
          const u = (vertical ? y : x) + j;
          const edge = 1 + Math.floor(1.3 * (1 + Math.sin(u * 0.18)) + hash(u, x + y) * 2);
          band(j, 0, 2, edge + 1, '#41291e66');
          band(j, 0, 2, edge, patterns[adj]);
          if (hash(u, tx) > 0.62) band(j, edge + 2, 1, 1, '#e9bc7e');
        }
      } else if (
        (m === 'setts' || m === 'slabs') &&
        (adj === 'grass' || adj === 'water' || (adj === 'slabs' && m === 'setts'))
      ) {
        // 路缘石、雨水沟与铁篦。拼缝由路向确定，转角不拉伸图块。
        band(0, 0, 16, 4, '#38333b');
        for (let i = 0; i < 2; i++) {
          const h = hash(tx * 23 + i, tz * 7);
          band(i * 8, 0, 7.6, 2.7, h > 0.42 ? '#8f8474' : '#776e67');
          band(i * 8, 0, 7.2, 0.65, '#ccbc96');
          if (h > 0.7) band(i * 8 + 2, 0, 3, 1.4, '#717338');
        }
        if (adj === 'grass' && hash(tx + dx, tz + dz) > 0.88) {
          band(4, 3, 8, 3, '#342d36');
          for (let i = 5; i < 12; i += 2) band(i, 3, 0.7, 3, '#928572');
        }
      }
    }
    return true;
  }
  function trim(c: Ctx, tx: number, tz: number) {
    const m = kind(tx, tz),
      x = tx * TILE,
      y = tz * TILE;
    if (m === 'bridge') {
      for (let j = 0; j < 16; j += 4) {
        c.fillStyle = '#331c2799';
        c.fillRect(x, y + j, 16, 0.8);
        c.fillStyle = '#ffe1a75c';
        c.fillRect(x, y + j + 1, 16, 0.5);
        c.fillStyle = '#31242a';
        c.fillRect(x + 1, y + j + 2, 1, 1);
        c.fillRect(x + 14, y + j + 2, 1, 1);
      }
    }
    if (m === 'soil') {
      const along = kind(tx, tz - 1) === 'soil' && kind(tx, tz + 1) === 'soil';
      const wear = hash(tx * 5, tz * 7);
      c.fillStyle = '#e5b77435';
      for (let k = 0; k < 2; k++) {
        const u = (k ? 10 : 4) + Math.sin((along ? tz : tx) * 0.94) * 1.4;
        c.fillRect(x + (along ? u : wear * 6), y + (along ? wear * 6 : u), along ? 1 : 8, along ? 8 : 1);
      }
    }
    if (m !== 'grass') return;
    const damp = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].some(([a, b]) => kind(tx + a, tz + b) === 'water');
    const h = hash(tx + 7, tz * 13);
    if (!damp && h < 0.63) return;
    for (let i = 0; i < (damp ? 6 : 3); i++) {
      const u = x + hash(tx + i * 3, tz) * 15,
        v = y + hash(tx, tz + i * 11) * 14;
      if (damp) {
        c.fillStyle = '#263537';
        c.fillRect(u, v, 5, 2.5);
        c.fillStyle = '#677574';
        c.fillRect(u + 0.4, v, 4, 1.4);
        c.fillStyle = '#adbf9d';
        c.fillRect(u + 1, v, 2, 0.55);
      }
      for (let k = -1; k <= 1; k++) {
        const len = (damp ? 4 : 1) + hash(tx + i, tz + k) * 3;
        c.fillStyle = k === 0 ? '#bbc456' : '#839d3c';
        c.fillRect(u + k, v - len, 0.8, len);
        c.fillRect(u + k * 1.6, v - len, 0.8, 1);
      }
      if (!damp && h > 0.9) {
        c.fillStyle = i === 0 ? '#ffca66' : '#ffecc0';
        c.fillRect(u - 1, v - 4, 2, 1.4);
      }
    }
  }
  function steps(c: Ctx, x0: number, y0: number, size: number) {
    for (const { x, y, size: r } of trees) {
      if (x + r < x0 || x - r > x0 + size || y + r < y0 || y - r > y0 + size) continue;
      c.save();
      c.translate(x, y);
      // 冠下斑驳投影和少量落叶按树位置固定，不引入逐帧噪点。
      for (let i = 0; i < 46; i++) {
        const a = hash(x + i, y) * Math.PI * 2;
        const d = Math.sqrt(hash(x, y + i)) * r * 0.62;
        const u = d * Math.cos(a),
          v = d * Math.sin(a) * 0.62;
        c.fillStyle = '#11203621';
        c.beginPath();
        c.ellipse(u, v, 4 + (i % 6), 2 + (i % 4), 0, 0, Math.PI * 2);
        c.fill();
        if (i % 4 === 0) {
          c.fillStyle = i % 3 ? '#d29b45c0' : '#b6b55bb0';
          c.fillRect(u, v, 2, 1);
          c.fillRect(u + 1, v - 1, 2, 0.8);
        }
      }
      c.restore();
    }
    for (const { x, y, width, door, guild } of entrances) {
      if (x + width / 2 < x0 || x - width / 2 > x0 + size || y + 31 < y0 || y - 6 > y0 + size) continue;
      c.save();
      const shade = c.createLinearGradient(x, y - 4, x, y + 10);
      shade.addColorStop(0, '#130e21ba');
      shade.addColorStop(1, '#170d2000');
      c.fillStyle = shade;
      c.fillRect(x - width / 2, y - 4, width, 14);
      const w = guild ? 50 : 27;
      for (let i = 0; i < (guild ? 3 : 2); i++) {
        const left = door - w / 2 - i * 2,
          top = y - 3 + i * 3.5,
          len = w + i * 4;
        c.fillStyle = '#352c32';
        c.fillRect(left - 1, top, len + 2, 5);
        c.fillStyle = '#807365';
        c.fillRect(left, top, len, 3.6);
        c.fillStyle = '#d4c49e';
        c.fillRect(left, top, len, 0.8);
        c.fillStyle = '#594947';
        c.fillRect(left + len * (i % 2 ? 0.32 : 0.68), top, 1, 3);
      }
      if (guild) {
        c.fillStyle = '#422331';
        c.fillRect(door - 13, y - 2, 26, 25);
        c.fillStyle = '#8c2638';
        c.fillRect(door - 12, y - 2, 24, 24);
        c.fillStyle = '#edb44f';
        for (const side of [-1, 1]) {
          c.fillRect(door + side * 10, y - 2, 1, 23);
          for (let j = 0; j < 3; j++) c.fillRect(door + side * (2 + j * 2), y + 15 - j * 2, 2, 2);
        }
        for (let i = -11; i <= 11; i += 2) c.fillRect(door + i, y + 22, 1, 2);
      }
      c.restore();
    }
  }
  return { tile, trim, steps };
}
