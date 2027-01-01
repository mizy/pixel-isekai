import { createCanvas, loadImage } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const read = url => JSON.parse(readFileSync(url, 'utf8'));
const rigs = new Map([
  ['hero', { center: 457, span: 528 }],
  ['mira', { center: 1059, span: 552 }],
]);

// Render the approved front rig at rest using its own part order and native coordinates.
export async function renderPortrait(id) {
  const camera = rigs.get(id);
  if (!camera) return;
  const source = 'art-source/characters/front-walk-v5/' + id + '/';
  const dir = new URL(source, root);
  const layout = read(new URL('layout.json', dir));
  const { parts } = read(new URL('input.json', dir));
  const canvas = createCanvas(512, 512);
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / camera.span;
  ctx.translate(256, 16);
  ctx.scale(scale, scale);
  ctx.translate(-camera.center, -layout.head[1]);
  for (const part of parts) {
    const [x, y, w, h] = layout[part.id];
    if (y >= layout.head[1] + camera.span) continue;
    const image = await loadImage(new URL(part.path, dir).pathname);
    ctx.drawImage(image, x, y, w, h);
  }
  return { source, canvas };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const manifestUrl = new URL('manifest.json', import.meta.url);
  const manifest = read(manifestUrl);
  for (const id of rigs.keys()) {
    const { source, canvas } = await renderPortrait(id);
    const files = manifest.characters[id].finalFiles;
    writeFileSync(new URL(files.portraitHd, root), canvas.toBuffer('image/png'));
    files.portraitHdPaletteSize = null;
    files.portraitRig = source;
  }
  writeFileSync(manifestUrl, JSON.stringify(manifest, null, 2) + '\n');
}
