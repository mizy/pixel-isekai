// Local 8-bit RGBA PNGs only. Keep the exact samples, including hidden RGB.
import { readFileSync } from 'node:fs';
import { crc32, inflateSync } from 'node:zlib';
import { makeBuf } from '../../scripts/pixel-buffer.mjs';

function paeth(a, b, c) {
  const p = a + b - c;
  const da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}

export function readRigPng(path, limit = 96) {
  const bytes = readFileSync(path);
  const invalid = () => { throw new Error('Invalid or unsupported RGBA PNG: ' + path); };
  if (bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') invalid();
  const chunks = [];
  let w, h, ended = false;
  for (let i = 8; i + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(i);
    const type = bytes.toString('latin1', i + 4, i + 8);
    const end = i + 8 + size;
    if (end + 4 > bytes.length || crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end)) invalid();
    const data = bytes.subarray(i + 8, end);
    if (type === 'IHDR') {
      if (i !== 8 || size !== 13 || data.toString('hex', 8) !== '0806000000') invalid();
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (!w || !h || w > limit || h > limit) invalid();
    } else if (!w) invalid();
    else if (type === 'IDAT') chunks.push(data);
    else if (type === 'IEND') {
      ended = size === 0 && end + 4 === bytes.length;
      break;
    } else if (type !== 'PLTE' && !(bytes[i + 4] & 32)) invalid();
    i = end + 4;
  }
  if (!ended || !chunks.length) invalid();
  const stride = w * 4;
  const length = (stride + 1) * h;
  const raw = inflateSync(Buffer.concat(chunks), { maxOutputLength: length });
  if (raw.length !== length) invalid();
  const image = makeBuf(w, h);
  const dst = image.data;
  let i = 0, j = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[i++];
    if (filter > 4) invalid();
    for (let x = 0; x < stride; x++, j++) {
      const a = x >= 4 ? dst[j - 4] : 0;
      const b = y ? dst[j - stride] : 0;
      const c = y && x >= 4 ? dst[j - stride - 4] : 0;
      const predictor = [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][filter];
      dst[j] = raw[i++] + predictor;
    }
  }
  return image;
}
