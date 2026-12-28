import type { WildKind } from '../../data';
type Surface = CanvasRenderingContext2D;
type Body = (ctx: Surface, x: number, y: number) => void;
type Lighting = (target: Surface, x: number, y: number, filter: string, halo: number, body: Body) => void;
// Keep Object.values(sprites) an image-only list for atlas consumers.
export const lighting = Symbol('monster lighting');
export type MonsterSheets = Record<'slime' | 'goblin', HTMLImageElement> & Partial<Record<WildKind, HTMLImageElement>> & { readonly forest_wolf?: HTMLImageElement; readonly wolf_king?: HTMLImageElement; readonly slime_king?: HTMLImageElement; readonly moon_water_demon?: HTMLImageElement; readonly stone_guardian?: HTMLImageElement; readonly [lighting]?: Lighting };

export const directLight: Lighting = (ctx, x, y, filter, halo, body) => {
  ctx.save();
  try {
    if (halo) {
      ctx.shadowColor = `rgba(255,228,150,${(0.55 * halo).toFixed(2)})`;
      ctx.shadowBlur = 5;
    }
    if (filter) ctx.filter = filter;
    body(ctx, x, y);
  } finally {
    ctx.restore();
  }
};

// Cover the king's crown and weapon at the original atlas sampling density.
const scale = 3;
const size = 96;
function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * scale;
  return canvas.getContext('2d');
}

// A batch owns two reusable surfaces. Software Canvas otherwise allocates a
// scene-sized filter layer for every single pixel span of the procedural art.
export function monsterLight(signal: AbortSignal): Lighting {
  let raw: Surface | null = null;
  let lit: Surface | null = null;
  signal.addEventListener('abort', () => {
    if (raw) raw.canvas.width = 0;
    if (lit) lit.canvas.width = 0;
    raw = lit = null;
  }, { once: true });

  return (target, x, y, filter, halo, body) => {
    if (!filter || signal.aborted || typeof document === 'undefined') {
      return directLight(target, x, y, filter, halo, body);
    }
    const src = raw ??= surface();
    const dst = lit ??= surface();
    if (!src || !dst) return directLight(target, x, y, filter, halo, body);
    src.save();
    try {
      src.scale(scale, scale);
      src.imageSmoothingEnabled = false;
      src.clearRect(0, 0, size, size);
      body(src, 48, 76);
    } finally {
      src.restore();
    }
    dst.clearRect(0, 0, size * scale, size * scale);
    directLight(dst, 0, 0, filter, halo, (ctx) => ctx.drawImage(src.canvas, 0, 0));
    target.save();
    target.imageSmoothingEnabled = false;
    target.drawImage(dst.canvas, x - 48, y - 76, size, size);
    target.restore();
  };
}
