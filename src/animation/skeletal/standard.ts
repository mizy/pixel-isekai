import { actorProduction, assemblySlots, type ActorRecipe } from '../../assets';
import type { SkinLayer } from './humanoid';
import type { Point } from './pose';

export const standards: Readonly<Record<string, Record<string, number[][][]>>> = actorProduction.standards;

// Keep the interval's paint order while interpolating matching part identities.
export function sampleInterval(
  frames: readonly (readonly (readonly number[])[])[],
  at: number,
  endpoint?: 0 | 1,
) {
  const i = Math.floor(at) % frames.length,
    a = frames[i],
    b = frames[(i + 1) % frames.length];
  const t = endpoint ?? at - Math.floor(at);
  if (!t) return a;
  return a.map((row, j) => {
    const next = b[j]?.[0] === row[0] ? b[j] : b.find((r) => r[0] === row[0]);
    return next ? row.map((v, k) => (k === 0 ? v : v + (next[k] - v) * t)) : row;
  });
}

const fits: Readonly<Record<string, ActorRecipe['slots']>> = actorProduction.fits;
export function fittedLayers(
  source: HTMLImageElement,
  body: ActorRecipe['body'],
  slots: ActorRecipe['slots'],
  key: string,
  t: number,
  origin: Point,
  size: number,
  sign: number,
  endpoint?: 0 | 1,
): {layers: SkinLayer[]; sameHead: boolean} | undefined {
  const binding = slots.coat;
  if (!binding) return;
  const id = body + '/' + binding;
  const frames = standards[id]?.[key];
  if (!frames) return;
  const expected = fits[id] ?? {
    face: binding, hair: binding, hat: binding, coat: binding, skirt: binding, shoes: binding,
  };
  let sameHead = true;
  for (const slot of assemblySlots) {
    if ((slots[slot] ?? 'none') === (expected[slot] ?? 'none')) continue;
    if (slot === 'face' || slot === 'hair' || slot === 'hat') sameHead = false;
    else return;
  }
  const unit = size / 1130;
  const layers = sampleInterval(frames, t * frames.length, endpoint).map(
    ([i, u, v, r, sx, sy, pivotX, pivotY, alpha]) => {
      const { id, variants } = actorProduction.parts[i];
      const [x, y, width, height] = variants[0];
      return {
        name: id,
        bone: id,
        binding: id === 'head' && !fits[body + '/' + binding] ? binding : undefined,
        source,
        part: { x, y, width, height, pivotX, pivotY, u, v },
        x: origin.x + sign * (u - 576) * unit,
        y: origin.y + (v - 1320) * unit,
        rotation: (sign * r * Math.PI) / 180,
        scaleX: sign * sx * unit * 2,
        scaleY: sy * unit * 2,
        alpha,
      };
    },
  );
  return {layers, sameHead};
}
