import { createCanvas } from '@napi-rs/canvas';

// One scale for the cast. The game origin is the planted sole, independent of footwear.
export function scoreProportion(recipe, height, headHeight) {
  if (recipe.body === 'child' || recipe.body === 'quadruped') return null;
  const min = recipe.id === 'luna' ? 3.5 : 3;
  const max = 4;
  const ratio = headHeight > 0 && Number.isFinite(height / headHeight) ? height / headHeight : null;
  const pass = ratio !== null && ratio >= min && ratio <= max;
  return { height, headHeight, ratio, min, max, score: pass ? 100 : 0, pass };
}

export function measureProportion(recipe, sample, drawSkin) {
  const origin = { x: 160, y: 520 };
  const rig = sample(origin, 14);
  const head = rig?.layers.find(l => l.name === 'head');
  if (!head) return scoreProportion(recipe, 0, 0);
  const g = createCanvas(320, 560).getContext('2d');
  drawSkin(g, { ...rig, echoes: [], layers: [head] });
  const data = g.getImageData(0, 0, 320, 560).data;
  let top = 560, bottom = -1;
  for (let k = 3; k < data.length; k += 4) {
    if (data[k] < 128) continue;
    const y = Math.floor(k / 1280);
    top = Math.min(top, y);
    bottom = y;
  }
  if (!top || bottom < top || bottom === 559) return scoreProportion(recipe, 0, 0);
  return scoreProportion(recipe, origin.y - top, bottom - top + 1);
}
