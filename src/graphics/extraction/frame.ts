import { expandResident } from '../sprites/resident-order';
import { patchIntersectsView, projectCamera, spriteIntersectsView } from '../camera/view';
import type { SceneInput, ScreenSprite, WorldGroundPatch, WorldSprite } from '../webgpu/scene';

export interface VisibleFrame extends SceneInput {
  readonly projection: ReturnType<typeof projectCamera>;
  readonly overlay: readonly ScreenSprite[];
}

export function compareDepth(a: WorldSprite, b: WorldSprite): number {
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
  const visible: WorldSprite[] = [];
  const order: number[] = [];
  // Reuse only indices. Verify the complete order against the current frame,
  // including equal-depth identities and stable ties after insertion or removal.
  function sortVisible() {
    if (visible.length < 1024) {
      order.length = 0;
      for (const item of visible) sprites.push(item);
      sprites.sort(compareDepth);
      return;
    }
    const compare = (a: number, b: number) => compareDepth(visible[a], visible[b]) || a - b;
    if (order.length !== visible.length) {
      order.length = visible.length;
      for (let i = 0; i < order.length; i++) order[i] = i;
    }
    for (let i = 1; i < order.length; i++) {
      if (compare(order[i - 1], order[i]) <= 0) continue;
      order.sort(compare);
      break;
    }
    for (const index of order) sprites.push(visible[index]);
  }
  function clear() {
    ground.length = sprites.length = visible.length = overlay.length = 0;
  }
  function extract(scene: SceneInput, width: number, height: number): VisibleFrame {
    clear();
    const projection = projectCamera(scene.camera, scene.viewport, width, height);
    const { view } = projection;
    for (const patch of scene.ground) if (patchIntersectsView(patch, view)) ground.push(patch);
    const add = (item: WorldSprite) => { if(spriteIntersectsView(item, view))visible.push(item); };
    for(const item of scene.sprites) {
      if(item.visible===false)continue;
      if(item.resident && (item.x-view.left<128 || view.right-item.x<128 ||
          item.y-view.top<128 || view.bottom-item.y<128))expandResident(item,add);
      else add(item);
    }
    if (scene.overlay) for (const item of scene.overlay) if (item.visible !== false) overlay.push(item);
    sortVisible();
    // Only an external sprite can split a run. Keep the whole overlapping
    // interval together so its expanded parts cannot interleave with a compact row.
    let copied=0;
    for(let i=0;i<sprites.length;){
      const first=i;
      if(!sprites[i++].resident)continue;
      while(i<sprites.length && sprites[i].resident && sprites[i].y-.002 <= sprites[i-1].y)i++;
      if(i===sprites.length || sprites[i].resident || (sprites[i].sortY??sprites[i].y)>sprites[i-1].y)continue;
      if(!copied)visible.length=0;
      while(copied<first)visible.push(sprites[copied++]);
      while(copied<i)expandResident(sprites[copied++],add);
    }
    if(copied){
      while(copied<sprites.length)visible.push(sprites[copied++]);
      sprites.length=0;
      sortVisible();
    }
    return { ...scene, projection, ground, sprites, overlay };
  }
  return { extract, clear };
}

/** Standalone extraction retains independent lists. */
export function extractFrame(scene: SceneInput, width: number, height: number): VisibleFrame {
  return createFrameExtractor().extract(scene, width, height);
}
