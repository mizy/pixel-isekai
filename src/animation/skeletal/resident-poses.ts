import { locomotion } from './standard';
import { assemblyBase, bodyProfile, type ActorSheets, type ActorRecipe, type HeroSkin } from '../../assets';
import { ACTOR_ATLAS } from '../../data';
import { oblique, orientedPose, sampleAction, type FramePose } from '../transitions/action';
import { costumeLayers } from './assembly';
import type { SkinLayer } from './humanoid';

// Each interval owns its paint order. Its right endpoint uses the left frame's
// layer identities even if the next frame changes draw order.
function transform(layer: SkinLayer) {
  const {part, scaleX, scaleY, x, y, rotation, alpha} = layer;
  return {x, y, rotation, alpha, width: part.width * scaleX, height: part.height * scaleY,
    anchorX: part.pivotX / part.width, anchorY: part.pivotY / part.height};
}
function interval(first: SkinLayer[], last: SkinLayer[], bones: Record<string, readonly [string | null, number, number]>) {
  const owners = new Map<string,number>();
  for (const [i,part] of first.entries()) {
    if (!owners.has(part.bone!) || part.name === part.bone) owners.set(part.bone!,i);
  }
  // World-space keys already include invisible joints. Resolve to the nearest visible ancestor.
  const parent = (bone: string, i: number) => {
    if (owners.get(bone) !== i) return owners.get(bone)!;
    let id = bones[bone]?.[0];
    for(let depth=0; id && depth<16; depth++) {
      if (owners.has(id)) return owners.get(id)!;
      id=bones[id]?.[0];
    }
    return -1;
  };
  return first.map((a,i) => ({
    name: a.name, parent:parent(a.bone!,i),
    texture: { source: a.source!, frame: a.part },
    tween: { from: transform(a), to: transform(last[i]) },
  }));
}

// Scene-local memoization. Replacing a recipe or unloading an assembly drops its bindings.
export function createResidentPoses(scale: number) {
  const shadows = new WeakMap<HeroSkin, {source: HeroSkin['sheet']; frame: HeroSkin['shadow']}>();
  type Clips = WeakMap<number[][][], Map<number, ReturnType<typeof interval>>>;
  const cache = new WeakMap<ActorRecipe, WeakMap<object, Clips>>();
  return (sheets: ActorSheets, cell: number, input: FramePose) => {
    const lib = sheets.assembly, recipe = lib?.cells[cell], skin = sheets.skins?.[cell];
    if (!lib || !recipe || !skin || cell < 2 || input.expression || input.customClip || input.flash || input.weapon ||
      input.wardrobe || input.sprint || input.jump !== undefined || input.defense || input.kick !== undefined ||
      input.dash || input.hurt || input.starStaff || sheets.rigs?.find(cell)?.resident) return;
    const pose = orientedPose(input), action = sampleAction(pose);
    if ((action.action !== 'walk' && action.action !== 'idle') ||
      sheets.clips?.find(cell, action.action) || sheets.clips?.find(cell, 'custom:idle')) return;
    const dir = oblique(pose) ?? (pose.dir === 'left' ? 'right' : pose.dir);
    const frames = locomotion[recipe.body].motions[dir+'-'+action.action];
    if (!frames?.length) return;
    const at = action.action === 'walk' ? action.phase * frames.length : ((action.time * 25) / frames.length % 1) * frames.length;
    if (!(at >= 0)) return;
    const index = Math.floor(at);
    const key = index * 2 + Number(pose.dir === 'left');
    let sources = cache.get(recipe);
    if (!sources) cache.set(recipe, sources = new WeakMap());
    const source = sheets.production ?? lib;
    let clips = sources.get(source);
    if (!clips) sources.set(source, clips = new WeakMap());
    let byFrame = clips.get(frames);
    if (!byFrame) clips.set(frames, byFrame = new Map());
    let parts = byFrame.get(key);
    if (!parts) {
      for (const [slot, id] of Object.entries(recipe.slots)) {
        for (const piece of Object.values(lib.items[dir][slot]?.[id] ?? {})) if (!lib.ready(piece)) return;
      }
      const size = ACTOR_ATLAS.npcWidth * bodyProfile(recipe.body).size * scale *
        (scale > 1 ? ACTOR_ATLAS.zoomFactor : 1);
      const origin = {x:0, y:0};
      const a = costumeLayers(lib, recipe, pose, origin, size, undefined, 0, sheets.production);
      const b = costumeLayers(lib, recipe, pose, origin, size, undefined, 1, sheets.production);
      if (!a || !b || a.length !== b.length || a.some((l,i)=>!l.source || l.name !== b[i].name)) return;
      parts = interval(a,b,lib.bases[assemblyBase(recipe.body)].views[dir].bones);
      byFrame.set(key, parts);
    }
    let shadow = shadows.get(skin);
    if (!shadow || shadow.frame !== skin.shadow) {
      shadow = {source:skin.sheet, frame:skin.shadow};
      shadows.set(skin, shadow);
    }
    return {parts, ratio: at - index, shadow};
  };
}
