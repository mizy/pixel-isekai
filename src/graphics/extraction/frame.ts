import { patchIntersectsView, projectCamera, spriteIntersectsView } from '../camera/view';
import type { SceneInput, ScreenSprite, WorldSprite } from '../webgpu/scene';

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

/** Borrow the scene's immutable items for this submission. Sort only our own list. */
export function extractFrame(scene: SceneInput, width: number, height: number): VisibleFrame {
  const projection = projectCamera(scene.camera, scene.viewport, width, height);
  const { view } = projection;
  return {
    ...scene,
    projection,
    ground: scene.ground.filter((patch) => patchIntersectsView(patch, view)),
    sprites: scene.sprites.filter((item) =>
      item.visible !== false && spriteIntersectsView(item, view)).sort(compareDepth),
    overlay: scene.overlay?.filter((item) => item.visible !== false) ?? [],
  };
}
