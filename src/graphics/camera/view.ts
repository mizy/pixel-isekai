import type { SceneCamera, SceneViewport, WorldGroundPatch, WorldSprite } from '../webgpu/scene';

const CULL_MARGIN = 160;

interface WorldView {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Round only the final buffer translation. Culling stays in world units. */
export function projectCamera(camera: SceneCamera, viewport: SceneViewport, width: number, height: number) {
  const logicalW = Math.max(1, viewport.logicalWidth);
  const logicalH = Math.max(1, viewport.logicalHeight);
  const renderScaleX = width / logicalW;
  const renderScaleY = height / logicalH;
  const zoom = camera.zoom ?? 1;
  const scaleX = zoom * renderScaleX;
  const scaleY = zoom * renderScaleY;
  return {
    renderScaleX, renderScaleY,
    world: {
      scaleX, scaleY,
      offsetX: Math.round(-camera.x * scaleX),
      offsetY: Math.round(-camera.y * scaleY),
    },
    view: {
      left: camera.x - CULL_MARGIN,
      top: camera.y - CULL_MARGIN,
      right: camera.x + logicalW / zoom + CULL_MARGIN,
      bottom: camera.y + logicalH / zoom + CULL_MARGIN,
    },
  } as const;
}

export function patchIntersectsView(patch: WorldGroundPatch, view: WorldView): boolean {
  return patch.x + patch.width >= view.left && patch.x <= view.right &&
    patch.y + patch.height >= view.top && patch.y <= view.bottom;
}

export function spriteIntersectsView(sprite: WorldSprite, view: WorldView): boolean {
  if (sprite.tween) {
    const {from, to} = sprite.tween;
    const t = sprite.ratio ?? 0;
    const x = sprite.x + from.x + (to.x-from.x)*t, y = sprite.y + from.y + (to.y-from.y)*t;
    const w = Math.abs(from.width + (to.width-from.width)*t), h = from.height + (to.height-from.height)*t;
    const ax = from.anchorX + (to.anchorX-from.anchorX)*t, ay = from.anchorY + (to.anchorY-from.anchorY)*t;
    return x+w*(1-ax)>=view.left && x-w*ax<=view.right && y+h*(1-ay)>=view.top && y-h*ay<=view.bottom;
  }
  const { x, y, width = 0, height = 0, anchorX = 0.5, anchorY = 1 } = sprite;
  return x + width * (1 - anchorX) >= view.left && x - width * anchorX <= view.right &&
    y + height * (1 - anchorY) >= view.top && y - height * anchorY <= view.bottom;
}
