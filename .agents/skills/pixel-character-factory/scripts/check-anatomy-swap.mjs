import fs from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import assert from 'node:assert/strict';
const [root, before, after, group] = process.argv.slice(2);
const allowed = { legs: /^(near|far)(Thigh|Shin|Foot)?$/, arms: /^(near|far)(Arm|Forearm|Hand)$/ }[group];
assert(root && before && after && allowed, '用法：输出目录 原型编号 候选编号 legs|arms');
async function layers(id, dir) {
  const path = root + '/' + id + '/';
  const view = JSON.parse(fs.readFileSync(path + 'rig.json')).views[dir];
  const atlas = await loadImage(path + dir + '.png');
  const pixels = {};
  for (const l of view.layers) {
    const ctx = createCanvas(600, 1024).getContext('2d');
    ctx.drawImage(atlas, ...l.uv, ...l.origin, ...l.uv.slice(2));
    pixels[l.name] = ctx.getImageData(0, 0, 600, 1024).data;
  }
  return { bones: view.bones, pixels };
}
async function check() {
  for (const dir of ['down', 'se', 'right', 'ne', 'up']) {
    const a = await layers(before, dir),
      b = await layers(after, dir);
    assert.deepEqual(a.bones, b.bones, dir + ' 骨点变化');
    assert.deepEqual(Object.keys(a.pixels), Object.keys(b.pixels));
    const changed = Object.keys(a.pixels).filter(
      (k) => !Buffer.from(a.pixels[k]).equals(Buffer.from(b.pixels[k])),
    );
    console.log(dir, changed.join(','));
    assert(
      changed.every((k) => allowed.test(k)),
      dir + ' 非目标层改变',
    );
    for (const side of ['near', 'far'])
      assert(
        changed.some((k) => k.startsWith(side)),
        dir + ' ' + side + ' 未改变',
      );
  }
}
await check();
