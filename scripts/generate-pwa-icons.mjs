// 生成 PWA 图标（像素风宝剑徽标，和 index.html 内联 favicon 同一套配色）。
// 用法：node scripts/generate-pwa-icons.mjs → 写入 public/icons/
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "public/icons");

const PALETTE = {
  ".": [14, 16, 36], // 底色 #0e1024
  "#": [38, 44, 82], // 边框 #262c52
  G: [240, 199, 90], // 金色 #f0c75a
  L: [255, 241, 189], // 高光 #fff1bd
  B: [168, 107, 44], // 剑柄棕 #a86b2c
  C: [127, 231, 255], // 青色 #7fe7ff
  c: [63, 159, 191], // 深青 #3f9fbf
  P: [255, 156, 207], // 粉色 #ff9ccf
};

// 16×16 像素画：15 列里 x=7,8 是剑身，y=7,8 是护手，y=12,13 是剑柄，y=14 是剑首。
const ART = [
  "################",
  "#......LG......#",
  "#......LG...P..#",
  "#..C...LG......#",
  "#......LG......#",
  "#......LG......#",
  "#......LG......#",
  "#..CCCCCCCCCC..#",
  "#..CccccccccC..#",
  "#......LG......#",
  "#......LG......#",
  "#......LG..c...#",
  "#......BB......#",
  "#......BB......#",
  "#.....GLLG.....#",
  "################",
];

function artAt(x, y) {
  const row = ART[y];
  if (!row) return ".";
  const ch = row[x];
  return ch && ch !== " " ? ch : ".";
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, pixelAt) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  let pos = 0;
  for (let y = 0; y < height; y++) {
    raw[pos++] = 0; // filter: none
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixelAt(x, y);
      raw[pos++] = r;
      raw[pos++] = g;
      raw[pos++] = b;
      raw[pos++] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** 普通图标：16×16 像素画铺满 → size×size。 */
function renderIcon(size) {
  const scale = size / 16;
  return encodePng(size, size, (x, y) => {
    const gx = Math.min(15, Math.floor(x / scale));
    const gy = Math.min(15, Math.floor(y / scale));
    const ch = artAt(gx, gy);
    if (ch === "#") return PALETTE["."];
    return PALETTE[ch] ?? PALETTE["."];
  });
}

/** Maskable 图标：32×32 网格，徽标 16×16 居中（占 50%，落在 80% 安全圆内），四周纯底色。 */
function renderMaskableIcon(size) {
  const scale = size / 32;
  return encodePng(size, size, (x, y) => {
    const gx = Math.min(31, Math.floor(x / scale));
    const gy = Math.min(31, Math.floor(y / scale));
    const ax = gx - 8;
    const ay = gy - 8;
    if (ax >= 0 && ax < 16 && ay >= 0 && ay < 16) {
      const ch = artAt(ax, ay);
      if (ch === "#") return PALETTE["."];
      return PALETTE[ch] ?? PALETTE["."];
    }
    return PALETTE["."];
  });
}

mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, "icon-192.png"), renderIcon(192));
writeFileSync(resolve(outDir, "icon-512.png"), renderIcon(512));
writeFileSync(resolve(outDir, "icon-maskable-512.png"), renderMaskableIcon(512));
writeFileSync(resolve(outDir, "apple-touch-icon.png"), renderIcon(180));
console.log("PWA icons written to public/icons");
