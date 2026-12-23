// 程序化像素资产生成脚本（原创绘制，无外部素材）。
// 运行：node scripts/generate-assets.mjs
// 输出：public/assets/sprites/*.png, public/assets/ui/*.png, public/assets/tiles/tileset.png
//       以及 .shots/preview-*.png 放大预览用于逐帧检查。
// 注意：只写 public/assets/{sprites,ui,tiles} 与 src/asset-meta.json；不触碰 public/assets/ai/
//       （豆包生成的角色/环境 AI 成品，由 scripts/ai-art/* 管线维护，pnpm assets 不会冲掉 AI 美术）。
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_SPRITES = path.join(ROOT, 'public/assets/sprites');
const OUT_UI = path.join(ROOT, 'public/assets/ui');
const OUT_TILES = path.join(ROOT, 'public/assets/tiles');
const OUT_SHOTS = path.join(ROOT, '.shots');
for (const d of [OUT_SPRITES, OUT_UI, OUT_TILES, OUT_SHOTS]) fs.mkdirSync(d, { recursive: true });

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
function writePng(file, buf) {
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
  fs.writeFileSync(file, png);
}

// ---------------- pixel buffer helpers ----------------
function makeBuf(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}
function C(hex, a = 1) {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, Math.round(a * 255)];
}
function px(buf, x, y, c) {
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
function rect(buf, x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) px(buf, xx, yy, c);
}
function ellipse(buf, cx, cy, rx, ry, c) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx + 0.01) + (y * y) / (ry * ry + 0.01) <= 1) px(buf, cx + x, cy + y, c);
    }
  }
}
function line(buf, x0, y0, x1, y1, c) {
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
function mirrorFrame(buf, ox, oy, fw, fh) {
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
function tintFrame(buf, ox, oy, fw, fh, rgb, alpha) {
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
function scaleNearest(buf, s) {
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
function blit(dst, src, ox, oy, scale = 1) {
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
function fillBuf(w, h, hex) {
  const b = makeBuf(w, h);
  const c = C(hex);
  for (let i = 0; i < w * h; i++) {
    b.data[i * 4] = c[0]; b.data[i * 4 + 1] = c[1]; b.data[i * 4 + 2] = c[2]; b.data[i * 4 + 3] = 255;
  }
  return b;
}
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---------------- sprite sheet schema ----------------
// 帧 24x32，4 行方向（下/上/左/右），16 列动作：
// 0-3 行走 | 4-5 待机 | 6-9 攻击 | 10-13 施法 | 14-15 受击
const FRAME_W = 24, FRAME_H = 32, COLS = 16, ROWS = 4;
const ROWS_ORDER = ['down', 'up', 'left', 'right'];
const COL = { walk: 0, idle: 4, attack: 6, cast: 10, hurt: 14 };

// ---------------- humanoid generator ----------------
const BASE_POSE_WALK = [0, 1, 2, 3];

function drawLegs(buf, ox, oy, dir, f, cfg, special) {
  const pants = cfg.legs, pantsD = cfg.legsDark, boot = cfg.boots, sole = cfg.sole;
  let liftL = 0, liftR = 0, swing = 0;
  if (special.pose === 'walk') {
    if (dir === 'right') swing = f === 1 ? 1 : f === 3 ? -1 : 0;
    else {
      liftL = f === 1 ? 1 : 0;
      liftR = f === 3 ? 1 : 0;
    }
  }
  const drawLeg = (x, lift, dark) => {
    const p = dark ? pantsD : pants;
    rect(buf, ox + x, oy + 20, 3, 5 - lift, p);
    rect(buf, ox + x, oy + 25 - lift, 3, 3, boot);
    rect(buf, ox + x, oy + 27 - lift, 3, 1, sole);
  };
  if (dir === 'right') {
    drawLeg(10 - swing, 0, true);
    drawLeg(12 + swing, 0, false);
  } else {
    drawLeg(9, liftL, false);
    drawLeg(13, liftR, false);
  }
}

function drawTorso(buf, ox, oy, dir, cfg, uy, armDY, armDX, special) {
  const body = cfg.body, bodyD = cfg.bodyDark, trim = cfg.trim;
  const y = oy + uy;
  // 披风（背后露出）
  if (cfg.cape && dir !== 'up') {
    rect(buf, ox + 6, y + 13, 12, 7, cfg.cape);
    rect(buf, ox + 6, y + 19, 12, 1, cfg.capeDark);
  }
  // 躯干
  rect(buf, ox + 7, y + 13, 10, 2, body);
  rect(buf, ox + 8, y + 15, 8, 5, body);
  // 右侧阴影 + 底边
  rect(buf, ox + 15, y + 13, 1, 6, bodyD);
  rect(buf, ox + 8, y + 19, 8, 1, bodyD);
  // 领口
  rect(buf, ox + 10, y + 13, 4, 1, trim);
  // 腰带
  rect(buf, ox + 8, y + 18, 8, 1, cfg.belt);
  rect(buf, ox + 11, y + 18, 2, 1, cfg.buckle);
  if (cfg.apron && dir !== 'up') {
    rect(buf, ox + 9, y + 15, 6, 5, cfg.apron);
    rect(buf, ox + 10, y + 16, 4, 1, cfg.apronDark);
  }
  if (cfg.cape && dir === 'up') {
    rect(buf, ox + 7, y + 13, 10, 7, cfg.cape);
    rect(buf, ox + 6, y + 13, 1, 6, cfg.capeDark);
    rect(buf, ox + 17, y + 13, 1, 6, cfg.capeDark);
    rect(buf, ox + 8, y + 19, 8, 1, cfg.capeDark);
    rect(buf, ox + 8, y + 20, 8, 1, trim);
  }
  // 手臂
  if (special.pose === 'attack' && special.extendedArm) {
    // 手臂前伸由武器/独立逻辑处理
  } else if (dir === 'right') {
    const ax = ox + 16 + armDX;
    rect(buf, ax, y + 14 + armDY, 2, 5, body);
    rect(buf, ax, y + 19 + armDY, 2, 2, cfg.armor ?? cfg.skin);
  } else {
    const lY = y + 14 + armDY;
    const rY = y + 14 - armDY;
    rect(buf, ox + 5, lY, 3, 5, body);
    rect(buf, ox + 5, lY + 5, 3, 2, cfg.armor ?? cfg.skin);
    rect(buf, ox + 16, rY, 3, 5, body);
    rect(buf, ox + 16, rY + 5, 3, 2, cfg.armor ?? cfg.skin);
  }
}

function drawHead(buf, ox, oy, dir, cfg, uy, special) {
  const y = oy + uy;
  const skin = cfg.skin, skinD = cfg.skinDark, hair = cfg.hair, hairL = cfg.hairLight, hairD = cfg.hairDark;
  const style = cfg.hairStyle;
  if (dir === 'down') {
    // 脖子
    rect(buf, ox + 11, y + 12, 2, 1, skinD);
    // 脸
    rect(buf, ox + 9, y + 7, 6, 5, skin);
    rect(buf, ox + 14, y + 7, 1, 5, skinD);
    // 头发
    rect(buf, ox + 8, y + 4, 8, 3, hair);
    rect(buf, ox + 8, y + 7, 1, 2, hair);
    rect(buf, ox + 15, y + 7, 1, 2, hair);
    rect(buf, ox + 10, y + 4, 3, 1, hairL);
    // 眼睛
    rect(buf, ox + 10, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    rect(buf, ox + 13, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    rect(buf, ox + 11, y + 10, 2, 1, skinD);
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 10, 5, cfg.helm);
      rect(buf, ox + 9, y + 4, 4, 1, cfg.helmLight);
      rect(buf, ox + 9, y + 8, 6, 1, C('#101322'));
      rect(buf, ox + 7, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 15, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 11, y + 5, 2, 3, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 6, y + 4, 12, 2, cfg.hat);
      rect(buf, ox + 6, y + 5, 12, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 2, 6, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 4, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 6, 1, cfg.trim);
      px(buf, ox + 14, y + 2, C('#fff3b0'));
    } else if (style === 'hood') {
      rect(buf, ox + 7, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 7, y + 3, 10, 2, cfg.hatDark);
      rect(buf, ox + 9, y + 7, 6, 4, skin);
      rect(buf, ox + 8, y + 6, 2, 3, hair);
      rect(buf, ox + 14, y + 6, 2, 3, hair);
      rect(buf, ox + 13, y + 8, 1, 2, C('#7ff6ff', 1));
      rect(buf, ox + 7, y + 12, 10, 1, cfg.trim);
      // 像素崩坏缺口
      rect(buf, ox + 16, y + 9, 1, 2, C('#ff5fd2'));
      rect(buf, ox + 6, y + 10, 1, 1, C('#7ff6ff'));
    } else if (style === 'bun') {
      rect(buf, ox + 10, y + 2, 4, 3, hair);
      rect(buf, ox + 11, y + 2, 2, 1, hairL);
      rect(buf, ox + 8, y + 7, 1, 3, hair);
      rect(buf, ox + 15, y + 7, 1, 3, hair);
    } else if (style === 'cap') {
      rect(buf, ox + 7, y + 3, 10, 3, cfg.hat);
      rect(buf, ox + 7, y + 5, 11, 1, cfg.hatDark);
      rect(buf, ox + 16, y + 2, 3, 1, C('#e2513f'));
      rect(buf, ox + 10, y + 10, 4, 1, hairD);
      // 小胡子
      rect(buf, ox + 10, y + 10, 4, 1, hair);
    } else if (style === 'wild') {
      // 无发 + 尖耳（哥布林）
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 9, y + 4, 3, 1, skinD);
      rect(buf, ox + 6, y + 6, 3, 2, skin);
      rect(buf, ox + 5, y + 6, 1, 1, skinD);
      rect(buf, ox + 15, y + 6, 3, 2, skin);
      rect(buf, ox + 18, y + 6, 1, 1, skinD);
      rect(buf, ox + 10, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 13, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 11, y + 10, 3, 1, C('#241a12'));
      px(buf, ox + 11, y + 10, C('#f4f0d8'));
      px(buf, ox + 13, y + 10, C('#f4f0d8'));
    } else {
      if (cfg.headband) rect(buf, ox + 8, y + 6, 8, 1, cfg.headband);
      if (cfg.moustache) rect(buf, ox + 10, y + 10, 4, 1, hair);
    }
  } else if (dir === 'up') {
    rect(buf, ox + 8, y + 4, 8, 8, hair);
    rect(buf, ox + 9, y + 4, 4, 1, hairL);
    rect(buf, ox + 8, y + 11, 8, 1, hairD);
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 10, 8, cfg.helm);
      rect(buf, ox + 9, y + 4, 4, 1, cfg.helmLight);
      rect(buf, ox + 11, y + 5, 2, 6, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 6, y + 4, 12, 2, cfg.hat);
      rect(buf, ox + 9, y + 2, 6, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 4, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 6, 1, cfg.trim);
    } else if (style === 'hood') {
      rect(buf, ox + 7, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 9, y + 3, 4, 1, cfg.hatDark);
      rect(buf, ox + 7, y + 12, 10, 1, cfg.trim);
      rect(buf, ox + 16, y + 9, 1, 2, C('#ff5fd2'));
    } else if (style === 'bun') {
      rect(buf, ox + 10, y + 2, 4, 3, hair);
      rect(buf, ox + 11, y + 2, 2, 1, hairL);
    } else if (style === 'cap') {
      rect(buf, ox + 7, y + 3, 10, 3, cfg.hat);
      rect(buf, ox + 7, y + 5, 11, 1, cfg.hatDark);
    } else if (style === 'wild') {
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 6, y + 6, 3, 2, skin);
      rect(buf, ox + 5, y + 6, 1, 1, skinD);
      rect(buf, ox + 15, y + 6, 3, 2, skin);
      rect(buf, ox + 18, y + 6, 1, 1, skinD);
      rect(buf, ox + 9, y + 6, 6, 1, skinD);
    } else if (cfg.headband) {
      rect(buf, ox + 8, y + 6, 8, 1, cfg.headband);
    }
  } else {
    // right 侧脸
    rect(buf, ox + 8, y + 7, 7, 5, skin);
    rect(buf, ox + 15, y + 7, 1, 5, skinD); // 鼻尖轮廓
    rect(buf, ox + 8, y + 4, 7, 3, hair);
    rect(buf, ox + 8, y + 7, 2, 4, hair);
    rect(buf, ox + 9, y + 4, 3, 1, hairL);
    px(buf, ox + 8, y + 9, skinD);
    rect(buf, ox + 12, y + 8, 1, 2, cfg.eye ?? C('#1b1626'));
    if (style === 'helmet') {
      rect(buf, ox + 7, y + 4, 9, 5, cfg.helm);
      rect(buf, ox + 9, y + 4, 3, 1, cfg.helmLight);
      rect(buf, ox + 11, y + 8, 5, 1, C('#101322'));
      rect(buf, ox + 7, y + 9, 2, 3, cfg.helm);
      rect(buf, ox + 11, y + 5, 2, 3, cfg.trim);
    } else if (style === 'hat') {
      rect(buf, ox + 5, y + 4, 13, 2, cfg.hat);
      rect(buf, ox + 5, y + 5, 13, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 2, 5, 2, cfg.hat);
      rect(buf, ox + 10, y + 1, 3, 1, cfg.hat);
      rect(buf, ox + 11, y + 0, 2, 1, cfg.hatDark);
      rect(buf, ox + 9, y + 4, 5, 1, cfg.trim);
      px(buf, ox + 15, y + 3, C('#fff3b0'));
    } else if (style === 'hood') {
      rect(buf, ox + 6, y + 3, 10, 9, cfg.hat);
      rect(buf, ox + 7, y + 3, 8, 2, cfg.hatDark);
      rect(buf, ox + 11, y + 7, 4, 4, skin);
      rect(buf, ox + 10, y + 6, 2, 3, hair);
      rect(buf, ox + 13, y + 8, 1, 2, C('#7ff6ff'));
      rect(buf, ox + 6, y + 12, 10, 1, cfg.trim);
    } else if (style === 'bun') {
      rect(buf, ox + 6, y + 2, 4, 3, hair);
      rect(buf, ox + 7, y + 2, 2, 1, hairL);
    } else if (style === 'cap') {
      rect(buf, ox + 6, y + 3, 11, 3, cfg.hat);
      rect(buf, ox + 10, y + 5, 9, 1, cfg.hatDark);
      rect(buf, ox + 17, y + 2, 3, 1, C('#e2513f'));
      rect(buf, ox + 12, y + 10, 3, 1, hair);
    } else if (style === 'wild') {
      rect(buf, ox + 9, y + 4, 6, 3, skin);
      rect(buf, ox + 7, y + 6, 3, 2, skin);
      rect(buf, ox + 6, y + 6, 1, 1, skinD);
      rect(buf, ox + 12, y + 8, 1, 1, C('#ff5a3c'));
      rect(buf, ox + 13, y + 10, 2, 1, C('#f4f0d8'));
    } else if (cfg.headband) {
      rect(buf, ox + 8, y + 6, 7, 1, cfg.headband);
    }
  }
}

function drawWeaponWalk(buf, ox, oy, dir, cfg, uy, armDY, armDX, special) {
  const acc = cfg.acc;
  if (!acc) return;
  const steel = C('#d7dcea'), steelD = C('#8f98b3'), wood = C('#7a5230'), woodD = C('#4d3320'), gold = C('#f0c75a');
  const y = oy + uy;
  if (acc === 'sword') {
    // 收在腰侧的短剑
    if (dir === 'right') {
      rect(buf, ox + 16, y + 19, 5, 2, steelD);
      rect(buf, ox + 21, y + 19, 2, 1, steel);
      rect(buf, ox + 15, y + 18, 2, 4, gold);
    } else {
      rect(buf, ox + 16, y + 20, 2, 6, steelD);
      rect(buf, ox + 16, y + 26, 2, 1, steel);
      rect(buf, ox + 15, y + 19, 4, 2, gold);
    }
  } else if (acc === 'spear') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 3, 2, 23, wood);
    rect(buf, ox + sx + 2, y + 3, 1, 23, woodD);
    rect(buf, ox + sx, y + 0, 2, 3, steel);
    rect(buf, ox + sx - 1, y + 2, 4, 1, steelD);
    if (special.pose === 'attack' && special.extendedArm) {
      // 突刺由 drawAttack 处理覆盖
    }
  } else if (acc === 'staff') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 5, 2, 21, wood);
    rect(buf, ox + sx + 2, y + 5, 1, 21, woodD);
    rect(buf, ox + sx, y + 2, 4, 3, C('#63d8ff'));
    rect(buf, ox + sx + 1, y + 2, 2, 2, C('#e8fdff'));
    px(buf, ox + sx - 1, y + 3, C('#63d8ff', 0.7));
    px(buf, ox + sx + 4, y + 3, C('#63d8ff', 0.7));
  } else if (acc === 'club') {
    const sx = dir === 'right' ? 18 : 17;
    rect(buf, ox + sx, y + 12, 2, 12, wood);
    rect(buf, ox + sx - 1, y + 7, 4, 6, wood);
    rect(buf, ox + sx, y + 8, 2, 2, woodD);
    px(buf, ox + sx + 1, y + 6, steelD);
  }
}

function drawAttack(buf, ox, oy, dir, cfg, f, special) {
  const uy = special.uy;
  const y = oy + uy;
  const steel = C('#dfe6f2'), steelL = C('#ffffff'), steelD = C('#8b95b3');
  const wood = C('#7a5230'), woodD = C('#4d3320'), gold = C('#f2c65a');
  const slash = C('#c8fbff', 0.95), slash2 = C('#7fe7ff', 0.8);
  const acc = cfg.acc ?? 'sword';

  if (dir === 'right') {
    const ax = ox + 16;
    if (f === 0) {
      // 蓄力：举剑于肩后
      rect(buf, ax, y + 13, 2, 4, cfg.body);
      rect(buf, ax, y + 17, 2, 2, cfg.skin);
      if (acc === 'spear') {
        rect(buf, ox + 15, y + 8, 2, 14, wood);
        rect(buf, ox + 14, y + 5, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ax, y + 6, 2, 14, wood);
        rect(buf, ox + 15, y + 3, 5, 4, C('#63d8ff'));
        rect(buf, ox + 16, y + 4, 3, 2, C('#e8fdff'));
      } else if (acc === 'club') {
        rect(buf, ax, y + 6, 3, 6, wood);
        rect(buf, ax + 1, y + 11, 2, 8, woodD);
      } else {
        rect(buf, ox + 16, y + 2, 2, 9, steel);
        rect(buf, ox + 15, y + 10, 5, 2, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
      }
    } else if (f === 1) {
      // 横扫
      rect(buf, ax, y + 12, 4, 2, cfg.body);
      rect(buf, ox + 20, y + 12, 2, 2, cfg.skin);
      if (acc === 'spear') {
        rect(buf, ox + 15, y + 12, 9, 2, wood);
        rect(buf, ox + 22, y + 11, 3, 4, steel);
        rect(buf, ox + 23, y + 12, 1, 2, steelL);
      } else if (acc === 'staff') {
        // 法杖点出光球
        rect(buf, ox + 16, y + 12, 7, 2, wood);
        ellipse(buf, ox + 21, y + 12, 2, 2, C('#7fe7ff', 0.85));
        px(buf, ox + 21, y + 12, C('#ffffff'));
      } else if (acc === 'club') {
        rect(buf, ox + 16, y + 11, 6, 3, wood);
        rect(buf, ox + 21, y + 10, 4, 5, wood);
        px(buf, ox + 23, y + 11, woodD);
      } else {
        rect(buf, ox + 18, y + 12, 5, 2, steel);
        rect(buf, ox + 22, y + 12, 2, 2, steelL);
        rect(buf, ox + 16, y + 10, 2, 6, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
        px(buf, ox + 21, y + 9, slash);
        px(buf, ox + 22, y + 10, slash2);
        px(buf, ox + 23, y + 11, slash2);
        px(buf, ox + 21, y + 17, slash);
        px(buf, ox + 22, y + 16, slash2);
      }
    } else if (f === 2) {
      // 下劈
      rect(buf, ax, y + 14, 3, 3, cfg.body);
      rect(buf, ox + 18, y + 16, 2, 2, cfg.skin);
      if (acc === 'spear') {
        line(buf, ox + 16, y + 14, ox + 23, y + 21, wood);
        rect(buf, ox + 21, y + 18, 3, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 16, y + 14, 2, 8, wood);
        ellipse(buf, ox + 18, y + 23, 3, 3, C('#7fe7ff', 0.8));
        rect(buf, ox + 17, y + 22, 2, 2, C('#ffffff'));
      } else if (acc === 'club') {
        rect(buf, ox + 17, y + 16, 3, 3, wood);
        rect(buf, ox + 18, y + 19, 4, 5, wood);
        rect(buf, ox + 19, y + 23, 3, 2, woodD);
      } else {
        line(buf, ox + 17, y + 15, ox + 22, y + 21, steel);
        line(buf, ox + 18, y + 15, ox + 23, y + 20, steelD);
        rect(buf, ox + 16, y + 13, 3, 3, gold);
        rect(buf, ox + 15, y + 12, 2, 2, wood);
        px(buf, ox + 20, y + 22, slash);
        px(buf, ox + 21, y + 21, slash2);
      }
    } else {
      // 收势
      rect(buf, ax, y + 14, 2, 5, cfg.body);
      rect(buf, ax, y + 19, 2, 2, cfg.skin);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 19, 2, 7, steel);
        rect(buf, ox + 16, y + 18, 4, 2, gold);
      }
    }
  } else if (dir === 'down') {
    if (f === 0) {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      rect(buf, ox + 16, y + 18, 2, 2, cfg.skin);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 3, 2, 9, steel);
        rect(buf, ox + 16, y + 12, 4, 2, gold);
      } else {
        rect(buf, ox + 17, y + 5, 2, 9, wood);
        if (acc === 'staff') { ellipse(buf, ox + 18, y + 3, 2, 2, C('#7fe7ff', 0.85)); }
      }
    } else if (f === 1) {
      // 身前横扫
      rect(buf, ox + 16, y + 15, 3, 2, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 10, y + 20, 9, 2, wood);
        rect(buf, ox + 18, y + 19, 3, 4, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 9, y + 19, 8, 2, wood);
        ellipse(buf, ox + 18, y + 20, 2, 2, C('#7fe7ff', 0.85));
      } else if (acc === 'club') {
        rect(buf, ox + 10, y + 19, 7, 3, wood);
        rect(buf, ox + 16, y + 18, 4, 5, wood);
      } else {
        rect(buf, ox + 8, y + 20, 10, 2, steel);
        rect(buf, ox + 16, y + 19, 3, 4, gold);
        px(buf, ox + 7, y + 19, slash2);
        px(buf, ox + 8, y + 18, slash);
        px(buf, ox + 18, y + 22, slash2);
      }
    } else if (f === 2) {
      rect(buf, ox + 15, y + 15, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 12, y + 16, 2, 12, wood);
        rect(buf, ox + 11, y + 26, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 12, y + 16, 2, 8, wood);
        ellipse(buf, ox + 13, y + 25, 3, 2, C('#7fe7ff', 0.8));
      } else if (acc === 'club') {
        rect(buf, ox + 11, y + 18, 4, 4, wood);
        rect(buf, ox + 10, y + 22, 6, 4, wood);
      } else {
        rect(buf, ox + 12, y + 19, 2, 9, steel);
        rect(buf, ox + 10, y + 18, 6, 2, gold);
        px(buf, ox + 10, y + 26, slash);
        px(buf, ox + 15, y + 25, slash2);
      }
    } else {
      rect(buf, ox + 16, y + 15, 2, 4, cfg.body);
      if (acc === 'sword') rect(buf, ox + 16, y + 20, 2, 6, steelD);
    }
  } else {
    // up
    if (f === 0) {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      if (acc === 'sword') {
        rect(buf, ox + 17, y + 3, 2, 9, steel);
        rect(buf, ox + 16, y + 12, 4, 2, gold);
      } else {
        rect(buf, ox + 17, y + 5, 2, 9, wood);
      }
    } else if (f === 1) {
      rect(buf, ox + 16, y + 10, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 8, y + 2, 10, 2, wood);
        rect(buf, ox + 17, y + 1, 3, 4, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 7, y + 2, 9, 2, wood);
        ellipse(buf, ox + 17, y + 2, 2, 2, C('#7fe7ff', 0.85));
      } else if (acc === 'club') {
        rect(buf, ox + 8, y + 2, 7, 3, wood);
        rect(buf, ox + 14, y + 1, 4, 5, wood);
      } else {
        rect(buf, ox + 8, y + 2, 9, 2, steel);
        rect(buf, ox + 15, y + 1, 3, 4, gold);
        px(buf, ox + 7, y + 1, slash2);
        px(buf, ox + 8, y + 0, slash);
        px(buf, ox + 17, y + 5, slash2);
      }
    } else if (f === 2) {
      rect(buf, ox + 16, y + 9, 2, 3, cfg.body);
      if (acc === 'spear') {
        rect(buf, ox + 12, y + 0, 2, 14, wood);
        rect(buf, ox + 11, y + 0, 4, 3, steel);
      } else if (acc === 'staff') {
        rect(buf, ox + 12, y + 4, 2, 9, wood);
        ellipse(buf, ox + 13, y + 1, 3, 2, C('#7fe7ff', 0.8));
      } else if (acc === 'club') {
        rect(buf, ox + 11, y + 4, 4, 4, wood);
        rect(buf, ox + 10, y + 0, 6, 4, wood);
      } else {
        rect(buf, ox + 12, y + 0, 2, 10, steel);
        rect(buf, ox + 10, y + 8, 6, 2, gold);
        px(buf, ox + 9, y + 2, slash2);
        px(buf, ox + 15, y + 1, slash);
      }
    } else {
      rect(buf, ox + 16, y + 14, 2, 4, cfg.body);
      if (acc === 'sword') rect(buf, ox + 17, y + 18, 2, 7, steelD);
    }
  }
}

function drawCast(buf, ox, oy, dir, cfg, f, special) {
  const y = oy + special.uy;
  const cyan = C('#7fe7ff', 0.9), cyanL = C('#e8fdff'), mag = C('#ff7ad9', 0.85);
  const r = 1 + f;
  let cx = ox + 12, cy = y + 20;
  if (dir === 'right') { cx = ox + 20; cy = y + 13; rect(buf, ox + 16, y + 13, 4, 2, cfg.body); }
  else if (dir === 'up') { cx = ox + 12; cy = y + 2; }
  // 法杖/法球随施法前移
  if (cfg.acc === 'staff') {
    if (dir === 'right') { rect(buf, ox + 16, y + 12, 4, 2, C('#7a5230')); }
    else { rect(buf, ox + 12, y + 12, 2, 6, C('#7a5230')); }
  }
  ellipse(buf, cx, cy, r + 1, r + 1, mag);
  ellipse(buf, cx, cy, r, r, cyan);
  if (f >= 1) ellipse(buf, cx, cy, Math.max(1, r - 1), Math.max(1, r - 1), cyanL);
  const spark = [[-3, -2], [3, -3], [4, 2], [-4, 3], [0, -5], [-2, 4]];
  for (let i = 0; i < Math.min(spark.length, 2 + f); i++) {
    px(buf, cx + spark[i][0], cy + spark[i][1], i % 2 ? cyan : C('#ffffff', 0.9));
  }
}

function drawHumanFrame(buf, ox, oy, dir, pose, f, cfg, col) {
  const special = { pose, uy: 0, extendedArm: false };
  if (pose === 'walk') {
    if (f % 2 === 1) special.uy = -1;
  } else if (pose === 'idle') {
    special.uy = f;
  } else if (pose === 'attack') {
    special.extendedArm = f === 1 || f === 2;
    if (f === 3) special.uy = 0;
  } else if (pose === 'cast') {
    special.extendedArm = true;
  } else if (pose === 'hurt') {
    special.uy = 0;
  }

  let armDY = 0, armDX = 0;
  if (pose === 'walk') {
    if (f === 1) armDY = 1;
    else if (f === 3) armDY = -1;
    if (dir === 'right') armDX = f === 1 ? -1 : f === 3 ? 1 : 0;
  }

  if (pose === 'attack') {
    drawLegs(buf, ox, oy, dir, 0, cfg, { pose: 'idle' });
    drawTorso(buf, ox, oy, dir, cfg, 0, 0, 0, { pose: 'attack', extendedArm: true });
    drawHead(buf, ox, oy, dir, cfg, 0, special);
    drawAttack(buf, ox, oy, dir, cfg, f, special);
  } else if (pose === 'cast') {
    drawLegs(buf, ox, oy, dir, 0, cfg, { pose: 'idle' });
    drawTorso(buf, ox, oy, dir, cfg, 0, 0, 0, { pose: 'attack', extendedArm: true });
    drawHead(buf, ox, oy, dir, cfg, 0, special);
    drawCast(buf, ox, oy, dir, cfg, f, special);
  } else {
    drawLegs(buf, ox, oy, dir, f, cfg, special);
    drawTorso(buf, ox, oy, dir, cfg, special.uy, armDY, armDX, special);
    drawHead(buf, ox, oy, dir, cfg, special.uy, special);
    drawWeaponWalk(buf, ox, oy, dir, cfg, special.uy, armDY, armDX, special);
  }
  if (pose === 'hurt') {
    tintFrame(buf, ox, oy, FRAME_W, FRAME_H, [255, 86, 86], f === 0 ? 0.5 : 0.28);
  }
  void col;
}

function makeHumanSheet(cfg) {
  const buf = makeBuf(FRAME_W * COLS, FRAME_H * ROWS);
  ROWS_ORDER.forEach((dir, row) => {
    const oy = row * FRAME_H;
    const put = (col, pose, f) => {
      const ox = col * FRAME_W;
      drawHumanFrame(buf, ox, oy, dir === 'left' ? 'right' : dir, pose, f, cfg);
      if (dir === 'left') mirrorFrame(buf, ox, oy, FRAME_W, FRAME_H);
    };
    for (let f = 0; f < 4; f++) put(COL.walk + f, 'walk', f);
    for (let f = 0; f < 2; f++) put(COL.idle + f, 'idle', f);
    for (let f = 0; f < 4; f++) put(COL.attack + f, 'attack', f);
    for (let f = 0; f < 4; f++) put(COL.cast + f, 'cast', f);
    for (let f = 0; f < 2; f++) put(COL.hurt + f, 'hurt', f === 0 ? 0 : 1);
  });
  return buf;
}

// ---------------- slime generator ----------------
function makeSlimeSheet(cfg) {
  const buf = makeBuf(FRAME_W * COLS, FRAME_H * ROWS);
  ROWS_ORDER.forEach((dir, row) => {
    const oy = row * FRAME_H;
    const put = (col, pose, f) => {
      const ox = col * FRAME_W;
      // 压扁/拉伸参数
      let rx = 7, ry = 5, cy = 23, dx = 0, dy = 0;
      if (pose === 'walk') {
        const k = [0, 1, 0, 2][f];
        if (k === 1) { rx = 8; ry = 4; cy = 24; dx = -1; }
        if (k === 2) { rx = 6; ry = 6; cy = 22; dx = 1; }
      } else if (pose === 'idle') {
        if (f === 1) { rx = 7; ry = 4; cy = 24; }
      } else if (pose === 'attack') {
        if (f === 0) { ry = 4; cy = 24; rx = 8; }
        if (f === 1) { ry = 6; cy = 22; rx = 7; }
        if (f === 2) { ry = 6; cy = 22; rx = 6; dx = dir === 'left' ? -3 : dir === 'right' ? 3 : 0; }
        if (f === 3) { ry = 4; cy = 24; rx = 8; }
      } else if (pose === 'cast') {
        ry = 5 + (f % 2); cy = 24 - (f % 2);
      }
      const cx = 12 + dx;
      // 阴影由引擎绘制；这里画身体
      ellipse(buf, ox + cx, oy + cy, rx, ry, cfg.body);
      ellipse(buf, ox + cx, oy + cy - 1, Math.max(1, rx - 2), Math.max(1, ry - 2), cfg.bodyLight);
      // 底部深色
      rect(buf, ox + cx - rx + 1, oy + cy + ry - 1, rx * 2 - 2, 1, cfg.bodyDark);
      // 高光
      rect(buf, ox + cx - rx + 2, oy + cy - ry + 1, 2, 1, cfg.highlight);
      px(buf, ox + cx - rx + 1, oy + cy - ry + 2, cfg.highlight);
      // 眼睛
      const eyeY = oy + cy - 1;
      if (dir === 'down') {
        rect(buf, ox + cx - 3, eyeY, 2, 2, C('#ffffff'));
        rect(buf, ox + cx + 2, eyeY, 2, 2, C('#ffffff'));
        rect(buf, ox + cx - 3, eyeY + 1, 1, 1, C('#14221c'));
        rect(buf, ox + cx + 2, eyeY + 1, 1, 1, C('#14221c'));
        if (pose === 'attack' && f === 2) rect(buf, ox + cx - 1, eyeY + 2, 3, 2, C('#14221c'));
      } else if (dir === 'right') {
        rect(buf, ox + cx + 1, eyeY, 2, 2, C('#ffffff'));
        px(buf, ox + cx + 2, eyeY + 1, C('#14221c'));
        rect(buf, ox + cx - 2, eyeY, 1, 2, C('#ffffff'));
      } else if (dir === 'left') {
        rect(buf, ox + cx - 3, eyeY, 2, 2, C('#ffffff'));
        px(buf, ox + cx - 3, eyeY + 1, C('#14221c'));
        rect(buf, ox + cx + 1, eyeY, 1, 2, C('#ffffff'));
      } else {
        // 背面：无眼，加背部亮斑
        rect(buf, ox + cx - 2, oy + cy - 2, 3, 2, cfg.highlight);
      }
      if (pose === 'cast') {
        const cy2 = oy + 12 - f;
        ellipse(buf, ox + cx, cy2, 2 + (f % 2), 2, C('#7fe7ff', 0.8));
        px(buf, ox + cx, cy2, C('#ffffff'));
      }
      if (pose === 'hurt') tintFrame(buf, ox, oy, FRAME_W, FRAME_H, [255, 86, 86], 0.45);
    };
    for (let f = 0; f < 4; f++) put(COL.walk + f, 'walk', f);
    for (let f = 0; f < 2; f++) put(COL.idle + f, 'idle', f);
    for (let f = 0; f < 4; f++) put(COL.attack + f, 'attack', f);
    for (let f = 0; f < 4; f++) put(COL.cast + f, 'cast', f);
    for (let f = 0; f < 2; f++) put(COL.hurt + f, 'hurt', f);
  });
  return buf;
}

// ---------------- 角色配色 ----------------
const humans = {
  hero: {
    skin: C('#f3c9a0'), skinDark: C('#d09a72'), hair: C('#26243a'), hairLight: C('#484d78'), hairDark: C('#171524'),
    hairStyle: 'short', headband: C('#59d6f2'), eye: C('#1d2544'),
    body: C('#3350b8'), bodyDark: C('#22347c'), trim: C('#7fe7ff'), belt: C('#5b3a24'), buckle: C('#f0c75a'),
    legs: C('#2a2f52'), legsDark: C('#1e223d'), boots: C('#191826'), sole: C('#0e0d16'),
    cape: C('#2b3f95'), capeDark: C('#1d2c6d'), acc: 'sword',
  },
  villager: {
    skin: C('#eac39a'), skinDark: C('#c3926b'), hair: C('#6b4326'), hairLight: C('#94623a'), hairDark: C('#442a17'),
    hairStyle: 'short', eye: C('#221a16'),
    body: C('#4e7d4a'), bodyDark: C('#345a34'), trim: C('#d8c281'), belt: C('#5b3a24'), buckle: C('#c9a25a'),
    legs: C('#6a5637'), legsDark: C('#4c3d26'), boots: C('#3a2a1c'), sole: C('#20160e'), acc: null,
  },
  guard: {
    skin: C('#e8bd92'), skinDark: C('#bf9169'), hair: C('#463225'), hairLight: C('#6a4c37'), hairDark: C('#2c1e15'),
    hairStyle: 'helmet', helm: C('#9aa7c4'), helmLight: C('#d4dcf0'), eye: C('#1a1d2b'),
    body: C('#a5373d'), bodyDark: C('#752428'), trim: C('#f0c75a'), belt: C('#3a2a20'), buckle: C('#f0c75a'),
    legs: C('#4a4f66'), legsDark: C('#33374a'), boots: C('#2b2a35'), sole: C('#15141c'),
    armor: C('#aab5cf'), acc: 'spear', cape: C('#8a2b32'), capeDark: C('#5f1c22'),
  },
  merchant: {
    skin: C('#efc59c'), skinDark: C('#c49570'), hair: C('#3b2a20'), hairLight: C('#5e4532'), hairDark: C('#261a13'),
    hairStyle: 'cap', hat: C('#8b3a4c'), hatDark: C('#5c2533'), eye: C('#1c1614'), moustache: true,
    body: C('#7a4f9c'), bodyDark: C('#54336e'), trim: C('#f0c75a'), belt: C('#3a2a20'), buckle: C('#f0c75a'),
    legs: C('#4a3a52'), legsDark: C('#332738'), boots: C('#2a1e24'), sole: C('#140e12'), acc: null,
  },
  mage: {
    skin: C('#f0cba8'), skinDark: C('#c79d7a'), hair: C('#9fd8ea'), hairLight: C('#d5f4ff'), hairDark: C('#5f9ab4'),
    hairStyle: 'hat', hat: C('#4b3a8f'), hatDark: C('#2f2463'), eye: C('#2b3f86'),
    body: C('#5a48a8'), bodyDark: C('#3c2f7c'), trim: C('#f0c75a'), belt: C('#2c2350'), buckle: C('#7fe7ff'),
    legs: C('#3b3170'), legsDark: C('#28204f'), boots: C('#221a3d'), sole: C('#120e24'),
    cape: C('#6b5cc4'), capeDark: C('#453a8f'), acc: 'staff',
  },
  innkeeper: {
    skin: C('#f1c8a2'), skinDark: C('#c99a74'), hair: C('#8f4a2e'), hairLight: C('#b96a45'), hairDark: C('#5e2e1c'),
    hairStyle: 'bun', eye: C('#231814'),
    body: C('#b0483f'), bodyDark: C('#7f2f2a'), trim: C('#f3dfb3'), belt: C('#5b3a24'), buckle: C('#d8b25e'),
    apron: C('#e9dcc0'), apronDark: C('#c8b896'),
    legs: C('#7d2f2b'), legsDark: C('#59201d'), boots: C('#3a261c'), sole: C('#1e130d'), acc: null,
  },
  awakened: {
    skin: C('#e6ecf5'), skinDark: C('#b9c4d6'), hair: C('#dff6ff'), hairLight: C('#ffffff'), hairDark: C('#8fb4c9'),
    hairStyle: 'hood', hat: C('#2f3a6e'), hatDark: C('#1d2447'), eye: C('#7ff6ff'),
    body: C('#3b4a9c'), bodyDark: C('#27316b'), trim: C('#ff7ad9'), belt: C('#1d2140'), buckle: C('#7ff6ff'),
    legs: C('#2e376e'), legsDark: C('#1f254c'), boots: C('#1a1d33'), sole: C('#0d0e1c'),
    cape: C('#39488f'), capeDark: C('#242e63'), acc: 'staff',
  },
  goblin: {
    skin: C('#77a94c'), skinDark: C('#4f7a30'), hair: C('#3c5a24'), hairLight: C('#5c8036'), hairDark: C('#2a3d18'),
    hairStyle: 'wild', eye: C('#ff5a3c'),
    body: C('#5c3d2a'), bodyDark: C('#3f291b'), trim: C('#d8c281'), belt: C('#2e1e13'), buckle: C('#d8c281'),
    legs: C('#4a3324'), legsDark: C('#33231a'), boots: C('#2a1c14'), sole: C('#150d09'), acc: 'club',
  },
};

const slimeCfg = {
  body: C('#5ccf6e'), bodyLight: C('#86e88c'), bodyDark: C('#2f8a4c'), highlight: C('#d4ffd6'),
};

// ---------------- 生成角色精灵表 ----------------
const sheets = {};
for (const [name, cfg] of Object.entries(humans)) {
  const sheet = name === 'goblin' ? makeHumanSheet(cfg) : makeHumanSheet(cfg);
  sheets[name] = sheet;
  writePng(path.join(OUT_SPRITES, `${name}.png`), sheet);
}
const slimeSheet = makeSlimeSheet(slimeCfg);
writePng(path.join(OUT_SPRITES, 'slime.png'), slimeSheet);
sheets.slime = slimeSheet;

// 预览：所有角色 第一列行走(下)放大 + 主角色整表
function previewSheet(name, buf, scale) {
  const big = scaleNearest(buf, scale);
  const bg = fillBuf(big.w + 16, big.h + 16, '#1a1c2c');
  blit(bg, big, 8, 8, 1);
  writePng(path.join(OUT_SHOTS, `preview-${name}.png`), bg);
}
previewSheet('hero', sheets.hero, 3);
previewSheet('slime', sheets.slime, 3);
{
  // 角色队列：每个角色 4 个方向行走帧，2 倍放大
  const names = ['hero', 'villager', 'guard', 'merchant', 'mage', 'innkeeper', 'awakened', 'goblin', 'slime'];
  const cell = 24 * 2, rowH = 32 * 2;
  const sheetW = 4 * cell, sheetH = names.length * rowH;
  const pv = fillBuf(sheetW + 16, sheetH + 16, '#1a1c2c');
  names.forEach((n, i) => {
    for (let d = 0; d < 4; d++) {
      const src = makeBuf(FRAME_W, FRAME_H);
      const sb = sheets[n];
      for (let y = 0; y < FRAME_H; y++) {
        for (let x = 0; x < FRAME_W; x++) {
          const si = ((d * FRAME_H + y) * sb.w + (1 * FRAME_W + x)) * 4;
          const di = (y * FRAME_W + x) * 4;
          for (let k = 0; k < 4; k++) src.data[di + k] = sb.data[si + k];
        }
      }
      blit(pv, src, 8 + d * cell, 8 + i * rowH, 2);
    }
  });
  writePng(path.join(OUT_SHOTS, 'preview-characters.png'), pv);
}

// ---------------- 头像生成 40x40 ----------------
const PORTRAIT = 40;
// 索引 0-7 沿用原角色；8-10 为三位商人的独立配色；11-15 为场景/地标专属头像
const portraitDefs = [
  ['hero', humans.hero],
  ['villager', humans.villager],
  ['guard', humans.guard],
  ['merchant', humans.merchant],
  ['mage', humans.mage],
  ['innkeeper', humans.innkeeper],
  ['awakened', humans.awakened],
  ['goblin', humans.goblin],
  ['mira', { ...humans.merchant, hat: C('#3f68b8'), hatDark: C('#28437a'), trim: C('#f0c75a'), body: C('#3553a8'), bodyDark: C('#22357a'), moustache: false, hair: C('#5b3a2a'), hairDark: C('#3a2418') }],
  ['balo', { ...humans.merchant, hat: C('#3f7a52'), hatDark: C('#285034'), trim: C('#f0c75a'), body: C('#5a6b3a'), bodyDark: C('#3c4a26'), moustache: true }],
  ['lily', { ...humans.merchant, hat: C('#a2404c'), hatDark: C('#6e2833'), trim: C('#f3dfb3'), body: C('#7a4f9c'), bodyDark: C('#54336e'), moustache: false, hair: C('#3b2a20'), hairDark: C('#261a13') }],
];
const portraitBuf = makeBuf(PORTRAIT * 4, PORTRAIT * 4);
portraitDefs.forEach(([name, cfg], idx) => {
  const ox = (idx % 4) * PORTRAIT;
  const oy = Math.floor(idx / 4) * PORTRAIT;
  // 背景圆/肩
  const bg = C('#232845');
  rect(portraitBuf, ox, oy, PORTRAIT, PORTRAIT, bg);
  rect(portraitBuf, ox, oy, PORTRAIT, 2, C('#2f3860'));
  // 肩膀
  rect(portraitBuf, ox + 5, oy + 31, 30, 9, cfg.body);
  rect(portraitBuf, ox + 5, oy + 31, 30, 2, cfg.bodyDark);
  rect(portraitBuf, ox + 16, oy + 28, 8, 5, cfg.skinDark);
  if (cfg.cape) {
    rect(portraitBuf, ox + 3, oy + 33, 5, 7, cfg.cape);
    rect(portraitBuf, ox + 32, oy + 33, 5, 7, cfg.cape);
  }
  if (cfg.apron) rect(portraitBuf, ox + 15, oy + 32, 10, 8, cfg.apron);
  // 头
  rect(portraitBuf, ox + 11, oy + 9, 18, 20, cfg.skin);
  rect(portraitBuf, ox + 27, oy + 9, 2, 20, cfg.skinDark);
  // 头发/帽子
  const hs = cfg.hairStyle;
  if (hs === 'helmet') {
    rect(portraitBuf, ox + 8, oy + 5, 24, 11, cfg.helm);
    rect(portraitBuf, ox + 12, oy + 5, 10, 2, cfg.helmLight);
    rect(portraitBuf, ox + 11, oy + 15, 18, 3, C('#101322'));
    rect(portraitBuf, ox + 8, oy + 18, 4, 10, cfg.helm);
    rect(portraitBuf, ox + 28, oy + 18, 4, 10, cfg.helm);
    rect(portraitBuf, ox + 19, oy + 6, 2, 9, cfg.trim);
  } else if (hs === 'hat') {
    rect(portraitBuf, ox + 3, oy + 11, 34, 5, cfg.hat);
    rect(portraitBuf, ox + 3, oy + 15, 34, 2, cfg.hatDark);
    rect(portraitBuf, ox + 13, oy + 4, 14, 8, cfg.hat);
    rect(portraitBuf, ox + 17, oy + 1, 8, 4, cfg.hat);
    rect(portraitBuf, ox + 20, oy + 0, 4, 2, cfg.hatDark);
    rect(portraitBuf, ox + 13, oy + 11, 14, 2, cfg.trim);
    rect(portraitBuf, ox + 10, oy + 16, 3, 7, cfg.hair);
    rect(portraitBuf, ox + 27, oy + 16, 3, 7, cfg.hair);
  } else if (hs === 'hood') {
    rect(portraitBuf, ox + 6, oy + 3, 28, 29, cfg.hat);
    rect(portraitBuf, ox + 9, oy + 4, 22, 4, cfg.hatDark);
    rect(portraitBuf, ox + 11, oy + 11, 18, 18, cfg.skin);
    rect(portraitBuf, ox + 10, oy + 8, 6, 8, cfg.hair);
    rect(portraitBuf, ox + 24, oy + 8, 6, 8, cfg.hair);
    // 崩坏像素
    rect(portraitBuf, ox + 29, oy + 20, 3, 5, C('#ff5fd2'));
    rect(portraitBuf, ox + 5, oy + 24, 3, 3, C('#7ff6ff'));
    rect(portraitBuf, ox + 32, oy + 8, 2, 4, C('#1a1c2c'));
  } else if (hs === 'bun') {
    rect(portraitBuf, ox + 9, oy + 4, 22, 9, cfg.hair);
    rect(portraitBuf, ox + 16, oy + 0, 8, 6, cfg.hair);
    rect(portraitBuf, ox + 18, oy + 1, 4, 2, cfg.hairLight);
    rect(portraitBuf, ox + 8, oy + 12, 4, 12, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 12, 4, 12, cfg.hair);
  } else if (hs === 'cap') {
    rect(portraitBuf, ox + 8, oy + 4, 24, 9, cfg.hat);
    rect(portraitBuf, ox + 8, oy + 12, 30, 3, cfg.hatDark);
    rect(portraitBuf, ox + 32, oy + 1, 6, 3, cfg.trim ?? C('#e2513f'));
    rect(portraitBuf, ox + 8, oy + 14, 4, 8, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 14, 4, 8, cfg.hair);
    if (cfg.moustache) {
      // 胡子
      rect(portraitBuf, ox + 15, oy + 24, 10, 2, cfg.hair);
      rect(portraitBuf, ox + 12, oy + 23, 4, 2, cfg.hair);
      rect(portraitBuf, ox + 24, oy + 23, 4, 2, cfg.hair);
    }
  } else if (hs === 'wild') {
    rect(portraitBuf, ox + 11, oy + 8, 18, 6, cfg.skin);
    rect(portraitBuf, ox + 12, oy + 8, 8, 2, cfg.skinDark);
    // 大耳朵
    rect(portraitBuf, ox + 1, oy + 13, 9, 6, cfg.skin);
    rect(portraitBuf, ox + 0, oy + 12, 3, 3, cfg.skinDark);
    rect(portraitBuf, ox + 30, oy + 13, 9, 6, cfg.skin);
    rect(portraitBuf, ox + 37, oy + 12, 3, 3, cfg.skinDark);
  } else {
    rect(portraitBuf, ox + 9, oy + 4, 22, 9, cfg.hair);
    rect(portraitBuf, ox + 12, oy + 4, 9, 2, cfg.hairLight);
    rect(portraitBuf, ox + 8, oy + 12, 4, 10, cfg.hair);
    rect(portraitBuf, ox + 28, oy + 12, 4, 10, cfg.hair);
    if (cfg.headband) rect(portraitBuf, ox + 11, oy + 11, 18, 3, cfg.headband);
  }
  // 眼睛
  const eyeY = oy + 19;
  if (hs !== 'goblin') {
    rect(portraitBuf, ox + 14, eyeY, 4, 5, C('#f6f8ff'));
    rect(portraitBuf, ox + 22, eyeY, 4, 5, C('#f6f8ff'));
    const iris = name === 'awakened' ? C('#3fe0ff') : name === 'mage' ? C('#5a78d8') : C('#2a3352');
    rect(portraitBuf, ox + 15, eyeY + 1, 2, 3, iris);
    rect(portraitBuf, ox + 23, eyeY + 1, 2, 3, iris);
    rect(portraitBuf, ox + 12, eyeY - 2, 6, 1, cfg.hairDark);
    rect(portraitBuf, ox + 22, eyeY - 2, 6, 1, cfg.hairDark);
  } else {
    rect(portraitBuf, ox + 14, eyeY, 4, 3, C('#ff5a3c'));
    rect(portraitBuf, ox + 22, eyeY, 4, 3, C('#ff5a3c'));
    rect(portraitBuf, ox + 15, eyeY + 1, 2, 1, C('#ffe9a8'));
    rect(portraitBuf, ox + 23, eyeY + 1, 2, 1, C('#ffe9a8'));
    rect(portraitBuf, ox + 16, oy + 25, 8, 2, C('#241a12'));
    rect(portraitBuf, ox + 17, oy + 25, 2, 1, C('#f4f0d8'));
    rect(portraitBuf, ox + 22, oy + 25, 2, 1, C('#f4f0d8'));
  }
  // 嘴
  if (hs !== 'goblin') rect(portraitBuf, ox + 18, oy + 26, 4, 1, cfg.skinDark);
  // 高光
  rect(portraitBuf, ox + 12, oy + 11, 4, 2, C('#ffffff', 0.12));
});

// 11-15：场景 / 地标专属头像（不再与艾拉共用白色方块脸）
function portraitCell(idx) {
  return { ox: (idx % 4) * PORTRAIT, oy: Math.floor(idx / 4) * PORTRAIT };
}
{
  // 11 腐朽地牢：石拱 + 门洞 + 紫色符文 + 幽光
  const { ox, oy } = portraitCell(11);
  rect(portraitBuf, ox, oy, 40, 40, C('#1b1d33'));
  rect(portraitBuf, ox, oy, 40, 2, C('#2c304a'));
  rect(portraitBuf, ox + 4, oy + 8, 8, 30, C('#6a7194'));
  rect(portraitBuf, ox + 28, oy + 8, 8, 30, C('#6a7194'));
  rect(portraitBuf, ox + 4, oy + 8, 8, 2, C('#98a0c0'));
  rect(portraitBuf, ox + 28, oy + 8, 8, 2, C('#98a0c0'));
  rect(portraitBuf, ox + 10, oy + 4, 20, 6, C('#6a7194'));
  rect(portraitBuf, ox + 14, oy + 2, 12, 4, C('#7f88ab'));
  rect(portraitBuf, ox + 12, oy + 10, 16, 28, C('#07060f'));
  rect(portraitBuf, ox + 14, oy + 24, 12, 3, C('#1a1630'));
  rect(portraitBuf, ox + 16, oy + 30, 8, 2, C('#241d44'));
  for (const [x, y] of [[6, 14], [31, 16], [8, 26], [29, 28], [17, 7], [22, 5]]) {
    rect(portraitBuf, ox + x, oy + y, 3, 2, C('#a06bff'));
    px(portraitBuf, ox + x + 1, oy + y - 2, C('#7fe7ff'));
  }
  rect(portraitBuf, ox + 18, oy + 16, 4, 6, C('#3b2a70'));
  px(portraitBuf, ox + 19, oy + 14, C('#ff7ad9'));
  px(portraitBuf, ox + 20, oy + 19, C('#7fe7ff'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a3f5c'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0e0d18'));
}
{
  // 12 古代石碑：石板 + 青色符文 + 青苔
  const { ox, oy } = portraitCell(12);
  rect(portraitBuf, ox, oy, 40, 40, C('#1e1a30'));
  rect(portraitBuf, ox, oy, 40, 2, C('#2f2a4a'));
  rect(portraitBuf, ox + 8, oy + 35, 24, 3, C('#0d0b18', 0.7));
  rect(portraitBuf, ox + 10, oy + 5, 20, 30, C('#3a3550'));
  rect(portraitBuf, ox + 12, oy + 7, 16, 26, C('#6a6490'));
  rect(portraitBuf, ox + 12, oy + 7, 4, 26, C('#8a84b0'));
  rect(portraitBuf, ox + 15, oy + 3, 10, 4, C('#5c567e'));
  rect(portraitBuf, ox + 17, oy + 11, 6, 2, C('#7fe7ff'));
  rect(portraitBuf, ox + 19, oy + 13, 2, 7, C('#7fe7ff'));
  rect(portraitBuf, ox + 16, oy + 22, 8, 2, C('#7fe7ff'));
  px(portraitBuf, ox + 21, oy + 10, C('#ff7ad9'));
  px(portraitBuf, ox + 16, oy + 25, C('#ff7ad9'));
  rect(portraitBuf, ox + 11, oy + 31, 6, 3, C('#3f6250'));
  rect(portraitBuf, ox + 26, oy + 27, 3, 3, C('#3f6250'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a3558'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0c0b14'));
}
{
  // 13 世界边缘裂隙：未加载棋盘格 + 青/品红故障像素
  const { ox, oy } = portraitCell(13);
  for (let y = 0; y < 40; y += 8) {
    for (let x = 0; x < 40; x += 8) {
      rect(portraitBuf, ox + x, oy + y, 8, 8, ((x / 8 + y / 8) % 2 === 0) ? C('#12101f') : C('#0b0a14'));
    }
  }
  rect(portraitBuf, ox + 18, oy + 2, 4, 36, C('#1d1a33'));
  rect(portraitBuf, ox + 19, oy + 6, 2, 26, C('#7fe7ff'));
  rect(portraitBuf, ox + 19, oy + 12, 2, 4, C('#ffffff'));
  for (const [x, y, w, h, c] of [
    [4, 8, 6, 2, '#ff5fd2'], [28, 12, 8, 2, '#7fe7ff'], [6, 24, 7, 2, '#7fe7ff'],
    [26, 28, 8, 2, '#ff5fd2'], [14, 18, 4, 2, '#ffffff'], [20, 32, 6, 1, '#ff5fd2'], [2, 16, 4, 1, '#7fe7ff'],
  ]) {
    rect(portraitBuf, ox + x, oy + y, w, h, C(c));
  }
  rect(portraitBuf, ox, oy, 40, 1, C('#3b3560'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0c0b15'));
}
{
  // 14 冒险者公会徽记：蓝金盾牌 + 剑
  const { ox, oy } = portraitCell(14);
  rect(portraitBuf, ox, oy, 40, 40, C('#151b3a'));
  rect(portraitBuf, ox, oy, 40, 2, C('#24305e'));
  rect(portraitBuf, ox + 9, oy + 6, 22, 24, C('#0c0a14'));
  rect(portraitBuf, ox + 11, oy + 8, 18, 20, C('#28437a'));
  rect(portraitBuf, ox + 11, oy + 8, 18, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 13, oy + 28, 14, 3, C('#28437a'));
  rect(portraitBuf, ox + 17, oy + 31, 6, 3, C('#28437a'));
  rect(portraitBuf, ox + 19, oy + 34, 2, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 19, oy + 10, 2, 16, C('#d7dcea'));
  rect(portraitBuf, ox + 17, oy + 18, 6, 2, C('#f0c75a'));
  rect(portraitBuf, ox + 19, oy + 25, 2, 5, C('#7a5230'));
  px(portraitBuf, ox + 14, oy + 12, C('#7fe7ff'));
  px(portraitBuf, ox + 26, oy + 12, C('#7fe7ff'));
  px(portraitBuf, ox + 20, oy + 14, C('#ffffff'));
  rect(portraitBuf, ox, oy, 40, 1, C('#3a4470'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0b0c18'));
}
{
  // 15 月影池塘：双月 + 水面倒影
  const { ox, oy } = portraitCell(15);
  rect(portraitBuf, ox, oy, 40, 40, C('#0e1230'));
  rect(portraitBuf, ox, oy, 40, 2, C('#1c2450'));
  ellipse(portraitBuf, ox + 12, oy + 11, 5, 5, C('#f2ecd0'));
  px(portraitBuf, ox + 14, oy + 9, C('#d4cba8'));
  px(portraitBuf, ox + 11, oy + 12, C('#d4cba8'));
  rect(portraitBuf, ox + 25, oy + 6, 8, 8, C('#cfe6ff'));
  rect(portraitBuf, ox + 27, oy + 8, 4, 4, C('#8fb6e6'));
  px(portraitBuf, ox + 26, oy + 7, C('#ffffff'));
  rect(portraitBuf, ox, oy + 19, 40, 3, C('#12251f'));
  for (let i = 0; i < 6; i++) rect(portraitBuf, ox + 2 + i * 6, oy + 16 - (i % 2) * 2, 4, 5, C('#16352a'));
  rect(portraitBuf, ox, oy + 22, 40, 18, C('#173f6e'));
  rect(portraitBuf, ox + 8, oy + 25, 8, 1, C('#bfe0ff'));
  rect(portraitBuf, ox + 22, oy + 27, 10, 1, C('#8fd0ff'));
  rect(portraitBuf, ox + 12, oy + 30, 14, 1, C('#bfe0ff'));
  rect(portraitBuf, ox + 6, oy + 33, 10, 1, C('#6fb0e0'));
  rect(portraitBuf, ox + 24, oy + 35, 8, 1, C('#6fb0e0'));
  rect(portraitBuf, ox, oy, 40, 1, C('#2f3a6e'));
  rect(portraitBuf, ox, oy + 39, 40, 1, C('#0a0d1c'));
}
writePng(path.join(OUT_UI, 'portraits.png'), portraitBuf);
{
  const big = scaleNearest(portraitBuf, 4);
  writePng(path.join(OUT_SHOTS, 'preview-portraits.png'), big);
}

// ---------------- 图标 16x16 x 16 ----------------
const ICON = 16;
const icons = makeBuf(ICON * 8, ICON * 2);
function iconCell(i) {
  return { ox: (i % 8) * ICON, oy: Math.floor(i / 8) * ICON };
}
function iconBorder(c) {
  const { ox, oy } = c;
  rect(icons, ox, oy, 16, 16, C('#141628'));
  rect(icons, ox, oy, 16, 1, C('#2b2f52'));
  rect(icons, ox, oy + 15, 16, 1, C('#0c0d1a'));
}
const outline = C('#0e0b16'), gold = C('#f0c75a'), silver = C('#d7dcea');
const ico = {
  0: (c) => { // 心
    const { ox, oy } = c;
    ellipse(icons, ox + 5, oy + 5, 4, 4, C('#d63a4c'));
    ellipse(icons, ox + 10, oy + 5, 4, 4, C('#d63a4c'));
    for (let y = 0; y < 7; y++) rect(icons, ox + 2 + Math.floor(y / 2), oy + 7 + y, 12 - Math.floor(y / 2) * 2, 1, C('#d63a4c'));
    rect(icons, ox + 4, oy + 4, 2, 2, C('#ff9aa6'));
    rect(icons, ox + 3, oy + 12, 10, 1, C('#8f2030'));
  },
  1: (c) => { // 魔力水滴
    const { ox, oy } = c;
    line(icons, ox + 8, oy + 2, ox + 4, oy + 9, C('#3f8fe0'));
    line(icons, ox + 8, oy + 2, ox + 12, oy + 9, C('#3f8fe0'));
    ellipse(icons, ox + 8, oy + 10, 4, 4, C('#4fa8f2'));
    ellipse(icons, ox + 8, oy + 10, 3, 3, C('#79c8ff'));
    rect(icons, ox + 6, oy + 8, 2, 2, C('#d8f2ff'));
  },
  2: (c) => { // 经验星
    const { ox, oy } = c;
    const cx = ox + 8, cy = oy + 8;
    for (let i = 0; i < 4; i++) {
      line(icons, cx, cy, cx + Math.cos((i * Math.PI) / 2 + Math.PI / 4) * 6, cy + Math.sin((i * Math.PI) / 2 + Math.PI / 4) * 6, C('#f7d55c'));
      line(icons, cx, cy, cx + Math.cos((i * Math.PI) / 2) * 6, cy + Math.sin((i * Math.PI) / 2) * 6, C('#f7d55c'));
    }
    ellipse(icons, cx, cy, 2, 2, C('#fff2b0'));
  },
  3: (c) => { // 金币
    const { ox, oy } = c;
    ellipse(icons, ox + 8, oy + 8, 6, 6, C('#b8862f'));
    ellipse(icons, ox + 8, oy + 8, 5, 5, C('#f0c75a'));
    rect(icons, ox + 7, oy + 5, 2, 6, C('#a9761f'));
    rect(icons, ox + 5, oy + 7, 6, 2, C('#fff0a8'));
  },
  4: (c) => { // 剑
    const { ox, oy } = c;
    line(icons, ox + 4, oy + 12, ox + 12, oy + 4, silver);
    line(icons, ox + 5, oy + 12, ox + 12, oy + 5, C('#8f98b3'));
    line(icons, ox + 11, oy + 3, ox + 13, oy + 3, C('#ffffff'));
    rect(icons, ox + 3, oy + 9, 4, 2, gold);
    rect(icons, ox + 2, oy + 12, 3, 3, C('#7a5230'));
  },
  5: (c) => { // 盾
    const { ox, oy } = c;
    rect(icons, ox + 3, oy + 2, 10, 8, silver);
    rect(icons, ox + 4, oy + 10, 8, 2, silver);
    rect(icons, ox + 6, oy + 12, 4, 1, C('#8f98b3'));
    rect(icons, ox + 5, oy + 3, 6, 6, C('#3f68b8'));
    rect(icons, ox + 7, oy + 4, 2, 6, gold);
    rect(icons, ox + 5, oy + 6, 6, 2, gold);
  },
  6: (c) => { // 回复药水
    const { ox, oy } = c;
    rect(icons, ox + 6, oy + 3, 4, 3, C('#c9d2e8'));
    rect(icons, ox + 5, oy + 1, 6, 2, C('#8b6a42'));
    ellipse(icons, ox + 8, oy + 10, 4, 4, C('#d63a4c'));
    ellipse(icons, ox + 8, oy + 10, 3, 3, C('#f05a6a'));
    rect(icons, ox + 6, oy + 8, 2, 2, C('#ffc4cc'));
  },
  7: (c) => { // 月光草
    const { ox, oy } = c;
    line(icons, ox + 8, oy + 13, ox + 8, oy + 6, C('#3f8f5a'));
    ellipse(icons, ox + 5, oy + 6, 3, 2, C('#6fd38a'));
    ellipse(icons, ox + 11, oy + 8, 3, 2, C('#6fd38a'));
    ellipse(icons, ox + 8, oy + 4, 2, 3, C('#9ff0b0'));
    rect(icons, ox + 7, oy + 4, 2, 2, C('#e8ffe8'));
    rect(icons, ox + 8, oy + 12, 2, 2, C('#5a3d28'));
  },
  8: (c) => { // 史莱姆凝胶
    const { ox, oy } = c;
    ellipse(icons, ox + 8, oy + 9, 5, 4, C('#5ccf6e'));
    ellipse(icons, ox + 8, oy + 8, 3, 2, C('#9af0a0'));
    rect(icons, ox + 5, oy + 6, 2, 2, C('#e0ffe0'));
    rect(icons, ox + 9, oy + 10, 2, 2, C('#5fcf6e'));
  },
  9: (c) => { // 哥布林耳
    const { ox, oy } = c;
    line(icons, ox + 4, oy + 11, ox + 12, oy + 4, C('#77a94c'));
    line(icons, ox + 5, oy + 12, ox + 13, oy + 5, C('#4f7a30'));
    line(icons, ox + 6, oy + 9, ox + 11, oy + 6, C('#a6d474'));
    rect(icons, ox + 3, oy + 11, 3, 3, C('#c9a25a'));
  },
  10: (c) => { // 卷轴
    const { ox, oy } = c;
    rect(icons, ox + 4, oy + 3, 8, 10, C('#e9dcc0'));
    rect(icons, ox + 3, oy + 2, 10, 2, C('#c8b896'));
    rect(icons, ox + 3, oy + 12, 10, 2, C('#c8b896'));
    rect(icons, ox + 6, oy + 6, 4, 1, C('#7a6a52'));
    rect(icons, ox + 6, oy + 8, 4, 1, C('#7a6a52'));
    rect(icons, ox + 6, oy + 10, 3, 1, C('#7a6a52'));
  },
  11: (c) => { // 旅人靴
    const { ox, oy } = c;
    rect(icons, ox + 5, oy + 2, 5, 8, C('#7a5230'));
    rect(icons, ox + 4, oy + 9, 9, 4, C('#5a3a22'));
    rect(icons, ox + 4, oy + 12, 9, 1, C('#2f1e12'));
    rect(icons, ox + 5, oy + 3, 5, 1, C('#a9764a'));
  },
  12: (c) => { // 勇者斗篷
    const { ox, oy } = c;
    rect(icons, ox + 5, oy + 2, 6, 3, C('#3350b8'));
    rect(icons, ox + 3, oy + 5, 10, 8, C('#3350b8'));
    rect(icons, ox + 7, oy + 5, 2, 8, C('#7fe7ff'));
    rect(icons, ox + 3, oy + 12, 10, 1, C('#22347c'));
  },
  13: (c) => { // 法杖光球
    const { ox, oy } = c;
    line(icons, ox + 4, oy + 13, ox + 10, oy + 6, C('#7a5230'));
    ellipse(icons, ox + 10, oy + 4, 3, 3, C('#4fa8f2'));
    ellipse(icons, ox + 10, oy + 4, 2, 2, C('#c8f6ff'));
    px(icons, ox + 10, oy + 4, C('#ffffff'));
  },
  14: (c) => { // 钥匙
    const { ox, oy } = c;
    ellipse(icons, ox + 5, oy + 5, 3, 3, gold);
    ellipse(icons, ox + 5, oy + 5, 1, 1, C('#141628'));
    line(icons, ox + 7, oy + 8, ox + 13, oy + 13, gold);
    rect(icons, ox + 11, oy + 13, 2, 2, gold);
    rect(icons, ox + 13, oy + 11, 2, 2, gold);
  },
  15: (c) => { // 罗盘
    const { ox, oy } = c;
    ellipse(icons, ox + 8, oy + 8, 6, 6, C('#8b6a42'));
    ellipse(icons, ox + 8, oy + 8, 5, 5, C('#e9dcc0'));
    line(icons, ox + 8, oy + 8, ox + 11, oy + 5, C('#d63a4c'));
    line(icons, ox + 8, oy + 8, ox + 5, oy + 11, C('#3f68b8'));
  },
};
for (let i = 0; i < 16; i++) {
  const c = iconCell(i);
  iconBorder(c);
  ico[i](c);
}
writePng(path.join(OUT_UI, 'icons.png'), icons);
writePng(path.join(OUT_SHOTS, 'preview-icons.png'), scaleNearest(icons, 4));

// ---------------- 9-slice 面板 24x24 (边框 8) ----------------
{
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
  writePng(path.join(OUT_UI, 'panel.png'), b);
  writePng(path.join(OUT_SHOTS, 'preview-panel.png'), scaleNearest(b, 8));
}

// ---------------- 地块 tileset 16x16 x 8x4 ----------------
const TILE = 16;
const tileset = makeBuf(TILE * 8, TILE * 4);
const tileIdx = {
  grass: 0, grassTuft: 1, grassFlower: 2, forestFloor: 3,
  dirt: 4, dirtDark: 5, cobble: 6, cobbleDark: 7,
  stone: 8, stoneDark: 9, water: 10, waterDeep: 11,
  bridge: 12, sand: 13, herbSoil: 14, herbCrop: 15,
  ruinFloor: 16, woodFloor: 17, voidA: 18, voidB: 19,
  cropWheat: 20, flowers: 21, rune: 22, voidEdge: 23,
};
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
noiseTile(tileIdx.grass, '#2f5d44', [0.12, '#3a7050', 0.08, '#254c38']);
noiseTile(tileIdx.forestFloor, '#244a3b', [0.14, '#2f5d48', 0.1, '#1b3a2e']);
noiseTile(tileIdx.dirt, '#6b5238', [0.12, '#7d6244', 0.1, '#57412c']);
noiseTile(tileIdx.dirtDark, '#5c4630', [0.12, '#6b5238', 0.12, '#473522']);
paintTile(tileIdx.grassTuft, (p) => {
  noiseTileColors(p, '#2f5d44', '#3a7050', '#254c38');
  for (const [x, y] of [[3, 9], [4, 8], [4, 9], [10, 5], [11, 4], [11, 5], [7, 12], [8, 11], [8, 12]]) p(x, y, C('#5fa06a'));
  for (const [x, y] of [[4, 10], [11, 6], [8, 13]]) p(x, y, C('#254c38'));
});
function noiseTileColors(p, base, light, dark) {
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const h = hash(x + 91, y + 13);
    p(x, y, C(h < 0.12 ? light : h > 0.9 ? dark : base));
  }
}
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
writePng(path.join(OUT_TILES, 'tileset.png'), tileset);
{
  const big = scaleNearest(tileset, 4);
  const bg = fillBuf(big.w + 16, big.h + 16, '#1a1c2c');
  blit(bg, big, 8, 8, 1);
  writePng(path.join(OUT_SHOTS, 'preview-tiles.png'), bg);
}

// 导出 tile 索引给引擎使用
const meta = { frameW: FRAME_W, frameH: FRAME_H, cols: COLS, rows: ROWS, rowOrder: ROWS_ORDER, col: COL, tile: tileIdx, tileSize: TILE, portrait: PORTRAIT, icon: ICON, actionSheet: { cols: 4, rows: 4, rowOrder: ['down', 'up', 'left', 'right'], col: { combo1: 0, combo2: 1, combo3: 2, jumpSlash: 3 }, frameW: FRAME_W, frameH: FRAME_H, files: ['public/assets/ai/sprites/hero-actions.png', 'public/assets/ai/sprites/hero-civil-actions.png'] } };
fs.writeFileSync(path.join(ROOT, 'src/asset-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('assets generated:', Object.keys(sheets).length, 'sprite sheets, tileset', tileset.w + 'x' + tileset.h, ', portraits', portraitBuf.w + 'x' + portraitBuf.h, ', icons', icons.w + 'x' + icons.h);
