import { makeBuf } from '../../scripts/pixel-buffer.mjs';
import { checkImage, replace } from '../assets/rgba.mjs';

function mark(mask, { x, y, width, height }) {
  for (let row = y; row < y + height; row++)
    mask.data.fill(255, (row * mask.w + x) * 4, (row * mask.w + x + width) * 4);
}

// A sleeve may extend behind the head. Expose the same subregions that the
// public replacement resolver accepts, without allowing an overlapping patch.
function outsideHead(region, head) {
  if (!region || !head) return [region];
  const { x, y, width, height } = region;
  const left = Math.max(x, head.x), top = Math.max(y, head.y);
  const right = Math.min(x + width, head.x + head.width);
  const bottom = Math.min(y + height, head.y + head.height);
  if (left >= right || top >= bottom) return [region];
  return [
    { x, y, width, height: top - y },
    { x, y: bottom, width, height: y + height - bottom },
    { x, y: top, width: left - x, height: bottom - top },
    { x: right, y: top, width: x + width - right, height: bottom - top },
  ].filter(r => r.width > 0 && r.height > 0);
}

export function editableRegions(definition, cell, resolveReplacement) {
  const mask = makeBuf(cell, cell);
  for (const [part, bounds] of Object.entries(definition.masks ?? {})) {
    for (const region of outsideHead(bounds, definition.protectedHead)) {
      const patch = { frameId: definition.frameId, part, region, sourceId: 'mask' };
      if (resolveReplacement(definition, patch, () => true)) mark(mask, region);
    }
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
