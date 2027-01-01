import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';

// Annotation polygons are normalised to the trimmed bone image, before its pivot transform.
// Each cut keeps the same pivot; hidden patches must be inside the original contour.
export async function splitSlots(out, index, rects, texture) {
  const entries = Object.entries(index.slots.head.views);
  if (!entries.some(([dir]) => rects[dir]?.wear)) return;
  const under = entries.some(([d]) => {
    const w = rects[d].wear;
    return w?.feet || w?.scalp || w?.crown;
  })
    ? await loadImage(join(out, 'originals', 'under.png'))
    : null;
  const atlas = createCanvas(2048, 2048),
    brush = atlas.getContext('2d');
  let x = 2,
    y = 2,
    line = 0;
  const add = (slot, label, dir, bone, ref, canvas) => {
    const { width: w, height: h } = canvas;
    if (x + w + 2 > atlas.width) {
      x = 2;
      y += line + 4;
      line = 0;
    }
    assert(x + w <= atlas.width && y + h <= atlas.height, '补件超出图集');
    brush.drawImage(canvas, x, y);
    const item = (index.slots[slot] ??= {
      id: index.id + '/' + slot,
      name: index.name + ' · ' + label,
      views: {},
      split: true,
    });
    (item.views[dir] ??= {})[bone] = { ...ref, uv: [x, y, w, h] };
    x += w + 4;
    line = Math.max(line, h);
  };
  const hat = entries.some(([d]) => rects[d].wear?.hat?.length);
  for (const [dir, { head }] of entries) {
    const wear = rects[dir].wear;
    assert(wear && Array.isArray(wear.hair) && Array.isArray(wear.hat), dir + ' 需要头发与帽饰标注');
    const cut = (ref, polys, patch, invert = false) => {
      const [, , w, h] = ref.uv;
      const a = createCanvas(w, h),
        b = createCanvas(w, h);
      const c = a.getContext('2d'),
        d = b.getContext('2d');
      c.drawImage(texture, ...ref.uv, 0, 0, w, h);
      if (polys.length || invert) {
        assert(
          (!polys.length || polys.length >= 3) &&
            polys.every((p) => p.length === 2 && p.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)),
          dir + ' 分件轮廓越界',
        );
        d.beginPath();
        if (invert) d.rect(0, 0, w, h);
        for (const [i, [u, v]] of polys.entries())
          if (!i) d.moveTo(u * w, v * h);
          else d.lineTo(u * w, v * h);
        d.closePath();
        d.clip('evenodd');
        d.drawImage(a, 0, 0);
        c.globalCompositeOperation = 'destination-out';
        c.drawImage(b, 0, 0);
      }
      if (patch) {
        const [sx, sy, sw, sh, dx, dy, dw, dh] = patch;
        assert(
          patch.length === 8 &&
            patch.every(Number.isFinite) &&
            sx >= 0 &&
            sy >= 0 &&
            sx + sw <= under.width &&
            sy + sh <= under.height &&
            dx >= 0 &&
            dy >= 0 &&
            dx + dw <= 1 &&
            dy + dh <= 1 &&
            Math.min(sw, sh, dw, dh) > 0,
          dir + ' 补绘越界',
        );
        c.globalCompositeOperation = 'destination-over';
        c.drawImage(under, sx, sy, sw, sh, dx * w, dy * h, dw * w, dh * h);
      }
      return [a, b];
    };
    for (const key of ['scalp', 'crown'])
      if (wear[key]) assert(Array.isArray(wear[key]), dir + ' 遮挡补绘标注无效');
    const [bald, hair] = cut(head, wear.hair, wear.scalp, wear.invert);
    // Hair mask includes the hat. Remove the hat from the original hair and restore the crown.
    if (hat) {
      const [full, cap] = cut(head, wear.hat, wear.crown);
      const c = full.getContext('2d');
      c.globalCompositeOperation = 'destination-out';
      const [outside] = cut(head, wear.hair, null, wear.invert);
      c.drawImage(outside, 0, 0);
      add('hat', '帽饰', dir, 'head', head, cap);
      add('hair', '发型', dir, 'head', head, full);
    } else add('hair', '发型', dir, 'head', head, hair);
    add('face', '面部', dir, 'head', head, bald);
    for (const [bone, ref] of Object.entries(index.slots.legs.views[dir])) {
      const foot = bone.endsWith('Boot') || !index.slots.legs.views[dir].nearBoot;
      const side = bone.startsWith('near') ? 'near' : 'far';
      const line = foot ? wear.shoes?.[side] : 1;
      assert(Number.isFinite(line) && line >= 0 && (!foot || line < 1), dir + ' 靴口标注缺失');
      const [leg, boot] = cut(
        ref,
        foot
          ? [
              [0, line],
              [1, line],
              [1, 1],
              [0, 1],
            ]
          : [],
        foot ? wear.feet?.[side] : null,
      );
      add('socks', '腿与袜', dir, bone, ref, leg);
      if (foot) {
        add('shoes', '鞋履', dir, bone, ref, boot);
        index.slots.shoes.views[dir][bone].lip = line;
      }
    }
  }
  delete index.slots.head;
  delete index.slots.legs;
  const sheet = createCanvas(atlas.width, y + line + 2);
  sheet.getContext('2d').drawImage(atlas, 0, 0);
  writeFileSync(join(out, 'wear.png'), sheet.toBuffer('image/png'));
  return sheet;
}
