import { patchIntersectsView, projectCamera, spriteIntersectsView } from '../camera/view';
import type { SceneInput, ScreenSprite, WorldGroundPatch, WorldSprite } from '../webgpu/scene';

export interface VisibleFrame extends SceneInput {
  readonly projection: ReturnType<typeof projectCamera>;
  readonly overlay: readonly ScreenSprite[];
}

function compareDepth(a: WorldSprite, b: WorldSprite): number {
  const ay = a.sortY ?? a.y;
  const by = b.sortY ?? b.y;
  if (ay !== by) return ay - by;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Renderer-private lists live until the end of synchronous draw submission. */
export function createFrameExtractor() {
  const ground: WorldGroundPatch[] = [];
  const sprites: WorldSprite[] = [];
  const overlay: ScreenSprite[] = [];
  function clear() {
    ground.length = sprites.length = overlay.length = 0;
  }
  function extract(scene: SceneInput, width: number, height: number): VisibleFrame {
    clear();
    const projection = projectCamera(scene.camera, scene.viewport, width, height);
    const { view } = projection;
    for (const patch of scene.ground) if (patchIntersectsView(patch, view)) ground.push(patch);
    for (const item of scene.sprites)
      if (item.visible !== false && spriteIntersectsView(item, view)) sprites.push(item);
    if (scene.overlay) for (const item of scene.overlay) if (item.visible !== false) overlay.push(item);
    sprites.sort(compareDepth);
    return { ...scene, projection, ground, sprites, overlay };
  }
  return { extract, clear };
}

/** Standalone extraction retains independent lists. */
export function extractFrame(scene: SceneInput, width: number, height: number): VisibleFrame {
  return createFrameExtractor().extract(scene, width, height);
}
