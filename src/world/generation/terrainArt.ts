// Both canvases sample the same tileset. This surface is only allocated in the rendering factory.
export function terrainArt(tileset: HTMLImageElement) {
  const tileSrcPx = Math.max(1, Math.round((tileset.naturalWidth || 128) / 8));
  const turf = document.createElement('canvas');
  turf.width = turf.height = tileSrcPx * 2;
  const ctx = turf.getContext('2d')!;
  for (const x of [0, tileSrcPx])
    for (const y of [0, tileSrcPx]) {
      ctx.drawImage(tileset, 0, 0, tileSrcPx, tileSrcPx, x, y, tileSrcPx, tileSrcPx);
    }
  return { tileSrcPx, turf };
}
