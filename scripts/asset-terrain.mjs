// UI 9-slice 面板与地块 tileset 的程序化绘制。
// 公开入口：TILE（地块边长）、tileIdx（地块索引协议）、
//           buildPanel() → 24×24 新缓冲、buildTileset() → 128×64 新缓冲。
// 副作用：无（只写入新建缓冲）；依赖 ./pixel-buffer.mjs 的图元；不反向依赖业务脚本。
import { makeBuf, C, px, rect, hash } from './pixel-buffer.mjs';

export const TILE = 16;
export const tileIdx = {
  grass: 0, grassTuft: 1, grassFlower: 2, forestFloor: 3,
  dirt: 4, dirtDark: 5, cobble: 6, cobbleDark: 7,
  stone: 8, stoneDark: 9, water: 10, waterDeep: 11,
  bridge: 12, sand: 13, herbSoil: 14, herbCrop: 15,
  ruinFloor: 16, woodFloor: 17, voidA: 18, voidB: 19,
  cropWheat: 20, flowers: 21, rune: 22, voidEdge: 23,
};

// ---------------- 9-slice 面板 24x24 (边框 8) ----------------
export function buildPanel() {
  const b = makeBuf(24, 24);
  const outer = C('#0c0a14'), gold1 = C('#d8b264'), gold2 = C('#8a6a3a'), goldD = C('#5a4226');
  const bg = C('#1a1c33'), bgHi = C('#232648'), bgLo = C('#14152a');
  // 底
  rect(b, 0, 0, 24, 24, outer);
  rect(b, 1, 1, 22, 22, gold2);
  rect(b, 2, 2, 20, 20, gold1);
  rect(b, 3, 3, 18, 18, goldD);
  rect(b, 4, 4, 16, 16, bg);
  // 中心纹理（可平铺）
  rect(b, 8, 8, 8, 8, bg);
  for (let y = 8; y < 16; y++) for (let x = 8; x < 16; x++) {
    if ((x + y) % 4 === 0 && hash(x, y) < 0.5) px(b, x, y, bgHi);
    if ((x + y) % 4 === 2 && hash(x + 7, y) < 0.25) px(b, x, y, bgLo);
  }
  // 顶部高光 + 底部阴影
  rect(b, 4, 4, 16, 1, bgHi);
  rect(b, 4, 19, 16, 1, bgLo);
  rect(b, 4, 4, 1, 16, C('#20233f'));
  rect(b, 19, 4, 1, 16, bgLo);
  // 四角铆钉
  for (const [x, y] of [[2, 2], [20, 2], [2, 20], [20, 20]]) {
    rect(b, x, y, 2, 2, C('#2c2f55'));
    px(b, x, y, C('#7fe7ff'));
  }
  // 角装饰
  rect(b, 4, 4, 2, 2, gold2);
  rect(b, 18, 4, 2, 2, gold2);
  rect(b, 4, 18, 2, 2, gold2);
  rect(b, 18, 18, 2, 2, gold2);
  return b;
}

// ---------------- 地块 tileset 16x16 x 8x4 ----------------
export function buildTileset() {
  const tileset = makeBuf(TILE * 8, TILE * 4);
  function tileBuf(i) {
    const ox = (i % 8) * TILE, oy = Math.floor(i / 8) * TILE;
    return { ox, oy };
  }
  function paintTile(i, fn) {
    const { ox, oy } = tileBuf(i);
    fn((x, y, c) => px(tileset, ox + x, oy + y, c), ox, oy);
  }
  function noiseTile(i, base, specks) {
    const b = C(base);
    paintTile(i, (p) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, b);
      const { ox, oy } = tileBuf(i);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const h = hash(x + ox * 17, y + oy * 31);
        if (h < specks[0]) p(x, y, C(specks[1]));
        else if (h > 1 - specks[2]) p(x, y, C(specks[3]));
      }
    });
  }
  function noiseTileColors(p, base, light, dark) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x + 91, y + 13);
      p(x, y, C(h < 0.12 ? light : h > 0.9 ? dark : base));
    }
  }
  noiseTile(tileIdx.grass, '#2f5d44', [0.12, '#3a7050', 0.08, '#254c38']);
  noiseTile(tileIdx.forestFloor, '#244a3b', [0.14, '#2f5d48', 0.1, '#1b3a2e']);
  noiseTile(tileIdx.dirt, '#6b5238', [0.12, '#7d6244', 0.1, '#57412c']);
  noiseTile(tileIdx.dirtDark, '#5c4630', [0.12, '#6b5238', 0.12, '#473522']);
  paintTile(tileIdx.grassTuft, (p) => {
    noiseTileColors(p, '#2f5d44', '#3a7050', '#254c38');
    for (const [x, y] of [[3, 9], [4, 8], [4, 9], [10, 5], [11, 4], [11, 5], [7, 12], [8, 11], [8, 12]]) p(x, y, C('#5fa06a'));
    for (const [x, y] of [[4, 10], [11, 6], [8, 13]]) p(x, y, C('#254c38'));
  });
  paintTile(tileIdx.grassFlower, (p) => {
    noiseTileColors(p, '#2f5d44', '#3a7050', '#254c38');
    for (const [x, y, c] of [[3, 4, '#f2d06b'], [4, 5, '#fff0b0'], [10, 9, '#f08a9a'], [11, 10, '#ffd0d8'], [12, 8, '#9ad0ff'], [6, 12, '#f2d06b']]) p(x, y, C(c));
  });
  paintTile(tileIdx.flowers, (p) => {
    noiseTileColors(p, '#34684a', '#3f7a54', '#254c38');
    for (const [x, y, c] of [[2, 3, '#f2d06b'], [3, 4, '#fff0b0'], [7, 2, '#f08a9a'], [8, 3, '#ffc0c8'], [12, 6, '#b79cff'], [13, 7, '#e0d4ff'], [4, 10, '#9ad0ff'], [5, 11, '#d4ecff'], [10, 12, '#f2d06b'], [11, 13, '#fff0b0']]) p(x, y, C(c));
    for (const [x, y] of [[2, 5], [7, 4], [12, 8], [4, 12], [10, 14]]) p(x, y, C('#2a5a3a'));
  });
  paintTile(tileIdx.cobble, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#3a4058'));
    // 不规则石板
    const rows = [[0, 0, 7, 5], [8, 0, 8, 5], [0, 6, 4, 4], [5, 6, 6, 4], [12, 6, 4, 4], [0, 11, 8, 5], [9, 11, 7, 5]];
    for (const [x, y, w, h] of rows) {
      rect(tileset, tileBuf(tileIdx.cobble).ox + x + 1, tileBuf(tileIdx.cobble).oy + y + 1, w - 2, h - 2, C('#4a526e'));
      rect(tileset, tileBuf(tileIdx.cobble).ox + x + 1, tileBuf(tileIdx.cobble).oy + y + 1, w - 2, 1, C('#5c6688'));
    }
  });
  paintTile(tileIdx.cobbleDark, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#2e3448'));
    const rows = [[0, 4, 6, 5], [7, 0, 5, 5], [13, 0, 3, 5], [0, 10, 4, 5], [5, 10, 5, 5], [11, 10, 5, 5], [12, 6, 4, 3]];
    for (const [x, y, w, h] of rows) {
      const { ox, oy } = tileBuf(tileIdx.cobbleDark);
      rect(tileset, ox + x + 1, oy + y + 1, w - 2, h - 2, C('#3c4460'));
      rect(tileset, ox + x + 1, oy + y + 1, w - 2, 1, C('#4c5678'));
    }
  });
  noiseTile(tileIdx.stone, '#565c78', [0.1, '#666e8e', 0.1, '#454a62']);
  paintTile(tileIdx.stoneDark, (p) => {
    noiseTileColors(p, '#454a62', '#565c78', '#343850');
    for (let x = 0; x < 16; x++) { p(x, 0, C('#2c3044')); p(x, 8, C('#33374e')); }
    for (let y = 0; y < 16; y++) { p(0, y, C('#2c3044')); p(8, y, C('#33374e')); }
  });
  paintTile(tileIdx.water, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x + 5, y + 7);
      p(x, y, C(h < 0.15 ? '#2e6ea8' : '#245a90'));
    }
    for (const [x, y] of [[2, 4], [3, 4], [4, 5], [9, 10], [10, 10], [11, 11], [12, 2], [13, 3]]) p(x, y, C('#5fa8dc'));
  });
  paintTile(tileIdx.waterDeep, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#1b4474'));
    for (const [x, y] of [[4, 6], [5, 6], [6, 7], [11, 2], [12, 3]]) p(x, y, C('#3a7ab0'));
    for (const [x, y] of [[2, 12], [3, 13], [10, 12]]) p(x, y, C('#142f57'));
  });
  paintTile(tileIdx.bridge, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#8a653c'));
    for (let y = 0; y < 16; y += 4) {
      for (let x = 0; x < 16; x++) p(x, y, C('#5e4126'));
    }
    for (const x of [0, 15]) for (let y = 0; y < 16; y++) p(x, y, C('#4a3019'));
    for (const [x, y] of [[3, 2], [10, 6], [6, 10], [12, 14]]) p(x, y, C('#a67c4c'));
    for (let y = 0; y < 16; y++) p(8, y, C('#6f4e2c'));
  });
  paintTile(tileIdx.sand, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x + 33, y + 71);
      p(x, y, C(h < 0.12 ? '#d4b274' : h > 0.88 ? '#a88a58' : '#bfa068'));
    }
  });
  paintTile(tileIdx.herbSoil, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x + 3, y + 19);
      p(x, y, C(h < 0.15 ? '#5a3f2a' : h > 0.9 ? '#3b2819' : '#4a3422'));
    }
    for (const y of [3, 8, 13]) for (let x = 0; x < 16; x++) p(x, y, C('#392617'));
  });
  paintTile(tileIdx.herbCrop, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#4a3422'));
    for (const [x, y] of [[4, 6], [11, 6], [7, 11], [13, 12]]) {
      p(x, y, C('#3f8f5a')); p(x + 1, y, C('#3f8f5a')); p(x, y - 1, C('#6fd38a')); p(x + 1, y - 1, C('#6fd38a'));
      p(x, y - 2, C('#d8ffd0')); p(x + 1, y - 2, C('#9ff0b0')); p(x, y - 3, C('#f0fff0'));
    }
  });
  paintTile(tileIdx.cropWheat, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#4a3422'));
    for (const x of [2, 5, 8, 11, 14]) {
      for (let y = 5; y < 15; y++) p(x, y, C(y < 8 ? '#d8b24a' : '#8f7a36'));
      p(x, 4, C('#f2d06b')); p(x + 1, 6, C('#f2d06b')); p(x, 7, C('#b8963a'));
    }
  });
  paintTile(tileIdx.ruinFloor, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const h = hash(x + 61, y + 23);
      p(x, y, C(h < 0.15 ? '#565070' : h > 0.9 ? '#3a3550' : '#474260'));
    }
    for (let x = 0; x < 16; x++) p(x, 7, C('#2e2a42'));
    for (let y = 0; y < 16; y++) p(7, y, C('#3a3550'));
    for (const [x, y] of [[2, 2], [12, 3], [4, 12], [10, 11]]) p(x, y, C('#6a6490'));
  });
  paintTile(tileIdx.woodFloor, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#7a5a3a'));
    for (let x = 0; x < 16; x += 5) for (let y = 0; y < 16; y++) p(x, y, C('#5c4128'));
    for (let y = 0; y < 16; y += 8) for (let x = 0; x < 16; x++) p(x, y, C('#5c4128'));
  });
  paintTile(tileIdx.voidA, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, C('#0a0912'));
    for (let y = 0; y < 16; y += 8) for (let x = 0; x < 16; x += 8) p(x, y, C('#1c1a30'));
    rect(tileset, tileBuf(tileIdx.voidA).ox + 3, tileBuf(tileIdx.voidA).oy + 3, 10, 10, C('#11101e'));
    rect(tileset, tileBuf(tileIdx.voidA).ox + 7, tileBuf(tileIdx.voidA).oy + 7, 2, 2, C('#ff5fd2'));
  });
  paintTile(tileIdx.voidB, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      p(x, y, ((x >> 2) + (y >> 2)) % 2 === 0 ? C('#141222') : C('#0c0b16'));
    }
    const { ox, oy } = tileBuf(tileIdx.voidB);
    rect(tileset, ox + 5, oy + 2, 2, 4, C('#7fe7ff'));
    rect(tileset, ox + 9, oy + 9, 4, 2, C('#ff5fd2'));
    rect(tileset, ox + 2, oy + 11, 3, 2, C('#3b3560'));
  });
  paintTile(tileIdx.voidEdge, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) p(x, y, ((x + y) % 8 < 4 ? C('#191727') : C('#0e0d18')));
    for (let x = 0; x < 16; x++) { p(x, 0, C('#3b3560')); p(x, 15, C('#3b3560')); }
    for (let y = 0; y < 16; y++) { p(0, y, C('#3b3560')); p(15, y, C('#3b3560')); }
    const { ox, oy } = tileBuf(tileIdx.voidEdge);
    rect(tileset, ox + 2, oy + 2, 2, 2, C('#7fe7ff'));
    rect(tileset, ox + 12, oy + 12, 2, 2, C('#ff5fd2'));
  });
  paintTile(tileIdx.rune, (p) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 6.4 && d < 7.6) p(x, y, C('#7fe7ff'));
      else if (d < 2.2) p(x, y, C('#e8fdff'));
      else p(x, y, C('#3a4f9c'));
    }
    const { ox, oy } = tileBuf(tileIdx.rune);
    for (const [x, y] of [[7, 2], [12, 7], [7, 12], [2, 7]]) rect(tileset, ox + x, oy + y, 2, 2, C('#ff7ad9'));
  });
  return tileset;
}
