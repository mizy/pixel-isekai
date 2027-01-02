import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export function painter(bones, item, layer) {
  const {
    pivot,
    localPivot: [u, v],
    angle = 0,
    scaleX = 1,
    scaleY = 1,
    offsetX = 0,
    offsetY = 0,
  } = item;
  const [x, y] = bones[pivot].xy;
  return (ctx) => {
    ctx.save();
    if (angle || scaleX !== 1 || scaleY !== 1) {
      ctx.translate(x + offsetX, y + offsetY);
      ctx.rotate(angle);
      ctx.scale(scaleX, scaleY);
      ctx.drawImage(layer, -u, -v);
    } else ctx.drawImage(layer, Math.round(x + offsetX - u), Math.round(y + offsetY - v));
    ctx.restore();
  };
}
export async function replay(out, check, observe) {
  const spec = JSON.parse(readFileSync(join(out, 'assembly.json')));
  const sheets = {};
  for (const [i, [dir, { bones, items, recipes }]] of Object.entries(spec.views).entries()) {
    for (const [look, stack] of Object.entries(recipes)) {
      const c = createCanvas(...spec.canvas),
        g = c.getContext('2d');
      for (const id of stack) {
        const layer = await loadImage(join(out, dir, id + '.png'));
        const paint = painter(bones, items[id], layer);
        paint(g);
        observe?.(dir, look, id, paint);
      }
      if (check) {
        await check(dir, look, c);
        continue;
      }
      writeFileSync(join(out, dir, look + '.png'), c.toBuffer('image/png'));
      const sheet = (sheets[look] ??= createCanvas(1850, 810).getContext('2d'));
      sheet.fillStyle = '#192b41';
      sheet.fillRect(i * 370, 0, 370, 810);
      sheet.drawImage(c, 60, 0, 480, 1024, i * 370 + 5, 0, 360, 768);
      sheet.fillStyle = '#80ddd4';
      sheet.textAlign = 'center';
      sheet.font = 'bold 17px sans-serif';
      sheet.fillText(dir.toUpperCase(), i * 370 + 185, 785);
    }
  }
  for (const [name, g] of Object.entries(sheets))
    writeFileSync(join(out, name + '.png'), g.canvas.toBuffer('image/png'));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await replay(process.argv[2] ?? fileURLToPath(new URL('./kit/', import.meta.url)));
