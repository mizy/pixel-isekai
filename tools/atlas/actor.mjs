import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeBuf, scaleNearest, writePng } from '../../scripts/pixel-buffer.mjs';
import { replace } from '../assets/rgba.mjs';

export function packFrames(frames, sources, { cell, columns }, bakeFrame, editableMask) {
  if (!frames.length || new Set(frames.map((f) => f.definition.frameId)).size !== frames.length)
    throw new Error('Empty atlas or duplicate frame');
  const width = columns * cell,
    height = Math.ceil(frames.length / columns) * cell;
  const sheet = makeBuf(width, height),
    masks = makeBuf(width, height),
    editable = makeBuf(width, height);
  const manifest = frames.map((input, index) => {
    const { output, mask, frame } = bakeFrame(input, sources);
    const x = (index % columns) * cell,
      y = Math.floor(index / columns) * cell;
    replace(sheet, output, x, y);
    replace(masks, mask, x, y);
    replace(editable, editableMask(input.definition), x, y);
    return { ...frame, x, y };
  });
  return { sheet, masks, editable, manifest };
}

export function writeAtlas(dir, atlas) {
  mkdirSync(dir);
  writePng(join(dir, 'atlas.png'), atlas.sheet);
  writePng(join(dir, 'preview.png'), scaleNearest(atlas.sheet, 3));
  writePng(join(dir, 'editable.png'), atlas.editable);
  writePng(join(dir, 'applied.png'), atlas.masks);
  writeFileSync(join(dir, 'attachments.json'), JSON.stringify(atlas.manifest, null, 2) + '\n');
}
