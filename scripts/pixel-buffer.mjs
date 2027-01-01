// 程序化像素绘制基础层：RGBA 像素缓冲图元与无依赖 PNG 编码器。
// 公开入口：writePng(file, buf)、makeBuf、C、px、rect、ellipse、line、
//           mirrorFrame、tintFrame、scaleNearest、blit、fillBuf、hash。
// 协议：buf = { w, h, data: Uint8Array(w*h*4) }，像素为 RGBA，alpha 0-255；颜色为 [r,g,b,a]。
// 副作用：仅 writePng 写单个 PNG 文件；其余函数只修改调用方传入的缓冲。
// 依赖：node:fs、node:zlib；不依赖任何业务模块（无反向依赖）。
// 状态：CRC_TABLE 为模块内只读常量，不持有跨调用可变状态。
import fs from 'node:fs';
import zlib from 'node:zlib';

// ---------------- PNG encoder ----------------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
export function encodePng(buf) {
  const { w, h, data } = buf;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return png;
}
export function writePng(file, buf) {
  fs.writeFileSync(file,encodePng(buf));
}

// ---------------- pixel buffer helpers ----------------
export function makeBuf(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}
export function C(hex, a = 1) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, Math.round(a * 255)];
}
export function px(buf, x, y, c) {
  if (x < 0 || y < 0 || x >= buf.w || y >= buf.h) return;
  const i = (y * buf.w + x) * 4;
  if (c[3] >= 255 || buf.data[i + 3] === 0) {
    buf.data[i] = c[0];
    buf.data[i + 1] = c[1];
    buf.data[i + 2] = c[2];
    buf.data[i + 3] = c[3];
  } else {
    const a = c[3] / 255;
    const da = buf.data[i + 3] / 255;
    const oa = a + da * (1 - a);
    buf.data[i] = Math.round((c[0] * a + buf.data[i] * da * (1 - a)) / oa);
    buf.data[i + 1] = Math.round((c[1] * a + buf.data[i + 1] * da * (1 - a)) / oa);
    buf.data[i + 2] = Math.round((c[2] * a + buf.data[i + 2] * da * (1 - a)) / oa);
    buf.data[i + 3] = Math.round(oa * 255);
  }
}
export function rect(buf, x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) px(buf, xx, yy, c);
}
export function ellipse(buf, cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx + 0.01) + (y * y) / (ry * ry + 0.01) <= 1) px(buf, cx + x, cy + y, c);
    }
  }
}
export function line(buf, x0, y0, x1, y1, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    px(buf, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
export function mirrorFrame(buf, ox, oy, fw, fh) {
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < Math.floor(fw / 2); x++) {
      const a = ((oy + y) * buf.w + (ox + x)) * 4;
      const b = ((oy + y) * buf.w + (ox + fw - 1 - x)) * 4;
      for (let k = 0; k < 4; k++) {
        const t = buf.data[a + k];
        buf.data[a + k] = buf.data[b + k];
        buf.data[b + k] = t;
      }
    }
  }
}
export function tintFrame(buf, ox, oy, fw, fh, rgb, alpha) {
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const i = ((oy + y) * buf.w + ox + x) * 4;
      if (buf.data[i + 3] === 0) continue;
      buf.data[i] = Math.min(255, Math.round(buf.data[i] * (1 - alpha) + rgb[0] * alpha));
      buf.data[i + 1] = Math.min(255, Math.round(buf.data[i + 1] * (1 - alpha) + rgb[1] * alpha));
      buf.data[i + 2] = Math.min(255, Math.round(buf.data[i + 2] * (1 - alpha) + rgb[2] * alpha));
    }
  }
}
export function scaleNearest(buf, s) {
  const out = makeBuf(buf.w * s, buf.h * s);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const si = (((y / s) | 0) * buf.w + ((x / s) | 0)) * 4;
      const di = (y * out.w + x) * 4;
      for (let k = 0; k < 4; k++) out.data[di + k] = buf.data[si + k];
    }
  }
  return out;
}
export function blit(dst, src, ox, oy, scale = 1) {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const si = (y * src.w + x) * 4;
      if (src.data[si + 3] === 0) continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const di = ((oy + y * scale + sy) * dst.w + ox + x * scale + sx) * 4;
          for (let k = 0; k < 4; k++) dst.data[di + k] = src.data[si + k];
        }
      }
    }
  }
}
export function fillBuf(w, h, hex) {
  const b = makeBuf(w, h);
  const c = C(hex);
  for (let i = 0; i < w * h; i++) {
    b.data[i * 4] = c[0]; b.data[i * 4 + 1] = c[1]; b.data[i * 4 + 2] = c[2]; b.data[i * 4 + 3] = 255;
  }
  return b;
}
export function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
