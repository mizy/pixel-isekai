import type { ActorRecipe } from '../../assets';
import type { SkinLayer } from './humanoid';
import type { Point } from './pose';
import type { Track, locomotion } from './standard';

// Keep the collar and belt pinned. The two strips share their moving edge.
// Evaluate the same anchor keys as the resident GPU interpolator.
function bend(layer: SkinLayer, from: number, to: number, t: number): SkinLayer[] {
  const p = layer.part;
  const split = Math.round(p.height * 0.44);
  const lower = p.height - split;
  const mix = (a: number, b: number) => a + (b - a) * t;
  function strip(bottom: boolean) {
    const height = bottom ? lower : split;
    const scale = (delta: number) => 1 + ((bottom ? -1 : 1) * delta * p.height) / height;
    const pivot = (delta: number) =>
      bottom ? height + (p.pivotY - p.height) / scale(delta) : p.pivotY / scale(delta);
    return {
      ...layer,
      scaleY: layer.scaleY * mix(scale(from), scale(to)),
      part: { ...p, y: p.y + (bottom ? split : 0), height, pivotY: mix(pivot(from), pivot(to)) },
    };
  }
  return [strip(true), strip(false)];
}

export function bindChest(
  layers: SkinLayer[],
  recipe: ActorRecipe,
  model: (typeof locomotion)[ActorRecipe['body']],
  key: string,
  index: number,
  t: number,
  origin: Point,
  unit: number,
  sign: number,
) {
  const tracks = model.chest?.tracks;
  if (!tracks) return layers;
  const dir = key.split('-')[0];
  const track = tracks[key] ?? tracks[dir + '-idle'];
  const torsoLayer = layers.find((l) => l.name === 'body');
  if (!track || !torsoLayer) return layers;
  const frames = model.motions[key];
  const next = frames ? (index + 1) % frames.length : 0;
  const torso = (i: number) => frames[i].find((row) => model.bones[row[0]] === 'body')!;
  const a = frames && torso(index),
    b = frames && torso(next);
  const scale = recipe.proportions?.scale ?? 1;
  const width = recipe.proportions?.bodyWidth ?? 1;
  const rest = model.motions[dir + '-idle'][0].find((row) => model.bones[row[0]] === 'body')!;
  function joint(bone: Track) {
    // Non-cyclic actions use collar-local anchors, without replaying a gait.
    if (!frames) {
      const upper = torsoLayer!;
      const dx = bone.x * sign * unit;
      const dy = -bone.y * unit;
      const c = Math.cos(upper.rotation),
        s = Math.sin(upper.rotation);
      return {
        x: origin.x + scale * width * (upper.x - origin.x + c * dx - s * dy),
        y: origin.y + scale * (upper.y - origin.y + s * dx + c * dy),
      };
    }
    const mix = (j: number) => a[j] + (b[j] - a[j]) * t;
    const angle = (mix(3) * Math.PI) / 180;
    const offset = bone.offset[index] + (bone.offset[next] - bone.offset[index]) * t;
    const x = (bone.x * mix(4)) / rest[4],
      y = (bone.y * mix(5)) / rest[5] + offset;
    return {
      x: origin.x + sign * unit * scale * width * (mix(1) - 576 + x * Math.cos(angle) - y * Math.sin(angle)),
      y: origin.y + unit * scale * (mix(2) - 1320 + y * Math.cos(angle) + x * Math.sin(angle)),
    };
  }
  const chest = { chestLeft: joint(track.chestLeft), chestRight: joint(track.chestRight) };
  const back = /^(ne|up)-/.test(key);
  const offset = (i: number) => (track.chestLeft.offset[i] + track.chestRight.offset[i]) / 2;
  const out: SkinLayer[] = [];
  let attached = false;
  for (const layer of layers) {
    if (layer.name !== 'body') {
      out.push(layer);
      continue;
    }
    const height = (layer.scaleY * layer.part.height) / unit;
    if (frames && !back && height >= 100) {
      const ratio = (i: number) => (key.endsWith('-idle') ? 0 : offset(i) / height);
      out.push(...bend(layer, ratio(index), ratio(next), t));
    } else out.push(layer);
    if (!attached) {
      out[out.length - 1] = { ...out[out.length - 1], chest };
      attached = true;
    }
  }
  return out;
}
