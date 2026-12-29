import type { ClothingLook, GarmentTone } from '../../data';

type Region = Readonly<{ x: number; y: number; width: number; height: number }>;
type Slot = keyof ClothingLook;
export const CLOTH_ROWS = 2 * 144;
const colors = Object.freeze({
  silver: Object.freeze([0x0d182b, 0x27436c, 0x779dbd, 0xc0e0ef, 0xf1fbff]),
  ember: Object.freeze([0x23152c, 0x753047, 0xb84a32, 0xf69a49, 0xffeda2]),
});

// Convert original values to a short material ramp. Preserve alpha, seams, shadows and highlights.
function recolor(bytes: Uint8ClampedArray, tone: GarmentTone, lower: boolean) {
  const ramp = colors[tone];
  for (let i = 0; i < bytes.length; i += 4) {
    if (!bytes[i + 3]) continue;
    const light = (.3 * bytes[i]! + .59 * bytes[i+1]! + .11 * bytes[i+2]!);
    const t = Math.max(0, Math.min(4, (light - 12) / (lower ? 48 : 43)));
    const band = Math.min(3, Math.floor(t)), blend = t - band;
    for (let ch = 0; ch < 3; ch++) {
      const shift = (2 - ch) * 8;
      const a = (ramp[band]! >> shift) & 255, b = (ramp[band + 1]! >> shift) & 255;
      bytes[i + ch] = Math.round(a + (b - a) * blend);
    }
  }
}

type Limb<T> = { upper: T; thigh: T; boot: T };
type View<T> = { torso: T; coat: T; scarf: T; near: Limb<T>; far: Limb<T> };

// Bake just the two materials into the same GPU source. Never write into the original body UVs.
// Each binding belongs only to this actor sheet and is released along with that sheet.
export function bindCloth<T extends Region>(
  c: CanvasRenderingContext2D, views: readonly View<T>[], top: number,
) {
  if (!c.getImageData || !c.putImageData) return;
  const regions = new Map<T, { slot: Slot; silver: T; ember: T }>();
  // All garment cells lie in the 12 body columns after the three reserved columns.
  const left = 3 * 48, width = 12 * 48;
  let source: ImageData;
  try {
    source = c.getImageData(left, 0, width, 144);
  } catch {
    // A cross-origin replacement sheet may be drawable but unreadable.
    return;
  }
  if (!source?.data?.subarray || source.data.length !== width * 144 * 4 || !c.createImageData) return;
  const target = c.createImageData(width, 144);
  if (!target?.data?.subarray || target.data.length !== source.data.length) return;
  function garment(part: T, slot: Slot) {
    if (regions.has(part)) return;
    const offset = (y: number) => Object.freeze({ ...part, y: part.y + y });
    regions.set(part, { slot, silver: offset(top), ember: offset(top + 144) });
  }
  for (const v of views) {
    for (const part of [v.torso, v.coat, v.scarf, v.near.upper, v.far.upper]) garment(part, 'coat');
    for (const part of [v.near.thigh, v.far.thigh, v.near.boot, v.far.boot]) garment(part, 'trousers');
  }
  for (const tone of ['silver', 'ember'] as const) {
    for (const [r, { slot }] of regions) {
      for (let y = r.y; y < r.y + r.height; y++) {
        const start = ((y * width) + r.x - left) * 4;
        const line = target.data.subarray(start, start + r.width * 4);
        line.set(source.data.subarray(start, start + r.width * 4));
        recolor(line, tone, slot === 'trousers');
      }
    }
    c.putImageData(target, left, top + (tone === 'silver' ? 0 : 144));
  }
  return (part: T, look: ClothingLook) => {
    const mapped = regions.get(part);
    const tone = mapped && look[mapped.slot];
    return mapped && (tone === 'silver' || tone === 'ember') ? mapped[tone] : part;
  };
}
