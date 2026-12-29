import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
export const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function id(value) {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9_-]{0,47}$/.test(value)) throw Error('Invalid asset ID');
  return value;
}
export function atlas(buf, cols, rows, gutter = 2, template) {
  const w = buf.w / cols,
    h = buf.h / rows;
  if (
    ![cols, rows].every((n) => Number.isInteger(n) && n > 0) ||
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    buf.data.length !== buf.w * buf.h * 4
  )
    throw Error('Atlas dimensions');
  const floating = [
    'cave_bat',
    'lantern_wisp',
    'ruin_acolyte',
    'paper_crane',
    'ink_moth',
    'broken_mask',
    'hourglass',
  ].includes(template);
  const boxes = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      let left = w,
        right = -1,
        top = h,
        bottom = -1;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          if (!buf.data[((y + r * h) * buf.w + c * w + x) * 4 + 3]) continue;
          left = Math.min(left, x);
          right = Math.max(right, x);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      if (right < 0) throw Error('Empty cell ' + [r, c]);
      if (Math.min(left, top, w - 1 - right, h - 1 - bottom) < gutter) throw Error('Gutter breach ' + [r, c]);
      if (template) {
        const leap = ['forest_wolf', 'wolf_king', 'slime_king'].includes(template);
        const foot = leap && c === 7 ? 76 : leap && c === 8 ? 74 : 84;
        if (w !== 72 || h !== 96 || cols !== 16 || rows !== 4 || (floating ? bottom >= 84 : bottom !== foot))
          throw Error('Foot drift ' + [r, c]);
      }
      boxes.push({ left, right, top, bottom });
    }
  return { w, h, cols, rows, boxes };
}
export function inventory(dir) {
  const files = {};
  function walk(prefix) {
    for (const name of readdirSync(join(dir, prefix)).sort()) {
      const key = prefix + name;
      if (key === 'receipt.json') continue;
      const path = join(dir, key),
        stat = lstatSync(path);
      if (stat.isDirectory()) walk(key + '/');
      else if (stat.isFile()) files[key] = digest(readFileSync(path));
      else throw Error('Unexpected link ' + key);
    }
  }
  walk('');
  return files;
}

// A free preview can show an unused author clip. In a named encounter the
// requested clip must also have been selected by the real pose resolver.
export function duelFocusTick(item, report) {
  if (item.duelCase === undefined || item.focus === undefined) return;
  const tick = report?.motions?.[item.focus];
  if (report?.id !== item.id || !Number.isSafeInteger(tick) || tick < 0) {
    const played = Object.keys(report?.motions ?? {}).join(', ');
    throw Error(`Unplayed focus ${item.focus} in ${item.id}/${item.duelCase}. Observed [${played}]`);
  }
  return tick;
}

export function verify(dir) {
  const actual = inventory(dir);
  if (!lstatSync(dir).isDirectory() || !lstatSync(join(dir, 'receipt.json')).isFile())
    throw Error('Invalid library');
  const saved = JSON.parse(readFileSync(join(dir, 'receipt.json')));
  if (!saved.accepted || JSON.stringify(saved.files) !== JSON.stringify(actual))
    throw Error('Content changed since review');
  if (Object.hasOwn(actual, 'library.json')) {
    const { items } = JSON.parse(readFileSync(join(dir, 'library.json')));
    for (const item of items) {
      if (item.duelCase !== undefined) duelFocusTick(item, saved.proof?.rigs?.find(r => r.id === item.id));
    }
  }
  return saved;
}
