// Only for importing the original drawing coordinates of editable chapter projects.
import { readResidentSources } from '../../scripts/ai-art/bake-residents.mjs';
import { bakeResidentParts, residentCells } from './resident-layers.mjs';
import { load } from '../workbench/frames.mjs';
const { bindHero } = await load('assets');
const source = readResidentSources();
function decode(item) {
  if (Array.isArray(item)) {
    const [x, y, width, height, pivotX, pivotY, u, v] = item;
    return Object.freeze({ x, y, width, height, pivotX, pivotY, u, v });
  }
  return Object.freeze(Object.fromEntries(Object.entries(item).map(([k, v]) => [k, decode(v)])));
}
export function bindResidentSkin(image, cell) {
  if (
    !residentCells.includes(cell) ||
    (image.naturalWidth ?? image.width) !== 720 ||
    (image.naturalHeight ?? image.height) !== 144
  )
    return;
  const blank = document.createElement('canvas');
  blank.width = blank.height = 384;
  const skin = bindHero(blank);
  if (!skin) return;
  const ctx = skin.sheet.getContext('2d');
  ctx.clearRect(144, 0, 576, 144);
  ctx.drawImage(image, 0, 0);
  const views = decode(bakeResidentParts(cell, source).views);
  const map = (key) => Object.freeze({ ...skin[key], ...views[key] });
  return Object.freeze({ ...skin, front: map('front'), back: map('back'), side: map('side'), dress: undefined });
}
