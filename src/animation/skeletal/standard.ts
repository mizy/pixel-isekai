import { actorProduction, type ActorRecipe } from '../../assets';
import type { SkinLayer } from './humanoid';
import type { Point } from './pose';

export type Body = ActorRecipe['body'];
export type Track = Readonly<{ x: number; y: number; offset: readonly number[] }>;
type ChestBinding = {
  parent: string;
  tracks: Record<string, { chestLeft: Track; chestRight: Track }>;
};
type Template = {
  chest?: ChestBinding;
  bones: string[];
  motions: Record<string, number[][][]>;
  skins: { tiles: (number[] | null)[] }[];
  slots: ActorRecipe['slots'];
};
export const locomotion: Readonly<Record<Body, Template>> = actorProduction.locomotion;

export function bindFrame(body: Body, rows: readonly (readonly number[])[], look = 0) {
  const { tiles } = locomotion[body].skins[look];
  const result: number[][] = [];
  for (const [bone, x, y, r, sx, sy, alpha] of rows) {
    const tile = tiles[bone];
    if (tile) result.push([tile[0], x, y, r, sx, sy, tile[1], tile[2], alpha]);
  }
  return result;
}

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

export function fittedLayers(
  source: HTMLImageElement,
  body: ActorRecipe['body'],
  look: number,
  key: string,
  t: number,
  origin: Point,
  size: number,
  sign: number,
  endpoint?: 0 | 1,
): { layers: SkinLayer[]; expected: ActorRecipe['slots'] } | undefined {
  const { motions, slots: expected } = locomotion[body];
  const frames = motions[key];
  if (!frames) return;
  const unit = size / 1130;
  const layers = bindFrame(body, sampleInterval(frames, t * frames.length, endpoint), look).map(
    ([i, u, v, r, sx, sy, pivotX, pivotY, alpha]) => {
      const { id, variants } = actorProduction.parts[i];
      const [x, y, width, height] = variants[0];
      return {
        name: id,
        bone: id,
        binding:
          body === 'male'
            ? expected.face
            : id === 'head' && expected.face === expected.coat
              ? expected.face
              : undefined,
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
  return { layers, expected };
}
