import { makeBuf } from '../../scripts/pixel-buffer.mjs';
import { checkImage, replace } from '../assets/rgba.mjs';

function mark(mask, { x, y, width, height }) {
  for (let row = y; row < y + height; row++)
    mask.data.fill(255, (row * mask.w + x) * 4, (row * mask.w + x + width) * 4);
}

export function editableRegions(definition, cell, resolveReplacement) {
  const mask = makeBuf(cell, cell);
  for (const [part, region] of Object.entries(definition.masks ?? {})) {
    const patch = { frameId: definition.frameId, part, region, sourceId: 'mask' };
    if (!resolveReplacement(definition, patch, () => true)) continue;
    mark(mask, region);
  }
  return mask;
}

export function redraw(image, definition, patches, sources, cell, resolveReplacement) {
  checkImage(image, cell, cell);
  const output = makeBuf(cell, cell);
  output.data.set(image.data);
  const mask = makeBuf(cell, cell);
  const applied = [],
    rejected = [];
  for (const patch of patches) {
    const match = resolveReplacement(definition, patch, (key) => sources.has(key));
    if (!match) {
      rejected.push(patch?.sourceId ?? null);
      continue;
    }
    const { x, y, width, height } = match.region;
    const source = sources.get(match.sourceId);
    checkImage(source, width, height);
    replace(output, source, x, y);
    mark(mask, match.region);
    applied.push(match.sourceId);
  }
  return { output, mask, applied, rejected };
}
