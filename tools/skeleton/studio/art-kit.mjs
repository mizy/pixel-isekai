// A neutral 3-view art interchange, independent of any image service.
import { canvas } from './render.mjs';
import { applyCommands } from './project.mjs';
import { zipFiles } from './pack.mjs';

const views = ['down', 'right', 'up'];
const ids = [
  'head',
  'torso',
  'scarf',
  'coat',
  'near-sleeve',
  'near-glove',
  'far-sleeve',
  'far-glove',
  'near-thigh',
  'near-boot',
  'far-thigh',
  'far-boot',
];
const pivot = (id) => ({ pivotX: 32, pivotY: id === 'head' ? 43 : id === 'torso' ? 31 : 22 });
const tile = (n, i) => ({ x: (n % 4) * 64, y: Math.floor(n / 4) * 64 + i * 192 });
function json(name, data) {
  const bytes = new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return { name, base64: btoa(text) };
}
export function saveFile(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function makeKit(renderer, project) {
  const sheet = canvas(256, 576),
    guides = canvas(256, 576);
  const c = sheet.getContext('2d'),
    g = guides.getContext('2d');
  const parts = [];
  for (const [i, dir] of views.entries()) {
    const { rig } = await renderer.sample(project, project.clips[0].id, 0, dir);
    for (const [n, id] of ids.entries()) {
      const { x, y } = tile(n, i);
      const { pivotX, pivotY } = pivot(id);
      const { part } = rig.layers.find((layer) => layer.name === id);
      const b = project.bones.find((b) => b.id === id);
      c.save();
      c.beginPath();
      c.rect(x, y, 64, 64);
      c.clip();
      if (b.image) {
        const image = await renderer.imageFor(b.image);
        const strip = image.width === 192 && image.height === 64;
        c.drawImage(
          image,
          strip ? 64 * i : 0,
          0,
          strip ? 64 : image.width,
          image.height,
          x + pivotX - b.pivotX,
          y + pivotY - b.pivotY,
          strip ? 64 : image.width,
          image.height,
        );
      } else
        c.drawImage(
          rig.sheet,
          part.x,
          part.y,
          part.width,
          part.height,
          x + pivotX - part.pivotX,
          y + pivotY - part.pivotY,
          part.width,
          part.height,
        );
      c.restore();
      g.strokeStyle = '#508ca3';
      g.strokeRect(x + 0.5, y + 0.5, 63, 63);
      g.fillStyle = '#ff566e';
      const local = b.views?.[dir];
      const px = pivotX + (local?.pivotX ?? 0),
        py = pivotY + (local?.pivotY ?? 0);
      if (px < 0 || px >= 64 || py < 0 || py >= 64) throw Error(dir + ' / ' + id + ' 轴心超出模板');
      g.fillRect(x + Math.round(px) - 3, y + Math.round(py), 7, 1);
      g.fillRect(x + Math.round(px), y + Math.round(py) - 3, 1, 7);
      parts.push({ id, dir, x, y, pivotX: px, pivotY: py });
    }
  }
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(sheet, 0, 0);
  const png = (name, img) => ({ name, base64: img.toDataURL().split(',')[1] });
  return [
    png('parts.png', sheet),
    png('pivots.png', guides),
    json('layout.json', { width: 256, height: 576, cell: 64, parts }),
    json(
      'prompt.txt',
      '请以 parts.png 的透明分层为参考，创作原创像素角色。严格保留 256×576 像素和透明背景。每格 64×64，正、右、背面各占三行，顺序见 layout.json。遵循 pivots.png 十字关节位置，肩肘膝留 2 像素重叠，四周留透明边。保留清晰像素轮廓。不绘制网格、文字、十字或阴影。仅交付 RGBA PNG。',
    ),
  ];
}

export async function importParts(project, image) {
  if (image.width !== 256 || image.height !== 576) throw Error('需要 256 × 576 的透明三视图部件表');
  const ops = ids.map((id, n) => {
    const strip = canvas(192, 64);
    const c = strip.getContext('2d');
    views.forEach((dir, i) => {
      const { x, y } = tile(n, i);
      c.drawImage(image, x, y, 64, 64, i * 64, 0, 64, 64);
      const data = c.getImageData(i * 64, 0, 64, 64).data;
      let count = 0;
      for (let a = 3; a < data.length; a += 4)
        if (data[a]) {
          count++;
          if (a < 256 || a >= data.length - 256 || a % 256 === 3 || a % 256 === 255)
            throw Error(dir + ' / ' + id + ' 超出安全边缘');
        }
      if (!count) throw Error(dir + ' / ' + id + ' 没有可见像素');
    });
    return { op: 'bindImage', id, image: strip.toDataURL(), ...pivot(id) };
  });
  return applyCommands(project, ops);
}

export function saveKit(files) {
  saveFile(new Blob([zipFiles(files)], { type: 'application/zip' }), 'art-kit.zip');
}
