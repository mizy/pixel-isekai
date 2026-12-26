import type { Sprite } from 'pixi.js';
import { applyColor } from '../lighting/colors';
import type { SceneTextureSource, WorldGroundPatch } from '../webgpu/scene';

type GroundSource = Pick<WorldGroundPatch, 'id' | 'x' | 'y' | 'width' | 'height'> & {
  readonly source: SceneTextureSource;
};

export function groundPatch({ id, source, x, y, width, height }: GroundSource): WorldGroundPatch {
  return { id, texture: { source }, x, y, width, height };
}

/** Static terrain uses logical dimensions even for high-resolution backing canvases. */
export function drawPatch(sprite: Sprite, patch: WorldGroundPatch): void {
  sprite.anchor.set(0, 0);
  sprite.position.set(patch.x, patch.y);
  sprite.width = patch.width;
  sprite.height = patch.height;
  applyColor(sprite, patch);
  sprite.visible = true;
}
