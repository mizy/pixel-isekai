import { createCanvas } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { runnerImport } from 'vite';
export const load = async (domain) =>
  (await runnerImport(resolve('src', domain, 'index.ts'), { configFile: false })).module;
export const json = (p) => JSON.parse(readFileSync(p));
export const canvas = (w, h) => createCanvas(w, h).getContext('2d');
export const uri = (c) => 'data:image/webp;base64,' + c.canvas.toBuffer('image/webp', 92).toString('base64');
export function film(total, fps, paint) {
  const frames = [];
  for (let i = 0; i < total; i++) {
    const c = canvas(540, 340);
    paint(c, i);
    const data = c.getImageData(0, 0, 540, 340).data;
    let count = 0;
    for (let j = 3; j < data.length; j += 4) if (data[j] > 50) count++;
    assert(count > 20, '空帧 ' + i);
    frames.push(uri(c));
  }
  if (total > 1) assert(new Set(frames).size > 1, '静止序列');
  return { frames, fps };
}
