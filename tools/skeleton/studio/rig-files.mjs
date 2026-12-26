import { gameTarget } from './project.mjs';

const maxWidth = 4096;
const maxHeight = 3940;

function encode(source) {
  const bytes = new TextEncoder().encode(JSON.stringify(source));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 16384)
    binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary);
}

async function parts(renderer, urls) {
  for (const url of urls) {
    if (typeof url !== 'string' || !/^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url))
      throw Error('骨骼部件仅接受内嵌 PNG 或 WebP，禁止外部 URL');
  }
  const images = await Promise.all(urls.map(async (url) => ({ url, image: await renderer.imageFor(url) })));
  // Tallest first so a later image can use any remaining row space without moving earlier parts.
  images.sort((a, b) => b.image.height - a.image.height);
  const rows = [];
  const regions = new Map();
  let sheetWidth = 0;
  let sheetHeight = 0;
  for (const { url, image } of images) {
    const { width, height } = image;
    if (![width, height].every((n) => Number.isInteger(n) && n > 0)) throw Error('骨骼部件尺寸无效');
    let row = rows.find((r) => r.used + width <= maxWidth);
    if (!row) {
      if (width > maxWidth || sheetHeight + height > maxHeight)
        throw RangeError(`骨骼部件图集排版超过 ${maxWidth}×${maxHeight} 像素限制`);
      row = { y: sheetHeight, used: 0 };
      rows.push(row);
      sheetHeight += height;
    }
    regions.set(url, { x: row.used, y: row.y, width, height });
    row.used += width;
    sheetWidth = Math.max(sheetWidth, row.used);
  }

  const canvas = document.createElement('canvas');
  canvas.width = sheetWidth;
  canvas.height = sheetHeight;
  const context = canvas.getContext('2d');
  if (!context) throw Error('无法创建骨骼部件画布');
  for (const { url, image } of images) {
    const { x, y } = regions.get(url);
    context.drawImage(image, x, y);
  }
  const data = canvas.toDataURL('image/png');
  const prefix = 'data:image/png;base64,';
  if (!data.startsWith(prefix) || data.length === prefix.length) throw Error('骨骼部件 PNG 导出失败');
  return { regions, base64: data.slice(prefix.length) };
}

export async function rigFiles(renderer, project) {
  const { actorId, cell } = gameTarget(project);
  const urls = [...new Set(project.bones.map((bone) => bone.image).filter((url) => url !== undefined))];
  const atlas = urls.length ? await parts(renderer, urls) : undefined;
  const image = atlas ? `actor-${cell}-parts.png` : undefined;
  const clips = project.clips.map(({ id, base, fps, frames, loop, keys }) => ({
    id,
    base,
    fps,
    frames,
    loop,
    keys,
  }));
  const source = {
    version: 1,
    actorId,
    cell,
    baseCell: project.cell,
    weapon: project.weapon,
    resident: !!project.target && cell >= 16 && clips.some((c) => c.id === 'idle' && c.base === 'idle'),
    image,
    bones: project.bones.map(({ id, parent, x, y, angle, pivotX, pivotY, order, hidden, views, image }) => ({
      id,
      parent,
      x,
      y,
      angle,
      pivotX,
      pivotY,
      order,
      hidden,
      views,
      image: atlas?.regions.get(image),
    })),
    clips,
  };
  const files = [{ name: 'actor-rig.json', base64: encode(source) }];
  if (atlas) files.push({ name: image, base64: atlas.base64 });
  return files;
}
