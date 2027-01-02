import { createCanvas } from '@napi-rs/canvas';
import { axis } from '../registry.mjs';

// Front landmarks, y ranges are half-open. Normalize by chin-to-sole length,
// independent of hairstyle, image framing and the different source resolutions.
export const originals = {
  modern: { axis: 524, chin: 535, collar: 581, sole: 1445, shoulderWidth: 264, capTop: 410 },
  guild: { axis: 458, chin: 386, collar: 412, sole: 979, shoulderWidth: 281, capTop: 425 },
};
const left = axis - 200,
  top = 300,
  w = 400,
  h = 210;
const pixel = (x, y) => (y - top) * w + x - left;
export function capture() {
  const masks = new Map();
  const g = createCanvas(w, h).getContext('2d');
  function observe(dir, look, id, paint) {
    if (look === 'base') return;
    g.resetTransform();
    g.clearRect(0, 0, w, h);
    g.translate(-left, -top);
    paint(g);
    const bytes = g.getImageData(0, 0, w, h).data;
    const a = new Uint8Array(w * h);
    for (let j = 0; j < a.length; j++) a[j] = bytes[4 * j + 3];
    masks.set(id, a);
  }
  function measure(dir, look, bones) {
    const at = (id, x, y) => masks.get(id)[pixel(x, y)] >= 128;
    const neck = masks.get('neck').slice();
    let above = false;
    for (const [id, mask] of masks) {
      if (above)
        for (let n = 0; n < neck.length; n++) neck[n] = Math.round((neck[n] * (255 - mask[n])) / 255);
      if (id === 'neck') above = true;
    }
    const [, chin] = bones.neck.xy;
    let area = 0,
      visible = 0,
      gaps = 0,
      columns = 0;
    for (let x = axis - 30; x <= axis + 30; x++) {
      let first = null,
        last = null;
      for (let y = chin - 40; y < chin + 55; y++) {
        if (neck[pixel(x, y)] < 128) continue;
        if (first === null) first = y;
        last = y;
        area++;
        if (x === axis) visible++;
      }
      if (first === null || Math.abs(x - axis) > 10) continue;
      columns++;
      if (!at('head', x, first - 1) && !at('hair', x, first - 1)) gaps++;
      if (!at(look + '-coat', x, last + 1)) gaps++;
      for (let y = first; y <= last; y++) if (neck[pixel(x, y)] < 128) gaps++;
    }
    const shoulders = [];
    for (const side of ['near', 'far']) {
      const [x, y] = bones[side + 'Shoulder'].xy.map(Math.round);
      const sleeve = look + '-' + side + 'Sleeve';
      let overlap = 0,
        capTop = null;
      for (let v = y - 64; v < y + 44; v++)
        for (let u = x - 42; u <= x + 42; u++) {
          if (!at(sleeve, u, v)) continue;
          capTop ??= v;
          if (Math.abs(v - y) <= 36 && at(look + '-coat', u, v)) overlap++;
        }
      shoulders.push({ side, capTop, overlap });
    }
    const span = [];
    for (let x = left; x < left + w; x++)
      if (['near', 'far'].some((s) => at(look + '-' + s + 'Sleeve', x, chin + 90))) span.push(x);
    masks.clear();
    const reference = originals[look];
    return {
      dir,
      look,
      visible,
      area,
      columns,
      gaps,
      shoulders,
      span: span.length ? span.at(-1) - span[0] + 1 : 0,
      target:
        dir === 'down'
          ? +(
              ((reference.collar - reference.chin) * (bones.nearSole.xy[1] - chin)) /
              (reference.sole - reference.chin)
            ).toFixed(1)
          : null,
    };
  }
  return { observe, measure };
}

// Static M0 outfit tolerances only. Non-front views have no approved artwork.
export function assess(row) {
  const { dir, look, visible, area, columns, gaps, span, shoulders, target } = row;
  const issues = [];
  const ref = originals[look];
  if (visible < 8 || visible > 40 || (dir === 'down' && Math.abs(visible - target) > 4))
    issues.push('neck.height');
  if (area < 320 || columns < 19) issues.push('neck.coverage');
  if (gaps > 0) issues.push('neck.continuity');
  for (const { side, capTop, overlap } of shoulders) {
    if (overlap < 240) issues.push(side + '.seam');
    if (
      capTop === null ||
      capTop < 380 ||
      capTop > 444 ||
      ((dir === 'down' || dir === 'up') && Math.abs(capTop - ref.capTop) > 9)
    )
      issues.push(side + '.height');
  }
  if (dir === 'down' || dir === 'up') {
    if (Math.abs(span - ref.shoulderWidth) > 12) issues.push('shoulder.width');
    if (Math.abs(shoulders[0].capTop - shoulders[1].capTop) > 5) issues.push('shoulder.asymmetry');
  }
  return { ...row, issues };
}
