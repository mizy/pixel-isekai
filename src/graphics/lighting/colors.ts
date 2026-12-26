/** Scene clear colours in Pixi RGB space. Explicit black and zero alpha are valid. */
export function sceneBackground(area: 'world' | 'dungeon'): number {
  return area === 'dungeon' ? 0x101025 : 0x05060d;
}

export function applyColor(
  sprite: { alpha: number; tint: number },
  item: { readonly alpha?: number; readonly tint?: number },
): void {
  sprite.alpha = item.alpha ?? 1;
  sprite.tint = item.tint ?? 0xffffff;
}
